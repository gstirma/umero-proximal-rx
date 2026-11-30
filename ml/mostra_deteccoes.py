"""Monta folhas de exemplos do detector: a radiografia, a caixa marcada pela base (verde) e a caixa do modelo (laranja).

Lê predicoes.json e metricas.json gravados por treina_detector.py. Sorteia as imagens com semente fixa,
sem escolher as que ficaram bonitas: metade com fratura, metade sem.

Uso: python ml/mostra_deteccoes.py --dados D:/UmeroProximalRX/trabalho/det_v0 --execucao C:/.../execucoes/detector_v0 --saida <pasta>
"""
import argparse, json, os, random

import cv2
import numpy as np

VERDE, LARANJA, CINZA = (110, 220, 120), (40, 160, 255), (235, 235, 235)


def desenha(img, marcadas, caixas, notas, corte, lado):
    h, w = img.shape[:2]
    k = lado / max(h, w)
    out = cv2.cvtColor(cv2.resize(img, (max(1, round(w * k)), max(1, round(h * k))), interpolation=cv2.INTER_AREA), cv2.COLOR_GRAY2BGR)
    for x1, y1, x2, y2 in marcadas:
        cv2.rectangle(out, (round(x1 * k), round(y1 * k)), (round(x2 * k), round(y2 * k)), VERDE, 2)
    for (x1, y1, x2, y2), n in zip(caixas, notas):
        if n < corte:
            continue
        p = (round(x1 * k), round(y1 * k))
        cv2.rectangle(out, p, (round(x2 * k), round(y2 * k)), LARANJA, 2)
        cv2.putText(out, '%d%%' % round(n * 100), (p[0] + 3, max(14, p[1] - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, LARANJA, 2, cv2.LINE_AA)
    quadro = np.full((lado, lado, 3), 14, np.uint8)
    y0, x0 = (lado - out.shape[0]) // 2, (lado - out.shape[1]) // 2
    quadro[y0:y0 + out.shape[0], x0:x0 + out.shape[1]] = out
    return quadro


def folha(itens, dados, corte, titulo, destino, lado=360, colunas=4):
    linhas = (len(itens) + colunas - 1) // colunas
    tela = np.full((linhas * (lado + 26) + 34, colunas * lado, 3), 14, np.uint8)
    cv2.putText(tela, titulo, (10, 23), cv2.FONT_HERSHEY_SIMPLEX, 0.62, CINZA, 1, cv2.LINE_AA)
    for i, t in enumerate(itens):
        caminho = t['arquivo'] if ':' in t['arquivo'][:3] else os.path.join(dados, t['arquivo'])
        img = cv2.imdecode(np.fromfile(caminho, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is None:
            continue
        x, y = (i % colunas) * lado, 34 + (i // colunas) * (lado + 26)
        tela[y + 26:y + 26 + lado, x:x + lado] = desenha(img, t['caixas_marcadas'], t['caixas'], t['notas'], corte, lado)
        maior = max(t['notas']) if t['notas'] else 0.0
        acerto = (maior >= corte) == bool(t['fratura'])
        texto = ('com fratura' if t['fratura'] else 'sem fratura') + ' | modelo %d%%' % round(maior * 100) + (' | certo' if acerto else ' | ERRO')
        cv2.putText(tela, texto, (x + 6, y + 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, CINZA if acerto else (90, 90, 255), 1, cv2.LINE_AA)
    cv2.imencode('.jpg', tela, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tofile(destino)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--execucao', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--por_folha', type=int, default=12)
    ap.add_argument('--semente', type=int, default=7)
    a = ap.parse_args()
    pred = json.load(open(os.path.join(a.execucao, 'predicoes.json'), encoding='utf-8'))
    corte = json.load(open(os.path.join(a.execucao, 'metricas.json'), encoding='utf-8'))['corte_escolhido_na_validacao']
    os.makedirs(a.saida, exist_ok=True)
    rng = random.Random(a.semente)
    for nome, itens in pred.items():
        com = [t for t in itens if t['fratura']]
        sem = [t for t in itens if not t['fratura']]
        n_com = min(len(com), a.por_folha if not sem else a.por_folha // 2)
        escolha = rng.sample(com, n_com) + rng.sample(sem, min(len(sem), a.por_folha - n_com))
        destino = os.path.join(a.saida, 'exemplos_%s.jpg' % nome)
        folha(escolha, a.dados, corte, '%s | verde: marcada pela base | laranja: modelo (corte %d%%)' % (nome, round(corte * 100)), destino)
        print('%s: %d imagens -> %s' % (nome, len(escolha), destino))


if __name__ == '__main__':
    main()
