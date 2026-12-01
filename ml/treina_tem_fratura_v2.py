"""Tela "Tem fratura?", versão 2: uma rede de classificação com duas saídas, treinada com o MURA.

Saídas:
  anormal  aprendida no MURA (Stanford), rótulo do estudo: normal ou anormal.
  fratura  aprendida nas bases com fratura marcada (FracAtlas, punho e cotovelo infantis) e nos normais.
Cada imagem ensina só a saída que tem rótulo para ela:
  MURA anormal  -> anormal = 1 (fratura desconhecida: pode ser placa, prótese, artrose)
  MURA normal   -> anormal = 0 e fratura = 0
  base com fratura marcada -> fratura = 0 ou 1, e anormal = 1 quando há fratura
Bone Frac e Yachay ficam de fora: são o próprio MURA alterado.

Metade das imagens de treino passa pela simulação de foto de celular (ml/treina_detector_v1.py).
A preparação das imagens roda em várias threads (o OpenCV e o numpy soltam o GIL), em paralelo com a placa.

Mede: saída "fratura" na FracAtlas (por região e como foto de celular) e na OrthoFrac-XR (base não vista);
saída "anormal" no MURA de validação oficial, por estudo. Corte de triagem escolhido na validação da FracAtlas.

Uso:
  python ml/treina_tem_fratura_v2.py --mura D:/UmeroProximalRX/trabalho/mura --det D:/UmeroProximalRX/trabalho/det_v1 --saida <execucoes>/tem_fratura_v2
"""
import argparse
import collections
import csv
import json
import math
import os
import queue
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np
import timm
import torch
import torch.nn.functional as F

from treina_detector import le_itens
from treina_detector_v1 import conjuntos_de_teste, foto
from treina_fratura import auc, ic_auc, quadrado

MEDIA, DESVIO = 0.485, 0.229
COTAS = {'MURA': 0.50, 'FracAtlas': 0.20, 'GRAZPEDWRI': 0.15, 'PediaSHF': 0.08, 'Anatomia': 0.07}
NAN = float('nan')


def le_mura(pasta, amostra=0):
    linhas = list(csv.DictReader(open(os.path.join(pasta, 'mura.csv'), encoding='utf-8')))
    if amostra:
        por = collections.defaultdict(list)
        for l in linhas:
            por[(l['divisao'], l['anormal'])].append(l)
        linhas = [l for v in por.values() for l in v[:amostra]]
    out = []
    for l in linhas:
        a = int(l['anormal'])
        out.append({'bytes': np.fromfile(os.path.join(pasta, l['arquivo']), dtype=np.uint8), 'base': 'MURA', 'divisao': 'treino' if l['divisao'] == 'train' else 'mura_valid',
                    'regiao': l['regiao'], 'estudo': l['estudo'], 'anormal': float(a), 'fratura': NAN if a else 0.0})
    return out


def de_det(itens):
    out = []
    for t in itens:
        if t['base'] in ('BoneFrac-Zenodo', 'Yachay'):
            continue
        f = float(t['fratura'])
        out.append({'bytes': t['bytes'], 'base': t['base'], 'divisao': t['divisao'], 'regiao': t.get('regiao', ''), 'anormal': 1.0 if f else NAN, 'fratura': f})
    return out


def prepara(item, lado, rng, treino, prob_foto):
    img = cv2.imdecode(item['bytes'], cv2.IMREAD_GRAYSCALE)
    if img is None:
        img = np.zeros((lado, lado), np.uint8)
    if not treino:
        return quadrado(img, lado)
    k = 576 / max(img.shape)
    if k < 1:
        img = cv2.resize(img, (max(1, round(img.shape[1] * k)), max(1, round(img.shape[0] * k))), interpolation=cv2.INTER_AREA)
    for _ in range(int(rng.integers(0, 4))):
        img = np.rot90(img)
    if rng.random() < 0.5:
        img = img[:, ::-1]
    img = np.ascontiguousarray(img)
    if rng.random() < prob_foto:
        img, _ = foto(img, [], rng, forca=rng.uniform(0.5, 1.3), lado=576)
    img = quadrado(img, lado)
    ang, esc = rng.uniform(-12, 12), rng.uniform(0.88, 1.12)
    M = cv2.getRotationMatrix2D((lado / 2, lado / 2), ang, esc)
    M[:, 2] += rng.uniform(-0.05, 0.05, size=2) * lado
    img = cv2.warpAffine(img, M, (lado, lado), flags=cv2.INTER_LINEAR, borderValue=0)
    x = img.astype(np.float32) / 255.0
    x = np.clip((x - 0.5) * rng.uniform(0.8, 1.25) + 0.5 + rng.uniform(-0.1, 0.1), 0, 1) ** rng.uniform(0.8, 1.25)
    img = (x * 255).astype(np.uint8)
    if rng.random() < 0.1:
        img = 255 - img
    return img


def tensor(imgs):
    x = torch.from_numpy(np.stack(imgs)).float().div_(255.0)
    return ((x - MEDIA) / DESVIO).unsqueeze(1).repeat(1, 3, 1, 1)


def lotes(itens, ordem, lado, lote, treino, prob_foto, semente, threads=16, fila=6):
    """Gera (x, y_anormal, y_fratura, índices), preparando os próximos lotes em paralelo."""
    q = queue.Queue(maxsize=fila)
    pool = ThreadPoolExecutor(threads)

    def produtor():
        for b, i in enumerate(range(0, len(ordem), lote)):
            idx = ordem[i:i + lote]
            seeds = np.random.SeedSequence([semente, b]).spawn(len(idx))
            imgs = list(pool.map(lambda a: prepara(itens[a[0]], lado, np.random.default_rng(a[1]), treino, prob_foto), zip(idx, seeds)))
            ya = torch.tensor([itens[j]['anormal'] for j in idx], dtype=torch.float32)
            yf = torch.tensor([itens[j]['fratura'] for j in idx], dtype=torch.float32)
            q.put((tensor(imgs), ya, yf, idx))
        q.put(None)
    threading.Thread(target=produtor, daemon=True).start()
    while True:
        v = q.get()
        if v is None:
            break
        yield v
    pool.shutdown(wait=False)


def perda(logit, y):
    m = ~torch.isnan(y)
    if not m.any():
        return logit.sum() * 0
    return F.binary_cross_entropy_with_logits(logit[m], y[m])


@torch.no_grad()
def prediz(modelo, itens, lado, lote, dev):
    modelo.eval()
    pa, pf = np.zeros(len(itens), np.float32), np.zeros(len(itens), np.float32)
    for x, _, _, idx in lotes(itens, np.arange(len(itens)), lado, lote, False, 0, 0):
        x = x.to(dev).contiguous(memory_format=torch.channels_last)
        with torch.autocast('cuda', enabled=dev.type == 'cuda'):
            p = (torch.sigmoid(modelo(x)) + torch.sigmoid(modelo(torch.flip(x, dims=[3])))) / 2
        p = p.float().cpu().numpy()
        pa[idx], pf[idx] = p[:, 0], p[:, 1]
    return pa, pf


def corte_triagem(y, s, sens=0.90):
    pos = np.sort(s[y == 1])
    return float(pos[int(math.floor((1 - sens) * len(pos)))]) if len(pos) else 0.5


def mede_fratura(itens, pf, corte):
    y = np.array([t['fratura'] for t in itens])
    r = {'n': int(len(y)), 'com_fratura': int(np.nansum(y)), 'auc': auc(y, pf), 'auc_ic95': ic_auc(y, pf)}
    r['sens_triagem'] = float((pf[y == 1] >= corte).mean()) if (y == 1).any() else None
    r['espec_triagem'] = float((pf[y == 0] < corte).mean()) if (y == 0).any() else None
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mura', required=True)
    ap.add_argument('--det', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--modelo', default='convnext_tiny.in12k_ft_in1k')
    ap.add_argument('--lado', type=int, default=448)
    ap.add_argument('--lote', type=int, default=32)
    ap.add_argument('--epocas', type=int, default=12)
    ap.add_argument('--por-epoca', type=int, default=24000)
    ap.add_argument('--lr', type=float, default=2e-4)
    ap.add_argument('--prob-foto', type=float, default=0.5)
    ap.add_argument('--sem-mura', action='store_true', help='treina sem o MURA, para medir o quanto ele ajuda')
    ap.add_argument('--amostra', type=int, default=0)
    ap.add_argument('--semente', type=int, default=0)
    a = ap.parse_args()
    torch.manual_seed(a.semente)
    os.makedirs(a.saida, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    t0 = time.time()
    det = de_det(le_itens(a.det, a.amostra, a.semente))
    mura = [] if a.sem_mura else le_mura(a.mura, a.amostra)
    todos = det + mura
    tr = [t for t in todos if t['divisao'] == 'treino']
    va_fa = [t for t in det if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas']
    mv = [t for t in mura if t['divisao'] == 'mura_valid']
    print('treino %d | validação FracAtlas %d | MURA valid %d | lidas em %.0f s' % (len(tr), len(va_fa), len(mv), time.time() - t0), flush=True)

    por = collections.defaultdict(list)
    for i, t in enumerate(tr):
        por[t['base']].append(i)
    cotas = {b: COTAS.get(b, 0.05) for b in por}
    soma = sum(cotas.values())
    n_ep = min(a.por_epoca, len(tr) * 2)

    modelo = timm.create_model(a.modelo, pretrained=True, num_classes=2).to(dev).to(memory_format=torch.channels_last)
    opt = torch.optim.AdamW(modelo.parameters(), lr=a.lr, weight_decay=0.05)
    passos = a.epocas * math.ceil(n_ep / a.lote)
    aquec = max(1, passos // 20)
    agenda = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / aquec if s < aquec else 0.5 * (1 + math.cos(math.pi * (s - aquec) / max(1, passos - aquec))))
    escala = torch.amp.GradScaler('cuda', enabled=dev.type == 'cuda')
    rng = np.random.default_rng(a.semente)
    melhor, historia = -1.0, []
    for ep in range(1, a.epocas + 1):
        modelo.train()
        ordem = np.concatenate([rng.choice(ix, int(round(n_ep * cotas[b] / soma)), replace=True) for b, ix in por.items()])
        rng.shuffle(ordem)
        soma_p, n, t1 = 0.0, 0, time.time()
        for x, ya, yf, idx in lotes(tr, ordem, a.lado, a.lote, True, a.prob_foto, a.semente * 1000 + ep):
            x, ya, yf = x.to(dev, non_blocking=True).contiguous(memory_format=torch.channels_last), ya.to(dev), yf.to(dev)
            with torch.autocast('cuda', enabled=dev.type == 'cuda'):
                lg = modelo(x).float()
            loss = perda(lg[:, 0], ya) + perda(lg[:, 1], yf)
            opt.zero_grad(set_to_none=True)
            escala.scale(loss).backward()
            escala.unscale_(opt); torch.nn.utils.clip_grad_norm_(modelo.parameters(), 2.0)
            escala.step(opt); escala.update(); agenda.step()
            soma_p += loss.item() * len(idx); n += len(idx)
        _, pf = prediz(modelo, va_fa, a.lado, 64, dev)
        yv = np.array([t['fratura'] for t in va_fa])
        c = corte_triagem(yv, pf)
        auc_v = auc(yv, pf) or 0
        esp = float((pf[yv == 0] < c).mean())
        nota = auc_v * 0.6 + esp * 0.4
        historia.append({'epoca': ep, 'perda': soma_p / max(1, n), 'auc_val_fracatlas': auc_v, 'espec_triagem': esp})
        marca = ''
        if nota > melhor:
            melhor = nota
            torch.save(modelo.state_dict(), os.path.join(a.saida, 'melhor.pt'))
            marca = '  <- melhor'
        print('época %2d | perda %.4f | validação FracAtlas: AUC %.4f, especificidade na triagem %.3f | %.1f min%s' % (ep, soma_p / max(1, n), auc_v, esp, (time.time() - t1) / 60, marca), flush=True)

    modelo.load_state_dict(torch.load(os.path.join(a.saida, 'melhor.pt'), map_location=dev, weights_only=True))
    _, pf = prediz(modelo, va_fa, a.lado, 64, dev)
    corte = corte_triagem(np.array([t['fratura'] for t in va_fa]), pf)
    res = {'corte_triagem': corte, 'fratura': {}, 'anormal_mura_por_estudo': {}}
    cj = conjuntos_de_teste(le_itens(a.det, a.amostra, a.semente))   # o mesmo teste do detector v1, inclusive a versão "foto de celular"
    for nome, itens in cj.items():
        if not itens or nome.startswith('teste_BoneFrac') or nome == 'externo_Yachay':
            continue
        conj = de_det(itens)
        if not conj:
            continue
        _, p = prediz(modelo, conj, a.lado, 64, dev)
        res['fratura'][nome] = mede_fratura(conj, p, corte)
    if mv:
        pa, _ = prediz(modelo, mv, a.lado, 64, dev)
        est = collections.defaultdict(list)
        for t, p in zip(mv, pa):
            est[(t['regiao'], t['estudo'], t['anormal'])].append(p)
        for rg in sorted({k[0] for k in est} | {'TODAS'}):
            ks = [k for k in est if rg == 'TODAS' or k[0] == rg]
            y, s = np.array([k[2] for k in ks]), np.array([np.mean(est[k]) for k in ks])
            res['anormal_mura_por_estudo'][rg] = {'estudos': len(ks), 'auc': auc(y, s), 'auc_ic95': ic_auc(y, s)}
    json.dump({'modelo': a.modelo, 'lado': a.lado, 'epocas': a.epocas, 'por_epoca': n_ep, 'cotas': cotas, 'sem_mura': a.sem_mura, 'historia': historia, 'resultados': res},
              open(os.path.join(a.saida, 'metricas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    def f(v):
        return '  -  ' if v is None else '%.3f' % v
    print('\ncorte de triagem (90%% das fraturas na validação da FracAtlas): %.3f' % corte)
    for nome, r in res['fratura'].items():
        ic = r['auc_ic95']
        print('  fratura | %-30s n %4d | fx %4d | AUC %s%s | sens %s espec %s' % (nome, r['n'], r['com_fratura'], f(r['auc']), ' (%.2f-%.2f)' % tuple(ic) if ic else '', f(r['sens_triagem']), f(r['espec_triagem'])))
    for rg, r in res['anormal_mura_por_estudo'].items():
        ic = r['auc_ic95']
        print('  anormal no MURA de validação | %-9s estudos %4d | AUC %s%s' % (rg, r['estudos'], f(r['auc']), ' (%.2f-%.2f)' % tuple(ic) if ic else ''))
    print('tempo total: %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
