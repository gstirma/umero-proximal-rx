"""Mede o leitor do úmero proximal na validação cruzada (cada radiografia lida por um modelo que não a viu) e escolhe os cortes.

  python ml/mede_umero_regioes.py --pasta <saida do treino> [--rodada rodada2] [--v7 <v7.npy>] [--cortes <cortes.json>]

Cortes: "duvida" = nota acima da qual 95% das fraturas aparecem (limpa e foto de tela juntas); "sim" = nota que 90% dos ombros sem fratura não
alcançam, ou "duvida" se for maior; região = o corte de melhor equilíbrio entre achar e não inventar. Região com menos de 25 exemplos não tem corte.
As bases que o modelo de partida (v7) nunca viu são contadas à parte: é o número honesto.
"""
import argparse
import glob
import json
import os

import numpy as np

import umero_regioes as U


def auc(y, p):
    y, p = np.asarray(y), np.asarray(p)
    a, b = p[y == 1], p[y == 0]
    if not len(a) or not len(b):
        return float('nan')
    return float(((a[:, None] > b[None]).mean() + 0.5 * (a[:, None] == b[None]).mean()))


def ic(y, p, grupos=None, n=1000):
    rng, v = np.random.default_rng(0), []
    y, p = np.asarray(y), np.asarray(p)
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        v.append(auc(y[i], p[i]))
    return np.nanpercentile(v, [2.5, 97.5])


def wilson(k, n):
    if not n:
        return (float('nan'),) * 2
    z, q = 1.96, k / n
    c, d = q + z * z / (2 * n), z * np.sqrt(q * (1 - q) / n + z * z / (4 * n * n))
    return ((c - d) / (1 + z * z / n), (c + d) / (1 + z * z / n))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pasta', required=True)
    ap.add_argument('--rodada', default='rodada2')
    ap.add_argument('--padrao', default='parte*.json')
    ap.add_argument('--cortes')
    ap.add_argument('--irmaos', help='lista de pares do mesmo paciente (ou quase iguais): tira da conta quem tem um irmão em outra parte')
    ap.add_argument('--usa', help='mede com os cortes deste arquivo, sem escolher')
    a = ap.parse_args()
    R = {'limpa': [], 'tela': []}
    for q, f in enumerate(sorted(glob.glob(os.path.join(a.pasta, a.padrao)))):
        d = json.load(open(f, encoding='utf-8'))[a.rodada]
        for k in R:
            R[k] += [dict(r, dobra=q) for r in d[k]]
    if a.irmaos:
        onde, fora = {r['cod']: r['dobra'] for r in R['limpa']}, set()
        for x, y, *_ in json.load(open(a.irmaos, encoding='utf-8')):
            if x in onde and y in onde and onde[x] != onde[y]:
                fora |= {x, y}
        antes = len(R['limpa'])
        R = {k: [r for r in v if r['cod'] not in fora] for k, v in R.items()}
        print('sem os irmãos: %d de %d radiografias' % (len(R['limpa']), antes))
    val = {k: [r for r in v if r['fx'] is not None] for k, v in R.items()}
    n0 = lambda r: r['notas'][0]
    fr = [n0(r) for k in val for r in val[k] if r['fx'] == 1]
    nm = [n0(r) for k in val for r in val[k] if r['fx'] == 0]
    if a.usa:
        c = json.load(open(a.usa, encoding='utf-8'))['cortes']
    else:
        c = {'duvida': float(np.quantile(fr, 0.05))}
        c['sim'] = float(max(c['duvida'], np.quantile(nm, 0.90)))
        c['regiao'] = {}
        for j, k in enumerate(U.REG):
            T = [r for q in val for r in val[q] if r['fx'] == 1 and r['reg'][k] is not None]
            y, p = np.array([r['reg'][k] for r in T]), np.array([r['notas'][1 + j] for r in T])
            if (y == 1).sum() < 50 or (y == 0).sum() < 20:      # limpa + tela: 25 radiografias
                c['regiao'][k] = None
                continue
            g = np.unique(np.round(p, 3))
            c['regiao'][k] = float(max(g, key=lambda t: (p[y == 1] >= t).mean() + (p[y == 0] < t).mean()))
        c['partes'] = False
    print('radiografias %d (fraturas %d, sem %d) | cortes %s' % (len(val['limpa']), sum(r['fx'] == 1 for r in val['limpa']), sum(r['fx'] == 0 for r in val['limpa']), json.dumps(c)))
    res = {}
    if not a.usa and len({r['dobra'] for r in val['limpa']}) > 2:      # o corte de cada parte escolhido só com as outras: o acerto sem otimismo
        for nome, L in val.items():
            q = {'sens_alerta': [], 'espec_alerta': [], 'sens_sim': [], 'espec_sim': []}
            for d in sorted({r['dobra'] for r in L}):
                T = [r for k in val for r in val[k] if r['dobra'] != d]
                u = float(np.quantile([n0(r) for r in T if r['fx'] == 1], 0.05))
                s = max(u, float(np.quantile([n0(r) for r in T if r['fx'] == 0], 0.90)))
                for r in L:
                    if r['dobra'] == d:
                        for g, z in (('alerta', u), ('sim', s)):
                            q[('sens_' if r['fx'] == 1 else 'espec_') + g].append((n0(r) >= z) == (r['fx'] == 1))
            res['%s | corte escolhido fora da parte' % nome] = {k: float(np.mean(v)) for k, v in q.items()}
            print('corte escolhido fora da parte (%s): ' % nome + ', '.join('%s %.0f%% (%.0f a %.0f)' % ((k, 100 * np.mean(v)) + tuple(100 * z for z in wilson(sum(v), len(v)))) for k, v in q.items()))
    for nome, L in val.items():
        print('\n== ' + nome)
        grupos = [('todas', L), ('bases que o v7 nunca viu', [r for r in L if not r['viu']])] + [(b, [r for r in L if r['base'] == b]) for b in sorted({r['base'] for r in L})] + \
            [('com fise aberta', [r for r in L if r.get('fise')])]
        for g, l in grupos:
            y, p = np.array([r['fx'] for r in l]), np.array([n0(r) for r in l])
            f, s = p[y == 1], p[y == 0]
            x = {'n_fx': len(f), 'n_sem': len(s), 'auc': auc(y, p)}
            if len(f):
                x.update(sens_alerta=float((f >= c['duvida']).mean()), sens_sim=float((f >= c['sim']).mean()))
            if len(s):
                x.update(espec_alerta=float((s < c['duvida']).mean()), espec_sim=float((s < c['sim']).mean()))
            res['%s | %s' % (nome, g)] = x
            i = ic(y, p) if g in ('todas', 'bases que o v7 nunca viu') else None
            print('%-26s fx %3d sem %3d | AUC %.3f%s | alerta: sens %s espec %s | "Fratura": sens %s espec %s' % (g, len(f), len(s), x['auc'], ' (%.3f a %.3f)' % tuple(i) if i is not None else '',
                  *['%.0f%%' % (100 * x[q]) if q in x else '--' for q in ('sens_alerta', 'espec_alerta', 'sens_sim', 'espec_sim')]))
        for p_ in '1234':
            l = [r for r in L if str(r.get('neer_base')) == p_ and r['fx'] == 1]
            if l:
                print('   Roboflow %s partes: n %d, alerta %d, "Fratura" %d' % (p_, len(l), sum(n0(r) >= c['duvida'] for r in l), sum(n0(r) >= c['sim'] for r in l)))
        F = [r for r in L if r['fx'] == 1]      # todas as fraturas: a que passou sem alerta conta como região não apontada
        for j, k in enumerate(U.REG):
            t = c['regiao'].get(k)
            T = [r for r in F if r['reg'][k] is not None]
            y, p = np.array([r['reg'][k] for r in T]), np.array([r['notas'][1 + j] if n0(r) >= c['duvida'] else 0.0 for r in T])
            ious = [U.iou(r['caixas'][k][0], r['cx'][k]) if r['caixas'][k] else 0.0 for r in T if r['reg'][k] == 1 and k in r['cx'] and n0(r) >= c['duvida'] and (t is None or r['notas'][1 + j] >= t)]
            if t is None:
                print('região %-3s: %d com, sem corte | AUC %.3f' % (k, (y == 1).sum(), auc(y, p)))
                continue
            res['%s | regiao %s' % (nome, k)] = {'n': int((y == 1).sum()), 'auc': auc(y, p), 'sens': float((p[y == 1] >= t).mean()), 'espec': float((p[y == 0] < t).mean()), 'iou': float(np.median(ious)), 'iou30': float((np.array(ious) >= .3).mean())}
            print('região %-3s: %d com, %d sem | AUC %.3f | acha %.0f%%, não inventa %.0f%% | caixa: IoU mediano %.2f, >=0,3 em %.0f%%, >=0,5 em %.0f%%' % (
                k, (y == 1).sum(), (y == 0).sum(), auc(y, p), 100 * (p[y == 1] >= t).mean(), 100 * (p[y == 0] < t).mean(), np.median(ious), 100 * (np.array(ious) >= .3).mean(), 100 * (np.array(ious) >= .5).mean()))
        um = [U.iou(r['umero'], r['cx']['umero']) if r['umero'] else 0.0 for r in L if 'umero' in r['cx']]
        print('úmero proximal achado: IoU mediano %.2f, >=0,5 em %.0f%% de %d' % (np.median(um), 100 * (np.array(um) >= .5).mean(), len(um)))
        res['%s | umero' % nome] = {'iou': float(np.median(um)), 'iou50': float((np.array(um) >= .5).mean()), 'n': len(um)}
        N = [(r['neer_base'] or r['neer'], int(np.argmax(r['partes'])) + 1) for r in F if (r['neer_base'] or r['neer']) and n0(r) >= c['duvida']]
        if N:
            print('partes de Neer: iguais %.0f%%, a uma de distância %.0f%% de %d' % (100 * np.mean([x == y for x, y in N]), 100 * np.mean([abs(x - y) <= 1 for x, y in N]), len(N)))
            res['%s | neer' % nome] = {'iguais': float(np.mean([x == y for x, y in N])), 'uma': float(np.mean([abs(x - y) <= 1 for x, y in N])), 'n': len(N)}
    if a.cortes:
        limpo = {k: {q: (None if isinstance(v, float) and not np.isfinite(v) else v) for q, v in d.items()} for k, d in res.items()}      # NaN não é JSON: o app não abriria
        json.dump({'cortes': c, 'resultados': limpo}, open(a.cortes, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, allow_nan=False)


if __name__ == '__main__':
    main()
