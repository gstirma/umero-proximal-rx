"""Detector de fratura v1 para a tela "Tem fratura?" (qualquer região), com comparação contra o v0.

O que muda em relação ao v0 (ml/treina_detector.py):
  - Rede Faster R-CNN ResNet-50 FPN v2 (torchvision, licença BSD).
  - Cada época sorteia as imagens por cota de base, para o punho de criança (GRAZPEDWRI) não dominar.
  - Metade das imagens de treino passa pela simulação de foto de celular da tela: perspectiva, moldura,
    moiré, reflexo, iluminação desigual, perda de resolução, foco, ruído e compressão.
  - Dois cortes, escolhidos na validação de adultos (FracAtlas, Bone Frac e normais de mão e pé):
    "triagem" = o maior corte que ainda acha 90% das fraturas; "equilíbrio" = máximo de sens + espec.
  - Mede v1 e v0 nos mesmos conjuntos, com o mesmo protocolo, inclusive uma versão "foto de celular"
    do teste da FracAtlas.

Uso:
  python ml/treina_detector_v1.py --dados D:/UmeroProximalRX/trabalho/det_v1 --saida <execucoes>/detector_v1 --v0 <execucoes>/detector_v0/melhor.pt
Opções: --epocas 8  --por-epoca 8000  --lote 6  --amostra 40 (teste rápido)
"""
import argparse
import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np
import torch
import torchvision
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor

from treina_detector import abre, alvo, aumenta, auc, detecta, ic_auc, le_itens, sobre, tensor

COTAS = {'FracAtlas': 0.30, 'BoneFrac-Zenodo': 0.25, 'GRAZPEDWRI': 0.22, 'PediaSHF': 0.13, 'Anatomia': 0.10}
ADULTO = ('FracAtlas', 'BoneFrac-Zenodo', 'Anatomia')


def caixas_validas(cx, w, h):
    out = []
    for x1, y1, x2, y2 in cx:
        x1, x2 = max(0.0, min(w, x1)), max(0.0, min(w, x2))
        y1, y2 = max(0.0, min(h, y1)), max(0.0, min(h, y2))
        if x2 - x1 >= 4 and y2 - y1 >= 4:
            out.append([float(x1), float(y1), float(x2), float(y2)])
    return out


def foto(img, cx, rng, forca=1.0, lado=768):
    """Simula a foto de celular da radiografia aberta numa tela. Devolve a imagem com o lado maior em `lado`."""
    h, w = img.shape
    x = img.astype(np.float32) / 255.0
    m = 0.07 * forca
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = src + (rng.uniform(-m, m, (4, 2)) * [w, h]).astype(np.float32)
    marg = float(rng.uniform(0, 0.08)) * max(w, h)
    dst = dst - dst.min(axis=0) + marg
    W, H = int(dst[:, 0].max() + marg), int(dst[:, 1].max() + marg)
    M = cv2.getPerspectiveTransform(src, dst.astype(np.float32))
    x = cv2.warpPerspective(x, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=float(rng.uniform(0.0, 0.25)))
    novas = []
    for b in cx:
        p = cv2.perspectiveTransform(np.float32([[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]]), M)[0]
        novas.append([p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()])
    cx = novas
    if rng.random() < 0.6:   # moiré: interferência entre os pixels da tela e os da câmera
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        ang, per = rng.uniform(0, np.pi), rng.uniform(2.5, 9.0)
        onda = np.sin(2 * np.pi * (xx * np.cos(ang) + yy * np.sin(ang)) / per + rng.uniform(0, 2 * np.pi))
        if rng.random() < 0.5:
            ang2, per2 = ang + rng.uniform(-0.2, 0.2), per * rng.uniform(0.9, 1.1)
            onda = onda * np.sin(2 * np.pi * (xx * np.cos(ang2) + yy * np.sin(ang2)) / per2)
        x = x * (1 + rng.uniform(0.02, 0.10) * forca * onda)
    if rng.random() < 0.4:   # reflexo de luz na tela
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        c0, c1, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0.15, 0.5) * max(W, H)
        x = x + rng.uniform(0.05, 0.3) * forca * np.exp(-((xx - c0) ** 2 + (yy - c1) ** 2) / (2 * r * r))
    if rng.random() < 0.4:   # iluminação desigual
        x = x * (1 + np.linspace(-1, 1, W)[None, :] * rng.uniform(-0.15, 0.15) + np.linspace(-1, 1, H)[:, None] * rng.uniform(-0.15, 0.15))
    img = (np.clip(x, 0, 1) * 255).astype(np.uint8)
    if rng.random() < 0.5:   # resolução menor
        k = rng.uniform(0.35, 0.8)
        img = cv2.resize(cv2.resize(img, (max(8, int(W * k)), max(8, int(H * k))), interpolation=cv2.INTER_AREA), (W, H), interpolation=cv2.INTER_LINEAR)
    if rng.random() < 0.4:   # foco
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.6, 1.8))
    if rng.random() < 0.5:   # ruído do sensor
        img = np.clip(img.astype(np.float32) + rng.normal(0, rng.uniform(2, 8), img.shape), 0, 255).astype(np.uint8)
    img = cv2.imdecode(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(40, 90))])[1], cv2.IMREAD_GRAYSCALE)
    k = lado / max(img.shape)
    if abs(k - 1) > 0.01:
        img = cv2.resize(img, (max(1, round(img.shape[1] * k)), max(1, round(img.shape[0] * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
        cx = [[c * k for c in b] for b in cx]
    return img, caixas_validas(cx, img.shape[1], img.shape[0])


def notas_imagem(det):
    return np.array([max(d['notas']) if d['notas'] else 0.0 for d in det])


def cortes(itens, det):
    """Triagem: o maior corte que acha >= 90% das fraturas. Equilíbrio: máximo de sensibilidade + especificidade."""
    y, s = np.array([t['fratura'] for t in itens]), notas_imagem(det)
    pos, neg = np.sort(s[y == 1]), s[y == 0]
    triagem = float(pos[int(math.floor(0.10 * len(pos)))]) if len(pos) else 0.5
    cand = np.unique(np.round(s, 3))
    equil = float(max(cand, key=lambda c: (s[y == 1] >= c).mean() + (s[y == 0] < c).mean())) if len(pos) and len(neg) else 0.5
    return {'triagem': triagem, 'equilibrio': equil}


def mede(itens, det, cs):
    y, s = np.array([t['fratura'] for t in itens]), notas_imagem(det)
    r = {'n': int(len(y)), 'com_fratura': int(y.sum()), 'auc': auc(y, s), 'auc_ic95': ic_auc(y, s)}
    for nome, c in cs.items():
        r['sens_' + nome] = float((s[y == 1] >= c).mean()) if (y == 1).any() else None
        r['espec_' + nome] = float((s[y == 0] < c).mean()) if (y == 0).any() else None
    com = [(t, d) for t, d in zip(itens, det) if t.get('tem_caixa') and t['caixas']]
    if com:
        r['caixa_mais_forte_sobre_a_fratura'] = float(np.mean([bool(d['caixas']) and sobre(d['caixas'][0], t['caixas']) for t, d in com]))
    return r


def modelo_v1(dev):
    m = torchvision.models.detection.fasterrcnn_resnet50_fpn_v2(weights='DEFAULT', min_size=608, max_size=768, box_score_thresh=0.02, box_detections_per_img=10)
    m.roi_heads.box_predictor = FastRCNNPredictor(m.roi_heads.box_predictor.cls_score.in_features, 2)
    return m.to(dev)


def modelo_v0(dev, pesos):
    m = torchvision.models.detection.fasterrcnn_resnet50_fpn(weights=None, weights_backbone=None, min_size=608, max_size=768, box_score_thresh=0.02, box_detections_per_img=10)
    m.roi_heads.box_predictor = FastRCNNPredictor(m.roi_heads.box_predictor.cls_score.in_features, 2)
    m.load_state_dict(torch.load(pesos, map_location=dev, weights_only=True))
    return m.to(dev)


def conjuntos_de_teste(itens):
    te = [t for t in itens if t['divisao'] == 'teste' and t['base'] == 'FracAtlas']
    cj = {'teste_FracAtlas': te}
    for reg, nome in (('hand', 'mao'), ('leg', 'perna'), ('hip', 'quadril'), ('shoulder', 'ombro')):
        cj['teste_FracAtlas_' + nome] = [t for t in te if reg in t.get('regiao', '')]
    rng = np.random.default_rng(12345)   # versão "foto de celular", a mesma para v0 e v1
    fotos = []
    for t in te:
        img, cx = foto(abre(t), t['caixas'], rng)
        u = dict(t); u['bytes'] = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 92])[1]; u['caixas'] = cx
        fotos.append(u)
    cj['teste_FracAtlas_foto_celular'] = fotos
    cj['teste_BoneFrac_ombro_umero'] = [t for t in itens if t['divisao'] == 'teste' and t['base'] == 'BoneFrac-Zenodo']
    for base in ('OrthoFrac-XR', 'Yachay'):
        cj['externo_' + base] = [t for t in itens if t['divisao'] == 'externo' and t['base'] == base]
    return cj


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--v0', help='pesos do detector v0, para comparar no mesmo protocolo')
    ap.add_argument('--epocas', type=int, default=8)
    ap.add_argument('--por-epoca', type=int, default=8000)
    ap.add_argument('--lote', type=int, default=6)
    ap.add_argument('--lr', type=float, default=0.01)
    ap.add_argument('--prob-foto', type=float, default=0.5)
    ap.add_argument('--amostra', type=int, default=0)
    ap.add_argument('--semente', type=int, default=0)
    a = ap.parse_args()

    np.random.seed(a.semente); torch.manual_seed(a.semente)
    os.makedirs(a.saida, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print('dispositivo:', torch.cuda.get_device_name(0) if dev.type == 'cuda' else 'CPU', flush=True)
    t0 = time.time()
    itens = le_itens(a.dados, a.amostra, a.semente)
    tr = [t for t in itens if t['divisao'] == 'treino']
    va = [t for t in itens if t['divisao'] == 'validacao']
    va_ad = [t for t in va if t['base'] in ADULTO]
    print('imagens: treino %d | validação %d (adultos %d) | lidas em %.0f s' % (len(tr), len(va), len(va_ad), time.time() - t0), flush=True)

    por_base = {}
    for i, t in enumerate(tr):
        por_base.setdefault(t['base'], []).append(i)
    cotas = {b: COTAS.get(b, 0.05) for b in por_base}
    soma = sum(cotas.values())
    n_ep = min(a.por_epoca, len(tr) * 3)

    modelo = modelo_v1(dev)
    params = [p for p in modelo.parameters() if p.requires_grad]
    opt = torch.optim.SGD(params, lr=a.lr, momentum=0.9, weight_decay=1e-4)
    passos = a.epocas * math.ceil(n_ep / a.lote)
    aquec = min(500, max(1, passos // 10))
    agenda = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / aquec if s < aquec else 0.5 * (1 + math.cos(math.pi * (s - aquec) / max(1, passos - aquec))))
    escala = torch.amp.GradScaler('cuda', enabled=dev.type == 'cuda')
    rng = np.random.default_rng(a.semente)
    melhor, historia = -1.0, []
    for ep in range(1, a.epocas + 1):
        modelo.train()
        ordem = np.concatenate([rng.choice(ix, int(round(n_ep * cotas[b] / soma)), replace=True) for b, ix in por_base.items()])
        rng.shuffle(ordem)
        s_perda, n, t1 = 0.0, 0, time.time()
        for i in range(0, len(ordem), a.lote):
            imgs, alvos = [], []
            for j in ordem[i:i + a.lote]:
                img, cx = aumenta(abre(tr[j]), tr[j]['caixas'], rng)
                if rng.random() < a.prob_foto:
                    img, cx = foto(img, cx, rng, forca=rng.uniform(0.5, 1.3))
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
            s_perda += loss.item() * len(imgs); n += len(imgs)
        dv = detecta(modelo, va_ad, dev)
        cs = cortes(va_ad, dv)
        rv = mede(va_ad, dv, cs)
        nota = (rv['auc'] or 0) * 0.5 + (rv['espec_triagem'] or 0) * 0.3 + rv.get('caixa_mais_forte_sobre_a_fratura', 0) * 0.2
        historia.append({'epoca': ep, 'perda': s_perda / max(1, n), 'auc_val_adulto': rv['auc'], 'espec_triagem': rv['espec_triagem'], 'caixa': rv.get('caixa_mais_forte_sobre_a_fratura')})
        marca = ''
        if nota > melhor:
            melhor = nota
            torch.save(modelo.state_dict(), os.path.join(a.saida, 'melhor.pt'))
            marca = '  <- melhor'
        print('época %2d | perda %.4f | validação adultos: AUC %.4f, especificidade na triagem %.3f, caixa sobre a fratura %.3f | %.1f min%s' % (
            ep, s_perda / max(1, n), rv['auc'] or 0, rv['espec_triagem'] or 0, rv.get('caixa_mais_forte_sobre_a_fratura', 0), (time.time() - t1) / 60, marca), flush=True)

    modelo.load_state_dict(torch.load(os.path.join(a.saida, 'melhor.pt'), map_location=dev, weights_only=True))
    cj = conjuntos_de_teste(itens)
    modelos = {'v1': modelo}
    if a.v0 and os.path.isfile(a.v0):
        modelos['v0'] = modelo_v0(dev, a.v0)
    res = {}
    for nome_m, m in modelos.items():
        cs = cortes(va_ad, detecta(m, va_ad, dev))
        res[nome_m] = {'cortes': cs, 'conjuntos': {}}
        for nome, itens_cj in cj.items():
            if itens_cj:
                res[nome_m]['conjuntos'][nome] = mede(itens_cj, detecta(m, itens_cj, dev), cs)
    json.dump({'modelo': 'fasterrcnn_resnet50_fpn_v2', 'epocas': a.epocas, 'por_epoca': n_ep, 'cotas': cotas, 'prob_foto': a.prob_foto,
               'historia': historia, 'resultados': res}, open(os.path.join(a.saida, 'metricas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    def f(v):
        return '  -  ' if v is None else '%.3f' % v
    for nome_m, r in res.items():
        print('\n%s | corte de triagem %.3f | corte de equilíbrio %.3f' % (nome_m, r['cortes']['triagem'], r['cortes']['equilibrio']))
        for nome, x in r['conjuntos'].items():
            ic = x['auc_ic95']
            print('  %-30s n %4d | fx %4d | AUC %s%s | triagem: sens %s espec %s | equilíbrio: sens %s espec %s | caixa %s' % (
                nome, x['n'], x['com_fratura'], f(x['auc']), ' (%.2f-%.2f)' % tuple(ic) if ic else '', f(x['sens_triagem']), f(x['espec_triagem']),
                f(x['sens_equilibrio']), f(x['espec_equilibrio']), f(x.get('caixa_mais_forte_sobre_a_fratura'))))
    print('tempo total: %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
