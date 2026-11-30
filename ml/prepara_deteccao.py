"""Prepara os dados do detector de fratura: imagens reduzidas e a caixa em volta de cada foco de fratura.

Lê direto dos .zip no HD externo. Cada imagem vira um JPEG em tons de cinza com o lado maior em 768 pixels.

Papel de cada base:
  treino e validação  FracAtlas (todas as regiões), GRAZPEDWRI-DX (parte dos pacientes) e PediaSHF-DX
  teste               15% do FracAtlas, separado por imagem
  externo             Bone Frac (ombro e úmero, com caixas), OrthoFrac-XR e Yachay (só o rótulo de fratura)
As bases "externo" nunca entram no treino: servem para medir o detector em imagens de origem que ele não viu.

Uso:
  python ml/prepara_deteccao.py D:/UmeroProximalRX/datasets D:/UmeroProximalRX/trabalho/treino_v1 D:/UmeroProximalRX/trabalho/det_v0
"""
import collections
import csv
import hashlib
import io
import json
import os
import sys
import zipfile

import cv2
import numpy as np

LADO = 768
FRACAO_GRAZ = 40          # % dos pacientes do GRAZPEDWRI-DX que entram (a base é de punho de criança, a menos parecida com o alvo)


def h100(s):
    return int(hashlib.md5(s.encode('utf-8')).hexdigest(), 16) % 100


def para8bits(img):
    if img.dtype == np.uint8:
        return img
    lo, hi = np.percentile(img, [0.5, 99.5])
    return (np.clip((img.astype(np.float32) - lo) / max(1.0, hi - lo), 0, 1) * 255).astype(np.uint8)


def le_caixas(texto, classes):
    """Linhas no formato YOLO (classe xc yc w h) ou polígono (classe x1 y1 x2 y2 ...), em fração da imagem."""
    out = []
    for l in texto.splitlines():
        p = l.split()
        if len(p) < 5 or not p[0].lstrip('-').isdigit() or int(p[0]) not in classes:
            continue
        v = np.array(p[1:], dtype=np.float64)
        if len(v) == 4:
            x1, y1, x2, y2 = v[0] - v[2] / 2, v[1] - v[3] / 2, v[0] + v[2] / 2, v[1] + v[3] / 2
        else:
            x1, y1, x2, y2 = v[0::2].min(), v[1::2].min(), v[0::2].max(), v[1::2].max()
        x1, y1, x2, y2 = [float(np.clip(t, 0, 1)) for t in (x1, y1, x2, y2)]
        if x2 - x1 > 0.004 and y2 - y1 > 0.004:
            out.append((x1, y1, x2, y2, int(p[0])))
    return out


class Saida:
    def __init__(self, pasta):
        self.pasta, self.itens, self.n = pasta, [], collections.Counter()

    def grava(self, dados, base, caixas, divisao, grupo, regiao='', fratura=None):
        img = cv2.imdecode(np.frombuffer(dados, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
        if img is None:
            return False
        if img.ndim == 3:
            img = cv2.cvtColor(img[:, :, :3], cv2.COLOR_BGR2GRAY)
        img = para8bits(img)
        h, w = img.shape[:2]
        k = LADO / max(h, w)
        nw, nh = max(1, round(w * k)), max(1, round(h * k))
        red = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        self.n[base] += 1
        rel = 'imagens/%s/%05d.jpg' % (base, self.n[base])
        os.makedirs(os.path.join(self.pasta, 'imagens', base), exist_ok=True)
        cv2.imencode('.jpg', red, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(os.path.join(self.pasta, rel))
        cx = [[round(a * nw, 1), round(b * nh, 1), round(c * nw, 1), round(d * nh, 1)] for a, b, c, d, _ in caixas]
        self.itens.append({'arquivo': rel, 'base': base, 'regiao': regiao, 'caixas': cx, 'divisao': divisao, 'grupo': grupo,
                           'fratura': int(bool(cx)) if fratura is None else int(fratura), 'tem_caixa': True, 'largura': nw, 'altura': nh})
        return True


def main():
    raiz, externos, saida = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(saida, exist_ok=True)
    S = Saida(saida)

    # FracAtlas: caixas em Annotations/YOLO; arquivo de rótulo vazio = sem fratura
    z = zipfile.ZipFile(os.path.join(raiz, 'figshare_fracatlas/FracAtlas.zip'))
    reg = {}
    for r in csv.DictReader(io.TextIOWrapper(z.open('FracAtlas/dataset.csv'), encoding='utf-8')):
        reg[r['image_id'].rsplit('.', 1)[0]] = '+'.join(k for k in ('hand', 'leg', 'hip', 'shoulder') if r[k] == '1') or 'misto'
    rot = {i.filename.split('/')[-1][:-4]: i.filename for i in z.infolist() if '/YOLO/' in i.filename and i.filename.endswith('.txt')}
    for i in z.infolist():
        if '/images/' in i.filename and i.filename.lower().endswith('.jpg'):
            stem = i.filename.split('/')[-1].rsplit('.', 1)[0]
            cx = le_caixas(z.read(rot[stem]).decode('utf-8', 'replace'), {0}) if stem in rot else []
            hh = h100('FracAtlas|' + stem)
            S.grava(z.read(i), 'FracAtlas', cx, 'treino' if hh < 70 else ('validacao' if hh < 85 else 'teste'), stem, reg.get(stem, ''))
    print('FracAtlas:', S.n['FracAtlas'], flush=True)

    # PediaSHF-DX: 01.train (imagens) e 02.train_txt (caixas); todas têm fratura
    z = zipfile.ZipFile(os.path.join(raiz, 'figshare_pediashf_dx/PediaSHF-DX.zip'))
    rot = {i.filename.split('/')[-1][:-4]: i.filename for i in z.infolist() if '/02.train_txt/' in i.filename and i.filename.endswith('.txt')}
    for i in z.infolist():
        if '/01.train/' in i.filename and i.filename.lower().endswith('.jpg'):
            stem = i.filename.split('/')[-1][:-4]
            cx = le_caixas(z.read(rot[stem]).decode('utf-8', 'replace'), {0}) if stem in rot else []
            if cx:
                S.grava(z.read(i), 'PediaSHF', cx, 'treino' if h100('PediaSHF|' + stem) < 90 else 'validacao', stem, 'cotovelo')
    print('PediaSHF:', S.n['PediaSHF'], flush=True)

    # GRAZPEDWRI-DX: classe 3 = fratura; o paciente são os 4 primeiros dígitos do nome
    zr = zipfile.ZipFile(os.path.join(raiz, 'figshare_grazpedwri_dx/folder_structure.zip'))
    rot = {i.filename.split('/')[-1][:-4]: i.filename for i in zr.infolist() if i.filename.startswith('yolov5/labels/') and i.filename.endswith('.txt')}
    for parte in (1, 2, 3, 4):
        z = zipfile.ZipFile(os.path.join(raiz, 'figshare_grazpedwri_dx/images_part%d.zip' % parte))
        for i in z.infolist():
            if not i.filename.lower().endswith('.png'):
                continue
            stem = i.filename.split('/')[-1][:-4]
            pac = stem.split('_')[0]
            if h100('GRAZ-sel|' + pac) >= FRACAO_GRAZ or stem not in rot:
                continue
            cx = le_caixas(zr.read(rot[stem]).decode('utf-8', 'replace'), {3})
            S.grava(z.read(i), 'GRAZPEDWRI', cx, 'treino' if h100('GRAZ|' + pac) < 90 else 'validacao', pac, 'punho')
        print('GRAZPEDWRI até a parte', parte, ':', S.n['GRAZPEDWRI'], flush=True)

    # Externo com caixas: Bone Frac (Zenodo), ombro e úmero. Todas as classes são de fratura.
    z = zipfile.ZipFile(os.path.join(raiz, 'zenodo_bone_frac/xray_frac_dateset.zip'))
    imgs = {i.filename.split('/')[-1].rsplit('.', 1)[0]: i.filename for i in z.infolist() if i.filename.startswith('images/') and i.filename.lower().endswith('.jpg')}
    for i in z.infolist():
        if i.filename.startswith('labels/') and i.filename.endswith('.txt'):
            stem = i.filename.split('/')[-1][:-4]
            cx = le_caixas(z.read(i).decode('utf-8', 'replace'), {2, 4, 6})
            if cx and stem in imgs:
                S.grava(z.read(imgs[stem]), 'BoneFrac-Zenodo', cx, 'externo', stem.split('.rf.')[0], 'ombro' if any(c[4] == 2 for c in cx) else 'umero')
    print('Bone Frac (externo):', S.n['BoneFrac-Zenodo'], flush=True)

    # Externo só com rótulo: OrthoFrac-XR e Yachay, já preparadas para o classificador
    for c in csv.DictReader(open(os.path.join(externos, 'casos.csv'), encoding='utf-8-sig')):
        if c['base'] in ('OrthoFrac-XR', 'Yachay'):
            S.itens.append({'arquivo': os.path.join(externos, c['arquivo']).replace('\\', '/'), 'base': c['base'], 'regiao': c['regiao'], 'caixas': [],
                            'divisao': 'externo', 'grupo': c['grupo'], 'fratura': int(c['fratura']), 'tem_caixa': False, 'largura': 0, 'altura': 0})

    json.dump(S.itens, open(os.path.join(saida, 'anotacoes.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    tab = collections.Counter((t['base'], t['divisao'], t['fratura']) for t in S.itens)
    cx = collections.Counter()
    for t in S.itens:
        cx[t['base']] += len(t['caixas'])
    print('total de imagens:', len(S.itens))
    for base in sorted({t['base'] for t in S.itens}):
        print('  %-16s' % base + ' | '.join('%s %d/%d' % (d, tab[(base, d, 1)], tab[(base, d, 0)]) for d in ('treino', 'validacao', 'teste', 'externo') if tab[(base, d, 1)] + tab[(base, d, 0)]) + '  (com/sem fratura) | caixas: %d' % cx[base])


if __name__ == '__main__':
    main()
