"""Exporta o leitor do úmero proximal (ml/umero_regioes.py) para o celular: ONNX com os pesos em int8 e as contas de saída dentro.

Entrada do modelo: uma imagem de 448 x 448, cinza repetido em 3 canais, normalizada. O app passa a foto inteira uma vez, para achar o úmero, e o
recorte duas vezes (a imagem e o espelho), e tira a média.
Saídas: "notas" (fratura, cc, tm, tme, ca), "partes" (1 a 4) e "mapas" (umero, cc, tm, tme, ca; 56 x 56).
As multiplicações de matriz rodam em int8; as convoluções só guardam o peso em int8 e rodam em ponto flutuante. No motor do celular (WebAssembly,
um processador) isso leva 0,6 s por passada, contra 1,0 s com tudo em int8, e o arquivo tem o mesmo tamanho.
Os cortes vêm da validação cruzada (ml/mede_umero_regioes.py --cortes cortes.json).

Uso:
  python ml/exporta_umero_regioes.py --pesos <saida>/final.pt --cortes <saida>/cortes.json --dados <pasta com img/ e consenso.json> --saida <saida>/onnx --nome umero_v1
"""
import argparse
import hashlib
import json
import os

import numpy as np
import onnx
import onnxruntime as ort
import torch
from onnx import numpy_helper as nh
from onnxruntime.quantization import QuantType, quantize_dynamic

import umero_regioes as U


class ParaApp(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        a, mp = self.m(x)
        return torch.sigmoid(a[:, :5])[0], torch.softmax(a[:, 5:], 1)[0], torch.sigmoid(mp)[0]


def pesos_int8(ent, sai, minimo=4096):
    """Guarda em int8, por canal, os pesos que ainda estão em ponto flutuante; a conta continua em ponto flutuante."""
    m = onnx.load(ent)
    g = m.graph
    ini, novos, eixo = {i.name: i for i in g.initializer}, [], {}
    for n in g.node:
        if n.op_type in ('Conv', 'Gemm') and n.input[1] in ini:
            eixo[n.input[1]] = 0
        elif n.op_type == 'MatMul' and n.input[1] in ini and len(ini[n.input[1]].dims) == 2:
            eixo[n.input[1]] = 1
    for k, ax in eixo.items():
        w = nh.to_array(ini[k])
        if w.size < minimo:
            continue
        s = np.maximum(np.abs(w).max(tuple(i for i in range(w.ndim) if i != ax)), 1e-8) / 127
        f = [1] * w.ndim
        f[ax] = -1
        q = np.clip(np.round(w / s.reshape(f)), -127, 127).astype(np.int8)
        g.initializer.remove(ini[k])
        g.initializer.extend([nh.from_array(q, k + '_q'), nh.from_array(s.astype(np.float32), k + '_s'), nh.from_array(np.zeros(s.shape, np.int8), k + '_z')])
        novos.append(onnx.helper.make_node('DequantizeLinear', [k + '_q', k + '_s', k + '_z'], [k], axis=ax))
    for n in reversed(novos):
        g.node.insert(0, n)
    onnx.checker.check_model(m)
    onnx.save(m, sai)


class PeloOnnx:
    """O arquivo do celular no lugar da rede, para medir com o mesmo le_como_app."""
    def __init__(self, arq, fios=8):
        so = ort.SessionOptions()
        so.intra_op_num_threads = fios
        self.s = ort.InferenceSession(arq, so, providers=['CPUExecutionProvider'])

    def roda(self, quads, espelho=True):
        N, Q, M = [], [], []
        for q in quads:
            x = np.repeat(((q.astype(np.float32) / 255 - U.MEDIA) / U.DESVIO)[None, None], 3, 1).astype(np.float32)
            n, p, m = self.s.run(None, {'imagem': x})
            if espelho:
                n2, p2, m2 = self.s.run(None, {'imagem': x[:, :, :, ::-1].copy()})
                n, p, m = (n + n2) / 2, (p + p2) / 2, (m + m2[:, :, ::-1]) / 2
            N.append(n), Q.append(p), M.append(m)
        return np.stack(N), np.stack(Q), np.stack(M)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--cortes', required=True)
    ap.add_argument('--dados', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--nome', default='umero_v1')
    ap.add_argument('--n', type=int, default=60, help='quantas radiografias na conferência')
    a = ap.parse_args()
    os.makedirs(a.saida, exist_ok=True)
    m = U.Leitor()
    m.load_state_dict(torch.load(a.pesos, map_location='cpu', weights_only=True))
    m.eval()
    f32, i8 = os.path.join(a.saida, 'modelo.onnx'), os.path.join(a.saida, 'modelo_int8.onnx')
    torch.onnx.export(ParaApp(m).eval(), torch.zeros(1, 3, U.LADO, U.LADO), f32, input_names=['imagem'], output_names=['notas', 'partes', 'mapas'], opset_version=17, dynamo=False)
    meio = os.path.join(a.saida, 'meio.onnx')
    quantize_dynamic(f32, meio, weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul', 'Gemm'])
    pesos_int8(meio, i8)
    os.remove(meio)
    # a compressão muda a leitura? as mesmas radiografias pela rede e pelo arquivo do celular
    from treina_umero_regioes import marcadas
    its = marcadas(a.dados)
    its = [its[i] for i in np.random.default_rng(3).permutation(len(its))[:a.n]]
    imgs = [t['img'] for t in its]
    A = U.le_como_app(m.cuda(), imgs)
    rede, velha = PeloOnnx(i8), U.roda
    U.roda = lambda _m, quads, *x, espelho=True, **k: rede.roda(quads, espelho)
    B = U.le_como_app(None, imgs)
    U.roda = velha
    c = json.load(open(a.cortes, encoding='utf-8'))
    dn = np.abs(np.stack([r['notas'] for r in A]) - np.stack([r['notas'] for r in B]))
    faixa = lambda p: 2 if p >= c['cortes']['sim'] else (1 if p >= c['cortes']['duvida'] else 0)
    muda = sum(faixa(x['notas'][0]) != faixa(y['notas'][0]) for x, y in zip(A, B))
    iou = [U.iou(x['umero'], y['umero']) for x, y in zip(A, B) if x['umero'] and y['umero']]
    print('int8 contra a rede, %d radiografias: diferença média das notas %.4f (máx. %.3f), resposta muda em %d, IoU do úmero %.3f (mín. %.2f)' % (
        len(its), dn.mean(), dn.max(), muda, np.mean(iou), min(iou)))
    dados = open(i8, 'rb').read()
    info = {'nome': a.nome, 'arquivo': 'modelo_int8.onnx', 'bytes': len(dados), 'sha256': hashlib.sha256(dados).hexdigest(), 'lado': U.LADO, 'lote': 1, 'grade': U.GRADE, 'media': U.MEDIA, 'desvio': U.DESVIO,
            'margem': U.MARGEM, 'mapas': U.MAPAS, 'cortes': c['cortes'], 'acerto': c.get('acerto'), 'resultados': c.get('resultados')}
    json.dump(info, open(os.path.join(a.saida, 'info.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, allow_nan=False)
    print('%s: %.1f MB, sha256 %s...' % (i8, len(dados) / 1e6, info['sha256'][:12]))


if __name__ == '__main__':
    main()
