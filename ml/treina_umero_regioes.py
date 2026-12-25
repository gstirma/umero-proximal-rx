"""Treino do leitor do úmero proximal (ml/umero_regioes.py), com validação cruzada por paciente.

Bases:
  - marcadas (consenso.json): radiografias públicas que não são do MURA, com região e caixa marcadas em duas leituras independentes
    (Claude, com conferência das divergências; NÃO é leitura de ombrista) e as normais;
  - FracAtlas, ombros sem fratura;
  - MURA, ombro e úmero sem alteração (só treino, uso em pesquisa);
  - Bone Frac (cópia do MURA), fraturas de ombro com contorno: só na segunda rodada, com a região apontada pelo modelo da primeira.
O teste é sempre em radiografias marcadas que aquela rodada não viu (cinco partes, separadas por paciente).

Uso:
  python ml/treina_umero_regioes.py --dados <pasta com img/ e consenso.json> --base <melhor.pt do v7> --saida <pasta> [--parte 0..4 | --final] [--epocas 14]
"""
import argparse
import collections
import csv
import hashlib
import json
import math
import os
import tempfile
import time

import cv2
import numpy as np
import torch
import torch.nn.functional as F

import umero_regioes as U

PARTES = 5


def h100(s):
    return int(hashlib.md5(s.encode()).hexdigest(), 16)


def reduz(g, lado=900):
    k = lado / max(g.shape)
    return cv2.resize(g, (round(g.shape[1] * k), round(g.shape[0] * k)), interpolation=cv2.INTER_AREA) if k < 1 else g


def le(p):
    try:
        return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_GRAYSCALE)
    except Exception:
        return None


def marcadas(dados):
    """consenso.json: cod, base, grupo, fx (0/1), reg {cc..: 0/1/null}, cx {umero, cc..} em pixels de img/<cod>.png, neer, peso."""
    out = []
    for r in json.load(open(os.path.join(dados, 'consenso.json'), encoding='utf-8')):
        g = le(os.path.join(dados, 'img', r['cod'] + '.png'))
        if g is None:
            continue
        k = min(1.0, 900 / max(g.shape))
        out.append(dict(r, img=reduz(g), cx={a: [v * k for v in b] for a, b in r['cx'].items() if b}, parte=h100('fup|' + r['grupo']) % PARTES, tipo='marcada'))
    return out


PRECISAO = torch.bfloat16


def mura_normais(raiz, n, semente=0, fora=()):
    ls = [l for l in csv.DictReader(open(os.path.join(raiz, 'imagens_ombro_umero.csv'), encoding='utf-8-sig'))
          if l['rotulo'] == 'negative' and l['divisao'] == 'train' and float(l['metal'] or 0) < 0.002]
    rng = np.random.default_rng(semente)
    out = []
    for i in rng.permutation(len(ls))[:n]:
        l = ls[i]
        p = os.path.join(raiz, 'img512', 'train', l['regiao'], '%s_%s_%s.jpg' % (l['paciente'], l['estudo'], l['imagem']))
        g = le(p) if os.path.basename(p) not in fora else None
        if g is not None:
            out.append({'cod': p, 'base': 'MURA-normal', 'grupo': l['paciente'], 'img': g, 'fx': 0, 'reg': {k: 0 for k in U.REG}, 'cx': {}, 'neer': None, 'tipo': 'mura', 'parte': -1})
    return out


def fracatlas_normais(man, zips, grupos=None):
    import zipfile
    grupos = grupos or {}
    z = zipfile.ZipFile(os.path.join(zips, 'figshare_fracatlas/FracAtlas.zip'))
    out = []
    for m in csv.DictReader(open(man, encoding='utf-8-sig')):
        if m['base'] == 'FracAtlas' and m['fratura'] == '0':
            g = cv2.imdecode(np.frombuffer(z.read(m['membro']), np.uint8), 0)
            if g is None:                            # duas imagens da base estão truncadas
                continue
            c = 'FAN_' + m['membro'].split('/')[-1]
            out.append({'cod': c, 'base': 'FracAtlas', 'grupo': grupos.get(c, c), 'viu': True, 'img': reduz(g), 'fx': 0, 'reg': {k: 0 for k in U.REG}, 'cx': {}, 'neer': None, 'tipo': 'normal', 'parte': h100('fup|' + grupos.get(c, c)) % PARTES})
    return out


def bonefrac(det):
    out = []
    for t in json.load(open(os.path.join(det, 'anotacoes.json'), encoding='utf-8')):
        if t['base'] == 'BoneFrac-Zenodo' and t['regiao'] in ('ombro', 'umero') and t['caixas']:
            g = le(t['arquivo'])
            if g is not None:
                out.append({'cod': t['arquivo'], 'base': 'BoneFrac', 'grupo': t['grupo'], 'img': g, 'caixas': t['caixas'], 'fx': 1, 'reg': {k: None for k in U.REG}, 'cx': {}, 'neer': None, 'tipo': 'bonefrac', 'parte': -1, 'gira': True})
    return out


def poe_umero(m, itens, corte=0.5):
    """O úmero proximal achado pelo próprio modelo, nas imagens sem essa caixa."""
    alvo = [t for t in itens if 'umero' not in t['cx']]
    for i in range(0, len(alvo), 512):
        b = alvo[i:i + 512]
        _, _, M = U.roda(m, [U.quadrado(t['img'])[0] for t in b])
        for t, mm in zip(b, M):
            c = U.caixa_do_mapa(mm[0])
            if c and c[1] >= corte:
                t['cx'] = dict(t['cx'], umero=U.volta(c[0], t['img'].shape[1], t['img'].shape[0]))
    return sum('umero' in t['cx'] for t in alvo), len(alvo)


def metal(g):
    """Fração de pixels saturados em manchas de borda reta: placa, haste ou parafuso."""
    v = np.percentile(g, 99.7)
    return float((g >= max(245, v)).mean())


def rotula_bonefrac(m, itens):
    """Região apontada pelo modelo da primeira rodada para fraturas que só têm o contorno. Só entram as que caem no úmero proximal."""
    ok = []
    for i in range(0, len(itens), 256):
        b = itens[i:i + 256]
        L = U.le_como_app(m, [t['img'] for t in b])
        for t, r in zip(b, L):
            if r['umero'] is None or r['umero_v'] < 0.6 or r['notas'][0] < 0.5:
                continue
            um = r['umero']
            dentro = [c for c in t['caixas'] if um[0] <= (c[0] + c[2]) / 2 <= um[2] and um[1] <= (c[1] + c[3]) / 2 <= um[3]]
            if not dentro:
                continue
            n = r['notas'][1:]
            reg = {k: (1 if n[j] >= 0.7 else (0 if n[j] < 0.15 else None)) for j, k in enumerate(U.REG)}
            cx = {'umero': um, 'qualquer': [min(c[0] for c in dentro), min(c[1] for c in dentro), max(c[2] for c in dentro), max(c[3] for c in dentro)]}
            for j, k in enumerate(U.REG):
                if reg[k] == 1 and r['caixas'][k]:
                    cx[k] = r['caixas'][k][0]
            ok.append(dict(t, reg=reg, cx=cx))
    return ok


def treina(tr, base, epocas, por_epoca, lote, lr, semente, cotas, inicio=None, diz=print):
    torch.manual_seed(semente)
    m = U.novo(base)
    if inicio is not None:
        m.load_state_dict(inicio)
    m = m.cuda().to(memory_format=torch.channels_last)
    tronco, cabeca = list(m.tronco.parameters()), [p for n, p in m.named_parameters() if not n.startswith('tronco.')]
    opt = torch.optim.AdamW([{'params': tronco, 'lr': lr}, {'params': cabeca, 'lr': lr * 8}], weight_decay=0.05)
    passos = epocas * (por_epoca // lote)
    aq = max(1, passos // 15)
    ag = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / aq if s < aq else 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * (s - aq) / max(1, passos - aq))))
    ema = {k: v.detach().clone() for k, v in m.state_dict().items()}
    grupos = collections.defaultdict(list)
    for i, t in enumerate(tr):
        k = 'pos' if t['tipo'] == 'marcada' and t['fx'] == 1 else ('neg' if t['tipo'] in ('marcada', 'normal') else t['tipo'])
        grupos[k].append(i)
    cotas = {k: c for k, c in cotas.items() if grupos.get(k)}
    soma = sum(cotas.values())
    Y = np.array([[np.nan if t['fx'] is None else t['fx']] + [np.nan if t['reg'][k] is None else t['reg'][k] for k in U.REG] for t in tr], np.float32)
    P = np.array([-1 if not t.get('neer') else t['neer'] - 1 for t in tr])
    # quais mapas têm alvo: úmero só com caixa; região com caixa, ou ausente de fato (reg = 0)
    T = np.array([['umero' in t['cx']] + [(k in t['cx']) or t['reg'][k] == 0 for k in U.REG] + ['qualquer' in t['cx']] for t in tr], np.float32)
    peso = torch.tensor([1.0, 1.0, 1.3, 2.0, 2.0], device='cuda')
    rng = np.random.default_rng(semente)
    pre = U.Preparo(tr, os.path.join(tempfile.gettempdir(), 'umero_preparo_%d_%d.bin' % (os.getpid(), semente)))
    passo, t0 = 0, time.time()
    for ep in range(epocas):
        m.train()
        ordem = []
        for k, c in cotas.items():
            ordem.append(rng.choice(grupos[k], int(round(por_epoca * c / soma)), replace=True))
        ordem = np.concatenate(ordem)
        rng.shuffle(ordem)
        ac = collections.defaultdict(float)
        for x, g, idx in pre.lotes(ordem, lote, semente * 1000 + ep):
            x, g = U.tensor(list(x)), torch.from_numpy(g)
            x, g = x.cuda(non_blocking=True).contiguous(memory_format=torch.channels_last), g.cuda(non_blocking=True)
            y, q, tem = torch.from_numpy(Y[idx]).cuda(), torch.from_numpy(P[idx]).cuda(), torch.from_numpy(T[idx]).cuda()
            with torch.autocast('cuda', dtype=PRECISAO):   # float16 sem escala de gradiente zera os gradientes pequenos e o treino desanda
                a, mp = m(x)
            a, mp = a.float(), mp.float()
            ok = ~torch.isnan(y)
            y0 = torch.nan_to_num(y) * 0.96 + 0.02
            lc = (F.binary_cross_entropy_with_logits(a[:, :5], y0, reduction='none') * ok * peso).sum() / ok.sum().clamp(min=1)
            b = F.binary_cross_entropy_with_logits(mp, g[:, :5], reduction='none')
            pr = torch.sigmoid(mp)
            foco = b * (1 + 4 * g[:, :5]) * (torch.abs(pr.detach() - g[:, :5]) + 0.1)
            lm = (foco.mean((2, 3)) * tem[:, :5]).sum() / tem[:, :5].sum().clamp(min=1)
            pres = tem[:, :5] * (g[:, :5].sum((2, 3)) > 0)
            dice = 1 - (2 * (pr * g[:, :5]).sum((2, 3)) + 1) / (pr.sum((2, 3)) + g[:, :5].sum((2, 3)) + 1)
            ld = (dice * pres).sum() / pres.sum().clamp(min=1)
            l = lc + 6 * lm + 0.6 * ld
            if tem[:, 5].any():      # fratura contornada, região desconhecida: algum dos quatro mapas acende ali
                j = tem[:, 5] > 0
                alguma = 1 - torch.prod(1 - pr[j, 1:], 1)
                l = l + 0.3 * (1 - (2 * (alguma * g[j, 5]).sum((1, 2)) + 1) / (alguma.sum((1, 2)) + g[j, 5].sum((1, 2)) + 1)).mean()
            if (q >= 0).any():
                l = l + 0.3 * F.cross_entropy(a[q >= 0, 5:], q[q >= 0], label_smoothing=0.1)
            opt.zero_grad(set_to_none=True)
            l.backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(), 2.0)
            opt.step()
            ag.step()
            passo += 1
            d = min(0.998, (1 + passo) / (10 + passo))
            with torch.no_grad():
                for k, v in m.state_dict().items():
                    ema[k].mul_(d).add_(v, alpha=1 - d) if v.dtype.is_floating_point else ema[k].copy_(v)
            for n, v in (('notas', lc), ('mapas', lm), ('dice', ld)):
                ac[n] += float(v.detach())
        diz('  época %d/%d | %s | %.0f s' % (ep + 1, epocas, ', '.join('%s %.3f' % (k, v / (len(ordem) // lote)) for k, v in ac.items()), time.time() - t0))
    pre.fecha()
    m.load_state_dict(ema)
    return m.eval()


def previsoes(m, itens):
    """As leituras do app em cada imagem: limpa e como foto de tela."""
    out = {}
    for nome in ('limpa', 'tela'):
        im, cx = [], []
        for t in itens:
            if nome == 'limpa':
                im.append(t['img']), cx.append(t['cx'])
            else:
                a, b = U.foto_de_tela(t['img'], t['cx'], h100(t['cod']) % 100000)
                im.append(a), cx.append(b)
        L = []
        for i in range(0, len(im), 128):
            L += U.le_como_app(m, im[i:i + 128])
        out[nome] = [{'cod': t['cod'], 'base': t['base'], 'viu': t.get('viu'), 'outra': t.get('outra', ''), 'fise': t.get('fise'), 'vista': t.get('vista'), 'wh': [t['img'].shape[1], t['img'].shape[0]], 'fx': t['fx'], 'reg': t['reg'], 'neer': t.get('neer'), 'neer_base': t.get('neer_base'), 'cx': c,
                      'notas': [float(v) for v in r['notas']], 'inteira': [float(v) for v in r['inteira']], 'partes': [float(v) for v in r['partes']],
                      'umero': r['umero'], 'umero_v': r['umero_v'], 'caixas': {k: v and [list(v[0]), v[1]] for k, v in r['caixas'].items()}} for t, c, r in zip(itens, cx, L)]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dados', required=True)
    ap.add_argument('--base', required=True)
    ap.add_argument('--saida', required=True)
    ap.add_argument('--parte', type=int, default=0)
    ap.add_argument('--final', action='store_true')
    ap.add_argument('--epocas', type=int, default=12)
    ap.add_argument('--por-epoca', type=int, default=4096)
    ap.add_argument('--lote', type=int, default=32)
    ap.add_argument('--lr', type=float, default=4e-5)
    ap.add_argument('--mura', default='D:/UmeroProximalRX/trabalho/mura')
    ap.add_argument('--det', default='D:/UmeroProximalRX/trabalho/det_v1')
    ap.add_argument('--zips', default='D:/UmeroProximalRX/datasets')
    ap.add_argument('--manifesto', default='D:/UmeroProximalRX/trabalho/manifesto_ombro_umero.csv')
    ap.add_argument('--n-mura', type=int, default=2500)
    ap.add_argument('--sem-base', default='', help='deixa esta base inteira de fora do treino e mede nela (teste de fora)')
    ap.add_argument('--memoria', type=float, default=0.0)
    ap.add_argument('--remede', default='', help='não treina: lê os pesos já treinados desta pasta e mede de novo, em --saida')
    a = ap.parse_args()
    if a.memoria:
        torch.cuda.set_per_process_memory_fraction(a.memoria)
    os.makedirs(a.saida, exist_ok=True)
    nome = 'final' if a.final else ('sem_' + a.sem_base.replace(' ', '_') if a.sem_base else 'parte%d' % a.parte)
    t0 = time.time()
    # grupos.json: radiografias repetidas (até espelhadas) ficam na mesma parte; repete_MURA.json: normais do MURA parecidas com alguma do teste saem do treino
    abre = lambda n, v: json.load(open(os.path.join(a.dados, n), encoding='utf-8')) if os.path.exists(os.path.join(a.dados, n)) else v
    grupos, fora = abre('grupos.json', {}), {os.path.basename(p.replace('\\', '/')) for p in abre('repete_MURA.json', [])}
    M, FA = marcadas(a.dados), fracatlas_normais(a.manifesto, a.zips, grupos)
    todas = M + FA
    if a.final and not a.remede:
        tr, te = todas, []
    elif a.sem_base:
        tr, te = [t for t in todas if t['base'] != a.sem_base], [t for t in todas if t['base'] == a.sem_base]
    else:
        tr, te = [t for t in todas if t['parte'] != a.parte], [t for t in todas if t['parte'] == a.parte]
    if a.remede:
        m = U.Leitor()
        m.load_state_dict(torch.load(os.path.join(a.remede, nome + '.pt'), map_location='cpu', weights_only=True))
        json.dump({'rodada2': previsoes(m.eval().cuda(), te)}, open(os.path.join(a.saida, nome + '.json'), 'w', encoding='utf-8'), default=float)
        print('%s: medido de novo em %d radiografias, %.0f s' % (nome, len(te), time.time() - t0), flush=True)
        return
    mu, bf = mura_normais(a.mura, a.n_mura, fora=fora), bonefrac(a.det)
    print('%s: treino %d (fraturas %d), teste %d (fraturas %d), MURA normais %d, Bone Frac %d | %.0f s' % (
        nome, len(tr), sum(t['fx'] == 1 for t in tr), len(te), sum(t['fx'] == 1 for t in te), len(mu), len(bf), time.time() - t0), flush=True)
    diz = lambda s: print(s, flush=True)
    print('rodada 1', flush=True)
    m1 = treina(tr + mu, a.base, max(4, a.epocas * 2 // 3), a.por_epoca, a.lote, a.lr, 1, {'pos': 0.50, 'neg': 0.28, 'mura': 0.22}, diz=diz)
    n, d = poe_umero(m1, tr + mu)
    bf2 = rotula_bonefrac(m1, bf)
    print('úmero achado em %d de %d; Bone Frac aproveitadas %d de %d (regiões: %s)' % (n, d, len(bf2), len(bf), {k: sum(t['reg'][k] == 1 for t in bf2) for k in U.REG}), flush=True)
    inicio = {k: v.detach().clone() for k, v in m1.state_dict().items()}
    print('rodada 2', flush=True)
    m2 = treina(tr + mu + bf2, a.base, a.epocas, a.por_epoca, a.lote, a.lr * 0.7, 2, {'pos': 0.42, 'neg': 0.24, 'mura': 0.20, 'bonefrac': 0.14}, inicio=inicio, diz=diz)
    torch.save(m2.state_dict(), os.path.join(a.saida, nome + '.pt'))
    if te:
        json.dump({'rodada1': previsoes(m1, te), 'rodada2': previsoes(m2, te)}, open(os.path.join(a.saida, nome + '.json'), 'w', encoding='utf-8'), default=float)
    print('pronto em %.1f min' % ((time.time() - t0) / 60), flush=True)


if __name__ == '__main__':
    main()
