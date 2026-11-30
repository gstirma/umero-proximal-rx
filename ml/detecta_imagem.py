"""Roda o detector de fratura em uma ou mais imagens e grava cada uma com as caixas desenhadas.

Uso: python ml/detecta_imagem.py --pesos <melhor.pt> --corte 0.709 --saida <pasta> imagem1.jpg imagem2.jpg
Mostra as caixas acima do corte em laranja e, em cinza, as mais fortes abaixo dele (até 3 no total).
"""
import argparse, json, os

import cv2
import numpy as np
import torch
import torchvision
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('imagens', nargs='+')
    ap.add_argument('--pesos', required=True)
    ap.add_argument('--corte', type=float, default=0.5)
    ap.add_argument('--saida', required=True)
    a = ap.parse_args()
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    modelo = torchvision.models.detection.fasterrcnn_resnet50_fpn(weights=None, weights_backbone=None, min_size=608, max_size=768,
                                                                    box_score_thresh=0.02, box_detections_per_img=10)
    modelo.roi_heads.box_predictor = FastRCNNPredictor(modelo.roi_heads.box_predictor.cls_score.in_features, 2)
    modelo.load_state_dict(torch.load(a.pesos, map_location=dev, weights_only=True))
    modelo.to(dev).eval()
    os.makedirs(a.saida, exist_ok=True)
    resumo = {}
    for caminho in a.imagens:
        g = cv2.imdecode(np.fromfile(caminho, np.uint8), cv2.IMREAD_GRAYSCALE)
        k = min(1.0, 768 / max(g.shape))
        p = cv2.resize(g, (round(g.shape[1] * k), round(g.shape[0] * k)), interpolation=cv2.INTER_AREA) if k < 1 else g
        t = torch.from_numpy(p).float().div(255).unsqueeze(0).repeat(3, 1, 1).to(dev)
        with torch.no_grad():
            r = modelo([t])[0]
        caixas = (r['boxes'].float().cpu().numpy() / k).round(1).tolist()[:3]
        notas = r['scores'].float().cpu().numpy().round(4).tolist()[:3]
        out = cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
        for (x1, y1, x2, y2), n in reversed(list(zip(caixas, notas))):
            cor = (40, 160, 255) if n >= a.corte else (170, 170, 170)
            cv2.rectangle(out, (round(x1), round(y1)), (round(x2), round(y2)), cor, 3)
            cv2.putText(out, '%d%%' % round(n * 100), (round(x1) + 4, max(24, round(y1) - 8)), cv2.FONT_HERSHEY_SIMPLEX, 0.9, cor, 2, cv2.LINE_AA)
        nome = os.path.splitext(os.path.basename(caminho))[0]
        cv2.imencode('.jpg', out, [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tofile(os.path.join(a.saida, nome + '_detector.jpg'))
        resumo[nome] = {'caixas': caixas, 'notas': notas, 'maior': max(notas) if notas else 0.0, 'acima_do_corte': bool(notas and max(notas) >= a.corte)}
        print(nome, json.dumps(resumo[nome]))
    json.dump(resumo, open(os.path.join(a.saida, 'detector.json'), 'w', encoding='utf-8'), indent=1)


if __name__ == '__main__':
    main()
