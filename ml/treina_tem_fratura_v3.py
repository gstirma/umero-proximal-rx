"""Tela "Tem fratura?", versão 3: a v2 refinada para a foto de celular da radiografia aberta na tela,
e com uma saída nova que diz onde está a radiografia na foto.

Por quê: numa foto real (tornozelo, 03/12/2026) a v2 não deu alerta na foto inteira (nota 0,0005) e deu
alerta no recorte da perna (0,56) e do tornozelo (0,99). A radiografia ocupava pouco da foto: moldura,
abas do navegador, barra de tarefas e fundo preto. A simulação de foto da v2 deixava a radiografia
quase do tamanho da foto.

Saídas (6): anormal, fratura e a caixa da anatomia no quadrado de entrada (x1, y1, x2, y2, de 0 a 1).
Duas etapas (o app faz igual): roda na foto inteira; se a caixa, com margem, cobre menos que `limiar_area`
da foto, roda de novo no recorte, e a nota é a maior das duas (ou só a do recorte: a regra sai da validação).

A caixa aprende o retângulo da radiografia (--caixa radiografia, a versão do app). Numa foto real ela cobriu
92% da foto e não recortou; uma segunda rodada com a caixa da anatomia (--caixa anatomia --inicio <v3>, 5 épocas)
também não acertou essa foto e ficou pior no hospital externo (AUC 0,837 contra 0,863): ficou fora do app.

Treino: parte dos pesos da v2 (ou de --inicio). 40% das imagens viram foto de tela (ml/tela.py e depois foto()), 20% só
foto(), 40% ficam limpas. Mede v2 e v3 nos mesmos testes, inclusive versões "foto de tela" do teste da
FracAtlas e da OrthoFrac-XR; o corte de triagem sai da validação da FracAtlas, limpa e como foto de tela.

Uso:
  python ml/treina_tem_fratura_v3.py --mura D:/UmeroProximalRX/trabalho/mura --det D:/UmeroProximalRX/trabalho/det_v1 --v2 <execucoes>/tem_fratura_v2/melhor.pt --saida <execucoes>/tem_fratura_v3
"""
import argparse
import csv
import collections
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

from tela import tela
from treina_detector import gira90, le_itens
from treina_detector_v1 import conjuntos_de_teste, foto
from treina_fratura import auc, ic_auc, quadrado
from treina_tem_fratura_v2 import COTAS, de_det, le_mura, perda, tensor

DUAS = {'limiar_area': 0.75, 'margem': 0.06}


def caixa_conteudo(img):
    """Onde está a anatomia (osso e partes moles) na radiografia: o que fica acima do fundo, sem os pontos soltos.
    É a caixa que a v3 aprende. A primeira tentativa ensinou o retângulo inteiro da radiografia, e numa foto real
    a caixa cobriu quase a foto toda: o fundo preto da radiografia se confunde com o preto do visor."""
    # Limiar baixo de propósito: tudo o que é mais claro que o ar entra. Caixa grande demais só tira zoom;
    # caixa pequena demais corta a fratura (uma tentativa com Otsu e textura deixou dedos e pé de fora).
    h, w = img.shape
    tudo = [0.0, 0.0, float(w), float(h)]
    k = 160 / max(h, w)
    s = cv2.resize(img, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA)
    p = cv2.GaussianBlur(s, (0, 0), 2.0)
    lo, hi = np.percentile(p, 3), np.percentile(p, 99)
    if hi - lo < 12:
        return tudo
    m = cv2.morphologyEx((p > lo + 0.10 * (hi - lo)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    ys, xs = np.nonzero(m)
    if len(xs) < 30:
        return tudo
    x1, x2 = np.percentile(xs, [0.3, 99.7])
    y1, y2 = np.percentile(ys, [0.3, 99.7])
    if (x2 - x1) * (y2 - y1) < 0.04 * s.shape[0] * s.shape[1]:   # pequeno demais para ser a anatomia: melhor não recortar
        return tudo
    return [float(x1 / k), float(y1 / k), float(min(w, (x2 + 1) / k)), float(min(h, (y2 + 1) / k))]


# ---------- preparação: imagem quadrada e caixa da anatomia (0 a 1) ----------
def caixa_quadrado(caixa, w, h, lado):
    k = lado / max(w, h)
    ox, oy = (lado - max(1, round(w * k))) // 2, (lado - max(1, round(h * k))) // 2
    return [caixa[0] * k + ox, caixa[1] * k + oy, caixa[2] * k + ox, caixa[3] * k + oy]


def prepara(item, lado, rng, treino, p_tela, p_foto, alvo='radiografia'):
    img = cv2.imdecode(item['bytes'], cv2.IMREAD_GRAYSCALE)
    if img is None:
        img = np.zeros((lado, lado), np.uint8)
    if not treino:
        h, w = img.shape
        return quadrado(img, lado), np.float32(caixa_quadrado(caixa_conteudo(img) if alvo == 'anatomia' else [0, 0, w, h], w, h, lado)) / lado
    k = 576 / max(img.shape)
    if k < 1:
        img = cv2.resize(img, (max(1, round(img.shape[1] * k)), max(1, round(img.shape[0] * k))), interpolation=cv2.INTER_AREA)
    for _ in range(int(rng.integers(0, 4))):
        img = np.rot90(img)
    if rng.random() < 0.5:
        img = img[:, ::-1]
    img = np.ascontiguousarray(img)
    h, w = img.shape
    caixa = caixa_conteudo(img) if alvo == 'anatomia' else [0.0, 0.0, float(w), float(h)]
    u = rng.random()
    if u < p_tela:
        img, caixa = tela(img, rng, caixa=caixa)
        if rng.random() < 0.9:
            img, cx = foto(img, [caixa], rng, forca=rng.uniform(0.5, 1.3), lado=576)
            caixa = cx[0] if cx else [0.0, 0.0, float(img.shape[1]), float(img.shape[0])]
        if rng.random() < 0.1:   # celular deitado
            img, cx = gira90(img, [caixa])
            caixa = cx[0]
    elif u < p_tela + p_foto:
        img, cx = foto(img, [caixa], rng, forca=rng.uniform(0.5, 1.3), lado=576)
        caixa = cx[0] if cx else [0.0, 0.0, float(img.shape[1]), float(img.shape[0])]
    h, w = img.shape
    caixa = caixa_quadrado(caixa, w, h, lado)
    img = quadrado(img, lado)
    ang, esc = rng.uniform(-12, 12), rng.uniform(0.88, 1.12)
    M = cv2.getRotationMatrix2D((lado / 2, lado / 2), ang, esc)
    M[:, 2] += rng.uniform(-0.05, 0.05, size=2) * lado
    img = cv2.warpAffine(img, M, (lado, lado), flags=cv2.INTER_LINEAR, borderValue=0)
    p = np.float32([[caixa[0], caixa[1], 1], [caixa[2], caixa[1], 1], [caixa[2], caixa[3], 1], [caixa[0], caixa[3], 1]]) @ M.T
    caixa = np.clip([p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()], 0, lado).astype(np.float32) / lado
    x = img.astype(np.float32) / 255.0
    x = np.clip((x - 0.5) * rng.uniform(0.8, 1.25) + 0.5 + rng.uniform(-0.1, 0.1), 0, 1) ** rng.uniform(0.8, 1.25)
    img = (x * 255).astype(np.uint8)
    if rng.random() < 0.1:
        img = 255 - img
    return img, caixa


def lotes(itens, ordem, lado, lote, p_tela, p_foto, semente, alvo='radiografia', threads=20, fila=6):
    q = queue.Queue(maxsize=fila)
    pool = ThreadPoolExecutor(threads)

    def produtor():
        for b, i in enumerate(range(0, len(ordem), lote)):
            idx = ordem[i:i + lote]
            seeds = np.random.SeedSequence([semente, b]).spawn(len(idx))
            r = list(pool.map(lambda a: prepara(itens[a[0]], lado, np.random.default_rng(a[1]), True, p_tela, p_foto, alvo), zip(idx, seeds)))
            ya = torch.tensor([itens[j]['anormal'] for j in idx], dtype=torch.float32)
            yf = torch.tensor([itens[j]['fratura'] for j in idx], dtype=torch.float32)
            yc = torch.from_numpy(np.stack([c for _, c in r]))
            q.put((tensor([im for im, _ in r]), ya, yf, yc, idx))
        q.put(None)
    threading.Thread(target=produtor, daemon=True).start()
    while True:
        v = q.get()
        if v is None:
            break
        yield v
    pool.shutdown(wait=False)


# ---------- leitura em duas etapas (a mesma regra do app) ----------
def caixa_na_imagem(b, w, h, lado, margem):
    """Caixa no quadrado de entrada (0 a 1) -> retângulo na imagem, com margem."""
    k = lado / max(w, h)
    ox, oy = (lado - max(1, round(w * k))) // 2, (lado - max(1, round(h * k))) // 2
    x1, x2 = sorted(((b[0] * lado - ox) / k, (b[2] * lado - ox) / k))
    y1, y2 = sorted(((b[1] * lado - oy) / k, (b[3] * lado - oy) / k))
    m = margem * max(x2 - x1, y2 - y1)
    return max(0.0, x1 - m), max(0.0, y1 - m), min(float(w), x2 + m), min(float(h), y2 + m)


def notas_torch(modelo, dev):
    @torch.no_grad()
    def f(quads):
        modelo.eval()
        x = tensor(quads).to(dev).contiguous(memory_format=torch.channels_last)
        with torch.autocast('cuda', enabled=dev.type == 'cuda'):
            a, b = modelo(x).float(), modelo(torch.flip(x, dims=[3])).float()
        p = (torch.sigmoid(a[:, :2]) + torch.sigmoid(b[:, :2])) / 2
        cx = torch.sigmoid(a[:, 2:6]).cpu().numpy() if a.shape[1] >= 6 else None
        p = p.cpu().numpy()
        return p[:, 0], p[:, 1], cx
    return f


def le_imagens(itens):
    for t in itens:
        img = cv2.imdecode(t['bytes'], cv2.IMREAD_GRAYSCALE)
        yield img if img is not None else np.zeros((64, 64), np.uint8)


def leitura(notas, itens, lado, lote=48, duas=DUAS):
    """Devolve dict de arrays: anormal, inteira, recorte, maior, area (fração da foto que o recorte cobre)."""
    out = collections.defaultdict(list)
    imgs = []

    def processa(imgs):
        pa, p1, cx = notas([quadrado(i, lado) for i in imgs])
        p2, area = p1.copy(), np.ones(len(imgs), np.float32)
        if cx is not None and duas:
            cortes, quem = [], []
            for j, (im, b) in enumerate(zip(imgs, cx)):
                h, w = im.shape
                x1, y1, x2, y2 = caixa_na_imagem(b, w, h, lado, duas['margem'])
                area[j] = max(0.0, (x2 - x1) * (y2 - y1)) / (w * h)
                if area[j] < duas['limiar_area'] and x2 - x1 >= 16 and y2 - y1 >= 16:
                    cortes.append(im[int(y1):int(math.ceil(y2)), int(x1):int(math.ceil(x2))]); quem.append(j)
            if cortes:
                _, pc, _ = notas([quadrado(c, lado) for c in cortes])
                p2[quem] = pc
        out['anormal'].append(pa); out['inteira'].append(p1); out['recorte'].append(p2); out['maior'].append(np.maximum(p1, p2)); out['area'].append(area)

    for im in le_imagens(itens):
        imgs.append(im)
        if len(imgs) == lote:
            processa(imgs); imgs = []
    if imgs:
        processa(imgs)
    return {k: np.concatenate(v) for k, v in out.items()}


def versao_tela(itens, semente):
    """A mesma base, como foto de celular da tela (fixa pela semente, igual para v2 e v3)."""
    rng = np.random.default_rng(semente)
    out = []
    for t, img in zip(itens, le_imagens(itens)):
        comp, cx = tela(img, rng)
        f, _ = foto(comp, [cx], rng)
        u = dict(t); u['bytes'] = cv2.imencode('.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 92])[1]
        out.append(u)
    return out


def corte_triagem(y, s, sens=0.90):
    pos = np.sort(s[y == 1])
    return float(pos[int(math.floor((1 - sens) * len(pos)))]) if len(pos) else 0.5


def mede(y, p, corte):
    r = {'n': int(len(y)), 'com_fratura': int(np.nansum(y)), 'auc': auc(y, p), 'auc_ic95': ic_auc(y, p)}
    r['sens_triagem'] = float((p[y == 1] >= corte).mean()) if (y == 1).any() else None
    r['espec_triagem'] = float((p[y == 0] < corte).mean()) if (y == 0).any() else None
    return r


COTAS_MI = {'MURA': 0.38, 'FracAtlas': 0.22, 'BoneFract': 0.18, 'GRAZPEDWRI': 0.10, 'PediaSHF': 0.04, 'Anatomia': 0.03, 'TibiaSL': 0.05}


def le_extra(arq, amostra=0):
    """Bases extras em CSV (ml/prepara_membro_inferior.py): arquivo, base, divisao, fratura, anormal (vazio = sem rótulo)."""
    pasta, out = os.path.dirname(os.path.abspath(arq)), []
    conta = collections.Counter()
    for l in csv.DictReader(open(arq, encoding='utf-8')):
        conta[(l['base'], l['divisao'], l['fratura'], l['anormal'])] += 1
        if amostra and conta[(l['base'], l['divisao'], l['fratura'], l['anormal'])] > amostra:
            continue
        out.append({'bytes': np.fromfile(os.path.join(pasta, l['arquivo']), np.uint8), 'base': l['base'], 'divisao': l['divisao'], 'regiao': '',
                    'fratura': float(l['fratura']) if l['fratura'] != '' else float('nan'), 'anormal': float(l['anormal']) if l['anormal'] != '' else float('nan')})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mura', required=True)
    ap.add_argument('--det', required=True)
    ap.add_argument('--v2', required=True, help='melhor.pt da v2: ponto de partida e comparação')
    ap.add_argument('--saida', required=True)
    ap.add_argument('--inicio', help='pesos de partida, se não for a v2 (por exemplo, uma v3 anterior)')
    ap.add_argument('--modelo', default='convnext_tiny.in12k_ft_in1k')
    ap.add_argument('--lado', type=int, default=448)
    ap.add_argument('--lote', type=int, default=32)
    ap.add_argument('--epocas', type=int, default=8)
    ap.add_argument('--por-epoca', type=int, default=24000)
    ap.add_argument('--lr', type=float, default=1e-4)
    ap.add_argument('--p-tela', type=float, default=0.4)
    ap.add_argument('--p-foto', type=float, default=0.2)
    ap.add_argument('--peso-caixa', type=float, default=2.0)
    ap.add_argument('--caixa', choices=('radiografia', 'anatomia'), default='radiografia', help='o que a caixa aprende (a versão do app usa radiografia)')
    ap.add_argument('--amostra', type=int, default=0)
    ap.add_argument('--semente', type=int, default=0)
    ap.add_argument('--comparar', help='pesos do modelo de antes para a comparação final (padrão: --v2)')
    ap.add_argument('--extra', help='CSV de bases extras (membro inferior); usa as cotas COTAS_MI')
    a = ap.parse_args()
    torch.manual_seed(a.semente)
    os.makedirs(a.saida, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    t0 = time.time()
    itens_det = le_itens(a.det, a.amostra, a.semente)
    det = de_det(itens_det)
    mura = le_mura(a.mura, a.amostra)
    extra = le_extra(a.extra, a.amostra) if a.extra else []
    tr = [t for t in det + mura + extra if t['divisao'] == 'treino']
    va = [t for t in det if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas']
    va_tela = versao_tela(va, 4242)
    yv = np.array([t['fratura'] for t in va] + [t['fratura'] for t in va_tela])
    mv = [t for t in mura if t['divisao'] == 'mura_valid']
    print('treino %d | validação FracAtlas %d (+ %d como foto de tela) | MURA valid %d | %.0f s' % (len(tr), len(va), len(va_tela), len(mv), time.time() - t0), flush=True)

    por = collections.defaultdict(list)
    for i, t in enumerate(tr):
        por[t['base']].append(i)
    cotas = {b: (COTAS_MI if extra else COTAS).get(b, 0.05) for b in por}
    soma = sum(cotas.values())
    n_ep = min(a.por_epoca, len(tr) * 2)

    # parte da v2 (mesmo corpo, as duas primeiras saídas iguais, as quatro da caixa novas) ou de uma v3 (--inicio)
    modelo = timm.create_model(a.modelo, pretrained=False, num_classes=6)
    sd = torch.load(a.inicio or a.v2, map_location='cpu', weights_only=True)
    if sd['head.fc.weight'].shape[0] == 6:
        modelo.load_state_dict(sd)
    else:
        w2, b2 = sd.pop('head.fc.weight'), sd.pop('head.fc.bias')
        falta = modelo.load_state_dict(sd, strict=False)
        assert set(falta.missing_keys) == {'head.fc.weight', 'head.fc.bias'} and not falta.unexpected_keys, falta
        with torch.no_grad():
            modelo.head.fc.weight[:2] = w2
            modelo.head.fc.bias[:2] = b2
    modelo = modelo.to(dev).to(memory_format=torch.channels_last)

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
        soma_p, soma_c, n, t1 = 0.0, 0.0, 0, time.time()
        for x, ya, yf, yc, idx in lotes(tr, ordem, a.lado, a.lote, a.p_tela, a.p_foto, a.semente * 1000 + ep, a.caixa):
            x, ya, yf, yc = x.to(dev, non_blocking=True).contiguous(memory_format=torch.channels_last), ya.to(dev), yf.to(dev), yc.to(dev)
            with torch.autocast('cuda', enabled=dev.type == 'cuda'):
                lg = modelo(x).float()
            lc = F.smooth_l1_loss(torch.sigmoid(lg[:, 2:6]), yc, beta=0.05)
            loss = perda(lg[:, 0], ya) + perda(lg[:, 1], yf) + a.peso_caixa * lc
            opt.zero_grad(set_to_none=True)
            escala.scale(loss).backward()
            escala.unscale_(opt); torch.nn.utils.clip_grad_norm_(modelo.parameters(), 2.0)
            escala.step(opt); escala.update(); agenda.step()
            soma_p += loss.item() * len(idx); soma_c += lc.item() * len(idx); n += len(idx)
        notas = notas_torch(modelo, dev)
        rl, rt = leitura(notas, va, a.lado), leitura(notas, va_tela, a.lado)
        h = {'epoca': ep, 'perda': soma_p / n, 'perda_caixa': soma_c / n}
        for regra in ('maior', 'recorte'):
            s = np.concatenate([rl[regra], rt[regra]])
            c = corte_triagem(yv, s)
            h[regra] = {'auc_limpa': auc(yv[:len(va)], rl[regra]), 'auc_tela': auc(yv[len(va):], rt[regra]), 'espec_triagem': float((s[yv == 0] < c).mean())}
        h['tela_recortadas'] = float((rt['area'] < DUAS['limiar_area']).mean())
        r = h['maior']
        nota = 0.3 * r['auc_limpa'] + 0.3 * r['auc_tela'] + 0.4 * r['espec_triagem']
        historia.append(h)
        marca = ''
        if nota > melhor:
            melhor = nota
            torch.save(modelo.state_dict(), os.path.join(a.saida, 'melhor.pt'))
            marca = '  <- melhor'
        print('época %d | perda %.4f (caixa %.4f) | validação, regra "maior": AUC limpa %.4f, como foto de tela %.4f, espec. na triagem %.3f | recortou %.0f%% das fotos de tela | %.1f min%s'
              % (ep, h['perda'], h['perda_caixa'], r['auc_limpa'], r['auc_tela'], r['espec_triagem'], 100 * h['tela_recortadas'], (time.time() - t1) / 60, marca), flush=True)

    # ---------- comparação final: v2 (foto inteira) e v3 (inteira, duas etapas "maior" e "recorte") ----------
    modelo.load_state_dict(torch.load(os.path.join(a.saida, 'melhor.pt'), map_location=dev, weights_only=True))
    sd_ant = torch.load(a.comparar or a.v2, map_location='cpu', weights_only=True)   # o modelo de antes (v2, ou a v3 do app com --comparar)
    v2 = timm.create_model(a.modelo, pretrained=False, num_classes=sd_ant['head.fc.weight'].shape[0])
    v2.load_state_dict(sd_ant)
    v2 = v2.to(dev).to(memory_format=torch.channels_last)
    leitores = {'v2': notas_torch(v2, dev), 'v3': notas_torch(modelo, dev)}
    caminhos = {'v2': ('v2', 'inteira'), 'antes_maior': ('v2', 'maior'), 'v3_inteira': ('v3', 'inteira'), 'v3_maior': ('v3', 'maior'), 'v3_recorte': ('v3', 'recorte')}

    val = {m: (leitura(leitores[m], va, a.lado), leitura(leitores[m], va_tela, a.lado)) for m in leitores}
    cortes = {}
    for c, (m, regra) in caminhos.items():
        cortes[c] = corte_triagem(yv, np.concatenate([val[m][0][regra], val[m][1][regra]]))
    regra_app = max(('maior', 'recorte'), key=lambda r: (lambda s: 0.6 * auc(yv, s) + 0.4 * float((s[yv == 0] < corte_triagem(yv, s)).mean()))(np.concatenate([val['v3'][0][r], val['v3'][1][r]])))
    print('\nregra das duas etapas escolhida na validação: "%s"' % regra_app, flush=True)

    cj = conjuntos_de_teste(itens_det)
    testes = {}
    for nome in ('teste_FracAtlas', 'teste_FracAtlas_mao', 'teste_FracAtlas_perna', 'teste_FracAtlas_quadril', 'teste_FracAtlas_ombro', 'teste_FracAtlas_foto_celular', 'externo_OrthoFrac-XR'):
        if cj.get(nome):
            testes[nome] = de_det(cj[nome])
    testes['teste_FracAtlas_foto_de_tela'] = versao_tela(testes['teste_FracAtlas'], 777)
    if extra:   # membro inferior: tíbia com fratura marcada; BoneFract alterado contra sem fratura (aproximação: "alterado" não é só fratura)
        testes['teste_TibiaSL'] = [t for t in extra if t['base'] == 'TibiaSL' and t['divisao'] == 'teste']
        testes['teste_BoneFract_alterado_vs_sem_fratura'] = [dict(t, fratura=1.0 if t['anormal'] == 1 else 0.0) for t in extra if t['base'] == 'BoneFract' and t['divisao'] == 'teste']
    if testes.get('externo_OrthoFrac-XR'):
        testes['externo_OrthoFrac-XR_foto_de_tela'] = versao_tela(testes['externo_OrthoFrac-XR'], 778)
    res = {'cortes': cortes, 'regra_app': regra_app, 'duas_etapas': DUAS, 'fratura': {}, 'anormal_mura_por_estudo': {}}
    for nome, conj in testes.items():
        y = np.array([t['fratura'] for t in conj])
        lido = {m: leitura(leitores[m], conj, a.lado) for m in leitores}
        res['fratura'][nome] = {c: mede(y, lido[m][regra], cortes[c]) for c, (m, regra) in caminhos.items()}
        res['fratura'][nome]['v3_recortou'] = float((lido['v3']['area'] < DUAS['limiar_area']).mean())
    if mv:
        for m in leitores:
            pa = leitura(leitores[m], mv, a.lado, duas=None)['anormal']
            est = collections.defaultdict(list)
            for t, p in zip(mv, pa):
                est[(t['regiao'], t['estudo'], t['anormal'])].append(p)
            ks = list(est)
            yy, ss = np.array([k[2] for k in ks]), np.array([np.mean(est[k]) for k in ks])
            res['anormal_mura_por_estudo'][m] = {'estudos': len(ks), 'auc': auc(yy, ss)}
    json.dump({'modelo': a.modelo, 'lado': a.lado, 'epocas': a.epocas, 'por_epoca': n_ep, 'p_tela': a.p_tela, 'p_foto': a.p_foto, 'historia': historia, 'resultados': res},
              open(os.path.join(a.saida, 'metricas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    def f(v):
        return '  -  ' if v is None else '%.3f' % v
    print('cortes de triagem (90%% das fraturas na validação, limpa + foto de tela): ' + ', '.join('%s %.4f' % kv for kv in cortes.items()))
    for nome, r in res['fratura'].items():
        print('\n%s (n %d, %d com fratura; a v3 recortou %.0f%%)' % (nome, r['v2']['n'], r['v2']['com_fratura'], 100 * r['v3_recortou']))
        for c in caminhos:
            x = r[c]
            print('   %-11s AUC %s | sens %s espec %s' % (c, f(x['auc']), f(x['sens_triagem']), f(x['espec_triagem'])))
    for m, r in res['anormal_mura_por_estudo'].items():
        print('anormal no MURA de validação, %s: AUC %s (%d estudos)' % (m, f(r['auc']), r['estudos']))
    print('tempo total: %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
