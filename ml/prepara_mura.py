"""Prepara o MURA para treino: cada radiografia vira um JPEG em tons de cinza com o lado maior em 512 pixels.

Mantém a divisão oficial de Stanford (train e valid, por paciente). O rótulo é do estudo: 1 = anormal, 0 = normal.
"Anormal" no MURA inclui fratura, material de síntese, prótese, artrose e outras alterações: não é rótulo de fratura.

Uso:
  python ml/prepara_mura.py D:/UmeroProximalRX/datasets/mura/MURA-v1.1_files.zip D:/UmeroProximalRX/trabalho/mura
Saída: <pasta>/img512/... e <pasta>/mura.csv
"""
import csv
import os
import re
import sys
import time
import zipfile

import cv2
import numpy as np

LADO = 512
RE = re.compile(r'(train|valid)/XR_([A-Z]+)/(patient\d+)/(study\d+)_(positive|negative)/(image\d+)\.png$')


def main():
    zarq, pasta = sys.argv[1], sys.argv[2]
    z = zipfile.ZipFile(zarq)
    t0, linhas = time.time(), []
    for info in z.infolist():
        r = RE.search(info.filename)
        if not r:
            continue
        g = cv2.imdecode(np.frombuffer(z.read(info), np.uint8), cv2.IMREAD_GRAYSCALE)
        if g is None:
            continue
        k = LADO / max(g.shape)
        if k < 1:
            g = cv2.resize(g, (max(1, round(g.shape[1] * k)), max(1, round(g.shape[0] * k))), interpolation=cv2.INTER_AREA)
        dv, rg, pac, st, rot, im = r.groups()
        rel = 'img512/%s/%s/%s_%s_%s.jpg' % (dv, rg, pac, st, im)
        os.makedirs(os.path.dirname(os.path.join(pasta, rel)), exist_ok=True)
        cv2.imencode('.jpg', g, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(os.path.join(pasta, rel))
        linhas.append({'arquivo': rel, 'divisao': dv, 'regiao': rg, 'paciente': pac, 'estudo': '%s_%s' % (pac, st), 'anormal': int(rot == 'positive')})
        if len(linhas) % 5000 == 0:
            print('%d imagens em %.0f s' % (len(linhas), time.time() - t0), flush=True)
    with open(os.path.join(pasta, 'mura.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0])); w.writeheader(); w.writerows(linhas)
    print('total: %d imagens, %.1f min' % (len(linhas), (time.time() - t0) / 60))


if __name__ == '__main__':
    main()
