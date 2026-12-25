"""Entrada do leitor do úmero proximal: recorte, aumento de dados (foto de tela, giro, corte) e alvos dos mapas.

Sem PyTorch de propósito: os processos que preparam os lotes importam só este módulo (cada cópia do PyTorch ocupa perto de 1 GB).
A função foto() é a de treina_detector_v1.py, com a conta de caixas que preserva a ordem delas.
"""
import collections
import multiprocessing
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tela import tela  # noqa: E402

REG = ['cc', 'tm', 'tme', 'ca']
MAPAS = ['umero'] + REG
LADO = 448
GRADE = 56
MEDIA, DESVIO = 0.485, 0.229
MARGEM = 0.18            # folga do recorte do úmero proximal, fração do maior lado da caixa


def _corta(cx, w, h):    # no lugar da versão que joga fora caixas pequenas: aqui a ordem das caixas importa
    return [[min(max(b[0], 0), w), min(max(b[1], 0), h), min(max(b[2], 0), w), min(max(b[3], 0), h)] for b in cx]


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
    return img, _corta(cx, img.shape[1], img.shape[0])


def quadrado(img, lado=LADO, caixas=()):
    h, w = img.shape
    k = lado / max(h, w)
    nw, nh = max(1, round(w * k)), max(1, round(h * k))
    r = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    f = np.zeros((lado, lado), np.uint8)
    oy, ox = (lado - nh) // 2, (lado - nw) // 2
    f[oy:oy + nh, ox:ox + nw] = r
    return f, [None if b is None else [b[0] * k + ox, b[1] * k + oy, b[2] * k + ox, b[3] * k + oy] for b in caixas]


def recorte(img, b, margem=MARGEM):
    """O retângulo do úmero proximal com folga; devolve o pedaço e o canto."""
    h, w = img.shape
    m = margem * max(b[2] - b[0], b[3] - b[1])
    x1, y1, x2, y2 = int(max(0, b[0] - m)), int(max(0, b[1] - m)), int(min(w, b[2] + m)), int(min(h, b[3] + m))
    if x2 - x1 < 16 or y2 - y1 < 16:
        return img, (0, 0)
    return img[y1:y2, x1:x2], (x1, y1)


def pagina_clara(img, rng, lado=800):
    """A radiografia numa página clara do navegador (busca de imagens, artigo): fundo branco, barras e botões em volta."""
    H, W = (lado, int(lado * rng.uniform(0.55, 0.8))) if rng.random() < 0.6 else (int(lado * rng.uniform(0.6, 0.8)), lado)
    fundo = rng.uniform(185, 255)
    out = np.full((H, W), int(fundo), np.uint8)
    for _ in range(int(rng.integers(2, 7))):         # barras, blocos e linhas de texto
        y, h = int(rng.uniform(0, H)), int(rng.uniform(4, H * 0.09))
        cv2.rectangle(out, (int(rng.uniform(-20, W * 0.6)), y), (int(rng.uniform(W * 0.3, W)), y + h), int(np.clip(fundo - rng.uniform(5, 90), 0, 255)), -1)
    for _ in range(int(rng.integers(3, 12))):
        cv2.putText(out, 'RX %d ombro' % rng.integers(0, 9999), (int(rng.uniform(0, W * 0.8)), int(rng.uniform(10, H))), cv2.FONT_HERSHEY_SIMPLEX, float(rng.uniform(0.3, 0.7)), int(rng.uniform(20, 110)), 1, cv2.LINE_AA)
    h, w = img.shape
    k = min(W / w, H / h) * rng.uniform(0.45, 1.0)
    rw, rh = max(8, int(w * k)), max(8, int(h * k))
    x, y = int(rng.uniform(0, W - rw)), int(rng.uniform(0, H - rh))
    out[y:y + rh, x:x + rw] = cv2.resize(img, (rw, rh), interpolation=cv2.INTER_AREA)
    return out, [float(x), float(y), float(x + rw), float(y + rh)]


def _leva(cx, M):
    o = []
    for b in cx:
        if b is None:
            o.append(None)
            continue
        c = np.float32([[b[0], b[1], 1], [b[2], b[1], 1], [b[2], b[3], 1], [b[0], b[3], 1]]) @ M.T
        x1, y1, x2, y2 = c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max()
        # a caixa de uma caixa girada cresce: devolve ao tamanho médio entre a girada e a de origem
        s = np.sqrt(abs(np.linalg.det(M[:, :2])))
        w0, h0 = (b[2] - b[0]) * s, (b[3] - b[1]) * s
        mx, my, lw, lh = (x1 + x2) / 2, (y1 + y2) / 2, ((x2 - x1) + min(w0, x2 - x1)) / 2, ((y2 - y1) + min(h0, y2 - y1)) / 2
        o.append([mx - lw / 2, my - lh / 2, mx + lw / 2, my + lh / 2])
    return o


def _fotografa(img, cx, rng, forca, lado):
    idx = [i for i, b in enumerate(cx) if b is not None]
    img, n = foto(img, [cx[i] for i in idx], rng, forca, lado)
    o = [None] * len(cx)
    for i, b in zip(idx, n):
        o[i] = b
    return img, o


def prepara(t, rng, treino, modo=None, lado=LADO):
    """Um exemplo: a imagem quadrada, as caixas nela (umero, cc, tm, tme, ca, qualquer) e o modo (0 inteira, 1 recorte)."""
    img, cx = t['img'], [t['cx'].get(k) for k in MAPAS + ['qualquer']]
    um = cx[0]
    if modo is None:
        modo = 1 if um is not None and rng.random() < 0.7 else 0
    if not treino:
        if modo == 1 and um is not None:
            img, (x, y) = recorte(img, um)
            cx = [None if b is None else [b[0] - x, b[1] - y, b[2] - x, b[3] - y] for b in cx]
        q, cx = quadrado(img, lado, cx)
        return q, cx, modo
    if modo == 0:
        if rng.random() < 0.5:                       # a radiografia aberta na tela do computador
            h, w = img.shape
            img, r = (pagina_clara if rng.random() < 0.35 else tela)(img, rng)
            kx, ky = (r[2] - r[0]) / w, (r[3] - r[1]) / h
            cx = [None if b is None else [r[0] + b[0] * kx, r[1] + b[1] * ky, r[0] + b[2] * kx, r[1] + b[3] * ky] for b in cx]
            img, cx = _fotografa(img, cx, rng, 1.0, 768)
        elif rng.random() < 0.3:
            img, cx = _fotografa(img, cx, rng, 1.0, 768)
    else:
        b = um
        L = max(b[2] - b[0], b[3] - b[1])
        d = rng.uniform(-0.10, 0.10, 4) * L          # o recorte do app não é perfeito
        m = rng.uniform(0.05, 0.45)
        img, (x, y) = recorte(img, [b[0] + d[0], b[1] + d[1], b[2] + d[2], b[3] + d[3]], m)
        cx = [None if c is None else [c[0] - x, c[1] - y, c[2] - x, c[3] - y] for c in cx]
        if rng.random() < 0.4:
            img, cx = _fotografa(img, cx, rng, 0.8, max(448, min(700, max(img.shape))))
    q, cx = quadrado(img, lado, cx)
    # giro, escala, deslocamento e espelho
    ang = float(rng.normal(0, 10)) if rng.random() < 0.7 else 0.0
    if t.get('gira') and rng.random() < 0.5:
        ang += float(rng.choice([90, 180, 270]))
    s = float(rng.uniform(0.85, 1.15))
    M = cv2.getRotationMatrix2D((lado / 2, lado / 2), ang, s)
    M[:, 2] += rng.uniform(-0.05, 0.05, 2) * lado
    if rng.random() < 0.5:
        M = np.vstack([M, [0, 0, 1]])
        M = (np.array([[-1, 0, lado - 1], [0, 1, 0], [0, 0, 1]], float) @ M)[:2]
    q = cv2.warpAffine(q, M, (lado, lado), flags=cv2.INTER_LINEAR, borderValue=0)
    cx = _leva(cx, M)
    x = q.astype(np.float32) / 255
    if rng.random() < 0.8:
        x = np.clip(x, 0, 1) ** float(np.exp(rng.normal(0, 0.28)))
        x = (x - 0.5) * float(rng.uniform(0.7, 1.35)) + 0.5 + float(rng.uniform(-0.12, 0.12))
    if rng.random() < 0.25:
        x = cv2.GaussianBlur(x, (0, 0), float(rng.uniform(0.4, 1.3)))
    if rng.random() < 0.25:
        x = x + rng.normal(0, rng.uniform(0.005, 0.03), x.shape)
    if rng.random() < 0.15:                          # um pedaço coberto (dedo, etiqueta, reflexo)
        a, b2 = rng.integers(0, lado - 60, 2)
        x[b2:b2 + int(rng.integers(20, 60)), a:a + int(rng.integers(20, 60))] = float(rng.uniform(0, 1))
    return (np.clip(x, 0, 1) * 255).astype(np.uint8), cx, modo


def alvo_mapas(cx, lado=LADO):
    """Mapas-alvo: o interior de cada caixa vale 1 (com a borda proporcional à célula)."""
    g = np.zeros((6, GRADE, GRADE), np.float32)
    k = GRADE / lado
    c = np.arange(GRADE)
    for i, b in enumerate(cx):
        if b is None:
            continue
        x = np.clip(np.minimum(c + 1, b[2] * k) - np.maximum(c, b[0] * k), 0, 1)
        y = np.clip(np.minimum(c + 1, b[3] * k) - np.maximum(c, b[1] * k), 0, 1)
        g[i] = np.outer(y, x)
    return g


_ITENS = None


def _abre(arq, meta):
    """Cada processo do preparo lê as imagens do mesmo arquivo mapeado, sem cópia na memória."""
    global _ITENS
    cv2.setNumThreads(1)
    mm = np.memmap(arq, np.uint8, 'r')
    _ITENS = [dict(m, img=mm[o:o + h * w].reshape(h, w)) for m, (o, h, w) in meta]


def _um_lote(a):
    idx, semente, n = a
    r = []
    for i, s in zip(idx, np.random.SeedSequence([semente, n]).spawn(len(idx))):
        im, cx, _ = prepara(_ITENS[i], np.random.default_rng(s), True)
        r.append((im, alvo_mapas(cx)))
    return np.stack([x[0] for x in r]), np.stack([x[1] for x in r]), idx


class Preparo:
    """Prepara os lotes em processos separados (em threads o Python trava e a placa fica parada)."""

    def __init__(self, itens, arq, processos=6):
        self.arq, pos, o = arq, [], 0
        with open(arq, 'wb') as f:
            for t in itens:
                g = np.ascontiguousarray(t['img'])
                f.write(g.tobytes())
                pos.append((o,) + g.shape)
                o += g.size
        meta = [({k: v for k, v in t.items() if k != 'img'}, q) for t, q in zip(itens, pos)]
        # sem isto, cada processo reabriria o programa do treino, e com ele o PyTorch inteiro
        pr = sys.modules['__main__']
        caminho = pr.__dict__.pop('__file__', None)
        try:
            self.pool = multiprocessing.get_context('spawn').Pool(processos, _abre, (arq, meta))
        finally:
            if caminho is not None:
                pr.__file__ = caminho

    def lotes(self, ordem, lote, semente):
        ped = [(ordem[i:i + lote], semente, n) for n, i in enumerate(range(0, len(ordem) - lote + 1, lote))]
        fila = collections.deque()
        for a in ped:                       # até 12 lotes à frente, na ordem
            fila.append(self.pool.apply_async(_um_lote, (a,)))
            if len(fila) >= 12:
                x, g, idx = fila.popleft().get()
                yield x, g, idx
        while fila:
            x, g, idx = fila.popleft().get()
            yield x, g, idx

    def fecha(self):
        self.pool.terminate()
        self.pool.join()
        try:
            os.remove(self.arq)
        except OSError:
            pass
