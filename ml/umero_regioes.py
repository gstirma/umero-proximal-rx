"""Leitor do úmero proximal que roda no celular (app 0.30): há fratura, em que região (colo cirúrgico, tuberosidade maior,
tuberosidade menor, colo anatômico) e a caixa de cada uma.

Rede: ConvNeXt-T do "Tem fratura?" (v7) + uma pirâmide leve com cinco mapas (úmero proximal e as quatro regiões) + notas globais.
Leitura em duas etapas, a mesma do app: a foto inteira acha o úmero proximal; o recorte ampliado dele dá a fratura, as regiões e as caixas.

Módulo comum ao treino (treina_umero_regioes.py), à medição e à exportação.
"""
import os
import sys

import cv2
import numpy as np
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tela import tela  # noqa: E402
from umero_entrada import (REG, MAPAS, LADO, GRADE, MEDIA, DESVIO, MARGEM, Preparo, alvo_mapas, pagina_clara, prepara, quadrado, recorte, _fotografa)  # noqa: E402,F401



# ---------- rede ----------
class Leitor(nn.Module):
    def __init__(self, canais=128):
        super().__init__()
        self.tronco = timm.create_model('convnext_tiny.in12k_ft_in1k', pretrained=False, num_classes=6)
        self.l3, self.l4, self.l5 = (nn.Conv2d(c, canais, 1) for c in (192, 384, 768))
        self.s4, self.s3 = (nn.Sequential(nn.Conv2d(canais, canais, 3, padding=1, groups=canais), nn.Conv2d(canais, canais, 1), nn.GELU()) for _ in range(2))
        self.mapa = nn.Sequential(nn.Conv2d(canais, canais, 3, padding=1, groups=canais), nn.Conv2d(canais, canais, 1), nn.GELU(), nn.Conv2d(canais, len(MAPAS), 1))
        nn.init.constant_(self.mapa[-1].bias, -3.0)
        self.atencao = nn.Conv2d(768, 1 + len(REG), 1)
        self.norma = nn.LayerNorm(768)
        self.notas = nn.Parameter(torch.zeros(1 + len(REG), 768))
        self.vies = nn.Parameter(torch.tensor([0.0, -1.0, -1.0, -2.5, -2.5]))
        self.partes = nn.Linear(768 + canais, 4)

    def forward(self, x):
        t = self.tronco
        x = t.stem(x)
        x = t.stages[0](x)
        c3 = t.stages[1](x)
        c4 = t.stages[2](c3)
        c5 = t.stages[3](c4)
        p4 = self.s4(self.l4(c4) + F.interpolate(self.l5(c5), scale_factor=2.0, mode='nearest'))
        p3 = self.s3(self.l3(c3) + F.interpolate(p4, scale_factor=2.0, mode='nearest'))
        mp = self.mapa(p3)
        a = torch.softmax(self.atencao(c5).flatten(2), dim=2)                 # (b, 5, n)
        f = self.norma(torch.matmul(a, c5.flatten(2).transpose(1, 2)))         # (b, 5, 768)
        n = (f * self.notas[None]).sum(2) + self.vies[None]
        velha = t.head(c5)[:, 1:2]                                            # a nota de fratura do modelo geral, como ponto de partida
        n = n + torch.cat([velha * 0.5, torch.zeros_like(n[:, 1:])], 1)
        q = self.partes(torch.cat([f[:, 0], p3.mean((2, 3))], 1))
        return torch.cat([n, q], 1), mp                                       # 5 notas + 4 partes; mapas 5 x 56 x 56


def novo(base):
    m = Leitor()
    m.tronco.load_state_dict(torch.load(base, map_location='cpu', weights_only=True))
    return m


# ---------- entrada ----------
def tensor(quads):
    x = torch.from_numpy(np.stack(quads)).float().div_(255).sub_(MEDIA).div_(DESVIO)
    return x[:, None].expand(-1, 3, -1, -1)


# ---------- saída ----------
def caixa_do_mapa(m, corte=0.5, piso=0.25):
    """A caixa de um mapa de probabilidade (GRADE x GRADE): a mancha que contém o ponto mais quente, acima de corte*máximo.
    Devolve (x1, y1, x2, y2) de 0 a 1 no quadrado de entrada, com o máximo; None se o mapa está frio. A mesma conta do app."""
    n = m.shape[0]
    p = int(m.argmax())
    v = float(m.flat[p])
    if v < piso:
        return None
    lim = corte * v
    vis = np.zeros(m.shape, bool)
    pilha = [(p // n, p % n)]
    vis[pilha[0]] = True
    x1 = x2 = p % n
    y1 = y2 = p // n
    while pilha:
        y, x = pilha.pop()
        x1, x2, y1, y2 = min(x1, x), max(x2, x), min(y1, y), max(y2, y)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = y + dy, x + dx
            if 0 <= a < n and 0 <= b < n and not vis[a, b] and m[a, b] >= lim:
                vis[a, b] = True
                pilha.append((a, b))
    return (x1 / n, y1 / n, (x2 + 1) / n, (y2 + 1) / n), v


def volta(b, w, h, x0=0.0, y0=0.0):
    """Caixa de 0 a 1 no quadrado -> pixels da imagem de origem (w x h é o pedaço que entrou; x0, y0 o canto dele)."""
    k = LADO / max(w, h)
    ox, oy = (LADO - max(1, round(w * k))) // 2, (LADO - max(1, round(h * k))) // 2
    c = [(b[0] * LADO - ox) / k, (b[1] * LADO - oy) / k, (b[2] * LADO - ox) / k, (b[3] * LADO - oy) / k]
    return [x0 + min(max(c[0], 0), w), y0 + min(max(c[1], 0), h), x0 + min(max(c[2], 0), w), y0 + min(max(c[3], 0), h)]


@torch.no_grad()
def roda(m, quads, dev='cuda', lote=48, espelho=True):
    """Notas (sigmoide; partes em softmax) e mapas, média da imagem com o espelho (ou só a imagem, com espelho=False)."""
    m.eval()
    N, Q, M = [], [], []
    for i in range(0, len(quads), lote):
        x = tensor(quads[i:i + lote]).to(dev).contiguous()
        with torch.autocast('cuda'):
            a, ma = m(x)
            b, mb = m(torch.flip(x, dims=[3])) if espelho else (a, None)
        a, b = a.float(), b.float()
        N.append(((torch.sigmoid(a[:, :5]) + torch.sigmoid(b[:, :5])) / 2).cpu())
        Q.append(((torch.softmax(a[:, 5:], 1) + torch.softmax(b[:, 5:], 1)) / 2).cpu())
        M.append(((torch.sigmoid(ma.float()) + torch.flip(torch.sigmoid(mb.float()), dims=[3])) / 2 if espelho else torch.sigmoid(ma.float())).cpu())
    return torch.cat(N).numpy(), torch.cat(Q).numpy(), torch.cat(M).numpy()


def le_como_app(m, imgs, dev='cuda'):
    """As duas etapas. A foto inteira passa uma vez, só para achar o úmero; o recorte passa com o espelho (sem o espelho na primeira o acerto
    não mudou, e o celular lê em três passadas em vez de quatro). Devolve por imagem: umero (caixa ou None), notas (fratura, cc, tm, tme, ca), partes e caixas por região."""
    N1, _, M1 = roda(m, [quadrado(i)[0] for i in imgs], dev, espelho=False)
    ret, quads = [], []
    for i, g in enumerate(imgs):
        c = caixa_do_mapa(M1[i, 0])
        b = volta(c[0], g.shape[1], g.shape[0]) if c else None
        if b is not None and (b[2] - b[0] < 0.04 * g.shape[1] or b[3] - b[1] < 0.04 * g.shape[0]):
            b = None
        r, canto = recorte(g, b) if b is not None else (g, (0, 0))
        ret.append((b, c[1] if c else 0.0, canto, r.shape))
        quads.append(quadrado(r)[0])
    N2, Q2, M2 = roda(m, quads, dev)
    out = []
    for i in range(len(imgs)):
        b, v, (x0, y0), (h, w) = ret[i]
        cx = {}
        for j, k in enumerate(REG):
            c = caixa_do_mapa(M2[i, 1 + j], piso=0.15)
            cx[k] = (volta(c[0], w, h, x0, y0), c[1]) if c else None
        out.append({'umero': b, 'umero_v': v, 'notas': N2[i], 'inteira': N1[i], 'partes': Q2[i], 'caixas': cx})
    return out


def iou(a, b):
    x, y = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    if x <= 0 or y <= 0:
        return 0.0
    i = x * y
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)


def foto_de_tela(img, cx, semente):
    """A mesma radiografia como foto de celular da tela do computador (para medir)."""
    rng = np.random.default_rng(semente)
    h, w = img.shape
    im, r = (pagina_clara if semente % 3 == 0 else tela)(img, rng)
    kx, ky = (r[2] - r[0]) / w, (r[3] - r[1]) / h
    ks = list(cx)
    bs = [[r[0] + cx[k][0] * kx, r[1] + cx[k][1] * ky, r[0] + cx[k][2] * kx, r[1] + cx[k][3] * ky] for k in ks]
    im, bs = _fotografa(im, bs, rng, 1.0, 1024)
    return im, dict(zip(ks, bs))
