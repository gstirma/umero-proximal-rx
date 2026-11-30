"""Calibra a checagem de moiré (padrão de interferência de foto de tela) do app.

Reproduz a conta do app: 9 recortes de 256 px na resolução da imagem, janela de Hann, espectro de Fourier,
e o maior pico dividido pela mediana do anel de mesma frequência. A nota da foto é o terceiro maior recorte.
Compara radiografias digitais limpas, as mesmas com ruído, borrão e JPEG, moiré simulado e fotos reais de tela.
O moiré simulado aqui sai bem mais fraco que o de fotos reais e não serve para escolher o limiar: o limiar foi
posto acima das radiografias limpas (99% abaixo de 38 em 343 imagens) e abaixo das fotos reais de tela (94 a 311).

Uso: python -I tools/calibra_moire.py <pasta_de_radiografias_limpas> [foto_de_tela ...]
"""
import glob, os, sys
import numpy as np
import cv2

N, R0 = 256, 12
_yy, _xx = np.ogrid[:N, :N]
RAIO = np.rint(np.hypot(_yy - N // 2, _xx - N // 2)).astype(int)
JANELA = np.outer(np.hanning(N), np.hanning(N))
ANEIS = [np.flatnonzero(RAIO.ravel() == r) for r in range(R0, N // 2)]


def pico(recorte):
    g = recorte.astype(np.float64)
    if g.std() < 4:
        return 0.0
    m = np.abs(np.fft.fftshift(np.fft.fft2((g - g.mean()) * JANELA)))
    melhor = 0.0
    for idx in ANEIS:
        anel = m.ravel()[idx]
        med = np.median(anel)
        if med > 0:
            melhor = max(melhor, anel.max() / med)
    return melhor


def nota(img):
    h, w = img.shape
    if min(h, w) < N:
        return 0.0, 0.0
    picos = []
    for fy in (0.2, 0.5, 0.8):
        for fx in (0.2, 0.5, 0.8):
            y, x = int((h - N) * fy), int((w - N) * fx)
            picos.append(pico(img[y:y + N, x:x + N]))
    picos.sort(reverse=True)
    return picos[0], picos[2]


def foto_sem_moire(img, rng):
    """Radiografia fotografada em filme ou tela sem interferência: borrão leve, ruído e JPEG."""
    g = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.6, 1.4)).astype(np.float64) + rng.normal(0, rng.uniform(2, 6), img.shape)
    g = np.clip(g, 0, 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode('.jpg', g, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(60, 90))])[1], cv2.IMREAD_GRAYSCALE)


def foto_com_moire(img, rng):
    """Tela com grade de pixels fotografada por um sensor de passo parecido: aparece a frequência de batimento."""
    fator = 3
    g = cv2.resize(img, None, fx=fator, fy=fator, interpolation=cv2.INTER_CUBIC).astype(np.float64)
    h, w = g.shape
    yy, xx = np.mgrid[:h, :w]
    passo = rng.uniform(2.7, 3.3)
    ang = np.deg2rad(rng.uniform(-6, 6))
    u = xx * np.cos(ang) + yy * np.sin(ang); v = -xx * np.sin(ang) + yy * np.cos(ang)
    prof = rng.uniform(0.25, 0.6)
    grade = (1 - prof / 2 + prof / 2 * np.cos(2 * np.pi * u / passo)) * (1 - prof / 2 + prof / 2 * np.cos(2 * np.pi * v / passo))
    tela = g * grade
    foto = cv2.resize(tela, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_AREA)
    foto = np.clip(foto * (255.0 / max(1.0, foto.max())) + rng.normal(0, 3, foto.shape), 0, 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode('.jpg', foto, [cv2.IMWRITE_JPEG_QUALITY, 80])[1], cv2.IMREAD_GRAYSCALE)


def resumo(nome, v):
    v = np.array(v)
    print('%-34s n %4d | maior recorte: mediana %6.1f, p5 %6.1f, p95 %6.1f, máx %6.1f | 3o recorte: mediana %6.1f, p5 %6.1f, p95 %6.1f, p99 %6.1f, máx %6.1f' % (
        nome, len(v), np.median(v[:, 0]), np.percentile(v[:, 0], 5), np.percentile(v[:, 0], 95), v[:, 0].max(),
        np.median(v[:, 1]), np.percentile(v[:, 1], 5), np.percentile(v[:, 1], 95), np.percentile(v[:, 1], 99), v[:, 1].max()))
    return v


def main():
    rng = np.random.default_rng(0)
    arquivos = sorted(glob.glob(os.path.join(sys.argv[1], '*.jpg')))
    limpas, fotos, moire = [], [], []
    for f in arquivos:
        img = cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is None or min(img.shape) < 300:
            continue
        k = 1600 / max(img.shape)
        if k < 1:
            img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        limpas.append(nota(img)); fotos.append(nota(foto_sem_moire(img, rng))); moire.append(nota(foto_com_moire(img, rng)))
    a = resumo('radiografia digital limpa', limpas); b = resumo('foto sem moiré (simulada)', fotos); c = resumo('moiré simulado (fraco, ver nota)', moire)
    for f in sys.argv[2:]:
        img = cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_GRAYSCALE)
        print('foto real de tela %-28s maior recorte %.1f | 3o recorte %.1f' % (os.path.basename(f), *nota(img)))
        for esc in (0.8, 0.6):
            m = cv2.resize(img, None, fx=esc, fy=esc, interpolation=cv2.INTER_AREA)
            print('   reduzida a %d%%: maior recorte %.1f | 3o recorte %.1f' % ((round(esc * 100),) + nota(m)))
    for corte in (30, 40, 50, 60):
        print('corte %2d no 3o recorte: falso alarme em limpas %.1f%%, em fotos sem moiré %.1f%% | moiré simulado detectado %.1f%%' % (
            corte, 100 * (a[:, 1] >= corte).mean(), 100 * (b[:, 1] >= corte).mean(), 100 * (c[:, 1] >= corte).mean()))


if __name__ == '__main__':
    main()
