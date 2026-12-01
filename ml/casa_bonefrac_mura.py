"""Acha no MURA as radiografias que estão na Bone Frac (Zenodo), que parece ter sido feita a partir dele.

Para cada imagem, um "dhash" de 256 bits (diferença de brilho entre pixels vizinhos numa miniatura de 17x16).
A Bone Frac passou pelo Roboflow (redimensionada, às vezes girada ou espelhada), então cada imagem dela é
comparada nas 8 orientações. Um par vale quando a menor distância é pequena e bem menor que a segunda.

Saída em <pasta>/bonefrac_mura.csv: imagem da Bone Frac, imagem do MURA, distância, orientação, classes da
Bone Frac e o rótulo do estudo no MURA. Os hashes do MURA ficam em <pasta>/mura_hash.npz para reaproveitar.

Uso:
  python ml/casa_bonefrac_mura.py D:/UmeroProximalRX/datasets D:/UmeroProximalRX/trabalho/mura
"""
import collections
import csv
import os
import re
import sys
import time
import zipfile

import cv2
import numpy as np

CLASSES = ['elbow positive', 'fingers positive', 'shoulder fracture', 'wrist positive', 'humerus', 'forearm fracture', 'humerus fracture']


def dhash(g):
    p = cv2.resize(g, (17, 16), interpolation=cv2.INTER_AREA).astype(np.int16)
    return np.packbits((p[:, 1:] > p[:, :-1]).reshape(-1))   # 32 bytes


def orientacoes(g):
    out = []
    for k in range(4):
        r = np.rot90(g, k)
        out.append(r)
        out.append(r[:, ::-1])
    return out


def main():
    raiz, pasta = sys.argv[1], sys.argv[2]
    os.makedirs(pasta, exist_ok=True)
    t0 = time.time()
    arq_h = os.path.join(pasta, 'mura_hash.npz')
    if os.path.isfile(arq_h):
        d = np.load(arq_h, allow_pickle=False)
        mnomes, mh = list(d['nomes']), d['h']
    else:
        z = zipfile.ZipFile(os.path.join(raiz, 'mura/MURA-v1.1_files.zip'))
        mnomes, hs = [], []
        for i, info in enumerate(z.infolist()):
            if not info.filename.lower().endswith('.png'):
                continue
            g = cv2.imdecode(np.frombuffer(z.read(info), np.uint8), cv2.IMREAD_GRAYSCALE)
            if g is None:
                continue
            mnomes.append(info.filename); hs.append(dhash(g))
            if len(mnomes) % 5000 == 0:
                print('MURA: %d imagens em %.0f s' % (len(mnomes), time.time() - t0), flush=True)
        mh = np.stack(hs)
        np.savez(arq_h, nomes=np.array(mnomes), h=mh)
    print('MURA: %d hashes' % len(mnomes), flush=True)

    z = zipfile.ZipFile(os.path.join(raiz, 'zenodo_bone_frac/xray_frac_dateset.zip'))
    rot = {i.filename.split('/')[-1][:-4]: i.filename for i in z.infolist() if i.filename.startswith('labels/') and i.filename.endswith('.txt')}
    bits = np.unpackbits(mh, axis=1).astype(np.uint8)   # (n, 256)
    linhas = []
    for info in z.infolist():
        if not (info.filename.startswith('images/') and info.filename.lower().endswith('.jpg')):
            continue
        stem = info.filename.split('/')[-1].rsplit('.', 1)[0]
        g = cv2.imdecode(np.frombuffer(z.read(info), np.uint8), cv2.IMREAD_GRAYSCALE)
        if g is None:
            continue
        cls = sorted({int(l.split()[0]) for l in z.read(rot[stem]).decode('utf-8', 'replace').splitlines() if l.strip()}) if stem in rot else []
        melhor = (10 ** 9, -1, -1, 10 ** 9)   # distância, índice, orientação, segunda menor
        for o, gg in enumerate(orientacoes(g)):
            q = np.unpackbits(dhash(np.ascontiguousarray(gg)))
            dist = np.count_nonzero(bits != q, axis=1)
            i1 = int(dist.argmin()); d1 = int(dist[i1])
            dist[i1] = 999
            d2 = int(dist.min())
            if d1 < melhor[0]:
                melhor = (d1, i1, o, d2)
        d1, i1, o, d2 = melhor
        m = mnomes[i1]
        r = re.search(r'XR_([A-Z]+)/(patient\d+)/(study\d+)_(positive|negative)', m)
        linhas.append({'bonefrac': stem, 'grupo': stem.split('.rf.')[0], 'classes': ' '.join(CLASSES[c] for c in cls if c < len(CLASSES)),
                       'mura': m, 'regiao_mura': r.group(1) if r else '', 'rotulo_mura': r.group(4) if r else '', 'paciente': r.group(2) if r else '',
                       'distancia': d1, 'segunda': d2, 'orientacao': o, 'casou': int(d1 <= 24 and d2 - d1 >= 12)})
        if len(linhas) % 500 == 0:
            print('Bone Frac: %d comparadas em %.0f s' % (len(linhas), time.time() - t0), flush=True)
    with open(os.path.join(pasta, 'bonefrac_mura.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0]))
        w.writeheader(); w.writerows(linhas)
    ok = [l for l in linhas if l['casou']]
    print('Bone Frac: %d imagens, %d casadas com o MURA (%.0f%%)' % (len(linhas), len(ok), 100 * len(ok) / max(1, len(linhas))))
    print('distância das casadas: mediana %s | das não casadas: mediana %s' % (
        int(np.median([l['distancia'] for l in ok])) if ok else '-', int(np.median([l['distancia'] for l in linhas if not l['casou']])) if len(ok) < len(linhas) else '-'))
    print('rótulo do estudo no MURA, nas casadas:', dict(collections.Counter(l['rotulo_mura'] for l in ok)))
    print('região do MURA x classe da Bone Frac, nas casadas:')
    for (a, b), n in collections.Counter((l['regiao_mura'], l['classes']) for l in ok).most_common(20):
        print('  %-9s | %-35s %d' % (a, b, n))
    print('imagens distintas do MURA casadas:', len({l['mura'] for l in ok}), '| tempo %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
