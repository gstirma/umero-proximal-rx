"""Mede o classificador de fratura de ombro de terceiros (DenseNet-121) nas nossas bases.
Os pesos são abertos só no modo seguro e carregados em modelos definidos aqui; nenhum código do repositório é executado."""
import csv, os, sys, warnings
warnings.filterwarnings('ignore')
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image
from torchvision import models, transforms
from sklearn.metrics import roc_auc_score

pesos, dados = sys.argv[1], sys.argv[2]
dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

def v1():
    m = models.densenet121(weights=None); m.classifier = nn.Linear(m.classifier.in_features, 1)
    ck = torch.load(os.path.join(pesos, 'shoulder_fracture_densenet121_infer.pt'), map_location='cpu', weights_only=True)
    m.load_state_dict(ck['state_dict'], strict=True); return m.eval().to(dev), ck

class Tres(nn.Module):
    def __init__(self):
        super().__init__()
        b = models.densenet121(weights=None); self.features = b.features; self.pool = nn.AdaptiveAvgPool2d((1, 1))
        n = b.classifier.in_features; self.head_frac = nn.Linear(n, 1); self.head_proj = nn.Linear(n, 1); self.head_hw = nn.Linear(n, 1)
    def forward(self, x):
        f = self.pool(F.relu(self.features(x))).flatten(1); return self.head_frac(f)

def v2():
    m = Tres(); ck = torch.load(os.path.join(pesos, 'shoulder_densenet121_3heads_infer_v2.pt'), map_location='cpu', weights_only=True)
    m.load_state_dict(ck['model_state'], strict=True); return m.eval().to(dev), ck

tfm = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(), transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
casos = list(csv.DictReader(open(os.path.join(dados, 'casos.csv'), encoding='utf-8-sig')))
X = torch.stack([tfm(Image.open(os.path.join(dados, c['arquivo'])).convert('RGB')) for c in casos])
y = np.array([int(c['fratura']) for c in casos]); base = np.array([c['base'] for c in casos]); reg = np.array([c['regiao'] for c in casos])

def ic(yy, pp, n=1000):
    rng, v = np.random.default_rng(0), []
    for _ in range(n):
        i = rng.integers(0, len(yy), len(yy))
        if 0 < yy[i].sum() < len(i): v.append(roc_auc_score(yy[i], pp[i]))
    return np.percentile(v, 2.5), np.percentile(v, 97.5)

for nome, fn in (('v1.1 (só fratura)', v1), ('v2.0 (3 saídas)', v2)):
    m, ck = fn()
    if 'metrics' in ck:
        print('metadados do autor em', nome, ':', {k: (round(v, 4) if isinstance(v, float) else v) for k, v in ck['metrics'].items()}, '| best_auc_study', round(float(ck.get('best_auc_study', 0)), 4))
    with torch.no_grad():
        p = torch.cat([torch.sigmoid(m(X[i:i + 64].to(dev))).float().cpu() for i in range(0, len(X), 64)]).squeeze(1).numpy()
    print('=====', nome)
    grupos = [('FracAtlas (ombro)', base == 'FracAtlas'), ('OrthoFrac-XR (ombro)', (base == 'OrthoFrac-XR') & (reg == 'ombro')), ('OrthoFrac-XR (úmero)', (base == 'OrthoFrac-XR') & (reg == 'umero')),
              ('Yachay (úmero)', base == 'Yachay'), ('Bone Frac, ombro (só fraturas)', (base == 'BoneFrac-Zenodo') & (reg == 'ombro')), ('Bone Frac, úmero (só fraturas)', (base == 'BoneFrac-Zenodo') & (reg == 'umero'))]
    for g, msk in grupos:
        yy, pp = y[msk], p[msk]; pos, neg = yy == 1, yy == 0
        if 0 < yy.sum() < len(yy):
            lo, hi = ic(yy, pp); a = 'AUC %.3f (IC 95%% %.3f a %.3f)' % (roc_auc_score(yy, pp), lo, hi)
        else:
            a = 'sem AUC'
        print('  %-32s n %4d | com fratura %4d | %s | sensib. %s | especif. %s' % (g, len(yy), yy.sum(), a, '%.3f' % (pp[pos] >= 0.5).mean() if pos.any() else '-', '%.3f' % (pp[neg] < 0.5).mean() if neg.any() else '-'))
