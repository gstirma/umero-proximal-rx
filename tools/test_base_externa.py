"""Confere tools/base_externa.py (lotes, respostas nos dois esquemas, consenso, adjudicação e kappa) com casos pequenos feitos à mão.
Roda em CPU, sem rede e sem tocar em nenhuma base de verdade (usa uma pasta temporária).
Uso: python -I tools/test_base_externa.py
"""
import argparse, contextlib, csv, importlib.util, io, json, os, sys, tempfile

sys.dont_write_bytecode = True   # o teste não deixa __pycache__ na pasta tools

AQUI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('base_externa', os.path.join(AQUI, 'base_externa.py'))
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)

falhas = 0


def chk(nome, ok, obtido=''):
    global falhas
    if not ok:
        falhas += 1
    sys.stdout.write('%s %s -> %s\n' % ('ok  ' if ok else 'FAIL', nome, obtido))


def perto(a, b, t=0.0006):
    return a is not None and abs(a - b) <= t


def roda(fn, **k):
    """Chama um comando do programa e devolve o que ele escreveu."""
    s = io.StringIO()
    with contextlib.redirect_stdout(s):
        fn(argparse.Namespace(**k))
    return s.getvalue()


def le_csv(arq):
    with open(arq, encoding='utf-8') as f:
        return list(csv.DictReader(f))


# ---------- aritmética dos kappas, em exemplos de resultado conhecido ----------
# Fleiss 1971, exemplo clássico: 10 casos, 14 avaliadores, 5 categorias -> 0,210
FLEISS = [[0, 0, 0, 0, 14], [0, 2, 6, 4, 2], [0, 0, 3, 5, 6], [0, 3, 9, 2, 0], [2, 2, 8, 1, 1], [7, 7, 0, 0, 0], [3, 2, 6, 3, 0], [2, 5, 3, 2, 2], [6, 5, 2, 1, 0], [0, 2, 2, 3, 7]]
k, n = B.fleiss([dict(zip('abcde', l)) for l in FLEISS], 'abcde')
chk('Fleiss, exemplo clássico de 10 casos e 14 avaliadores = 0,210', perto(k, 0.210) and n == 10, '%.4f em %d' % (k, n))
# Cohen, exemplo clássico: 20 sim/sim, 5 sim/não, 10 não/sim, 15 não/não -> concordância 0,70, kappa 0,40
TAB = [('1', '1')] * 20 + [('1', '0')] * 5 + [('0', '1')] * 10 + [('0', '0')] * 15
po, k, n = B.cohen(TAB, ('1', '0'))
chk('Cohen, exemplo clássico de 50 casos = 0,40', perto(po, 0.70) and perto(k, 0.40) and n == 50, '%.3f %.3f' % (po, k))
po, kp, n = B.cohen_ponderado(TAB, ('1', '0'))
chk('Cohen ponderado com duas categorias é igual ao sem peso', perto(kp, 0.40) and perto(po, 0.70), '%.3f' % kp)
# Ponderado linear, conta feita à mão com 5 pares na escala NORMAL, 1, 2, 3, 4 (peso |i - j| / 4):
#   vizinhas: (N,N) (N,N) (1,1) (4,4) (N,1): observada 0,25/5 = 0,05; esperada 37/100 = 0,37; kappa = 1 - 0,05/0,37 = 0,8649
#   extremos: (N,N) (N,N) (1,1) (4,4) (N,4): observada 1/5 = 0,20;    esperada 46/100 = 0,46; kappa = 1 - 0,20/0,46 = 0,5652
#   sem peso, os dois cenários dão o mesmo número: (0,8 - 0,36) / 0,64 = 0,6875
VIZ = [('NORMAL', 'NORMAL')] * 2 + [('1', '1'), ('4', '4'), ('NORMAL', '1')]
EXT = [('NORMAL', 'NORMAL')] * 2 + [('1', '1'), ('4', '4'), ('NORMAL', '4')]
kv, ke = B.cohen_ponderado(VIZ, B.NEER)[1], B.cohen_ponderado(EXT, B.NEER)[1]
chk('Neer ponderado: discordância entre vizinhas 0,865 e entre extremos 0,565 (conta à mão)', perto(kv, 0.864865) and perto(ke, 0.565217), '%.4f %.4f' % (kv, ke))
chk('sem peso, os dois cenários dão o mesmo kappa (0,6875): o peso é que separa', perto(B.cohen(VIZ, B.NEER)[1], 0.6875) and perto(B.cohen(EXT, B.NEER)[1], 0.6875), '%.4f' % B.cohen(VIZ, B.NEER)[1])
lo, hi = B.ic95(TAB, lambda ps: B.cohen(ps, ('1', '0'))[1], 500, 7)
lo2, hi2 = B.ic95(TAB, lambda ps: B.cohen(ps, ('1', '0'))[1], 500, 7)
chk('IC 95% por reamostragem: contém a estimativa, tem largura e se repete com a mesma semente', lo < 0.40 < hi and 0.2 < hi - lo < 0.7 and (lo, hi) == (lo2, hi2), '%.3f a %.3f' % (lo, hi))
chk('IC 95%: sem casos suficientes não inventa intervalo', B.ic95([('1', '1')], lambda ps: 1.0) == (None, None) and B.ic95([('1', '1')] * 30, lambda ps: B.cohen(ps, ('1', '0'))[1]) == (None, None), 'None')

# ---------- votos e situações ----------
C = __import__('collections').Counter
chk('decide: um voto só é "leitor único", nunca "unânime", mesmo com mínimo 1', B.decide(C({'sim': 1}), 1) == ('sim', 'leitor único') and B.decide(C({'sim': 1}), 2) == ('sim', 'leitor único'), B.decide(C({'sim': 1}), 1))
chk('decide: dois que discordam vão para um terceiro leitor; 2 a 2 e 2-1-1 ficam para decidir', B.decide(C({'sim': 1, 'nao': 1}), 2) == ('', 'terceiro leitor') and B.decide(C({'sim': 2, 'nao': 2}), 2) == ('', 'decidir') and B.decide(C({'sim': 2, 'nao': 1, 'duvida': 1}), 2) == ('', 'decidir'), 'ok')
chk('decide: unânime e maioria', B.decide(C({'sim': 3}), 2) == ('sim', 'unânime') and B.decide(C({'sim': 2, 'nao': 1}), 2) == ('sim', 'maioria'), 'ok')
chk('nomes parecidos: "a" e "A" são apontados', B.nomes_parecidos(['a', 'A', 'b']) == [['A', 'a']] and B.nomes_parecidos(['Dra. Ana', 'dra ana', 'Ana']) == [['Dra. Ana', 'dra ana']], B.nomes_parecidos(['a', 'A', 'b']))

# ---------- leitura do app nos dois esquemas ----------
e1 = B.linha_de({'fratura': 'sim', 'partes': '3', 'tracos': ['cc', 'tm'], 'lux': 'nao', 'descartar': False})
chk('esquema 1: leitura antiga vira linha, com o que não era coletado em branco', e1['esquema'] == '1' and e1['classe'] == '3' and e1['fratura'] == 'sim' and e1['cc'] == '1' and e1['tme'] == '0' and e1['cominuicao'] == '' and e1['sintese'] == '' and e1['rodada'] == '1', e1)
chk('esquema 1: "não serve" antigo e leitura incompleta', B.linha_de({'descartar': True})['serve'] == 'nao' and B.linha_de({'fratura': 'sim'}) is None, 'ok')
e2 = B.linha_de({'esquema': 2, 'motivo': None, 'fratura': 'sim', 'tracos': ['tm'], 'cominuicao': True, 'partes': None, 'lux': 'nao_avaliavel', 'sintese': False, 'antiga': True, 'foraUP': False,
                 'incid': ['ap', None, 'axilar'], 'rodada': 2, 'segundos': 37})
chk('esquema 2: Neer opcional, luxação não avaliável, campos binários, incidência, rodada e segundos', e2['esquema'] == '2' and e2['partes'] == '' and e2['classe'] == 'FX' and e2['luxacao'] == 'nao_avaliavel' and e2['cominuicao'] == '1' and e2['antiga'] == '1' and e2['sintese'] == '0' and e2['incidencias'] == 'ap||axilar' and e2['rodada'] == '2' and e2['segundos'] == '37', e2)
chk('0.32: residente que respondeu "não sei" onde entra como leitura completa', B.linha_de({'esquema': 2, 'fratura': 'sim', 'tracos': [], 'ondeNaoSabe': True, 'partesNaoSabe': True, 'lux': 'nao'})['classe'] == 'FX' and B.linha_de({'esquema': 2, 'fratura': 'sim', 'tracos': [], 'lux': 'nao'}) is None, 'ok')
e3 = B.linha_de({'esquema': 2, 'motivo': 'sintese', 'fratura': 'sim', 'tracos': ['cc'], 'lux': 'nao'})
chk('esquema 2: motivo que exclui não apaga o resto da leitura e guarda o material de síntese', e3['serve'] == 'nao' and e3['motivo'] == 'sintese' and e3['sintese'] == '1' and e3['fratura'] == 'sim' and e3['cc'] == '1' and e3['classe'] == 'descartar', e3)
e4 = B.linha_de({'esquema': 2, 'motivo': 'outra_doenca', 'fratura': 'nao', 'lux': 'nao'})
chk('esquema 2: "outra doença" é negativo que vale; dúvida é aceita; sem luxação fica incompleta', e4['serve'] == 'sim' and e4['classe'] == 'NORMAL' and B.linha_de({'esquema': 2, 'fratura': 'duvida', 'lux': 'nao'})['classe'] == 'DUVIDA' and B.linha_de({'esquema': 2, 'fratura': 'nao'}) is None, e4['classe'])

# ---------- base de mentira ----------
tmp = tempfile.TemporaryDirectory()
base = os.path.join(tmp.name, 'base')
os.makedirs(os.path.join(base, 'imagens'))
JPEG = b'\xff\xd8\xff\xc0\x00\x11\x08\x00\x40\x00\x30' + b'\x00' * 40   # cabeçalho mínimo: 48 x 64
codigos = ['RBF-%04d' % i for i in range(1, 61)]
with open(os.path.join(base, 'rotulos.csv'), 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f)
    w.writerow(['codigo', 'classe_base', 'obs'])
    for i, c in enumerate(codigos):
        w.writerow([c, 'NORMAL' if i < 30 else '2', 'marcado como anormal por Stanford' if i >= 30 else ''])
        with open(os.path.join(base, 'imagens', c + '.jpg'), 'wb') as g:
            g.write(JPEG)


def l2(fx='sim', tracos=('tm',), lux='nao', **k):
    return dict({'esquema': 2, 'motivo': None, 'fratura': fx, 'tracos': list(tracos) if fx != 'nao' else [], 'cominuicao': False, 'partes': None, 'lux': lux,
                 'sintese': False, 'antiga': False, 'foraUP': False, 'incid': [], 'rodada': 1, 'segundos': 20}, **k)


def item(cod, leitura, conferido=True, historico=None, leitor=None):
    d = {'codigo': cod, 'conferido': conferido, 'alterado': '2026-12-01T10:00:00Z', 'leitura': leitura, 'historico': historico or []}
    if leitor:
        d['leitor'] = leitor
    return d


def arquivo(nome, leitor, itens):
    arq = os.path.join(tmp.name, nome)
    with open(arq, 'w', encoding='utf-8') as f:
        json.dump({'app': 'umero-proximal-rx', 'tipo': 'treino', 'esquema': 2, 'leitor': leitor, 'itens': itens}, f)
    return arq


# casos 1 a 50: leitor01 e leitor02 marcam o colo cirúrgico conforme a tabela do exemplo de Cohen (20, 5, 10, 15); todos têm tuberosidade maior
a1, a2, a3 = [], [], []
for i, (x, y) in enumerate(TAB):
    cod = codigos[i]
    r1 = l2(tracos=('tm', 'cc') if x == '1' else ('tm',))
    # releitura do leitor01 (rodada 2): marca o colo cirúrgico como o leitor02 marcou -> ele contra ele mesmo dá a mesma tabela (kappa 0,40)
    r1b = l2(tracos=('tm', 'cc') if y == '1' else ('tm',), rodada=2)
    a1.append(item(cod, r1b, historico=[{'leitura': r1, 'alterado': '2026-11-10T10:00:00Z'}]))
    a2.append(item(cod, l2(tracos=('tm', 'cc') if y == '1' else ('tm',))))
# 51: só o leitor03 leu
a3.append(item('RBF-0051', l2(fx='nao')))
# 52: os três veem fratura e divergem nas partes de Neer (2, 3 e 4)
for a, p in ((a1, '2'), (a2, '3'), (a3, '4')):
    a.append(item('RBF-0052', l2(partes=p)))
# 53: um tira o caso do treino (ilegível) e o outro vê fratura em 2 partes
a1.append(item('RBF-0053', l2(fx=None, tracos=(), lux=None, motivo='ilegivel')))
a2.append(item('RBF-0053', l2(partes='2')))
# 54 e 55: dois leitores discordam sobre a fratura; o responsável decide (no 55, quem decide também leu)
for cod in ('RBF-0054', 'RBF-0055'):
    a1.append(item(cod, l2()))
    a2.append(item(cod, l2(fx='nao')))
# 56: duas respostas do formulário antigo (esquema 1)
for a in (a1, a2):
    a.append(item('RBF-0056', {'fratura': 'sim', 'partes': '3', 'tracos': ['cc', 'tm'], 'lux': 'nao', 'descartar': False}))
# 57: dois tiram o caso por material de síntese, um lê fratura
a1.append(item('RBF-0057', l2(fx=None, tracos=(), lux=None, motivo='sintese', sintese=True)))
a2.append(item('RBF-0057', l2(fx=None, tracos=(), lux=None, motivo='sintese', sintese=True)))
a3.append(item('RBF-0057', l2(sintese=True)))
# 58: ninguém leu. 59: resposta ainda não conferida. 60: resposta incompleta
a3.append(item('RBF-0059', l2(), conferido=False))
a3.append(item('RBF-0060', l2(lux=None)))
a3.append(item('XXX-0001', l2()))
saida = roda(B.volta, base=base, arquivos=[arquivo('uprx-treino-leitor01.json', 'leitor01', a1), arquivo('uprx-treino-leitor02.json', 'leitor02', a2), arquivo('uprx-treino-leitor03.json', 'leitor03', a3)])
ls = le_csv(os.path.join(base, 'leituras.csv'))
chk('volta: uma linha por caso, leitor e rodada; a releitura não apaga a primeira leitura', sum(1 for r in ls if r['leitor'] == 'leitor01' and r['codigo'] == 'RBF-0001') == 2 and {r['rodada'] for r in ls if r['leitor'] == 'leitor01' and r['codigo'] == 'RBF-0001'} == {'1', '2'} and sum(1 for r in ls if r['rodada'] == '2') == 50, len(ls))
chk('volta: conta o que pulou (não conferida, incompleta, de outra base)', '1 ainda não conferidas, puladas' in saida and '1 incompletas, puladas' in saida and '1 de outra base, ignoradas' in saida and '50 respostas anteriores guardadas' in saida, saida.strip().splitlines()[2])
chk('volta: aceita os dois esquemas no mesmo arquivo', {r['esquema'] for r in ls if r['codigo'] == 'RBF-0056'} == {'1'} and {r['esquema'] for r in ls if r['codigo'] == 'RBF-0052'} == {'2'}, 'ok')
antes = open(os.path.join(base, 'leituras.csv'), encoding='utf-8').read()
roda(B.volta, base=base, arquivos=[arquivo('uprx-treino-leitor02.json', 'leitor02', a2)])
chk('volta: mandar de novo o arquivo do mesmo leitor não duplica nem muda nada', open(os.path.join(base, 'leituras.csv'), encoding='utf-8').read() == antes, 'igual')

# adjudicação: arquivo do responsável, que o programa nunca reescreve
ADJ = ('codigo,caracteristica,valor,quem,data,motivo\n'
       'RBF-0054,fratura,sim,chefe,2026-12-05,traço no colo cirúrgico visto na ampliação\n'
       'RBF-0054,tm,sim,chefe,2026-12-05,\n'
       'RBF-0055,fratura,nao,Leitor01,2026-12-05,\n'
       'RBF-0055,tm,0,Leitor01,2026-12-05,\n'
       'RBF-0052,fratura,talvez,chefe,2026-12-05,valor fora do dicionário\n'
       'RBF-0053,serve,sim,,2026-12-05,sem dizer quem\n')
with open(os.path.join(base, 'adjudicacao.csv'), 'w', encoding='utf-8', newline='') as f:
    f.write(ADJ)
saida = roda(B.consenso, base=base, minimo=2, reamostras=300, semente=2026)
co = {r['codigo']: r for r in le_csv(os.path.join(base, 'consenso.csv'))}
chk('consenso: leitor único é situação própria, com a leitura dele', co['RBF-0051']['situacao'] == 'leitor único' and co['RBF-0051']['fratura'] == 'nao' and co['RBF-0051']['rotulo'] == 'NORMAL', co['RBF-0051']['situacao'])
chk('consenso: três veem fratura e divergem no Neer -> fratura sim se mantém, sem pendência', co['RBF-0052']['fratura'] == 'sim' and co['RBF-0052']['tm'] == '1' and co['RBF-0052']['partes'] == '' and co['RBF-0052']['situacao'] == 'unânime' and co['RBF-0052']['pendencias'] == '', co['RBF-0052']['situacao'] + ' ' + co['RBF-0052']['fratura'])
chk('consenso: um exclui e o outro lê 2 partes -> fila de terceiro leitor, não "unânime"', co['RBF-0053']['situacao'] == 'terceiro leitor' and 'serve:terceiro leitor' in co['RBF-0053']['pendencias'] and co['RBF-0053']['serve'] == '', co['RBF-0053']['situacao'] + ' | ' + co['RBF-0053']['pendencias'])
chk('consenso: decisão do responsável vale e fica registrada', co['RBF-0054']['situacao'] == 'adjudicado' and co['RBF-0054']['fratura'] == 'sim' and co['RBF-0054']['tm'] == '1' and 'fratura=sim(chefe)' in co['RBF-0054']['adjudicado'] and co['RBF-0054']['adjudicador_leu'] == '', co['RBF-0054']['adjudicado'])
chk('consenso: avisa quando quem decide também leu o caso', co['RBF-0055']['adjudicador_leu'] == 'sim' and co['RBF-0055']['fratura'] == 'nao' and 'quem decidiu também foi leitor' in saida, co['RBF-0055']['adjudicado'])
chk('consenso: linha inválida da adjudicação é ignorada com aviso', saida.count('adjudicacao.csv linha') == 2 and co['RBF-0052']['adjudicado'] == '', [l for l in saida.splitlines() if 'linha' in l])
chk('consenso: respostas do esquema 1 entram; o que elas não tinham fica sem voto', co['RBF-0056']['fratura'] == 'sim' and co['RBF-0056']['cc'] == '1' and co['RBF-0056']['partes'] == '3' and co['RBF-0056']['cominuicao'] == '' and co['RBF-0056']['rotulo'] == '3' and co['RBF-0056']['situacao'] == 'unânime', co['RBF-0056']['situacao'])
chk('consenso: caso excluído pela maioria guarda o motivo e o material de síntese', co['RBF-0057']['situacao'] == 'excluído' and co['RBF-0057']['serve'] == 'nao' and co['RBF-0057']['motivo'] == 'sintese' and co['RBF-0057']['sintese'] == '1' and co['RBF-0057']['fratura'] == '' and co['RBF-0057']['rotulo'] == 'descartar', co['RBF-0057']['situacao'])
chk('consenso: sem leitura; e dois leitores que discordam no colo cirúrgico vão para terceiro leitor', co['RBF-0058']['situacao'] == 'sem leitura' and co['RBF-0021']['situacao'] == 'terceiro leitor' and co['RBF-0001']['situacao'] == 'unânime' and co['RBF-0001']['cc'] == '1', co['RBF-0021']['pendencias'])
chk('adjudicação: o arquivo não é reescrito', open(os.path.join(base, 'adjudicacao.csv'), encoding='utf-8', newline='').read() == ADJ, 'igual')
c1 = open(os.path.join(base, 'consenso.csv'), encoding='utf-8').read()
k1 = open(os.path.join(base, 'concordancia.csv'), encoding='utf-8').read()
roda(B.consenso, base=base, minimo=2, reamostras=300, semente=2026)
chk('rodar o consenso de novo dá o mesmo resultado e não perde a adjudicação', open(os.path.join(base, 'consenso.csv'), encoding='utf-8').read() == c1 and open(os.path.join(base, 'concordancia.csv'), encoding='utf-8').read() == k1 and open(os.path.join(base, 'adjudicacao.csv'), encoding='utf-8', newline='').read() == ADJ, 'igual')

# concordância por característica
cc = [r for r in le_csv(os.path.join(base, 'concordancia.csv')) if r['caracteristica'] == 'cc']
par = [r for r in cc if r['medida'] == 'cohen' and r['leitores'] == 'leitor01 x leitor02'][0]
# casos 1 a 50 dão a tabela 20/5/10/15; entram ainda os casos 52, 54 e 55 (nenhum dos dois marca o colo cirúrgico) e o 56 (os dois marcam): 21/5/10/18.
# À mão: concordância 39/54 = 0,7222; esperada (26 x 31 + 28 x 23) / 54² = 0,4973; kappa = (0,7222 - 0,4973) / 0,5027 = 0,4475
T2 = TAB + [('0', '0')] * 3 + [('1', '1')]
esperado = B.cohen(T2, ('1', '0'))[1]
chk('kappa por característica: colo cirúrgico entre leitor01 e leitor02 bate com a conta à mão (tabela 21/5/10/18 = 0,4475)', perto(float(par['kappa']), esperado, 0.0011) and par['casos'] == '54' and perto(esperado, 0.4475, 0.001), par['kappa'] + ' em ' + par['casos'])
chk('kappa com IC 95%: o intervalo contém a estimativa', par['ic95_inf'] and float(par['ic95_inf']) < float(par['kappa']) < float(par['ic95_sup']), par['ic95_inf'] + ' a ' + par['ic95_sup'])
fl = [r for r in cc if r['medida'] == 'fleiss'][0]
chk('kappa de Fleiss do colo cirúrgico calculado e com IC', fl['kappa'] and fl['ic95_inf'] and float(fl['ic95_inf']) < float(fl['kappa']) < float(fl['ic95_sup']) and int(fl['positivos']) >= 35, fl['kappa'] + ' (' + fl['ic95_inf'] + ' a ' + fl['ic95_sup'] + '), positivos ' + fl['positivos'])
intra = [r for r in cc if r['medida'] == 'intraobservador' and r['leitores'] == 'leitor01'][0]
chk('concordância do leitor com ele mesmo (rodada 1 contra a releitura): tabela 20/5/10/15 = 0,40 em 50 casos', perto(float(intra['kappa']), 0.40, 0.0011) and intra['casos'] == '50' and perto(float(intra['concordancia']), 0.70, 0.0011), intra['kappa'] + ' em ' + intra['casos'])
medidas = {(r['caracteristica'], r['medida']) for r in le_csv(os.path.join(base, 'concordancia.csv'))}
chk('concordancia.csv tem "entra ou não entra", cada característica e o Neer ponderado', all((c, 'fleiss') in medidas for c in ('serve',) + B.CARACTERISTICAS) and ('neer', 'cohen ponderado (linear)') in medidas, len(medidas))
chk('consenso: leitor único nunca sai "unânime", mesmo com --minimo 1', 'unânime' not in {r['situacao'] for r in le_csv(os.path.join(base, 'consenso.csv')) if r['leitores'] == '1'} and
    (roda(B.consenso, base=base, minimo=1, reamostras=50, semente=1) or True) and {r['codigo']: r for r in le_csv(os.path.join(base, 'consenso.csv'))}['RBF-0051']['situacao'] == 'leitor único'
    and {r['codigo']: r for r in le_csv(os.path.join(base, 'consenso.csv'))}['RBF-0053']['situacao'] == 'terceiro leitor', 'ok')

# apelidos e nomes parecidos
with open(os.path.join(base, 'leitores.csv'), 'w', encoding='utf-8', newline='') as f:
    f.write('apelido,leitor\nDra. Ana,leitor03\n')
saida = roda(B.volta, base=base, arquivos=[arquivo('uprx-treino-ana.json', ' dra  ana ', [item('RBF-0058', l2(fx='nao'))]), arquivo('uprx-treino-L2.json', 'LEITOR02', [item('RBF-0058', l2(fx='nao'))])])
ls = le_csv(os.path.join(base, 'leituras.csv'))
chk('volta: apelido de leitores.csv junta as grafias do mesmo leitor', any(r['codigo'] == 'RBF-0058' and r['leitor'] == 'leitor03' for r in ls) and not any('ana' in r['leitor'].lower() for r in ls), sorted({r['leitor'] for r in ls}))
chk('volta: nomes parecidos sem apelido geram aviso', 'AVISO: nomes de leitor parecidos' in saida and 'LEITOR02, leitor02' in saida, [l for l in saida.splitlines() if 'AVISO' in l])

# 0.32: "não sei onde" e as perguntas que o residente não vê não votam "não"
nsei = dict(B.linha_de(l2(tracos=(), ondeNaoSabe=True)), leitor='leitor01')
chk('0.32: "não sei onde" não vira voto de que não há traço', nsei['fratura'] == 'sim' and all(B.voto(nsei, t) == '' for t in B.TRACOS), [B.voto(nsei, t) for t in B.TRACOS])
marca = dict(B.linha_de(l2(tracos=('cc',))), leitor='leitor01')
chk('0.32: quem marcou uma região continua votando nas outras', B.voto(marca, 'cc') == '1' and B.voto(marca, 'tm') == '0', [B.voto(marca, t) for t in B.TRACOS])
resid = dict(marca, leitor='r:7')
chk('0.32: o residente não vota no que a tela dele não pergunta, e vota no resto', all(B.voto(resid, q) == '' for q in ('serve', 'cominuicao', 'sintese', 'antiga', 'fora_up')) and B.voto(resid, 'cc') == '1' and B.voto(resid, 'fratura') == 'sim' and B.voto(marca, 'cominuicao') == '0', [B.voto(resid, q) for q in ('serve', 'cominuicao', 'cc')])
duv = dict(B.linha_de(l2(fx='duvida', tracos=())), leitor='r:7')
chk('0.32: residente que não sabe se há fratura não vota nas regiões', all(B.voto(duv, t) == '' for t in B.TRACOS) and B.voto(duv, 'fratura') == 'duvida', B.voto(duv, 'fratura'))

# 0.32: a resposta do residente (leitor r:<número>) não vota no consenso, a não ser com --com-residentes
arq_l = os.path.join(base, 'leituras.csv')
guarda = open(arq_l, encoding='utf-8').read()
linhas = le_csv(arq_l)
modelo = [r for r in linhas if r['rodada'] == '1' and r['fratura'] == 'sim'][0]
antes_c = {r['codigo']: r for r in (roda(B.consenso, base=base, minimo=2, reamostras=50, semente=1) or True) and le_csv(os.path.join(base, 'consenso.csv'))}[modelo['codigo']]
with open(arq_l, 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(linhas[0]))
    w.writeheader()
    w.writerows(linhas + [dict(modelo, leitor='r:%d' % n, fratura='nao') for n in (7, 8, 9, 10, 11)])
saida = roda(B.consenso, base=base, minimo=2, reamostras=50, semente=1)
sem = {r['codigo']: r for r in le_csv(os.path.join(base, 'consenso.csv'))}[modelo['codigo']]
roda(B.consenso, base=base, minimo=2, reamostras=50, semente=1, com_residentes=True)
com = {r['codigo']: r for r in le_csv(os.path.join(base, 'consenso.csv'))}[modelo['codigo']]
chk('consenso: o voto dos residentes fica fora, e o programa avisa', sem == antes_c and '5 respostas de 5 residentes ficaram fora' in saida, [sem['leitores'], antes_c['leitores']])
chk('consenso: com --com-residentes o voto deles conta', int(com['leitores']) == int(antes_c['leitores']) + 5, com['leitores'])
with open(arq_l, 'w', encoding='utf-8', newline='') as f:
    f.write(guarda)

# leituras.csv gravado pela versão anterior do programa
velha = os.path.join(tmp.name, 'velha')
os.makedirs(velha)
with open(os.path.join(velha, 'rotulos.csv'), 'w', encoding='utf-8', newline='') as f:
    f.write('codigo,classe_base,obs\nRBF-0001,2,\nRBF-0002,NORMAL,\nRBF-0003,NORMAL,\n')
with open(os.path.join(velha, 'leituras.csv'), 'w', encoding='utf-8', newline='') as f:
    f.write('codigo,leitor,classe,tracos,luxacao,alterado,arquivo\nRBF-0001,a,2,cc,nao,x,y\nRBF-0001,b,2,cc tm,nao,x,y\nRBF-0002,a,NORMAL,,nao,x,y\nRBF-0002,b,descartar,,,x,y\nRBF-0003,a,NORMAL,,nao,x,y\n')
roda(B.consenso, base=velha, minimo=2, reamostras=50, semente=1)
cv = {r['codigo']: r for r in le_csv(os.path.join(velha, 'consenso.csv'))}
chk('leituras.csv do formato antigo continua legível', cv['RBF-0001']['fratura'] == 'sim' and cv['RBF-0001']['cc'] == '1' and cv['RBF-0001']['rotulo'] == '2' and cv['RBF-0001']['situacao'] == 'terceiro leitor' and cv['RBF-0002']['situacao'] == 'terceiro leitor' and cv['RBF-0003']['situacao'] == 'leitor único', [cv[c]['situacao'] for c in sorted(cv)])

# lotes para o app: sorteados, e o lote cego sem nada da origem
roda(B.para_app, base=base, nome='Base de teste', lote=20, com_classe=False, cego=False, semente='s1')
pasta = os.path.join(base, 'para_o_app')
lotes = [json.load(open(os.path.join(pasta, n), encoding='utf-8')) for n in sorted(os.listdir(pasta))]
ordem = [c['codigo'] for l in lotes for c in l['casos']]
normais = [sum(1 for c in l['casos'] if int(c['codigo'][-4:]) <= 30) for l in lotes]
chk('para-app: os casos são sorteados antes de virar lotes (nenhum lote é um bloco de uma classe só)', len(lotes) == 3 and sorted(ordem) == codigos and ordem != codigos and all(0 < n < 20 for n in normais), normais)
roda(B.para_app, base=base, nome='Base de teste', lote=20, com_classe=False, cego=False, semente='s1')
ordem2 = [c['codigo'] for n in sorted(os.listdir(pasta)) for c in json.load(open(os.path.join(pasta, n), encoding='utf-8'))['casos']]
chk('para-app: a mesma semente dá os mesmos lotes; cada caso leva o nome do lote', ordem2 == ordem and lotes[0]['casos'][0]['dados']['treino']['lote'] == 'RBF-lote1' and lotes[2]['casos'][0]['dados']['treino']['lote'] == 'RBF-lote3', lotes[0]['casos'][0]['dados']['treino'])
chk('para-app sem --cego: a observação da base vai (como antes)', any(c['dados']['treino']['obs'] for l in lotes for c in l['casos']) and all(c['dados']['treino']['cego'] is False for l in lotes for c in l['casos']), 'ok')
roda(B.para_app, base=base, nome='MURA validação', lote=60, com_classe=True, cego=True, semente='s1')
txt = open(os.path.join(pasta, sorted(os.listdir(pasta))[0]), encoding='utf-8').read()
cego = json.loads(txt)['casos']
chk('para-app --cego: sem classe, sem observação e sem o nome da base, mesmo com --com-classe', 'Stanford' not in txt and 'MURA' not in txt and all(c['dados']['treino'] == {'base': '', 'classeBase': None, 'obs': '', 'cego': True, 'lote': 'RBF-lote1'} for c in cego), cego[0]['dados']['treino'])
roda(B.para_cloudflare, base=base, nome='MURA validação', restrito=True, cego=True)
sql = open(os.path.join(base, 'para_cloudflare', 'casos_d1.sql'), encoding='utf-8').read()
chk('para-cloudflare --cego: a observação não vai para o servidor; vai a marca [cego]', 'Stanford' not in sql and sql.count("'[cego]'") == 60, sql.count("'[cego]'"))
roda(B.para_cloudflare, base=base, nome='Base', restrito=False, cego=False)
sql = open(os.path.join(base, 'para_cloudflare', 'casos_d1.sql'), encoding='utf-8').read()
chk('para-cloudflare sem --cego: como antes', sql.count('Stanford') == 30 and '[cego]' not in sql, sql.count('Stanford'))

tmp.cleanup()
sys.stdout.write('%s\n' % ('%d FALHAS' % falhas if falhas else 'TUDO OK'))
sys.exit(1 if falhas else 0)
