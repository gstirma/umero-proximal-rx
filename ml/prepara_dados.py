"""Prepara as imagens de treino a partir do manifesto, lendo direto dos .zip no HD externo.

Cada imagem vira um JPEG em tons de cinza com o lado maior em 768 pixels. A divisão em treino, validação e teste
é feita por grupo, para que cópias da mesma radiografia (versões aumentadas ou duplicadas) nunca caiam em divisões
diferentes.

Uso:
  python ml/prepara_dados.py D:/UmeroProximalRX/trabalho/manifesto_ombro_umero.csv D:/UmeroProximalRX/datasets D:/UmeroProximalRX/trabalho/treino_v0
  (acrescente --com-bonefract para incluir a região "braço" do BoneFract)
"""
import collections
import csv
import hashlib
import os
import sys
import zipfile

import cv2
import numpy as np

LADO = 768


def grupo_de(base, membro):
    nome = membro.split('/')[-1]
    if base == 'BoneFrac-Zenodo':
        return nome.split('.rf.')[0]          # versões aumentadas do Roboflow dividem o mesmo prefixo
    if base == 'BoneFract':
        partes = membro.split('/')
        return partes[3] if len(partes) > 3 else nome   # pasta do paciente
    return nome.rsplit('.', 1)[0]


def assinatura(img):
    """Assinatura grosseira (16 x 16, acima ou abaixo da média) para achar cópias da mesma imagem."""
    p = cv2.resize(img, (16, 16), interpolation=cv2.INTER_AREA)
    return ((p > p.mean()).astype(np.uint8)).tobytes()


def divisao_de(chave):
    h = int(hashlib.md5(chave.encode('utf-8')).hexdigest(), 16) % 100
    return 'treino' if h < 70 else ('validacao' if h < 85 else 'teste')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    com_bonefract = '--com-bonefract' in sys.argv
    manifesto, raiz, saida = args[0], args[1], args[2]
    linhas = list(csv.DictReader(open(manifesto, encoding='utf-8-sig')))
    if not com_bonefract:
        linhas = [r for r in linhas if r['base'] != 'BoneFract']
    os.makedirs(os.path.join(saida, 'imagens'), exist_ok=True)

    zips, casos, vistos, falhas = {}, [], {}, 0
    contador = collections.Counter()
    for r in linhas:
        z = zips.get(r['arquivo_zip'])
        if z is None:
            z = zips[r['arquivo_zip']] = zipfile.ZipFile(os.path.join(raiz, r['arquivo_zip']))
        try:
            img = cv2.imdecode(np.frombuffer(z.read(r['membro']), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        except Exception:
            img = None
        if img is None or min(img.shape[:2]) < 32:
            falhas += 1
            continue
        h, w = img.shape[:2]
        k = LADO / max(h, w)
        red = cv2.resize(img, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        grupo = r['base'] + '|' + grupo_de(r['base'], r['membro'])
        sig = assinatura(red)
        grupo = vistos.setdefault(sig, grupo)         # cópia de uma imagem já vista herda o grupo dela
        contador[r['base']] += 1
        pasta = os.path.join(saida, 'imagens', r['base'])
        os.makedirs(pasta, exist_ok=True)
        rel = 'imagens/%s/%05d.jpg' % (r['base'], contador[r['base']])
        ok, buf = cv2.imencode('.jpg', red, [cv2.IMWRITE_JPEG_QUALITY, 92])
        buf.tofile(os.path.join(saida, rel))
        casos.append({'arquivo': rel, 'base': r['base'], 'regiao': r['regiao'], 'fratura': r['fratura'], 'grupo': grupo,
                      'divisao': divisao_de(grupo), 'largura_original': w, 'altura_original': h, 'obs': r['obs'], 'origem': r['membro']})

    with open(os.path.join(saida, 'casos.csv'), 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list(casos[0].keys()))
        w.writeheader()
        w.writerows(casos)

    print('imagens gravadas:', len(casos), '| falhas de leitura:', falhas, '| grupos:', len({c['grupo'] for c in casos}))
    herdados = sum(1 for c in casos if not c['grupo'].startswith(c['base'] + '|'))
    print('imagens idênticas a outra de base diferente:', herdados)
    tab = collections.Counter((c['base'], c['divisao'], c['fratura']) for c in casos)
    for base in sorted({c['base'] for c in casos}):
        print('  %-22s' % base + ' | '.join('%s %d/%d' % (d, tab[(base, d, '1')], tab[(base, d, '0')]) for d in ('treino', 'validacao', 'teste')) + '   (com fratura/sem fratura)')
    lados = np.array([min(c['largura_original'], c['altura_original']) for c in casos])
    print('lado menor original: mediana %d | abaixo de 600 pixels: %.0f%%' % (np.median(lados), 100 * (lados < 600).mean()))


if __name__ == '__main__':
    main()
