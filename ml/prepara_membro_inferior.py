"""Bases novas de membro inferior para o "Tem fratura?" (05/12/2026), em PNG de até 512 px e um CSV com os rótulos.

BoneFract (Mendeley 4cr7f2359x, CC BY 4.0, 47.931 imagens, Paquistão). Auditoria de amostras:
  - "Positive" mistura fratura aguda com material de síntese, prótese, fixador e pós-operatório: é "alterado",
    não "fratura". Entra só na saída "anormal" (anormal = 1, fratura desconhecida), como o MURA.
  - "Negative" é, em geral, sem fratura aguda, mas tem até prótese de quadril: entra só como fratura = 0
    (anormal desconhecido).
  - A pasta da região não é confiável (cotovelo em "Thigh", abdome em "pelvis"): a região não é usada.
  - Não é cópia do MURA nem da FracAtlas (dhash: mediana de 36 a 57 bits de 256); imagens a até 10 bits de
    alguma do MURA ou da FracAtlas ficam de fora.
Tíbia Sri Lanka (Mendeley wnj7cydgtd, CC BY 4.0, 497 imagens): "Raw data/Fractured" e "Non Fractured" ->
  fratura 1 ou 0 (anormal igual); divisão treino/teste pelo Metadata.csv do próprio conjunto.

Uso:
  python ml/prepara_membro_inferior.py --bonefract <zip> --tibia <zip> --mura-hash <mura_hash.npz> --det <det_v1> --saida D:/UmeroProximalRX/trabalho/membro_inferior
"""
import argparse
import csv
import io
import json
import os
import sys
import time
import zipfile
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np

from casa_bonefrac_mura import dhash, orientacoes

BITS = np.unpackbits(np.arange(256, dtype=np.uint8)[:, None], axis=1).sum(1)


def reduz(g, lado=512):
    k = lado / max(g.shape)
    return cv2.resize(g, (round(g.shape[1] * k), round(g.shape[0] * k)), interpolation=cv2.INTER_AREA) if k < 1 else g


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bonefract', required=True)
    ap.add_argument('--tibia', required=True)
    ap.add_argument('--mura-hash', required=True)
    ap.add_argument('--det', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--reusar-bf', action='store_true', help='não refaz o BoneFract: lista as imagens já gravadas em <saida>/bf')
    a = ap.parse_args()
    # O HD do projeto é FAT32: no máximo ~65 mil entradas por pasta, e nome longo gasta várias. Subpastas e nomes curtos.
    os.makedirs(a.saida, exist_ok=True)
    ref = [np.load(a.mura_hash)['h']]
    fh = []
    for t in json.load(open(os.path.join(a.det, 'anotacoes.json'), encoding='utf-8')):
        if t['base'] == 'FracAtlas':
            p = t['arquivo'] if ':' in t['arquivo'][:3] else os.path.join(a.det, t['arquivo'])
            g = cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_GRAYSCALE)
            if g is not None:
                fh.append(dhash(g))
    ref = np.concatenate(ref + [np.stack(fh)])
    linhas, fora = [], 0

    def grava(g, nome):
        os.makedirs(os.path.join(a.saida, os.path.dirname(nome)), exist_ok=True)
        arq = os.path.join(a.saida, nome)
        if not os.path.isfile(arq):
            for tentativa in range(5):   # o HD externo às vezes recusa por um instante (antivírus)
                try:
                    cv2.imencode('.png', g)[1].tofile(arq)
                    break
                except PermissionError:
                    if tentativa == 4:   # um nome que o HD recusa sempre: a imagem fica de fora
                        print('não gravou %s: fica de fora' % nome, flush=True)
                        return None
                    time.sleep(1 + tentativa)
        return nome

    z = zipfile.ZipFile(a.bonefract)
    nomes = [n for n in z.namelist() if n.endswith('.png')]
    if a.reusar_bf:   # as imagens do BoneFract já foram checadas e gravadas: só refaz a lista
        nomes = []
        for raiz, _, arqs in os.walk(os.path.join(a.saida, 'bf')):
            for f in arqs:
                pos = f.endswith('P.png')
                div = {'tr': 'treino', 'va': 'validacao', 'te': 'teste'}[os.path.basename(raiz)[:2]]
                linhas.append({'arquivo': os.path.relpath(os.path.join(raiz, f), a.saida).replace(os.sep, '/'), 'base': 'BoneFract', 'divisao': div,
                               'fratura': '' if pos else '0', 'anormal': '1' if pos else ''})
    for i, n in enumerate(nomes):
        p = n.split('/')
        divisao = {'train': 'treino', 'valid': 'validacao', 'test': 'teste'}[p[1]]
        pos = p[4] == 'Positive'
        g = cv2.imdecode(np.frombuffer(z.read(n), np.uint8), cv2.IMREAD_GRAYSCALE)
        if g is None:
            continue
        if min(int(BITS[np.bitwise_xor(ref, h[None])].sum(1).min()) for h in (dhash(o) for o in orientacoes(g))) <= 10:
            fora += 1
            continue
        arq = grava(reduz(g), 'bf/%s_%s/%s%s.png' % (p[1][:2], p[2].replace(' ', '')[:5].lower(), p[3].replace('patient', 'p'), 'P' if pos else 'N'))
        if arq is None:
            continue
        linhas.append({'arquivo': arq, 'base': 'BoneFract', 'divisao': divisao,
                       'fratura': '' if pos else '0', 'anormal': '1' if pos else ''})
        if i % 5000 == 0:
            print('BoneFract %d de %d (fora por repetição: %d)' % (i, len(nomes), fora), flush=True)

    z = zipfile.ZipFile(a.tibia)
    meta = [n for n in z.namelist() if n.endswith('Metadata.csv')][0]
    split = {}
    linhas_meta = [l.strip().strip('"').split('\t') for l in z.read(meta).decode('utf-8-sig').splitlines() if l.strip()]   # cada linha vem inteira entre aspas
    cab = [c.strip() for c in linhas_meta[0]]
    for r in linhas_meta[1:]:
        r = dict(zip(cab, (c.strip() for c in r)))
        split[r['X_ray_ID']] = 'teste' if r.get('Dataset_Split', '').lower().startswith('test') else 'treino'
    for n in z.namelist():
        if '/Raw data/' not in n or not n.lower().endswith(('.jpg', '.jpeg', '.png')):
            continue
        frat = '/Fractured/' in n
        if not frat and '/Non Fractured/' not in n:
            continue
        g = cv2.imdecode(np.frombuffer(z.read(n), np.uint8), cv2.IMREAD_GRAYSCALE)
        if g is None:
            continue
        idx = os.path.splitext(os.path.basename(n))[0]
        # o Metadata põe todas as fraturas em treino: 1 paciente em 5 vai para teste (AP e perfil do mesmo paciente juntos)
        div = 'teste' if zlib.crc32(('F' if frat else 'N').encode() + idx.split('_')[0].encode()) % 5 == 0 else 'treino'
        arq = grava(reduz(g), 'tsl/%s%s.png' % ('F' if frat else 'N', idx))
        if arq is None:
            continue
        linhas.append({'arquivo': arq, 'base': 'TibiaSL', 'divisao': div,
                       'fratura': '1' if frat else '0', 'anormal': '1' if frat else '0'})
    with open(os.path.join(a.saida, 'membro_inferior.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=['arquivo', 'base', 'divisao', 'fratura', 'anormal'])
        w.writeheader(); w.writerows(linhas)
    from collections import Counter
    print('fora por repetição (MURA/FracAtlas): %d' % fora)
    for k, v in sorted(Counter((l['base'], l['divisao'], l['fratura'] or '-', l['anormal'] or '-') for l in linhas).items()):
        print('  %s %s fratura=%s anormal=%s: %d' % (k + (v,)))


if __name__ == '__main__':
    main()
