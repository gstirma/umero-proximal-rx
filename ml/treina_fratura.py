"""Treina um classificador "com fratura / sem fratura" em radiografias de ombro e úmero.

Lê as imagens preparadas por ml/prepara_dados.py (no HD externo), treina na placa de vídeo e grava os resultados
numa pasta de execução: melhor modelo, métricas, predições do teste e uma cópia em ONNX para rodar no navegador.

Uso:
  python ml/treina_fratura.py --dados D:/UmeroProximalRX/trabalho/treino_v0 --saida <pasta do projeto>/execucoes/fratura_v0
Teste rigoroso, deixando uma base inteira fora do treino:  --fora FracAtlas
Opções úteis: --epocas 25  --lado 448  --lote 24  --modelo convnext_tiny.in12k_ft_in1k  --amostra 200 (teste rápido)
"""
import argparse
import csv
import json
import math
import os
import random
import time

import cv2
import numpy as np
import timm
import torch
import torch.nn as nn
from sklearn.metrics import roc_auc_score

MEDIA, DESVIO = 0.485, 0.229


def le_casos(pasta, amostra=0, semente=0):
    casos = list(csv.DictReader(open(os.path.join(pasta, 'casos.csv'), encoding='utf-8-sig')))
    if amostra:
        random.Random(semente).shuffle(casos)
        casos = casos[:amostra]
    for c in casos:
        c['img'] = cv2.imdecode(np.fromfile(os.path.join(pasta, c['arquivo']), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        c['y'] = int(c['fratura'])
    return [c for c in casos if c['img'] is not None]


def quadrado(img, lado, fundo=0):
    """Redimensiona mantendo a proporção e centraliza num quadrado."""
    h, w = img.shape[:2]
    k = lado / max(h, w)
    r = cv2.resize(img, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    out = np.full((lado, lado), fundo, dtype=np.uint8)
    y0, x0 = (lado - r.shape[0]) // 2, (lado - r.shape[1]) // 2
    out[y0:y0 + r.shape[0], x0:x0 + r.shape[1]] = r
    return out


def aumenta(img, lado, rng):
    """Variações de enquadramento, giro, tom, nitidez e compressão, como as de uma foto de tela."""
    img = quadrado(img, lado)
    ang = rng.uniform(-15, 15)
    esc = rng.uniform(0.85, 1.15)
    M = cv2.getRotationMatrix2D((lado / 2, lado / 2), ang, esc)
    M[:, 2] += rng.uniform(-0.06, 0.06, size=2) * lado
    img = cv2.warpAffine(img, M, (lado, lado), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    if rng.random() < 0.5:
        img = img[:, ::-1]
    x = img.astype(np.float32) / 255.0
    x = np.clip((x - 0.5) * rng.uniform(0.75, 1.3) + 0.5 + rng.uniform(-0.12, 0.12), 0, 1) ** rng.uniform(0.75, 1.35)
    img = (x * 255).astype(np.uint8)
    if rng.random() < 0.25:
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.5, 1.6))
    if rng.random() < 0.25:
        ok, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(35, 80))])
        img = cv2.imdecode(buf, cv2.IMREAD_GRAYSCALE)
    if rng.random() < 0.15:
        img = 255 - img            # telas e filmes às vezes mostram a imagem invertida
    return np.ascontiguousarray(img)


def para_tensor(lote):
    x = torch.from_numpy(np.stack(lote)).float().div_(255.0)
    x = (x - MEDIA) / DESVIO
    return x.unsqueeze(1).repeat(1, 3, 1, 1)


class Lotes:
    def __init__(self, casos, lado, lote, treino, semente=0):
        self.casos, self.lado, self.lote, self.treino = casos, lado, lote, treino
        self.rng = np.random.default_rng(semente)

    def __len__(self):
        return math.ceil(len(self.casos) / self.lote)

    def __iter__(self):
        ordem = self.rng.permutation(len(self.casos)) if self.treino else np.arange(len(self.casos))
        for i in range(0, len(ordem), self.lote):
            idx = ordem[i:i + self.lote]
            imgs = [aumenta(self.casos[j]['img'], self.lado, self.rng) if self.treino else quadrado(self.casos[j]['img'], self.lado) for j in idx]
            yield para_tensor(imgs), torch.tensor([self.casos[j]['y'] for j in idx], dtype=torch.float32), idx


@torch.no_grad()
def prediz(modelo, casos, lado, lote, dev):
    """Probabilidade de fratura de cada caso, com a média da imagem e do seu espelho."""
    modelo.eval()
    out = np.zeros(len(casos), dtype=np.float32)
    for x, _, idx in Lotes(casos, lado, lote, treino=False):
        x = x.to(dev).contiguous(memory_format=torch.channels_last)
        with torch.autocast('cuda', enabled=dev.type == 'cuda'):
            p = (torch.sigmoid(modelo(x)) + torch.sigmoid(modelo(torch.flip(x, dims=[3])))) / 2
        out[idx] = p.float().squeeze(1).cpu().numpy()
    return out


def auc(y, p):
    y = np.asarray(y)
    return float(roc_auc_score(y, p)) if 0 < y.sum() < len(y) else None


def ic_auc(y, p, n=1000, semente=0):
    """Intervalo de confiança de 95% da AUC, por reamostragem."""
    y, p = np.asarray(y), np.asarray(p)
    if not 0 < y.sum() < len(y):
        return None
    rng, vals = np.random.default_rng(semente), []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        if 0 < y[i].sum() < len(i):
            vals.append(roc_auc_score(y[i], p[i]))
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))] if vals else None


def resumo(casos, p, corte):
    y = np.array([c['y'] for c in casos])
    pos, neg = y == 1, y == 0
    r = {'n': int(len(y)), 'com_fratura': int(pos.sum()), 'auc': auc(y, p), 'auc_ic95': ic_auc(y, p),
         'sensibilidade': float((p[pos] >= corte).mean()) if pos.any() else None,
         'especificidade': float((p[neg] < corte).mean()) if neg.any() else None, 'por_base': {}}
    for base in sorted({c['base'] for c in casos}):
        m = np.array([c['base'] == base for c in casos])
        r['por_base'][base] = {'n': int(m.sum()), 'com_fratura': int(y[m].sum()), 'auc': auc(y[m], p[m])}
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--modelo', default='convnext_tiny.in12k_ft_in1k')
    ap.add_argument('--lado', type=int, default=448)
    ap.add_argument('--lote', type=int, default=24)
    ap.add_argument('--epocas', type=int, default=25)
    ap.add_argument('--lr', type=float, default=1e-4)
    ap.add_argument('--amostra', type=int, default=0)
    ap.add_argument('--semente', type=int, default=0)
    ap.add_argument('--sem-pretreino', action='store_true')
    ap.add_argument('--fora', default='', help='base deixada de fora do treino e usada inteira como teste')
    a = ap.parse_args()

    random.seed(a.semente); np.random.seed(a.semente); torch.manual_seed(a.semente)
    os.makedirs(a.saida, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print('dispositivo:', torch.cuda.get_device_name(0) if dev.type == 'cuda' else 'CPU')

    t0 = time.time()
    casos = le_casos(a.dados, a.amostra, a.semente)
    if a.fora:
        # Teste rigoroso: a base inteira fica fora do treino. Imagens idênticas às de outra base saem dos dois lados.
        marca = a.fora + '|'
        te = [c for c in casos if c['base'] == a.fora and c['grupo'].startswith(marca)]
        resto = [c for c in casos if c['base'] != a.fora and not c['grupo'].startswith(marca)]
        tr = [c for c in resto if c['divisao'] != 'validacao']
        va = [c for c in resto if c['divisao'] == 'validacao']
        if not te:
            raise SystemExit('Não há imagens da base "%s".' % a.fora)
    else:
        tr = [c for c in casos if c['divisao'] == 'treino']
        va = [c for c in casos if c['divisao'] == 'validacao']
        te = [c for c in casos if c['divisao'] == 'teste']
    print('casos: treino %d | validação %d | teste %d | lidos em %.0f s' % (len(tr), len(va), len(te), time.time() - t0))

    modelo = timm.create_model(a.modelo, pretrained=not a.sem_pretreino, num_classes=1).to(dev).to(memory_format=torch.channels_last)
    n_pos = sum(c['y'] for c in tr)
    perda = nn.BCEWithLogitsLoss(pos_weight=torch.tensor([(len(tr) - n_pos) / max(1, n_pos)], device=dev))
    opt = torch.optim.AdamW(modelo.parameters(), lr=a.lr, weight_decay=0.05)
    lotes = Lotes(tr, a.lado, a.lote, treino=True, semente=a.semente)
    total = a.epocas * len(lotes)
    aquec = len(lotes)
    agenda = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / aquec if s < aquec else 0.5 * (1 + math.cos(math.pi * (s - aquec) / max(1, total - aquec))))
    escala = torch.amp.GradScaler('cuda', enabled=dev.type == 'cuda')

    melhor, historia = -1.0, []
    for ep in range(1, a.epocas + 1):
        modelo.train()
        soma, n, t1 = 0.0, 0, time.time()
        for x, y, _ in lotes:
            x = x.to(dev, non_blocking=True).contiguous(memory_format=torch.channels_last)
            y = y.to(dev).unsqueeze(1)
            with torch.autocast('cuda', enabled=dev.type == 'cuda'):
                loss = perda(modelo(x), y)
            opt.zero_grad(set_to_none=True)
            escala.scale(loss).backward()
            escala.step(opt); escala.update(); agenda.step()
            soma += loss.item() * len(y); n += len(y)
        pv = prediz(modelo, va, a.lado, a.lote, dev)
        av = auc([c['y'] for c in va], pv)
        historia.append({'epoca': ep, 'perda_treino': soma / max(1, n), 'auc_validacao': av})
        marca = ''
        if av is not None and av > melhor:
            melhor = av
            torch.save(modelo.state_dict(), os.path.join(a.saida, 'melhor.pt'))
            marca = '  <- melhor'
        print('época %2d | perda %.4f | AUC validação %s | %.0f s%s' % (ep, soma / max(1, n), '%.4f' % av if av is not None else '-', time.time() - t1, marca), flush=True)

    modelo.load_state_dict(torch.load(os.path.join(a.saida, 'melhor.pt'), map_location=dev, weights_only=True))
    pv = prediz(modelo, va, a.lado, a.lote, dev)
    yv = np.array([c['y'] for c in va])
    cortes = np.unique(np.round(pv, 3))
    corte = float(max(cortes, key=lambda t: (pv[yv == 1] >= t).mean() + (pv[yv == 0] < t).mean())) if len(cortes) else 0.5
    pt = prediz(modelo, te, a.lado, a.lote, dev)
    met = {'modelo': a.modelo, 'lado': a.lado, 'epocas': a.epocas, 'lote': a.lote, 'lr': a.lr, 'semente': a.semente, 'base_de_fora': a.fora or None,
           'casos': {'treino': len(tr), 'validacao': len(va), 'teste': len(te)}, 'corte_escolhido_na_validacao': corte,
           'validacao': resumo(va, pv, corte), 'teste': resumo(te, pt, corte), 'historia': historia,
           'aviso': 'Dados públicos e heterogêneos; a base de origem se confunde com o rótulo. Não é desempenho clínico.'}
    json.dump(met, open(os.path.join(a.saida, 'metricas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with open(os.path.join(a.saida, 'predicoes_teste.csv'), 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f); w.writerow(['arquivo', 'base', 'fratura', 'probabilidade'])
        for c, p in zip(te, pt):
            w.writerow([c['arquivo'], c['base'], c['y'], '%.4f' % p])

    try:
        if a.fora:
            raise RuntimeError('execução de teste rigoroso: sem exportação')
        modelo.eval().float().cpu().to(memory_format=torch.contiguous_format)
        torch.onnx.export(modelo, torch.zeros(1, 3, a.lado, a.lado), os.path.join(a.saida, 'modelo.onnx'), input_names=['imagem'],
                          output_names=['logit'], dynamic_axes={'imagem': {0: 'lote'}, 'logit': {0: 'lote'}}, opset_version=17,
                          dynamo=False)   # exportador clássico: gera um arquivo único, que o navegador consegue carregar
        print('ONNX gravado: %.1f MB' % (os.path.getsize(os.path.join(a.saida, 'modelo.onnx')) / 1e6))
    except Exception as e:
        print('ONNX não foi gravado:', repr(e)[:200])

    r = met['teste']
    ic = r.get('auc_ic95')
    print('TESTE%s: n %d (%d com fratura) | AUC %s%s | sensibilidade %.3f | especificidade %.3f | corte %.3f' % (
        ' (base de fora: %s)' % a.fora if a.fora else '', r['n'], r['com_fratura'], '%.4f' % r['auc'] if r['auc'] is not None else '-',
        ' (IC 95%% %.3f a %.3f)' % tuple(ic) if ic else '', r['sensibilidade'] or 0, r['especificidade'] or 0, corte))
    for b, v in r['por_base'].items():
        print('  %-22s n %4d | com fratura %4d | AUC %s' % (b, v['n'], v['com_fratura'], '%.4f' % v['auc'] if v['auc'] is not None else '-'))
    print('tempo total: %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
