"""Exporta o modelo "Tem fratura?" para ONNX, comprime (int8) e confere que os acertos não mudaram.

Gera em <saida>: modelo.onnx (float32), modelo_int8.onnx (comprimido) e info.json, com o corte de triagem
recalculado no modelo comprimido (90% das fraturas na validação da FracAtlas), igual ao que o app vai usar.
A entrada é a do app: um lote de 2 (a imagem e o espelho), 448x448, cinza repetido em 3 canais, normalizado;
o app tira a média da probabilidade de "fratura" (saída 1).

v2 (2 saídas): corte na validação limpa.
v3 (6 saídas, --versao 3): a saída 2 a 5 é a caixa da radiografia; o app lê em duas etapas (foto inteira e
recorte), e o corte sai da validação limpa + como foto de tela, lida do mesmo jeito (ml/treina_tem_fratura_v3.py).

Uso:
  python ml/exporta_tem_fratura.py --pesos <execucoes>/tem_fratura_v2/melhor.pt --det D:/UmeroProximalRX/trabalho/det_v1 --saida <execucoes>/tem_fratura_v2/onnx
  python ml/exporta_tem_fratura.py --versao 3 --pesos <execucoes>/tem_fratura_v3/melhor.pt --det D:/UmeroProximalRX/trabalho/det_v1 --saida <execucoes>/tem_fratura_v3/onnx
"""
import argparse
import hashlib
import json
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
from treina_fratura import auc
from treina_tem_fratura_v2 import DESVIO, MEDIA, de_det
from treina_tem_fratura_v3 import DUAS, corte_triagem, leitura, versao_tela
from mede_mapa import mapa_exato

REGIOES = ['mao', 'punho', 'antebraco', 'cotovelo', 'umero', 'ombro', 'clavicula', 'pelve', 'femur', 'joelho', 'perna', 'tornozelo', 'pe']


def notas_onnx(sess):
    """Como o app: cada imagem num lote de 2 (ela e o espelho); fratura = média; caixa = só da imagem."""
    nome = sess.get_inputs()[0].name

    def f(quads):
        pa, pf, cx = [], [], []
        for q in quads:
            x = (q.astype(np.float32) / 255.0 - MEDIA) / DESVIO
            x = np.repeat(x[None, None], 3, axis=1)
            lg = sess.run(None, {nome: np.concatenate([x, x[:, :, :, ::-1]], axis=0).astype(np.float32)})[0]
            p = 1 / (1 + np.exp(-lg))
            pa.append(p[:, 0].mean()); pf.append(p[:, 1].mean())
            cx.append(p[0, 2:6] if lg.shape[1] >= 6 else None)
        return np.array(pa), np.array(pf), (np.stack(cx) if cx and cx[0] is not None else None)
    return f


class ComMapa(torch.nn.Module):
    """O modelo com uma segunda saída: o mapa de calor da "fratura" (14x14), a nota repartida entre as posições
    (mapa_exato, ml/mede_mapa.py). Em teste, a fratura cai no quadro de 20% em volta do ponto mais quente em 71% a 72%
    das vezes (o mapa da 0.16 a 0.18, com a norma de cada posição, acertava 56% a 58%)."""
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        f = self.m.forward_features(x)
        return self.m.forward_head(f), mapa_exato(self.m, f)


def com_mapa(pesos, info_antigo, saida, modelo, lado):
    """Exporta de novo com o mapa, sem refazer a avaliação: confere que as notas do int8 novo são as do int8 anterior
    (mesmos pesos) e copia o info.json antigo com o arquivo novo."""
    import cv2
    m = timm.create_model(modelo, pretrained=False, num_classes=6)
    m.load_state_dict(torch.load(pesos, map_location='cpu', weights_only=True))
    w = ComMapa(m).eval()
    os.makedirs(saida, exist_ok=True)
    f32, i8 = os.path.join(saida, 'modelo.onnx'), os.path.join(saida, 'modelo_int8.onnx')
    torch.onnx.export(w, torch.zeros(2, 3, lado, lado), f32, input_names=['imagem'], output_names=['logits', 'mapa'],
                      dynamic_axes={'imagem': {0: 'lote'}, 'logits': {0: 'lote'}, 'mapa': {0: 'lote'}}, opset_version=17, dynamo=False)
    quantize_dynamic(f32, i8, weight_type=QuantType.QInt8)
    info = json.load(open(info_antigo, encoding='utf-8'))
    velho = ort.InferenceSession(os.path.join(os.path.dirname(info_antigo), info['arquivo']), providers=['CPUExecutionProvider'])
    novo = ort.InferenceSession(i8, providers=['CPUExecutionProvider'])
    rng = np.random.default_rng(0)
    dif = 0.0
    for _ in range(8):
        x = rng.normal(0, 1, (2, 3, lado, lado)).astype(np.float32)
        a, b = velho.run(None, {'imagem': x})[0], novo.run(None, {'imagem': x})
        dif = max(dif, float(np.abs(1 / (1 + np.exp(-a)) - 1 / (1 + np.exp(-b[0]))).max()))
    print('maior diferença de probabilidade contra o modelo anterior: %.2e | mapa %s' % (dif, b[1].shape), flush=True)
    assert dif < 1e-3, 'as notas mudaram'
    info.update({'arquivo': 'modelo_int8.onnx', 'bytes': os.path.getsize(i8), 'sha256': hashlib.sha256(open(i8, 'rb').read()).hexdigest(),
                 'mapa': {'saida': 'mapa', 'janela': 0.2, 'quadros': 1, 'acerto_1': 0.71}})
    json.dump(info, open(os.path.join(saida, 'info.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('info.json gravado; sha256 %s | %.1f MB' % (info['sha256'][:16], info['bytes'] / 1e6))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--com-mapa', metavar='INFO_ANTIGO', help='exporta de novo com o mapa de calor e copia este info.json (v3)')
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--det', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--versao', type=int, default=2, choices=(2, 3))
    ap.add_argument('--modelo', default='convnext_tiny.in12k_ft_in1k')
    ap.add_argument('--lado', type=int, default=448)
    a = ap.parse_args()
    if a.com_mapa:
        return com_mapa(a.pesos, a.com_mapa, a.saida, a.modelo, a.lado)
    os.makedirs(a.saida, exist_ok=True)
    n_saidas = 6 if a.versao == 3 else 2
    m = timm.create_model(a.modelo, pretrained=False, num_classes=n_saidas)
    m.load_state_dict(torch.load(a.pesos, map_location='cpu', weights_only=True))
    m.eval()
    f32, i8 = os.path.join(a.saida, 'modelo.onnx'), os.path.join(a.saida, 'modelo_int8.onnx')
    torch.onnx.export(m, torch.zeros(2, 3, a.lado, a.lado), f32, input_names=['imagem'], output_names=['logits'],
                      dynamic_axes={'imagem': {0: 'lote'}, 'logits': {0: 'lote'}}, opset_version=17, dynamo=False)
    quantize_dynamic(f32, i8, weight_type=QuantType.QInt8)
    print('tamanhos: float32 %.1f MB | int8 %.1f MB' % (os.path.getsize(f32) / 1e6, os.path.getsize(i8) / 1e6), flush=True)

    regra = 'inteira'
    if a.versao == 3:
        met = json.load(open(os.path.join(os.path.dirname(os.path.abspath(a.pesos)), 'metricas.json'), encoding='utf-8'))
        regra = met['resultados']['regra_app']
    itens = le_itens(a.det)
    va = de_det([t for t in itens if t['divisao'] == 'validacao' and t['base'] == 'FracAtlas'])
    if a.versao == 3:
        va = va + versao_tela(va, 4242)
    yv = np.array([t['fratura'] for t in va])
    cj = conjuntos_de_teste(itens)
    testes = {n: de_det(cj[n]) for n in ('teste_FracAtlas', 'teste_FracAtlas_ombro', 'teste_FracAtlas_foto_celular', 'externo_OrthoFrac-XR')}
    if a.versao == 3:
        testes['teste_FracAtlas_foto_de_tela'] = versao_tela(testes['teste_FracAtlas'], 777)
        testes['externo_OrthoFrac-XR_foto_de_tela'] = versao_tela(testes['externo_OrthoFrac-XR'], 778)
    so = ort.SessionOptions(); so.intra_op_num_threads = 8
    duas = DUAS if a.versao == 3 else None
    res = {}
    for nome, arq in (('float32', f32), ('int8', i8)):
        s = ort.InferenceSession(arq, so, providers=['CPUExecutionProvider'])
        t0 = time.time()
        pv = leitura(notas_onnx(s), va, a.lado, duas=duas)[regra]
        corte = corte_triagem(yv, pv)
        espec_val = float((pv[yv == 0] < corte).mean())
        r = {'corte_triagem': corte, 'auc_validacao': auc(yv, pv), 'espec_validacao': espec_val, 'tempo_por_imagem_s': (time.time() - t0) / len(va), 'conjuntos': {}}
        for cn, c in (testes.items() if nome == 'int8' else ()):   # o float32 só na validação, para conferir que a compressão não mudou a AUC
            p = leitura(notas_onnx(s), c, a.lado, duas=duas)[regra]
            y = np.array([t['fratura'] for t in c])
            r['conjuntos'][cn] = {'auc': auc(y, p), 'sens': float((p[y == 1] >= corte).mean()), 'espec': float((p[y == 0] < corte).mean())}
        res[nome] = r
        print('%s | corte %.4f | AUC validação %.3f, espec. %.3f | %.2f s por imagem (CPU)' % (nome, corte, r['auc_validacao'], espec_val, r['tempo_por_imagem_s']), flush=True)
        for cn, x in r['conjuntos'].items():
            print('   %-36s AUC %.3f | sens %.3f espec %.3f' % (cn, x['auc'], x['sens'], x['espec']), flush=True)

    h = hashlib.sha256(open(i8, 'rb').read()).hexdigest()
    info = {'nome': 'tem_fratura_v%d' % a.versao, 'arquivo': 'modelo_int8.onnx', 'bytes': os.path.getsize(i8), 'sha256': h, 'lado': a.lado, 'media': MEDIA, 'desvio': DESVIO,
            'saida_fratura': 1, 'espelho': True, 'corte_triagem': res['int8']['corte_triagem'], 'espec_triagem': res['int8']['espec_validacao'], 'regioes': REGIOES, 'resultados': res}
    if a.versao == 3:
        info['saida_caixa'] = [2, 3, 4, 5]
        info['duas_etapas'] = {'limiar_area': DUAS['limiar_area'], 'margem': DUAS['margem'], 'regra': regra}
    json.dump(info, open(os.path.join(a.saida, 'info.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('info.json gravado; sha256 %s' % h[:16])


if __name__ == '__main__':
    main()
