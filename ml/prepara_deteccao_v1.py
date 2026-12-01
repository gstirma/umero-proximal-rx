"""Dados do detector de fratura v1 (tela "Tem fratura?"), a partir dos dados do v0.

Mudanças em relação ao v0 (ml/prepara_deteccao.py):
  - Bone Frac (Zenodo), fraturas de ombro e úmero de adulto com contorno, passa a entrar no treino:
    70% treino, 10% validação e 20% teste, separado pelo nome de origem (cópias da mesma radiografia
    ficam juntas). No v0 ela era só teste externo.
  - Radiografias normais de mão e pé da base de anatomia (Mendeley) entram como exemplos sem fratura.
    Coluna, abdome, tórax, crânio e dentes ficam de fora: sem fraturas dessas regiões no treino,
    elas ensinariam a rede a nunca ver fratura ali.
  - O teste da FracAtlas é o mesmo do v0, para a comparação valer. OrthoFrac-XR e Yachay continuam
    só de teste externo. Atenção: Yachay e Bone Frac parecem vir da mesma origem (MURA), então o
    resultado no Yachay pode sair otimista no v1.

Reaproveita as imagens já reduzidas do v0. Uso:
  python ml/prepara_deteccao_v1.py D:/UmeroProximalRX/datasets D:/UmeroProximalRX/trabalho/det_v0 D:/UmeroProximalRX/trabalho/det_v1
"""
import collections
import hashlib
import json
import os
import sys
import zipfile

import cv2
import numpy as np

LADO = 768


def h100(s):
    return int(hashlib.md5(s.encode('utf-8')).hexdigest(), 16) % 100


def main():
    raiz, v0, saida = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(saida, exist_ok=True)
    itens = json.load(open(os.path.join(v0, 'anotacoes.json'), encoding='utf-8'))
    for t in itens:
        if not (os.path.isabs(t['arquivo']) or ':' in t['arquivo'][:3]):
            t['arquivo'] = os.path.join(v0, t['arquivo']).replace('\\', '/')
        if t['base'] == 'BoneFrac-Zenodo':
            hh = h100('BoneFrac-v1|' + t['grupo'])
            t['divisao'] = 'treino' if hh < 70 else ('validacao' if hh < 80 else 'teste')

    z = zipfile.ZipFile(os.path.join(raiz, 'mendeley_anatomia_rx/Anatomy_Dataset.zip'))
    pasta = os.path.join(saida, 'imagens', 'Anatomia')
    os.makedirs(pasta, exist_ok=True)
    n = 0
    for i in z.infolist():
        partes = i.filename.split('/')
        if i.is_dir() or len(partes) < 2 or partes[-2] not in ('Hand', 'Leg'):
            continue
        img = cv2.imdecode(np.frombuffer(z.read(i), np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is None:
            continue
        h, w = img.shape
        k = LADO / max(h, w)
        img = cv2.resize(img, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        n += 1
        rel = os.path.join(pasta, '%05d.jpg' % n).replace('\\', '/')
        cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(rel)
        hh = h100('Anatomia|' + i.filename)
        itens.append({'arquivo': rel, 'base': 'Anatomia', 'regiao': 'mao' if partes[-2] == 'Hand' else 'pe', 'caixas': [],
                      'divisao': 'treino' if hh < 85 else 'validacao', 'grupo': i.filename, 'fratura': 0, 'tem_caixa': True,
                      'largura': img.shape[1], 'altura': img.shape[0]})

    json.dump(itens, open(os.path.join(saida, 'anotacoes.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    tab = collections.Counter((t['base'], t['divisao'], t['fratura']) for t in itens)
    print('total de imagens:', len(itens))
    for base in sorted({t['base'] for t in itens}):
        print('  %-16s' % base + ' | '.join('%s %d/%d' % (d, tab[(base, d, 1)], tab[(base, d, 0)]) for d in ('treino', 'validacao', 'teste', 'externo')
                                           if tab[(base, d, 1)] + tab[(base, d, 0)]) + '  (com/sem fratura)')


if __name__ == '__main__':
    main()
