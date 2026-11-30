"""Treina um detector que desenha a caixa em volta do foco de fratura (Faster R-CNN, uma classe: fratura).

Lê os dados preparados por ml/prepara_deteccao.py. As bases marcadas como "externo" nunca entram no treino e
servem para medir o detector em imagens de origem que ele não viu.

Uso:
  python ml/treina_detector.py --dados D:/UmeroProximalRX/trabalho/det_v0 --saida <pasta do projeto>/execucoes/detector_v0
Opções úteis: --epocas 8  --lote 6  --amostra 300 (teste rápido)
"""
import argparse
import json
import math
import os
import random
import time

import cv2
import numpy as np
import torch
import torchvision
from sklearn.metrics import roc_auc_score
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor


def le_itens(pasta, amostra=0, semente=0):
    itens = json.load(open(os.path.join(pasta, 'anotacoes.json'), encoding='utf-8'))
    if amostra:
        rng = random.Random(semente)
        por = {}
        for t in itens:
            por.setdefault((t['base'], t['divisao']), []).append(t)
        itens = [t for v in por.values() for t in rng.sample(v, min(len(v), amostra))]
    for t in itens:
        caminho = t['arquivo'] if os.path.isabs(t['arquivo']) or ':' in t['arquivo'][:3] else os.path.join(pasta, t['arquivo'])
        t['bytes'] = np.fromfile(caminho, dtype=np.uint8)
    return itens


def abre(t):
    return cv2.imdecode(t['bytes'], cv2.IMREAD_GRAYSCALE)


def gira90(img, cx):
    """Gira 90 graus no sentido anti-horário, levando as caixas junto."""
    h, w = img.shape[:2]
    return np.ascontiguousarray(np.rot90(img)), [[y1, w - x2, y2, w - x1] for x1, y1, x2, y2 in cx]


def aumenta(img, cx, rng):
    for _ in range(int(rng.integers(0, 4))):        # radiografias chegam em qualquer orientação
        img, cx = gira90(img, cx)
    if rng.random() < 0.5:
        w = img.shape[1]
        img, cx = np.ascontiguousarray(img[:, ::-1]), [[w - x2, y1, w - x1, y2] for x1, y1, x2, y2 in cx]
    x = img.astype(np.float32) / 255.0
    x = np.clip((x - 0.5) * rng.uniform(0.75, 1.3) + 0.5 + rng.uniform(-0.12, 0.12), 0, 1) ** rng.uniform(0.75, 1.35)
    img = (x * 255).astype(np.uint8)
    if rng.random() < 0.2:
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.5, 1.5))
    if rng.random() < 0.2:
        img = cv2.imdecode(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(35, 80))])[1], cv2.IMREAD_GRAYSCALE)
    if rng.random() < 0.1:
        img = 255 - img
    return img, cx


def tensor(img):
    return torch.from_numpy(img).float().div_(255.0).unsqueeze(0).repeat(3, 1, 1)


def alvo(cx, dev):
    b = torch.tensor(cx, dtype=torch.float32).reshape(-1, 4)
    return {'boxes': b.to(dev), 'labels': torch.ones((len(b),), dtype=torch.int64, device=dev)}


def iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    return inter / max(1e-6, (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter)


def sobre(caixa, gts):
    """A caixa aponta para a fratura? Vale se cobre parte razoável de uma marcação ou se o seu centro cai dentro dela."""
    cx, cy = (caixa[0] + caixa[2]) / 2, (caixa[1] + caixa[3]) / 2
    return any(iou(caixa, g) >= 0.25 or (g[0] <= cx <= g[2] and g[1] <= cy <= g[3]) for g in gts)


@torch.no_grad()
def detecta(modelo, itens, dev, lote=8):
    modelo.eval()
    out = []
    for i in range(0, len(itens), lote):
        imgs = [tensor(abre(t)).to(dev) for t in itens[i:i + lote]]
        with torch.autocast('cuda', enabled=dev.type == 'cuda'):
            res = modelo(imgs)
        for r in res:
            out.append({'caixas': r['boxes'].float().cpu().numpy().round(1).tolist(), 'notas': r['scores'].float().cpu().numpy().round(4).tolist()})
    return out


def auc(y, s):
    y = np.asarray(y)
    return float(roc_auc_score(y, s)) if 0 < y.sum() < len(y) else None


def ic_auc(y, s, n=1000):
    y, s = np.asarray(y), np.asarray(s)
    if not 0 < y.sum() < len(y):
        return None
    rng, v = np.random.default_rng(0), []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        if 0 < y[i].sum() < len(i):
            v.append(roc_auc_score(y[i], s[i]))
    return [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]


def resumo(itens, det, corte):
    y = np.array([t['fratura'] for t in itens])
    s = np.array([max(d['notas']) if d['notas'] else 0.0 for d in det])
    r = {'n': int(len(y)), 'com_fratura': int(y.sum()), 'auc_por_imagem': auc(y, s), 'auc_ic95': ic_auc(y, s),
         'sensibilidade_no_corte': float((s[y == 1] >= corte).mean()) if (y == 1).any() else None,
         'especificidade_no_corte': float((s[y == 0] < corte).mean()) if (y == 0).any() else None}
    com = [(t, d) for t, d in zip(itens, det) if t.get('tem_caixa') and t['caixas']]
    if com:
        top = [bool(d['caixas']) and sobre(d['caixas'][0], t['caixas']) for t, d in com]
        noc = [any(n >= corte and sobre(c, t['caixas']) for c, n in zip(d['caixas'], d['notas'])) for t, d in com]
        r['com_caixa_marcada'] = len(com)
        r['caixa_mais_forte_sobre_a_fratura'] = float(np.mean(top))
        r['fratura_apontada_no_corte'] = float(np.mean(noc))
    sem = [d for t, d in zip(itens, det) if t['fratura'] == 0]
    if sem:
        r['caixas_falsas_por_imagem_normal'] = float(np.mean([sum(n >= corte for n in d['notas']) for d in sem]))
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--epocas', type=int, default=8)
    ap.add_argument('--lote', type=int, default=6)
    ap.add_argument('--lr', type=float, default=0.01)
    ap.add_argument('--amostra', type=int, default=0)
    ap.add_argument('--semente', type=int, default=0)
    a = ap.parse_args()

    random.seed(a.semente); np.random.seed(a.semente); torch.manual_seed(a.semente)
    os.makedirs(a.saida, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print('dispositivo:', torch.cuda.get_device_name(0) if dev.type == 'cuda' else 'CPU', flush=True)

    t0 = time.time()
    itens = le_itens(a.dados, a.amostra, a.semente)
    tr = [t for t in itens if t['divisao'] == 'treino']
    va = [t for t in itens if t['divisao'] == 'validacao']
    te = [t for t in itens if t['divisao'] == 'teste']
    ex = [t for t in itens if t['divisao'] == 'externo']
    print('imagens: treino %d | validação %d | teste %d | externo %d | lidas em %.0f s' % (len(tr), len(va), len(te), len(ex), time.time() - t0), flush=True)

    modelo = torchvision.models.detection.fasterrcnn_resnet50_fpn(weights='DEFAULT', min_size=608, max_size=768, box_score_thresh=0.02, box_detections_per_img=10)
    modelo.roi_heads.box_predictor = FastRCNNPredictor(modelo.roi_heads.box_predictor.cls_score.in_features, 2)
    modelo.to(dev)
    params = [p for p in modelo.parameters() if p.requires_grad]
    opt = torch.optim.SGD(params, lr=a.lr, momentum=0.9, weight_decay=1e-4)
    passos = a.epocas * math.ceil(len(tr) / a.lote)
    aquec = min(500, max(1, passos // 10))
    agenda = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / aquec if s < aquec else 0.5 * (1 + math.cos(math.pi * (s - aquec) / max(1, passos - aquec))))
    escala = torch.amp.GradScaler('cuda', enabled=dev.type == 'cuda')
    rng = np.random.default_rng(a.semente)

    melhor, historia = -1.0, []
    for ep in range(1, a.epocas + 1):
        modelo.train()
        ordem, soma, n, t1 = rng.permutation(len(tr)), 0.0, 0, time.time()
        for i in range(0, len(ordem), a.lote):
            imgs, alvos = [], []
            for j in ordem[i:i + a.lote]:
                img, cx = aumenta(abre(tr[j]), tr[j]['caixas'], rng)
                imgs.append(tensor(img).to(dev)); alvos.append(alvo(cx, dev))
            with torch.autocast('cuda', enabled=dev.type == 'cuda'):
                perdas = modelo(imgs, alvos)
                loss = sum(perdas.values())
            if not torch.isfinite(loss):
                opt.zero_grad(set_to_none=True); agenda.step(); continue
            opt.zero_grad(set_to_none=True)
            escala.scale(loss).backward()
            escala.unscale_(opt); torch.nn.utils.clip_grad_norm_(params, 10.0)
            escala.step(opt); escala.update(); agenda.step()
            soma += loss.item() * len(imgs); n += len(imgs)
        dv = detecta(modelo, va, dev)
        rv = resumo(va, dv, 0.5)
        nota = ((rv['auc_por_imagem'] or 0) + rv.get('caixa_mais_forte_sobre_a_fratura', 0)) / 2
        historia.append({'epoca': ep, 'perda': soma / max(1, n), 'auc_validacao': rv['auc_por_imagem'], 'localizacao_validacao': rv.get('caixa_mais_forte_sobre_a_fratura')})
        marca = ''
        if nota > melhor:
            melhor = nota
            torch.save(modelo.state_dict(), os.path.join(a.saida, 'melhor.pt'))
            marca = '  <- melhor'
        print('época %2d | perda %.4f | validação: AUC %.4f, caixa sobre a fratura %.3f | %.1f min%s' % (
            ep, soma / max(1, n), rv['auc_por_imagem'] or 0, rv.get('caixa_mais_forte_sobre_a_fratura', 0), (time.time() - t1) / 60, marca), flush=True)

    modelo.load_state_dict(torch.load(os.path.join(a.saida, 'melhor.pt'), map_location=dev, weights_only=True))
    dv = detecta(modelo, va, dev)
    yv = np.array([t['fratura'] for t in va]); sv = np.array([max(d['notas']) if d['notas'] else 0.0 for d in dv])
    cortes = np.unique(np.round(sv, 3))
    corte = float(max(cortes, key=lambda c: (sv[yv == 1] >= c).mean() + (sv[yv == 0] < c).mean())) if (yv == 1).any() and (yv == 0).any() else 0.5

    conjuntos = {'validacao': va, 'teste_FracAtlas': te, 'teste_FracAtlas_ombro': [t for t in te if 'shoulder' in t.get('regiao', '')]}
    for base in sorted({t['base'] for t in ex}):
        conjuntos['externo_' + base] = [t for t in ex if t['base'] == base]
        for reg in sorted({t['regiao'] for t in ex if t['base'] == base}):
            if base == 'BoneFrac-Zenodo':
                conjuntos['externo_%s_%s' % (base, reg)] = [t for t in ex if t['base'] == base and t['regiao'] == reg]
    # fraturas do Bone Frac contra úmeros normais do Yachay: as duas bases parecem ter a mesma origem
    mist = [t for t in ex if t['base'] == 'BoneFrac-Zenodo' and t['regiao'] == 'umero'] + [t for t in ex if t['base'] == 'Yachay' and t['fratura'] == 0]
    if mist:
        conjuntos['externo_umero_BoneFrac_contra_Yachay_normal'] = mist

    met = {'modelo': 'fasterrcnn_resnet50_fpn', 'epocas': a.epocas, 'lote': a.lote, 'lr': a.lr, 'corte_escolhido_na_validacao': corte,
           'imagens': {'treino': len(tr), 'validacao': len(va), 'teste': len(te), 'externo': len(ex)}, 'historia': historia, 'conjuntos': {}}
    pred = {}
    for nome, cj in conjuntos.items():
        if not cj:
            continue
        d = detecta(modelo, cj, dev)
        met['conjuntos'][nome] = resumo(cj, d, corte)
        if nome.startswith('externo_') and nome.count('_') == 1 or nome == 'teste_FracAtlas_ombro':
            pred[nome] = [{'arquivo': t['arquivo'], 'fratura': t['fratura'], 'caixas_marcadas': t['caixas'], 'caixas': x['caixas'][:3], 'notas': x['notas'][:3]} for t, x in zip(cj, d)]
    json.dump(met, open(os.path.join(a.saida, 'metricas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(pred, open(os.path.join(a.saida, 'predicoes.json'), 'w', encoding='utf-8'), ensure_ascii=False)

    print('corte escolhido na validação: %.3f' % corte)
    for nome, r in met['conjuntos'].items():
        ic = r.get('auc_ic95')
        print('%-46s n %5d | fx %5d | AUC %s%s | sens %s | espec %s | caixa sobre a fratura %s | apontada no corte %s | falsas/normal %s' % (
            nome, r['n'], r['com_fratura'], '%.3f' % r['auc_por_imagem'] if r['auc_por_imagem'] is not None else '  -  ',
            ' (%.2f-%.2f)' % tuple(ic) if ic else '', *['%.3f' % r[k] if r.get(k) is not None else '  -  ' for k in
            ('sensibilidade_no_corte', 'especificidade_no_corte', 'caixa_mais_forte_sobre_a_fratura', 'fratura_apontada_no_corte', 'caixas_falsas_por_imagem_normal')]))
    print('tempo total: %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
