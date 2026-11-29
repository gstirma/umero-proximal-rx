"""Calibra os limiares da checagem de foto com radiografias reais.
Reproduz o cálculo do app (cópia reduzida a 512 px, tons de cinza, variância do Laplaciano, fração de pixels >= 250, média)
nas imagens originais e em versões degradadas de propósito.
Uso: py -3.10 -I calibra_qualidade.py <pasta_de_imagens> [limite]
"""
import glob, os, sys
import numpy as np
import cv2

def medidas(img):
    h, w = img.shape[:2]
    k = min(1.0, 512.0 / max(h, w))
    small = cv2.resize(img, (max(3, round(w * k)), max(3, round(h * k))), interpolation=cv2.INTER_AREA) if k < 1 else img
    g = small.astype(np.float64)
    lap = 4 * g[1:-1, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:] - g[:-2, 1:-1] - g[2:, 1:-1]
    return lap.var(), float((small >= 250).mean()), float(g.mean())

def borra(img, frac):
    s = max(img.shape[:2]) * frac
    return cv2.GaussianBlur(img, (0, 0), s)

files = sorted(glob.glob(os.path.join(sys.argv[1], '*.jpg')))
if len(sys.argv) > 2:
    files = files[:int(sys.argv[2])]
res = {k: [] for k in ('original', 'borrado_leve', 'borrado_medio', 'borrado_forte', 'escuro', 'reflexo', 'meia_resolucao')}
for f in files:
    img = cv2.imdecode(np.fromfile(f, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
    if img is None:
        continue
    res['original'].append(medidas(img))
    res['borrado_leve'].append(medidas(borra(img, 0.0015)))
    res['borrado_medio'].append(medidas(borra(img, 0.003)))
    res['borrado_forte'].append(medidas(borra(img, 0.006)))
    res['escuro'].append(medidas((img * 0.35).astype(np.uint8)))
    r = img.copy(); h, w = r.shape
    cv2.ellipse(r, (int(w * 0.6), int(h * 0.4)), (int(w * 0.22), int(h * 0.13)), 20, 0, 360, 255, -1)
    res['reflexo'].append(medidas(cv2.GaussianBlur(r, (0, 0), 3)))
    half = cv2.resize(cv2.resize(img, (w // 6, h // 6), interpolation=cv2.INTER_AREA), (w, h), interpolation=cv2.INTER_LINEAR)
    res['meia_resolucao'].append(medidas(half))
print('imagens:', len(res['original']))
print('%-16s %s' % ('', 'nitidez p5 / p25 / mediana / p75 / p95   | estouro mediana / p95 | média p5 / mediana'))
for k, v in res.items():
    a = np.array(v)
    p = np.percentile(a[:, 0], [5, 25, 50, 75, 95])
    print('%-16s %7.1f %7.1f %7.1f %7.1f %7.1f   | %.3f %.3f | %5.1f %5.1f' % (k, *p, np.median(a[:, 1]), np.percentile(a[:, 1], 95), np.percentile(a[:, 2], 5), np.median(a[:, 2])))
o = np.array(res['original'])[:, 0]
for nome in ('borrado_leve', 'borrado_medio', 'borrado_forte', 'meia_resolucao'):
    b = np.array(res[nome])[:, 0]
    best = None
    for t in np.unique(np.round(np.concatenate([o, b]), 1)):
        acc = ((o >= t).mean() + (b < t).mean()) / 2
        if best is None or acc > best[1]:
            best = (t, acc, (o >= t).mean(), (b < t).mean())
    print('melhor corte contra %-15s: nitidez %.1f | acerto médio %.3f | originais aprovados %.3f | degradados barrados %.3f' % (nome, *best))
for t in (12, 20, 30, 40, 60):
    print('corte %3d: originais barrados %.3f | leve %.3f | médio %.3f | forte %.3f | meia resolução %.3f' % (t, (o < t).mean(), *[(np.array(res[n])[:, 0] < t).mean() for n in ('borrado_leve', 'borrado_medio', 'borrado_forte', 'meia_resolucao')]))
