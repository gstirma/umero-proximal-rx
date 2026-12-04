"""Acha a radiografia numa foto da tela, sem aprendizado: o maior bloco escuro é o visor (ou o fundo da
radiografia); dentro dele, o que é claro é a radiografia. Devolve o retângulo (x1, y1, x2, y2) ou None quando
não há o que recortar. O app (tela "Tem fratura?") faz a mesma conta em JavaScript (recorteTela).

Por quê: numa foto real de tornozelo aberta no navegador, a caixa aprendida pela v3 cobriu 89% da foto e o
modelo não deu alerta; o recorte da radiografia deu.
"""
import cv2
import numpy as np

LADO = 200          # a conta é feita numa miniatura com este lado maior
ESCURO = 0.18       # escuro: abaixo de min + 18% da faixa de tons (percentis 2 e 98)
VISOR_MIN = 0.15    # os blocos escuros precisam cobrir ao menos 15% da foto
FRACAO = 0.35       # coluna (ou linha) da radiografia: ao menos 35% dela é clara
FOLGA = 3           # buracos de até 3 pontos da miniatura não quebram o trecho
MARGEM = 0.04
NAO_RECORTA = 0.85  # se o recorte cobre mais que isso da foto, não vale a pena


def maior_trecho(v):
    """O maior trecho seguido de verdadeiros (tolerando buracos curtos): (início, fim) ou None."""
    melhor, ini, buraco = None, None, 0
    for i, x in enumerate(list(v) + [False] * (FOLGA + 1)):
        if x:
            if ini is None:
                ini = i
            buraco, fim = 0, i + 1
        elif ini is not None:
            buraco += 1
            if buraco > FOLGA:
                if melhor is None or fim - ini > melhor[1] - melhor[0]:
                    melhor = (ini, fim)
                ini, buraco = None, 0
    return melhor


def recorte_tela(img):
    h, w = img.shape
    k = LADO / max(h, w)
    sw, sh = max(1, round(w * k)), max(1, round(h * k))
    p = cv2.blur(cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA), (3, 3))
    lo, hi = np.percentile(p, 2), np.percentile(p, 98)
    if hi - lo < 20:
        return None
    t = lo + ESCURO * (hi - lo)
    n, lab, st, _ = cv2.connectedComponentsWithStats((p <= t).astype(np.uint8), connectivity=4)
    if n <= 1:
        return None
    # o visor: os blocos escuros grandes juntos (a radiografia costuma dividir o visor em dois lados)
    a = st[1:, cv2.CC_STAT_AREA]
    g = st[1:][a >= 0.2 * a.max()]
    vx, vy = int(g[:, 0].min()), int(g[:, 1].min())
    vw, vh = int((g[:, 0] + g[:, 2]).max()) - vx, int((g[:, 1] + g[:, 3]).max()) - vy
    if vw * vh < VISOR_MIN * sw * sh:
        return None
    # dentro do visor, as colunas e depois as linhas em que o claro predomina: a radiografia.
    # Por perfil, e não por bloco ligado: a barra de ferramentas do visor liga os dois lados num bloco só.
    claro = p[vy:vy + vh, vx:vx + vw] > t
    cx = maior_trecho(claro.mean(axis=0) >= FRACAO)
    if cx is None:
        return None
    cy = maior_trecho(claro[:, cx[0]:cx[1]].mean(axis=1) >= FRACAO)
    if cy is None:
        return None
    x1, x2, y1, y2 = cx[0] + vx, cx[1] + vx, cy[0] + vy, cy[1] + vy
    m = MARGEM * max(x2 - x1, y2 - y1)
    x1, y1, x2, y2 = max(0, x1 - m) / k, max(0, y1 - m) / k, min(sw, x2 + m) / k, min(sh, y2 + m) / k
    x2, y2 = min(float(w), x2), min(float(h), y2)
    if (x2 - x1) * (y2 - y1) > NAO_RECORTA * w * h or x2 - x1 < 16 or y2 - y1 < 16:
        return None
    return float(x1), float(y1), float(x2), float(y2)
