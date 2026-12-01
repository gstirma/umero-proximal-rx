"""Reavalia v1 e v0 com o corte escolhido só na validação da FracAtlas.

No treino, o corte de triagem foi escolhido na validação de adultos, onde a Bone Frac (que o v1 viu no
treino) pesa muito: o corte saiu alto demais para imagens de outras origens. Aqui o corte das duas
versões vem só das radiografias de validação da FracAtlas, que nenhuma das duas usou para aprender.

Uso:
  python ml/avalia_detector_v1.py --dados D:/UmeroProximalRX/trabalho/det_v1 --v1 <execucoes>/detector_v1/melhor.pt --v0 <execucoes>/detector_v0/melhor.pt --saida <execucoes>/detector_v1/reavaliacao.json
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import torch

from treina_detector import detecta, le_itens
from treina_detector_v1 import conjuntos_de_teste, cortes, mede, modelo_v0, modelo_v1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--v1', required=True)
    ap.add_argument('--v0', required=True)
    ap.add_argument('--saida', required=True)
    a = ap.parse_args()
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    itens = le_itens(a.dados)
    va_fa = [t for t in itens if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas']
    cj = conjuntos_de_teste(itens)
    m1 = modelo_v1(dev)
    m1.load_state_dict(torch.load(a.v1, map_location=dev, weights_only=True))
    res = {}
    for nome_m, m in (('v1', m1), ('v0', modelo_v0(dev, a.v0))):
        cs = cortes(va_fa, detecta(m, va_fa, dev))
        res[nome_m] = {'cortes': cs, 'conjuntos': {n: mede(c, detecta(m, c, dev), cs) for n, c in cj.items() if c}}
    json.dump(res, open(a.saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    def f(v):
        return '  -  ' if v is None else '%.3f' % v
    for nome_m, r in res.items():
        print('\n%s | corte de triagem %.3f | corte de equilíbrio %.3f (escolhidos na validação da FracAtlas, n=%d)' % (nome_m, r['cortes']['triagem'], r['cortes']['equilibrio'], len(va_fa)))
        for nome, x in r['conjuntos'].items():
            print('  %-30s n %4d | fx %4d | AUC %s | triagem: sens %s espec %s | equilíbrio: sens %s espec %s' % (
                nome, x['n'], x['com_fratura'], f(x['auc']), f(x['sens_triagem']), f(x['espec_triagem']), f(x['sens_equilibrio']), f(x['espec_equilibrio'])))


if __name__ == '__main__':
    main()
