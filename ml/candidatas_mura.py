"""Separa no MURA as candidatas a fratura de úmero proximal (ombro e úmero), para os especialistas confirmarem.

Para cada imagem de ombro e de úmero: a nota do detector de fratura v1, a caixa mais forte e um sinal de metal
(placa, parafuso, prótese), que no MURA conta como "anormal" sem ser fratura aguda. Junta por estudo (paciente e
exame) e ordena: estudos anormais sem metal e com nota alta primeiro.

Saída em <pasta>/candidatas_umero.csv (uma linha por estudo) e <pasta>/imagens_ombro_umero.csv (uma por imagem).
Uso:
  python ml/candidatas_mura.py D:/UmeroProximalRX/datasets/mura/MURA-v1.1_files.zip <execucoes>/detector_v1/melhor.pt D:/UmeroProximalRX/trabalho/mura
"""
import collections
import csv
import os
import re
import sys
import time
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np
import torch

from treina_detector_v1 import modelo_v1

RE = re.compile(r'(train|valid)/XR_(SHOULDER|HUMERUS)/(patient\d+)/(study\d+)_(positive|negative)/(image\d+)\.png$')


def metal(g):
    """Fração da imagem coberta por áreas grandes e muito brancas (metal satura a radiografia)."""
    _, b = cv2.threshold(g, 245, 255, cv2.THRESH_BINARY)
    n, lab, st, _ = cv2.connectedComponentsWithStats(b, 8)
    area = sum(int(st[i, cv2.CC_STAT_AREA]) for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= 0.002 * g.size
               and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) >= 0.08 * max(g.shape))
    return area / g.size


def main():
    zarq, pesos, pasta = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(pasta, exist_ok=True)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    m = modelo_v1(dev)
    m.load_state_dict(torch.load(pesos, map_location=dev, weights_only=True))
    m.eval()
    z = zipfile.ZipFile(zarq)
    alvo = [(i, RE.search(i.filename)) for i in z.infolist()]
    alvo = [(i, r) for i, r in alvo if r]
    print('imagens de ombro e úmero:', len(alvo), flush=True)
    t0, linhas, lote = time.time(), [], []

    def roda(lote):
        with torch.no_grad(), torch.autocast('cuda', enabled=dev.type == 'cuda'):
            res = m([torch.from_numpy(g).float().div_(255).unsqueeze(0).repeat(3, 1, 1).to(dev) for _, _, g, _ in lote])
        for (info, r, g, k), x in zip(lote, res):
            s = x['scores'].float().cpu().numpy(); b = x['boxes'].float().cpu().numpy() / k
            linhas.append({'arquivo': info.filename, 'divisao': r.group(1), 'regiao': r.group(2), 'paciente': r.group(3), 'estudo': r.group(4),
                           'rotulo': r.group(5), 'imagem': r.group(6), 'nota': round(float(s.max()) if len(s) else 0.0, 4),
                           'caixa': ' '.join('%.0f' % v for v in b[0]) if len(s) else '', 'metal': round(metal(g), 4)})

    for info, r in alvo:
        g = cv2.imdecode(np.frombuffer(z.read(info), np.uint8), cv2.IMREAD_GRAYSCALE)
        if g is None:
            continue
        k = 768 / max(g.shape)
        g = cv2.resize(g, (max(1, round(g.shape[1] * k)), max(1, round(g.shape[0] * k))), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        lote.append((info, r, g, k))
        if len(lote) == 8:
            roda(lote); lote = []
            if len(linhas) % 800 == 0:
                print('  %d imagens em %.0f s' % (len(linhas), time.time() - t0), flush=True)
    if lote:
        roda(lote)
    with open(os.path.join(pasta, 'imagens_ombro_umero.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0])); w.writeheader(); w.writerows(linhas)

    est = collections.OrderedDict()
    for l in linhas:
        e = est.setdefault((l['divisao'], l['regiao'], l['paciente'], l['estudo']), {'rotulo': l['rotulo'], 'imagens': 0, 'nota_max': 0.0, 'metal_max': 0.0, 'melhor_imagem': ''})
        e['imagens'] += 1
        if l['nota'] > e['nota_max']:
            e['nota_max'], e['melhor_imagem'] = l['nota'], l['arquivo']
        e['metal_max'] = max(e['metal_max'], l['metal'])
    saida = []
    for (dv, rg, pac, st), e in est.items():
        com_metal = e['metal_max'] >= 0.004
        saida.append({'divisao': dv, 'regiao': rg, 'paciente': pac, 'estudo': st, 'rotulo_mura': e['rotulo'], 'imagens': e['imagens'],
                      'nota_detector': round(e['nota_max'], 4), 'metal': int(com_metal), 'melhor_imagem': e['melhor_imagem'],
                      'candidata': int(e['rotulo'] == 'positive' and not com_metal)})
    saida.sort(key=lambda x: (-x['candidata'], -x['nota_detector']))
    with open(os.path.join(pasta, 'candidatas_umero.csv'), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(saida[0])); w.writeheader(); w.writerows(saida)
    c = collections.Counter((x['regiao'], x['rotulo_mura'], x['metal']) for x in saida)
    print('estudos:', len(saida))
    for rg in ('SHOULDER', 'HUMERUS'):
        print('  %-8s anormais: %d (com metal %d) | normais: %d (com metal %d)' % (rg, c[(rg, 'positive', 0)] + c[(rg, 'positive', 1)], c[(rg, 'positive', 1)],
                                                                             c[(rg, 'negative', 0)] + c[(rg, 'negative', 1)], c[(rg, 'negative', 1)]))
    cand = [x for x in saida if x['candidata']]
    for corte in (0.075, 0.226, 0.5):
        print('  candidatas (anormal, sem metal) com nota >= %.3f: %d de %d' % (corte, sum(x['nota_detector'] >= corte for x in cand), len(cand)))
    neg = [x for x in saida if x['rotulo_mura'] == 'negative']
    print('  normais com nota >= 0.075 (alarme falso no corte de triagem): %d de %d' % (sum(x['nota_detector'] >= 0.075 for x in neg), len(neg)))
    print('tempo %.1f min' % ((time.time() - t0) / 60))


if __name__ == '__main__':
    main()
