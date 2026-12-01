"""Exporta o modelo "Tem fratura?" v2 para ONNX, comprime (int8) e confere que os acertos não mudaram.

Gera em <saida>: modelo.onnx (float32), modelo_int8.onnx (comprimido) e info.json, com o corte de triagem
recalculado no modelo comprimido (90% das fraturas na validação da FracAtlas), igual ao que o app vai usar.
A entrada é a do app: um lote de imagens 448x448, cinza repetido em 3 canais, normalizado; o app roda a imagem
e o espelho e tira a média da probabilidade de "fratura" (saída 1).

Uso:
  python ml/exporta_tem_fratura.py --pesos <execucoes>/tem_fratura_v2/melhor.pt --det D:/UmeroProximalRX/trabalho/det_v1 --saida <execucoes>/tem_fratura_v2/onnx
"""
import argparse
import hashlib
import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
import onnxruntime as ort
import timm
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic

from treina_detector import le_itens
from treina_detector_v1 import conjuntos_de_teste
from treina_fratura import auc, quadrado
from treina_tem_fratura_v2 import DESVIO, MEDIA, de_det

import cv2


def entrada(itens, lado):
    for t in itens:
        img = cv2.imdecode(t['bytes'], cv2.IMREAD_GRAYSCALE)
        x = (quadrado(img, lado).astype(np.float32) / 255.0 - MEDIA) / DESVIO
        x = np.repeat(x[None, None], 3, axis=1)
        yield np.concatenate([x, x[:, :, :, ::-1]], axis=0).astype(np.float32)   # a imagem e o espelho, num lote de 2


def prob(sess, itens, lado):
    nome = sess.get_inputs()[0].name
    out = []
    for x in entrada(itens, lado):
        lg = sess.run(None, {nome: x})[0]
        out.append(float((1 / (1 + np.exp(-lg[:, 1]))).mean()))
    return np.array(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--det', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--modelo', default='convnext_tiny.in12k_ft_in1k')
    ap.add_argument('--lado', type=int, default=448)
    a = ap.parse_args()
    os.makedirs(a.saida, exist_ok=True)
    m = timm.create_model(a.modelo, pretrained=False, num_classes=2)
    m.load_state_dict(torch.load(a.pesos, map_location='cpu', weights_only=True))
    m.eval()
    f32, i8 = os.path.join(a.saida, 'modelo.onnx'), os.path.join(a.saida, 'modelo_int8.onnx')
    torch.onnx.export(m, torch.zeros(2, 3, a.lado, a.lado), f32, input_names=['imagem'], output_names=['logits'],
                      dynamic_axes={'imagem': {0: 'lote'}, 'logits': {0: 'lote'}}, opset_version=17, dynamo=False)
    quantize_dynamic(f32, i8, weight_type=QuantType.QInt8)
    print('tamanhos: float32 %.1f MB | int8 %.1f MB' % (os.path.getsize(f32) / 1e6, os.path.getsize(i8) / 1e6), flush=True)

    itens = le_itens(a.det)
    va = de_det([t for t in itens if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas'])
    cj = conjuntos_de_teste(itens)
    so = ort.SessionOptions(); so.intra_op_num_threads = 8
    res = {}
    for nome, arq in (('float32', f32), ('int8', i8)):
        s = ort.InferenceSession(arq, so, providers=['CPUExecutionProvider'])
        t0 = time.time()
        pv = prob(s, va, a.lado)
        yv = np.array([t['fratura'] for t in va])
        pos = np.sort(pv[yv == 1])
        corte = float(pos[int(math.floor(0.10 * len(pos)))])
        r = {'corte_triagem': corte, 'auc_validacao': auc(yv, pv), 'tempo_por_imagem_s': (time.time() - t0) / len(va), 'conjuntos': {}}
        for cn in ('teste_FracAtlas', 'teste_FracAtlas_ombro', 'teste_FracAtlas_foto_celular', 'externo_OrthoFrac-XR'):
            c = de_det(cj[cn])
            p = prob(s, c, a.lado)
            y = np.array([t['fratura'] for t in c])
            r['conjuntos'][cn] = {'auc': auc(y, p), 'sens': float((p[y == 1] >= corte).mean()), 'espec': float((p[y == 0] < corte).mean())}
        res[nome] = r
        print('%s | corte %.4f | AUC validação %.3f | %.2f s por imagem (CPU, imagem + espelho)' % (nome, corte, r['auc_validacao'], r['tempo_por_imagem_s']), flush=True)
        for cn, x in r['conjuntos'].items():
            print('   %-30s AUC %.3f | sens %.3f espec %.3f' % (cn, x['auc'], x['sens'], x['espec']), flush=True)

    h = hashlib.sha256(open(i8, 'rb').read()).hexdigest()
    info = {'nome': 'tem_fratura_v2', 'arquivo': 'modelo_int8.onnx', 'bytes': os.path.getsize(i8), 'sha256': h, 'lado': a.lado, 'media': MEDIA, 'desvio': DESVIO,
            'saida_fratura': 1, 'espelho': True, 'corte_triagem': res['int8']['corte_triagem'],
            'regioes': ['mao', 'punho', 'antebraco', 'cotovelo', 'umero', 'ombro', 'clavicula', 'pelve', 'femur', 'joelho', 'perna', 'tornozelo', 'pe'],
            'resultados': res}
    json.dump(info, open(os.path.join(a.saida, 'info.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('info.json gravado; sha256 %s' % h[:16])


if __name__ == '__main__':
    main()
