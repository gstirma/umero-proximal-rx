"""Simula a foto de celular de uma radiografia aberta na tela do computador, com tudo o que vem junto:
parede, moldura do monitor, abas e barra do navegador, barra de ferramentas do visor, miniaturas,
textos sobre o fundo preto, barra de tarefas. A radiografia fica pequena e fora do centro, como na prática.
Também simula o filme no negatoscópio. Devolve a imagem e a caixa da anatomia levada para a foto (para ensinar
onde recortar); sem caixa, o retângulo da radiografia.

O resto da foto (perspectiva, moiré, reflexo, foco, compressão) fica com foto(), de treina_detector_v1.py.
"""
import string

import cv2
import numpy as np

LETRAS = string.ascii_uppercase + string.digits + '     ./:-_'


def _texto(rng, a, b):
    return ''.join(rng.choice(list(LETRAS), int(rng.integers(a, b + 1)))).strip() or 'RX'


def _escreve(img, x, y, altura, tom, rng, a=3, b=14, linhas=1):
    esc = max(0.25, altura / 30.0)
    for i in range(linhas):
        cv2.putText(img, _texto(rng, a, b), (int(x), int(y + i * altura * 1.35)), cv2.FONT_HERSHEY_SIMPLEX, esc, int(tom), max(1, int(round(esc * 1.6))), cv2.LINE_AA)


def _icones(img, x0, y0, x1, y1, tom, rng, n=None):
    h = y1 - y0
    if h < 4:
        return
    n = n or int(rng.integers(4, 14))
    lado = max(3, int(h * rng.uniform(0.35, 0.65)))
    xs = np.sort(rng.uniform(x0, max(x0 + 1, x1 - lado), n))
    for x in xs:
        yy = int(y0 + (h - lado) / 2)
        t = int(np.clip(tom + rng.normal(0, 25), 0, 255))
        if rng.random() < 0.5:
            cv2.rectangle(img, (int(x), yy), (int(x) + lado, yy + lado), t, -1 if rng.random() < 0.6 else 1)
        else:
            cv2.circle(img, (int(x) + lado // 2, yy + lado // 2), lado // 2, t, -1 if rng.random() < 0.6 else 1)


def _barra_navegador(img, x0, y0, x1, h_total, rng):
    """Abas, endereço e favoritos: claros, com texto escuro. Devolve o y onde a barra termina."""
    y = y0
    claro = int(rng.uniform(120, 250))
    # abas
    ha = int(h_total * rng.uniform(0.30, 0.45))
    cv2.rectangle(img, (x0, y), (x1, y + ha), int(claro - rng.uniform(10, 40)), -1)
    n = int(rng.integers(3, 14))
    larg = (x1 - x0) / n
    for i in range(n):
        ax = int(x0 + i * larg)
        cv2.rectangle(img, (ax + 2, y + 3), (int(ax + larg) - 2, y + ha), int(claro if i == 0 else claro - rng.uniform(0, 30)), -1)
        _escreve(img, ax + 6, y + ha * 0.72, ha * 0.45, rng.uniform(20, 90), rng, 3, 8)
    y += ha
    # endereço
    he = int(h_total * rng.uniform(0.25, 0.35))
    cv2.rectangle(img, (x0, y), (x1, y + he), claro, -1)
    cv2.rectangle(img, (int(x0 + (x1 - x0) * 0.08), y + 3), (int(x0 + (x1 - x0) * 0.7), y + he - 3), int(min(255, claro + 10)), -1)
    _escreve(img, x0 + (x1 - x0) * 0.1, y + he * 0.7, he * 0.45, rng.uniform(20, 80), rng, 8, 20)
    y += he
    # favoritos
    if rng.random() < 0.6:
        hf = max(4, int(h_total - (y - y0)))
        cv2.rectangle(img, (x0, y), (x1, y + hf), claro, -1)
        for i in range(int(rng.integers(3, 8))):
            _escreve(img, x0 + (x1 - x0) * (0.02 + i * 0.14), y + hf * 0.72, hf * 0.45, rng.uniform(20, 90), rng, 4, 12)
        y += hf
    return y


def tela(img, rng, lado=800, caixa=None):
    """img: radiografia em cinza (uint8); caixa: a parte dela que interessa (a anatomia), na própria img.
    Devolve (foto composta em cinza, caixa levada para a foto; sem caixa, o retângulo da radiografia)."""
    retrato = rng.random() < 0.65
    prop = rng.choice([4 / 3, 16 / 9, 3 / 2]) if retrato else rng.choice([4 / 3, 16 / 9])
    H, W = (lado, int(lado / prop)) if retrato else (int(lado / prop), lado)
    modo = rng.choice(['web', 'programa', 'negatoscopio'], p=[0.55, 0.33, 0.12])

    # parede, mesa: clara ou escura, com degradê
    base = rng.uniform(150, 240) if rng.random() < 0.7 else rng.uniform(20, 80)
    fundo = base + np.linspace(-1, 1, W)[None, :] * rng.uniform(-30, 30) + np.linspace(-1, 1, H)[:, None] * rng.uniform(-30, 30)
    out = np.clip(fundo, 0, 255).astype(np.uint8)

    if modo == 'negatoscopio':
        # caixa de luz bem clara, o filme em cima
        m = [rng.uniform(-0.02, 0.10) for _ in range(4)]
        bx0, by0, bx1, by1 = int(W * m[0]), int(H * m[1]), int(W * (1 - m[2])), int(H * (1 - m[3]))
        cv2.rectangle(out, (bx0, by0), (bx1, by1), int(rng.uniform(215, 255)), -1)
        vx0, vy0, vx1, vy1 = bx0 + int((bx1 - bx0) * 0.04), by0 + int((by1 - by0) * 0.04), bx1 - int((bx1 - bx0) * 0.04), by1 - int((by1 - by0) * 0.04)
        visor_tom = None
    else:
        # moldura do monitor (pode sair da foto)
        m = [rng.uniform(-0.06, 0.12) for _ in range(4)]
        mx0, my0, mx1, my1 = int(W * m[0]), int(H * m[1]), int(W * (1 - m[2])), int(H * (1 - m[3]))
        cv2.rectangle(out, (mx0, my0), (mx1, my1), int(rng.uniform(5, 40)), -1)
        bz = int(min(W, H) * rng.uniform(0.01, 0.04))
        sx0, sy0, sx1, sy1 = max(0, mx0 + bz), max(0, my0 + bz), min(W, mx1 - bz), min(H, my1 - bz)
        sh, sw = sy1 - sy0, sx1 - sx0
        visor_tom = int(rng.uniform(0, 25) if rng.random() < 0.7 else rng.uniform(25, 70))
        cv2.rectangle(out, (sx0, sy0), (sx1, sy1), visor_tom, -1)
        vx0, vy0, vx1, vy1 = sx0, sy0, sx1, sy1
        if modo == 'web':
            vy0 = _barra_navegador(out, sx0, sy0, sx1, int(sh * rng.uniform(0.07, 0.14)), rng)
        # barra de ferramentas do visor
        if rng.random() < 0.8:
            ht = int(sh * rng.uniform(0.025, 0.05))
            cv2.rectangle(out, (sx0, vy0), (sx1, vy0 + ht), int(rng.uniform(15, 70)), -1)
            _icones(out, sx0 + sw * rng.uniform(0.3, 0.6), vy0, sx1 - 4, vy0 + ht, rng.uniform(160, 240), rng)
            if rng.random() < 0.5:
                cv2.line(out, (sx0, vy0 + ht), (sx1, vy0 + ht), int(rng.uniform(80, 200)), max(1, ht // 10))
            vy0 += ht
        # barra de tarefas
        if rng.random() < 0.7:
            hb = int(sh * rng.uniform(0.03, 0.06))
            tom = rng.uniform(180, 240) if rng.random() < 0.5 else rng.uniform(20, 60)
            cv2.rectangle(out, (sx0, sy1 - hb), (sx1, sy1), int(tom), -1)
            _icones(out, sx0 + sw * 0.25, sy1 - hb, sx0 + sw * 0.75, sy1, 255 - tom, rng)
            vy1 = sy1 - hb
        # miniaturas ao lado (programa de imagem)
        if modo == 'programa' and rng.random() < 0.7:
            lw = int(sw * rng.uniform(0.08, 0.18))
            cv2.rectangle(out, (sx0, vy0), (sx0 + lw, vy1), int(rng.uniform(20, 60)), -1)
            for i in range(int(rng.integers(2, 5))):
                th = int((vy1 - vy0) * rng.uniform(0.12, 0.2))
                ty = int(vy0 + 6 + i * (th + 8))
                if ty + th > vy1:
                    break
                mini = cv2.resize(img, (lw - 8, th), interpolation=cv2.INTER_AREA)
                if rng.random() < 0.5:
                    mini = mini[:, ::-1]
                out[ty:ty + th, sx0 + 4:sx0 + lw - 4] = mini
            vx0 = sx0 + lw

    # a radiografia, menor que o visor e fora do centro
    vw, vh = max(8, vx1 - vx0), max(8, vy1 - vy0)
    h, w = img.shape
    k = min(vw / w, vh / h) * rng.uniform(0.4, 1.0)
    rw, rh = max(8, int(w * k)), max(8, int(h * k))
    r = cv2.resize(img, (rw, rh), interpolation=cv2.INTER_AREA)
    x = int(vx0 + rng.uniform(0, max(0, vw - rw)))
    y = int(vy0 + rng.uniform(0, max(0, vh - rh)))
    rw, rh = min(rw, W - x), min(rh, H - y)
    out[y:y + rh, x:x + rw] = r[:rh, :rw]
    kx, ky = r.shape[1] / w, r.shape[0] / h
    if caixa is None:
        caixa = [float(x), float(y), float(x + rw), float(y + rh)]
    else:   # a anatomia, levada para a foto (e cortada se a radiografia passou da borda)
        caixa = [x + caixa[0] * kx, y + caixa[1] * ky, min(x + rw, x + caixa[2] * kx), min(y + rh, y + caixa[3] * ky)]

    # textos do visor (nome, data, lado, régua): claros sobre o fundo escuro, alguns por cima da radiografia
    if visor_tom is not None:
        alt = max(8, vh * rng.uniform(0.018, 0.035))
        for cx, cy in ((vx0 + 6, vy0 + alt * 1.5), (vx1 - vw * 0.3, vy0 + alt * 1.5), (vx0 + 6, vy1 - alt * 3.5), (vx1 - vw * 0.3, vy1 - alt * 3.5)):
            if rng.random() < 0.7:
                _escreve(out, cx, cy, alt, rng.uniform(170, 255), rng, 4, 16, int(rng.integers(1, 4)))
        if rng.random() < 0.5:   # marcador de lado sobre a radiografia
            _escreve(out, x + rw * rng.uniform(0.05, 0.7), y + rh * rng.uniform(0.05, 0.3), alt * rng.uniform(1.2, 2.2), rng.uniform(200, 255), rng, 1, 3)
    return out, caixa
