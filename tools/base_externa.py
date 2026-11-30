"""Leva uma base externa já limpa ao app para o médico reler as classes, e traz a releitura de volta.

A pasta da base limpa tem `imagens/<CODIGO>.jpg` (sem identificação do paciente, já conferidas)
e `rotulos.csv` com pelo menos as colunas `codigo`, `classe_base` e `obs`.
`classe_base` vale NORMAL, 1, 2, 3, 4 ou "conflito:...".

Ida (arquivos para abrir no app, tela Treino > Abrir arquivo de treino; a aba Casos recusa esses casos):
  python tools/base_externa.py para-app D:/UmeroProximalRX/datasets/roboflow_umero_partes/limpa --nome "Roboflow humerus-f8eju"
  Os arquivos saem em <base>/para_o_app/, em lotes (padrão: 60 casos por arquivo).
  As partes de Neer da base vêm pré-marcadas; normal e conflito vêm em branco.

Volta (arquivo exportado pela tela Treino, uprx-treino-....json; também lê arquivos da aba Casos de versões antigas):
  python tools/base_externa.py volta D:/UmeroProximalRX/datasets/roboflow_umero_partes/limpa uprx-treino-....json [mais arquivos]
  Grava <base>/releitura.csv: releitura = NORMAL, 1 a 4, "descartar" ou "a conferir".
  Na aba Casos (versões antigas): "Conferi" com partes vira essa classe; "Conferi" sem partes e sem traço vira NORMAL.
  Também grava quais traços foram marcados (colo cirúrgico, tuberosidades, colo anatômico) e a luxação.
"""
import argparse, base64, csv, datetime, json, os, re, sys

RE_COD = re.compile(r'^[A-Z]{2,5}-\d{4}$')
TRACOS = ('fx_cc', 'fx_tm', 'fx_tme', 'fx_ca')


def tamanho_jpeg(b):
    """Largura e altura de um JPEG sem depender de biblioteca de imagem."""
    i = 2
    while i < len(b) - 9:
        if b[i] != 0xFF:
            i += 1
            continue
        m = b[i + 1]
        if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            return (b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]
        i += 2 + ((b[i + 2] << 8) | b[i + 3])
    raise ValueError('JPEG sem cabeçalho de tamanho')


def nome_classe(c):
    if c == 'NORMAL':
        return 'normal'
    if c in ('1', '2', '3', '4'):
        return '%s parte%s' % (c, '' if c == '1' else 's')
    return 'em conflito (%s)' % c.split(':', 1)[-1].replace('NORMAL', 'normal')


def para_app(a):
    linhas = list(csv.DictReader(open(os.path.join(a.base, 'rotulos.csv'), encoding='utf-8')))
    agora = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    saida = os.path.join(a.base, 'para_o_app')
    os.makedirs(saida, exist_ok=True)
    casos = []
    for r in linhas:
        cod = r['codigo']
        if not RE_COD.match(cod):
            sys.exit('código fora do padrão: %r' % cod)
        with open(os.path.join(a.base, 'imagens', cod + '.jpg'), 'rb') as f:
            b = f.read()
        if b[:2] != b'\xff\xd8':
            sys.exit('%s não é JPEG' % cod)
        w, h = tamanho_jpeg(b)
        classe = r['classe_base']
        partes = classe if classe in ('1', '2', '3', '4') else None
        obs = '%s. Classe da base: %s. Sem fratura: deixe as partes em branco e marque Conferi.' % (a.nome, nome_classe(classe))
        if r.get('obs'):
            obs += ' ' + r['obs'][0].upper() + r['obs'][1:] + '.'
        dados = {
            'app': 'umero-proximal-rx', 'versao': 'base-externa', 'caso': cod, 'semIdentificacao': True,
            'imagens': {'ap': {'largura': w, 'altura': h, 'larguraOriginal': w, 'alturaOriginal': h, 'fatorReducao': 1},
                        'perfil': None, 'axilar': None},
            'achados': {'v_ap': True, 'partes': partes},
            'paciente': {}, 'banco': {'obs': obs[:200]},
            # lido pela tela Treino do app (0.10 em diante); os campos acima servem às versões antigas
            'treino': {'base': a.nome, 'classeBase': classe if classe in ('NORMAL', '1', '2', '3', '4') else None,
                       'obs': (r.get('obs') or '')[:160]},
        }
        casos.append({'id': cod.lower(), 'codigo': cod, 'criado': agora, 'alterado': agora, 'conferido': False,
                      'dados': dados, 'imagens': {'ap': 'data:image/jpeg;base64,' + base64.b64encode(b).decode('ascii'),
                                                  'perfil': None, 'axilar': None}})
    n = max(1, a.lote)
    lotes = [casos[i:i + n] for i in range(0, len(casos), n)]
    prefixo = casos[0]['codigo'].split('-')[0]
    for k, lote in enumerate(lotes, 1):
        nome = 'uprx-%s-lote%d-de-%d.json' % (prefixo, k, len(lotes))
        with open(os.path.join(saida, nome), 'w', encoding='utf-8', newline='\n') as g:
            json.dump({'app': 'umero-proximal-rx', 'tipo': 'banco-de-casos', 'versao': 'base-externa', 'exportado': agora, 'casos': lote},
                      g, ensure_ascii=False)
        print('%s: %d casos (%s a %s), %.1f MB' % (nome, len(lote), lote[0]['codigo'], lote[-1]['codigo'],
                                                  os.path.getsize(os.path.join(saida, nome)) / 1e6))


def le_treino(itens, base_cod, atual):
    """Arquivo exportado pela tela Treino (tipo 'treino')."""
    n = 0
    for i in itens:
        if not isinstance(i, dict) or i.get('codigo') not in base_cod:
            continue
        l = i.get('leitura') if isinstance(i.get('leitura'), dict) else {}
        tracos = [t for t in (l.get('tracos') or []) if t in ('cc', 'tm', 'tme', 'ca')]
        if i.get('conferido') is not True:
            leitura = 'a conferir'
        elif l.get('descartar') is True:
            leitura = 'descartar'
        elif l.get('fratura') == 'nao':
            leitura = 'NORMAL'
        elif l.get('fratura') == 'sim' and l.get('partes') in ('1', '2', '3', '4'):
            leitura = l['partes']
        else:
            leitura = 'a conferir'
        lux = l.get('lux') if l.get('lux') in ('nao', 'anterior', 'posterior') else ''
        cod = i['codigo']
        atual[cod] = {'codigo': cod, 'classe_base': base_cod[cod]['classe_base'], 'releitura': leitura,
                      'tracos': ' '.join('fx_' + t for t in tracos) if leitura not in ('a conferir', 'descartar') else '',
                      'luxacao': lux if leitura not in ('a conferir', 'descartar') else '', 'alterado': i.get('alterado') or '', 'obs': ''}
        n += 1
    return n


def volta(a):
    linhas = list(csv.DictReader(open(os.path.join(a.base, 'rotulos.csv'), encoding='utf-8')))
    base_cod = {r['codigo']: r for r in linhas}
    destino = os.path.join(a.base, 'releitura.csv')
    atual = {}
    if os.path.isfile(destino):
        atual = {r['codigo']: r for r in csv.DictReader(open(destino, encoding='utf-8'))}
    lidos = 0
    for arq in a.arquivos:
        with open(arq, encoding='utf-8-sig') as f:
            o = json.load(f)
        if isinstance(o, dict) and o.get('app') == 'umero-proximal-rx' and o.get('tipo') == 'treino' and isinstance(o.get('itens'), list):
            lidos += le_treino(o['itens'], base_cod, atual)
            continue
        if not isinstance(o, dict) or o.get('app') != 'umero-proximal-rx' or not isinstance(o.get('casos'), list):
            sys.exit('%s não é um arquivo de casos nem de treino do app' % arq)
        for c in o['casos']:
            d = c.get('dados') or {}
            cod = c.get('codigo') or d.get('caso')
            if cod not in base_cod:
                continue
            f = d.get('achados') or {}
            partes = f.get('partes') if f.get('partes') in ('1', '2', '3', '4') else None
            tracos = [t for t in TRACOS if f.get(t) is True]
            if c.get('conferido') is True and partes:
                leitura = partes
            elif c.get('conferido') is True and not tracos:
                leitura = 'NORMAL'
            else:
                leitura = 'a conferir'
            lux = f.get('lux') if f.get('lux') in ('nao', 'anterior', 'posterior') else ''
            atual[cod] = {'codigo': cod, 'classe_base': base_cod[cod]['classe_base'], 'releitura': leitura,
                          'tracos': ' '.join(tracos), 'luxacao': lux if leitura != 'a conferir' else '',
                          'alterado': c.get('alterado') or '', 'obs': ((d.get('banco') or {}).get('obs') or '')[:200]}
            lidos += 1
    with open(destino, 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=['codigo', 'classe_base', 'releitura', 'tracos', 'luxacao', 'alterado', 'obs'], extrasaction='ignore', restval='')
        w.writeheader()
        for cod in sorted(atual):
            w.writerow(atual[cod])
    feitos = [r for r in atual.values() if r['releitura'] != 'a conferir']
    iguais = sum(1 for r in feitos if r['releitura'] == r['classe_base'])
    print('%d casos lidos dos arquivos; %d de %d relidos no total; %d iguais à base, %d diferentes. Em %s'
          % (lidos, len(feitos), len(linhas), iguais, len(feitos) - iguais, destino))


def main():
    ap = argparse.ArgumentParser(description='Base externa: ida ao app e volta da releitura.')
    sub = ap.add_subparsers(dest='cmd', required=True)
    p1 = sub.add_parser('para-app')
    p1.add_argument('base')
    p1.add_argument('--nome', required=True, help='nome curto da base, vai para a observação do caso')
    p1.add_argument('--lote', type=int, default=60)
    p2 = sub.add_parser('volta')
    p2.add_argument('base')
    p2.add_argument('arquivos', nargs='+')
    a = ap.parse_args()
    para_app(a) if a.cmd == 'para-app' else volta(a)


if __name__ == '__main__':
    main()
