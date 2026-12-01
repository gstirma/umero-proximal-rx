"""Monta um lote de estudos do MURA (ombro e úmero, marcados como anormais por Stanford) para o responsável ler.

Ordem: a nota do detector de fratura (ml/candidatas_mura.py), da maior para a menor, para as fraturas mais
prováveis virem primeiro. Cada estudo vira um caso de treino com todas as suas imagens (AP, perfil, axilar...).
Os códigos continuam de um lote para o outro (MUR-0001, MUR-0002...), e os estudos já usados não se repetem.

Saída: <pasta>/loteN/imagens/MUR-xxxx_k.jpg e <pasta>/loteN/rotulos.csv (codigo, origem, regiao, imagens, classe_base, obs, nota_detector).
Depois: python tools/base_externa.py para-cloudflare <pasta>/loteN --nome "MURA (Stanford)" --restrito

Uso:
  python ml/lote_mura_leitura.py D:/UmeroProximalRX/datasets/mura/MURA-v1.1_files.zip D:/UmeroProximalRX/trabalho/mura/candidatas_umero.csv D:/UmeroProximalRX/datasets/mura/leitura --n 300
"""
import argparse
import csv
import glob
import os
import re
import zipfile

import cv2
import numpy as np

LADO = 1024


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zip')
    ap.add_argument('candidatas')
    ap.add_argument('pasta')
    ap.add_argument('--n', type=int, default=300)
    a = ap.parse_args()
    feitos, ultimo = set(), 0
    for arq in glob.glob(os.path.join(a.pasta, 'lote*', 'rotulos.csv')):
        for r in csv.DictReader(open(arq, encoding='utf-8')):
            feitos.add(r['origem'])
            ultimo = max(ultimo, int(r['codigo'].split('-')[1]))
    lote = 1 + len(glob.glob(os.path.join(a.pasta, 'lote*')))
    saida = os.path.join(a.pasta, 'lote%d' % lote)
    os.makedirs(os.path.join(saida, 'imagens'), exist_ok=True)

    cand = [c for c in csv.DictReader(open(a.candidatas, encoding='utf-8')) if c['rotulo_mura'] == 'positive']
    cand.sort(key=lambda c: -float(c['nota_detector']))
    z = zipfile.ZipFile(a.zip)
    por_estudo = {}
    for info in z.infolist():
        m = re.search(r'^(train|valid)/XR_(SHOULDER|HUMERUS)/(patient\d+)/(study\d+_positive)/(image\d+)\.png$', info.filename)
        if m:
            por_estudo.setdefault('%s/%s/%s/%s' % m.groups()[:4], []).append(info)
    linhas, n = [], ultimo
    for c in cand:
        origem = '%s/%s/%s/%s_positive' % (c['divisao'], c['regiao'], c['paciente'], c['estudo'])
        if origem in feitos or origem not in por_estudo:
            continue
        n += 1
        cod = 'MUR-%04d' % n
        nomes = []
        for k, info in enumerate(sorted(por_estudo[origem], key=lambda i: i.filename), 1):
            g = cv2.imdecode(np.frombuffer(z.read(info), np.uint8), cv2.IMREAD_GRAYSCALE)
            if g is None:
                continue
            f = LADO / max(g.shape)
            if f < 1:
                g = cv2.resize(g, (max(1, round(g.shape[1] * f)), max(1, round(g.shape[0] * f))), interpolation=cv2.INTER_AREA)
            nome = '%s_%d.jpg' % (cod, k)
            cv2.imencode('.jpg', g, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tofile(os.path.join(saida, 'imagens', nome))
            nomes.append(nome)
        regiao = 'ombro' if c['regiao'] == 'SHOULDER' else 'úmero'
        linhas.append({'codigo': cod, 'origem': origem, 'regiao': regiao, 'imagens': '|'.join(nomes), 'classe_base': '',
                       'obs': 'MURA, exame de %s marcado como anormal por Stanford; %d imagens.' % (regiao, len(nomes)), 'nota_detector': c['nota_detector']})
        if len(linhas) >= a.n:
            break
    with open(os.path.join(saida, 'rotulos.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0])); w.writeheader(); w.writerows(linhas)
    imgs = sum(len(l['imagens'].split('|')) for l in linhas)
    print('%s: %d estudos (%s a %s), %d imagens; ombro %d, úmero %d' % (saida, len(linhas), linhas[0]['codigo'], linhas[-1]['codigo'], imgs,
                                                                      sum(l['regiao'] == 'ombro' for l in linhas), sum(l['regiao'] != 'ombro' for l in linhas)))


if __name__ == '__main__':
    main()
