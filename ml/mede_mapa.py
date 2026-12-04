"""O mapa de calor da saída "fratura" aponta a fratura? Mede nas fraturas com caixa marcada (FracAtlas de teste,
limpa e como foto de celular), antes de mostrar qualquer janela no app.

Mapa: a cabeça da rede (norma + fc) aplicada em cada posição do último mapa de traços (14x14 em 448 px), só da
imagem (sem o espelho), como o app vai fazer.
  ponto   o ponto mais quente cai dentro de alguma caixa da fratura (com 5% de folga da imagem)
  janela  o centro de alguma caixa cai dentro de uma janela de lado `--janela` (fração do lado maior) centrada no ponto
  duas    a fratura cai em alguma das duas janelas, nas duas áreas mais quentes (a segunda longe da primeira)
  acaso   o mesmo, para pontos sorteados dentro da anatomia (o que se acertaria sem o mapa)

Uso:
  python ml/mede_mapa.py --det D:/UmeroProximalRX/trabalho/det_v1 --pesos <execucoes>/tem_fratura_v3_tentativa1/melhor.pt
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cv2
import numpy as np
import timm
import torch

from treina_detector import le_itens
from treina_detector_v1 import conjuntos_de_teste
from treina_fratura import quadrado
from treina_tem_fratura_v2 import tensor
from treina_tem_fratura_v3 import caixa_conteudo


def mapa_exato(m, f, saida=1):
    """A nota de "fratura" repartida entre as posições, sem aproximação: a cabeça é média -> LayerNorm -> fc, e a
    LayerNorm é linear quando o desvio vem do vetor médio. Por posição: fc_w . (gamma * (f_ij - média dos canais de f_ij)) / desvio(médio).
    O mapa antigo normalizava cada posição pelo próprio desvio, o que inflava as áreas lisas (diáfise clara, fundo)."""
    p = f.mean(dim=(2, 3))
    desvio = torch.sqrt(p.var(dim=1, unbiased=False) + m.head.norm.eps)[:, None, None]
    w = m.head.fc.weight[saida] * m.head.norm.weight
    return torch.einsum('c,bchw->bhw', w, f - f.mean(dim=1, keepdim=True)) / desvio


def ponto_na_imagem(i, j, n, w, h, lado):
    k = lado / max(w, h)
    ox, oy = (lado - max(1, round(w * k))) // 2, (lado - max(1, round(h * k))) // 2
    return ((j + 0.5) * lado / n - ox) / k, ((i + 0.5) * lado / n - oy) / k


def acerta(x, y, caixas, w, h, janela):
    f = 0.05 * max(w, h)
    ponto = any(b[0] - f <= x <= b[2] + f and b[1] - f <= y <= b[3] + f for b in caixas)
    m = janela * max(w, h) / 2
    jan = any(abs((b[0] + b[2]) / 2 - x) <= m and abs((b[1] + b[3]) / 2 - y) <= m for b in caixas)
    return ponto, jan


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--det', required=True)
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--janela', type=float, default=0.3)
    ap.add_argument('--mapa', choices=('exato', 'norma_local'), default='exato')
    a = ap.parse_args()
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    m = timm.create_model('convnext_tiny.in12k_ft_in1k', pretrained=False, num_classes=6)
    m.load_state_dict(torch.load(a.pesos, map_location='cpu', weights_only=True))
    m = m.to(dev).eval()
    cj = conjuntos_de_teste(le_itens(a.det))
    rng = np.random.default_rng(0)
    for nome in ('teste_FracAtlas', 'teste_FracAtlas_foto_celular'):
        itens = [t for t in cj[nome] if t['fratura'] and t.get('caixas')]
        r = {'ponto': [], 'janela': [], 'acaso_ponto': [], 'acaso_janela': []}
        por_regiao = {}
        for t in itens:
            img = cv2.imdecode(t['bytes'], cv2.IMREAD_GRAYSCALE)
            h, w = img.shape
            with torch.no_grad():
                f = m.forward_features(tensor([quadrado(img, 448)]).to(dev)).float()
                z = mapa_exato(m, f)[0].cpu().numpy() if a.mapa == 'exato' else m.head.fc(m.head.norm(f).permute(0, 2, 3, 1))[0, :, :, 1].cpu().numpy()
            i, j = np.unravel_index(int(np.argmax(z)), z.shape)
            x, y = ponto_na_imagem(i, j, z.shape[0], w, h, 448)
            p, jn = acerta(x, y, t['caixas'], w, h, a.janela)
            r['ponto'].append(p); r['janela'].append(jn)
            z2 = z.copy(); z2[max(0, i - 2):i + 3, max(0, j - 2):j + 3] = -np.inf   # a segunda área, longe da primeira
            i2, j2 = np.unravel_index(int(np.argmax(z2)), z2.shape)
            x2, y2 = ponto_na_imagem(i2, j2, z.shape[0], w, h, 448)
            r.setdefault('duas', []).append(jn or acerta(x2, y2, t['caixas'], w, h, a.janela)[1])
            c = caixa_conteudo(img)
            xa, ya = rng.uniform(c[0], c[2]), rng.uniform(c[1], c[3])
            pa, ja = acerta(xa, ya, t['caixas'], w, h, a.janela)
            r['acaso_ponto'].append(pa); r['acaso_janela'].append(ja)
            r.setdefault('acaso_duas', []).append(ja or acerta(rng.uniform(c[0], c[2]), rng.uniform(c[1], c[3]), t['caixas'], w, h, a.janela)[1])
            reg = t.get('regiao', '?').split(',')[0] or '?'
            por_regiao.setdefault(reg, []).append(jn)
        print('%s: %d fraturas com caixa | ponto quente sobre a fratura %.0f%% (acaso %.0f%%) | fratura dentro da janela de %.0f%% %.0f%% (acaso %.0f%%)'
              % (nome, len(itens), 100 * np.mean(r['ponto']), 100 * np.mean(r['acaso_ponto']), 100 * a.janela, 100 * np.mean(r['janela']), 100 * np.mean(r['acaso_janela'])))
        print('   duas janelas (as duas áreas mais quentes): %.0f%% (acaso %.0f%%)' % (100 * np.mean(r['duas']), 100 * np.mean(r['acaso_duas'])))
        print('   janela por região: ' + ', '.join('%s %d/%d' % (k, sum(v), len(v)) for k, v in sorted(por_regiao.items())))


if __name__ == '__main__':
    main()
