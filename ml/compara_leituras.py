"""Compara jeitos de ler a foto com o mesmo modelo, sem treinar de novo:
  inteira          só a foto inteira
  caixa            a maior nota entre a inteira e o recorte da caixa (quando a caixa cobre menos de 75%)
  grade            a maior nota entre a inteira e 4 pedaços sobrepostos (2x2, cada um com 60% da largura e da altura)
  tela             a maior entre a inteira e o recorte sem aprendizado (ml/recorte_tela.py)
  caixa_tela       a maior entre a inteira, a caixa e o recorte sem aprendizado
O corte de triagem de cada jeito sai da validação da FracAtlas (limpa + como foto de tela): 90% das fraturas.
Mede nos mesmos testes do treino (limpos, foto de tela simulada, OrthoFrac-XR) e, se dadas, em fotos reais.

Uso:
  python ml/compara_leituras.py --det D:/UmeroProximalRX/trabalho/det_v1 --pesos <execucoes>/tem_fratura_v3/melhor.pt [--fotos a.jpg b.jpg ...]
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np
import timm
import torch

from treina_detector import le_itens
from treina_detector_v1 import conjuntos_de_teste
from recorte_tela import recorte_tela
from treina_fratura import auc, quadrado
from treina_tem_fratura_v2 import de_det, tensor
from treina_tem_fratura_v3 import DUAS, caixa_na_imagem, corte_triagem, le_imagens, notas_torch, versao_tela

GRADE = 0.6


def pedacos(w, h):
    """Os 4 pedaços da grade: (x, y, largura, altura)."""
    pw, ph = round(w * GRADE), round(h * GRADE)
    return [(x, y, pw, ph) for y in (0, h - ph) for x in (0, w - pw)]


MAPA = None   # função quadrados -> mapa 14x14 da saída "fratura" (posto em main)
JANELAS = (0.5, 0.65)


def janela_mapa(mapa, w, h, lado, frac):
    """Janela (x, y, largura, altura) na imagem, centrada no ponto mais suspeito do mapa, com `frac` de cada lado."""
    n = mapa.shape[0]
    i, j = np.unravel_index(int(np.argmax(mapa)), mapa.shape)
    k = lado / max(w, h)
    ox, oy = (lado - max(1, round(w * k))) // 2, (lado - max(1, round(h * k))) // 2
    cx, cy = ((j + 0.5) * lado / n - ox) / k, ((i + 0.5) * lado / n - oy) / k
    pw, ph = round(w * frac), round(h * frac)
    x = int(min(max(0, cx - pw / 2), w - pw)); y = int(min(max(0, cy - ph / 2), h - ph))
    return x, y, pw, ph


def le(notas, imgs, lado=448):
    """Notas de cada jeito para uma lista de imagens em cinza."""
    quads0 = [quadrado(i, lado) for i in imgs]
    _, p1, cx = notas(quads0)
    extra = {}
    if MAPA is not None:
        mapas = MAPA(quads0)
        for frac in JANELAS:
            js = [janela_mapa(m, im.shape[1], im.shape[0], lado, frac) for m, im in zip(mapas, imgs)]
            pj = notas([quadrado(im[y:y + ph, x:x + pw], lado) for im, (x, y, pw, ph) in zip(imgs, js)])[1]
            extra['mapa%d' % round(frac * 100)] = np.maximum(p1, pj)
    pc = p1.copy()
    cortes, quem = [], []
    for j, (im, b) in enumerate(zip(imgs, cx)):
        h, w = im.shape
        x1, y1, x2, y2 = caixa_na_imagem(b, w, h, lado, DUAS['margem'])
        if (x2 - x1) * (y2 - y1) / (w * h) < DUAS['limiar_area'] and x2 - x1 >= 16 and y2 - y1 >= 16:
            cortes.append(im[int(y1):int(np.ceil(y2)), int(x1):int(np.ceil(x2))]); quem.append(j)
    if cortes:
        pc[quem] = notas([quadrado(c, lado) for c in cortes])[1]
    pg = np.zeros(len(imgs), np.float32)
    quads = []
    for im in imgs:
        h, w = im.shape
        quads += [quadrado(im[y:y + ph, x:x + pw], lado) for x, y, pw, ph in pedacos(w, h)]
    pt = notas(quads)[1].reshape(len(imgs), 4).max(axis=1)
    pg = np.maximum(p1, pt)
    # recorte sem aprendizado (ml/recorte_tela.py): o visor escuro e, dentro dele, a radiografia
    ph = p1.copy()
    cortes, quem = [], []
    for j, im in enumerate(imgs):
        r = recorte_tela(im)
        if r:
            x1, y1, x2, y2 = r
            cortes.append(im[int(y1):int(np.ceil(y2)), int(x1):int(np.ceil(x2))]); quem.append(j)
    if cortes:
        ph[quem] = notas([quadrado(c, lado) for c in cortes])[1]
    return {'inteira': p1, 'caixa': np.maximum(p1, pc), 'grade': pg, 'tela': np.maximum(p1, ph), **extra}


def le_itens_todos(notas, itens, lote=24):
    out, imgs = {}, []
    def junta(r):
        for k, v in r.items():
            out.setdefault(k, []).append(v)
    for im in le_imagens(itens):
        imgs.append(im)
        if len(imgs) == lote:
            junta(le(notas, imgs)); imgs = []
    if imgs:
        junta(le(notas, imgs))
    return {k: np.concatenate(v) for k, v in out.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--det', required=True)
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--fotos', nargs='*', default=[])
    ap.add_argument('--saida')
    a = ap.parse_args()
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    m = timm.create_model('convnext_tiny.in12k_ft_in1k', pretrained=False, num_classes=6)
    m.load_state_dict(torch.load(a.pesos, map_location='cpu', weights_only=True))
    m = m.to(dev).to(memory_format=torch.channels_last)
    notas = notas_torch(m, dev)

    @torch.no_grad()
    def mapa(quads):   # mapa da saída "fratura": a cabeça (norma + fc) aplicada em cada posição do último mapa de traços
        m.eval()
        x = tensor(quads).to(dev).contiguous(memory_format=torch.channels_last)
        with torch.autocast('cuda', enabled=dev.type == 'cuda'):
            f = m.forward_features(x).float()
        z = m.head.fc(m.head.norm(f).permute(0, 2, 3, 1))[..., 1]
        return z.cpu().numpy()
    global MAPA
    MAPA = mapa
    itens = le_itens(a.det)
    va = de_det([t for t in itens if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas'])
    va = va + versao_tela(va, 4242)
    yv = np.array([t['fratura'] for t in va])
    rv = le_itens_todos(notas, va)
    cortes = {k: corte_triagem(yv, s) for k, s in rv.items()}
    cj = conjuntos_de_teste(itens)
    testes = {n: de_det(cj[n]) for n in ('teste_FracAtlas', 'teste_FracAtlas_ombro', 'externo_OrthoFrac-XR')}
    testes['teste_FracAtlas_foto_de_tela'] = versao_tela(testes['teste_FracAtlas'], 777)
    testes['externo_OrthoFrac-XR_foto_de_tela'] = versao_tela(testes['externo_OrthoFrac-XR'], 778)
    res = {'cortes': cortes, 'testes': {}, 'fotos': {}}
    print('cortes (validação): ' + ', '.join('%s %.4f' % kv for kv in cortes.items()))
    for nome, c in testes.items():
        y = np.array([t['fratura'] for t in c])
        r = le_itens_todos(notas, c)
        res['testes'][nome] = {k: {'auc': auc(y, s), 'sens': float((s[y == 1] >= cortes[k]).mean()), 'espec': float((s[y == 0] < cortes[k]).mean())} for k, s in r.items()}
        print('\n%s (n %d, %d com fratura)' % (nome, len(y), int(y.sum())))
        for k, x in res['testes'][nome].items():
            print('   %-12s AUC %.3f | sens %.3f espec %.3f' % (k, x['auc'], x['sens'], x['espec']))
    for f in a.fotos:
        img = cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_GRAYSCALE)
        r = le(notas, [img])
        rt = recorte_tela(img)
        if rt:
            h, w = img.shape
            print('   recorte_tela: x %.0f%%-%.0f%%, y %.0f%%-%.0f%%' % (100 * rt[0] / w, 100 * rt[2] / w, 100 * rt[1] / h, 100 * rt[3] / h))
        res['fotos'][os.path.basename(os.path.dirname(f)) + '/' + os.path.basename(f)[:6]] = {k: float(v[0]) for k, v in r.items()}
        print('foto real %s: ' % os.path.basename(f)[:6] + ' | '.join('%s %.4f (%s)' % (k, v[0], 'ALERTA' if v[0] >= cortes[k] else 'sem alerta') for k, v in r.items()))
    if a.saida:
        json.dump(res, open(a.saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
