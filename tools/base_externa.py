"""Base externa de treino: lotes para a tela Treino do app, respostas dos especialistas e consenso.

A pasta da base limpa tem `imagens/<CODIGO>.jpg` (sem identificação do paciente, já conferidas)
e `rotulos.csv` com pelo menos as colunas `codigo`, `classe_base` e `obs`.

1. Lotes para os especialistas (abrir no app em Treino > Abrir arquivo de treino; a aba Casos recusa):
     python tools/base_externa.py para-app <base> --nome "Roboflow humerus-f8eju"
   Sem pré-marcação: cada especialista lê sozinho. Com --com-classe, a classe que veio da base vem marcada.
   Saem em <base>/para_o_app/, 60 casos por arquivo (--lote).

2. Respostas (o arquivo uprx-treino-<nome>-....json que cada um exporta no app):
     python tools/base_externa.py volta <base> uprx-treino-....json [mais arquivos]
   Grava <base>/leituras.csv, uma linha por caso e por leitor. Mandar de novo o arquivo do mesmo
   leitor atualiza as linhas dele.

   No servidor do projeto (Cloudflare), as respostas vão sozinhas para o banco. Para trazê-las:
     python tools/base_externa.py baixar <base>          (usa o wrangler já autorizado neste computador)

   Para pôr os casos no servidor do projeto:
     python tools/base_externa.py para-cloudflare <base> --nome "Roboflow humerus-f8eju"
   Gera <base>/para_cloudflare/ com o arquivo das imagens (KV) e o das tabelas (D1) e mostra os dois
   comandos do wrangler que os enviam.

3. Consenso e concordância:
     python tools/base_externa.py consenso <base> [--minimo 2]
   Grava <base>/consenso.csv. A classe (normal, 1 a 4 partes) que tiver mais da metade dos votos,
   com pelo menos --minimo leitores, vira o rótulo; o resto fica "decidir", para o responsável.
   Mostra também a concordância entre os leitores (kappa de Fleiss e de Cohen).
"""
import argparse, base64, collections, csv, datetime, itertools, json, os, re, shutil, struct, subprocess, sys

RE_COD = re.compile(r'^[A-Z]{2,5}-\d{4}$')
SERVIDOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'servidor')
BANCO_D1 = 'umero-proximal-rx-casos'
# as mesmas tabelas que servidor/src/worker.js cria
SQL_TREINO = [
    "CREATE TABLE IF NOT EXISTS treino_casos (codigo TEXT PRIMARY KEY, base TEXT, obs TEXT, largura INTEGER, altura INTEGER, chave TEXT NOT NULL, criado TEXT, "
    "vistas INTEGER NOT NULL DEFAULT 1, pacote INTEGER NOT NULL DEFAULT 0, restrito INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS treino_respostas (caso TEXT NOT NULL, leitor TEXT NOT NULL, leitura TEXT NOT NULL, conferido INTEGER NOT NULL DEFAULT 0, alterado TEXT, PRIMARY KEY (caso, leitor))",
]
CLASSES = ('NORMAL', '1', '2', '3', '4')
TRACOS = ('cc', 'tm', 'tme', 'ca')
COLUNAS_LEITURA = ['codigo', 'leitor', 'classe', 'tracos', 'luxacao', 'alterado', 'arquivo']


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


def le_rotulos(base):
    return list(csv.DictReader(open(os.path.join(base, 'rotulos.csv'), encoding='utf-8')))


def para_app(a):
    linhas = le_rotulos(a.base)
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
        classe = r['classe_base'] if (a.com_classe and r['classe_base'] in CLASSES) else None
        dados = {
            'app': 'umero-proximal-rx', 'versao': 'base-externa', 'caso': cod, 'semIdentificacao': True,
            'imagens': {'ap': {'largura': w, 'altura': h, 'larguraOriginal': w, 'alturaOriginal': h, 'fatorReducao': 1},
                        'perfil': None, 'axilar': None},
            'treino': {'base': a.nome, 'classeBase': classe, 'obs': (r.get('obs') or '')[:160]},
        }
        casos.append({'id': cod.lower(), 'codigo': cod, 'criado': agora, 'alterado': agora, 'conferido': False,
                      'dados': dados, 'imagens': {'ap': 'data:image/jpeg;base64,' + base64.b64encode(b).decode('ascii'),
                                                  'perfil': None, 'axilar': None}})
    for velho in os.listdir(saida):
        if velho.startswith('uprx-') and velho.endswith('.json'):
            os.remove(os.path.join(saida, velho))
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
    print('Pré-marcação com a classe da base: %s' % ('sim' if a.com_classe else 'não (leitura independente)'))


def classe_de(l):
    """Leitura do app -> NORMAL, 1 a 4, descartar ou None (incompleta)."""
    if l.get('descartar') is True:
        return 'descartar'
    if l.get('fratura') == 'nao':
        return 'NORMAL'
    if l.get('fratura') == 'sim' and l.get('partes') in ('1', '2', '3', '4'):
        return l['partes']
    return None


def sql_txt(v):
    return "'" + str(v).replace("'", "''") + "'"


def empacota(bs):
    """Várias imagens num valor só do KV (uma gravação por caso): 'UPRX', quantidade, tamanhos e as imagens."""
    return b'UPRX' + struct.pack('<H', len(bs)) + b''.join(struct.pack('<I', len(b)) for b in bs) + b''.join(bs)


def para_cloudflare(a):
    linhas = le_rotulos(a.base)
    saida = os.path.join(a.base, 'para_cloudflare')
    os.makedirs(saida, exist_ok=True)
    agora = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    kv, sql, total, n_imgs = [], [s + ';' for s in SQL_TREINO], 0, 0
    for r in linhas:
        cod = r['codigo']
        if not RE_COD.match(cod):
            sys.exit('código fora do padrão: %r' % cod)
        nomes = [x for x in (r.get('imagens') or '').split('|') if x] or [cod + '.jpg']
        bs = []
        for nome in nomes:
            with open(os.path.join(a.base, 'imagens', nome), 'rb') as f:
                b = f.read()
            if b[:2] != b'\xff\xd8':
                sys.exit('%s não é JPEG' % nome)
            bs.append(b)
        w, h = tamanho_jpeg(bs[0])
        chave = 'treino/' + cod
        valor = empacota(bs) if len(bs) > 1 else bs[0]
        kv.append({'key': chave, 'value': base64.b64encode(valor).decode('ascii'), 'base64': True})
        total += len(valor); n_imgs += len(bs)
        sql.append('INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado, vistas, pacote, restrito) VALUES (%s, %s, %s, %d, %d, %s, %s, %d, %d, %d) '
                   'ON CONFLICT (codigo) DO UPDATE SET base = excluded.base, obs = excluded.obs, largura = excluded.largura, altura = excluded.altura, chave = excluded.chave, '
                   'vistas = excluded.vistas, pacote = excluded.pacote, restrito = excluded.restrito;'
                   % (sql_txt(cod), sql_txt(a.nome[:80]), sql_txt((r.get('obs') or '')[:160]), w, h, sql_txt(chave), sql_txt(agora),
                      len(bs), 1 if len(bs) > 1 else 0, 1 if a.restrito else 0))
    arq_kv, arq_sql = os.path.join(saida, 'imagens_kv.json'), os.path.join(saida, 'casos_d1.sql')
    with open(arq_kv, 'w', encoding='utf-8') as g:
        json.dump(kv, g)
    with open(arq_sql, 'w', encoding='utf-8', newline='\n') as g:
        g.write('\n'.join(sql) + '\n')
    print('%d casos, %d imagens, %.1f MB%s' % (len(kv), n_imgs, total / 1e6, '; só o administrador vê (restrito)' if a.restrito else ''))
    print('Antes do .sql, o servidor publicado precisa ter atendido um pedido da tela Treino (ele acrescenta as colunas novas).')
    print('Para enviar (na pasta servidor, com o wrangler autorizado):')
    print('  npx wrangler kv bulk put "%s" --binding FOTOS --remote' % arq_kv)
    print('  npx wrangler d1 execute %s --remote --file "%s"' % (BANCO_D1, arq_sql))


def wrangler(args, local, persist):
    npx = shutil.which('npx') or shutil.which('npx.cmd')
    if not npx:
        sys.exit('Não achei o npx (Node.js) neste computador.')
    cmd = [npx, 'wrangler'] + args + (['--local'] + (['--persist-to', persist] if persist else []) if local else ['--remote'])
    r = subprocess.run(cmd, cwd=os.path.abspath(SERVIDOR), capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        sys.exit('O wrangler não conseguiu: %s' % (r.stderr.strip()[-600:] or r.stdout.strip()[-600:]))
    return r.stdout


def baixar(a):
    sql = ('SELECT r.caso, r.leitor, r.leitura, r.conferido, r.alterado, c.base FROM treino_respostas r '
           'LEFT JOIN treino_casos c ON c.codigo = r.caso ORDER BY r.caso, r.leitor')
    out = wrangler(['d1', 'execute', BANCO_D1, '--json', '--command', sql], a.local, a.persist_to)
    i = out.find('[')
    try:
        res = json.loads(out[i:]) if i >= 0 else []
    except ValueError:
        sys.exit('Resposta do wrangler fora do formato esperado.')
    linhas = [x for bloco in res if isinstance(bloco, dict) for x in (bloco.get('results') or [])]
    itens = []
    for x in linhas:
        try:
            l = json.loads(x.get('leitura') or '{}')
        except ValueError:
            l = {}
        itens.append({'codigo': x.get('caso'), 'leitor': x.get('leitor'), 'base': x.get('base') or '', 'conferido': x.get('conferido') == 1,
                      'alterado': x.get('alterado'), 'leitura': l})
    pasta = os.path.join(a.base, 'respostas_servidor')
    os.makedirs(pasta, exist_ok=True)
    nome = os.path.join(pasta, 'uprx-treino-servidor-%s.json' % datetime.datetime.now().strftime('%Y%m%d-%H%M'))
    with open(nome, 'w', encoding='utf-8') as g:
        json.dump({'app': 'umero-proximal-rx', 'tipo': 'treino', 'exportado': datetime.datetime.now().astimezone().isoformat(timespec='seconds'), 'itens': itens},
                  g, ensure_ascii=False)
    print('%d respostas baixadas do servidor para %s' % (len(itens), nome))
    a.arquivos = [nome]
    volta(a)


def volta(a):
    codigos = {r['codigo'] for r in le_rotulos(a.base)}
    destino = os.path.join(a.base, 'leituras.csv')
    atual = {}
    if os.path.isfile(destino):
        atual = {(r['codigo'], r['leitor']): r for r in csv.DictReader(open(destino, encoding='utf-8'))}
    for arq in a.arquivos:
        with open(arq, encoding='utf-8-sig') as f:
            o = json.load(f)
        if not (isinstance(o, dict) and o.get('app') == 'umero-proximal-rx' and o.get('tipo') == 'treino' and isinstance(o.get('itens'), list)):
            sys.exit('%s não é um arquivo exportado pela tela Treino do app' % arq)
        lidos = fora = sem_nome = 0
        nomes = set()
        for i in o['itens']:
            if not isinstance(i, dict) or i.get('codigo') not in codigos:
                fora += 1
                continue
            leitor = re.sub(r'\s+', ' ', str(i.get('leitor') or o.get('leitor') or '')).strip()[:40]
            if not leitor:
                sem_nome += 1
                continue
            if i.get('conferido') is not True:
                continue
            l = i.get('leitura') if isinstance(i.get('leitura'), dict) else {}
            classe = classe_de(l)
            if classe is None:
                continue
            tracos = [t for t in (l.get('tracos') or []) if t in TRACOS] if classe in ('1', '2', '3', '4') else []
            lux = l.get('lux') if (classe != 'descartar' and l.get('lux') in ('nao', 'anterior', 'posterior')) else ''
            atual[(i['codigo'], leitor)] = {'codigo': i['codigo'], 'leitor': leitor, 'classe': classe, 'tracos': ' '.join(tracos),
                                            'luxacao': lux, 'alterado': i.get('alterado') or '', 'arquivo': os.path.basename(arq)}
            lidos += 1
            nomes.add(leitor)
        print('%s: %d respostas de %s%s%s' % (os.path.basename(arq), lidos, ', '.join(sorted(nomes)) or 'ninguém',
                                             '; %d sem nome de leitor, ignoradas' % sem_nome if sem_nome else '',
                                             '; %d de outra base, ignoradas' % fora if fora else ''))
    with open(destino, 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=COLUNAS_LEITURA)
        w.writeheader()
        for k in sorted(atual):
            w.writerow(atual[k])
    por_leitor = collections.Counter(r['leitor'] for r in atual.values())
    print('Em %s: %s' % (destino, '; '.join('%s %d' % (n, c) for n, c in sorted(por_leitor.items()))))


def fleiss(tabela, categorias):
    """Kappa de Fleiss com número de leitores que pode variar por caso (casos com 2 ou mais)."""
    linhas = [[t.get(c, 0) for c in categorias] for t in tabela if sum(t.values()) >= 2]
    if not linhas:
        return None, 0
    total = sum(sum(l) for l in linhas)
    p = [sum(l[j] for l in linhas) / total for j in range(len(categorias))]
    pi = [(sum(x * x for x in l) - sum(l)) / (sum(l) * (sum(l) - 1)) for l in linhas]
    pbar, pe = sum(pi) / len(pi), sum(x * x for x in p)
    return (None if pe >= 1 else (pbar - pe) / (1 - pe)), len(linhas)


def cohen(pares, categorias):
    n = len(pares)
    if not n:
        return None, None, 0
    po = sum(1 for x, y in pares if x == y) / n
    ca, cb = collections.Counter(x for x, _ in pares), collections.Counter(y for _, y in pares)
    pe = sum(ca[c] * cb[c] for c in categorias) / (n * n)
    return po, (None if pe >= 1 else (po - pe) / (1 - pe)), n


def maioria(votos, minimo):
    """Valor com mais da metade dos votos e pelo menos `minimo` votos; senão None."""
    total = sum(votos.values())
    if not total:
        return None
    v, c = votos.most_common(1)[0]
    return v if (c * 2 > total and c >= minimo) else None


def consenso(a):
    rot = le_rotulos(a.base)
    arq = os.path.join(a.base, 'leituras.csv')
    if not os.path.isfile(arq):
        sys.exit('Ainda não há leituras: rode antes "volta" com os arquivos dos especialistas.')
    leituras = list(csv.DictReader(open(arq, encoding='utf-8')))
    por_caso = collections.defaultdict(list)
    for r in leituras:
        por_caso[r['codigo']].append(r)
    leitores = sorted({r['leitor'] for r in leituras})
    saida, cont = [], collections.Counter()
    for r0 in rot:
        cod = r0['codigo']
        ls = por_caso.get(cod, [])
        votos = collections.Counter(r['classe'] for r in ls)
        validos = [r for r in ls if r['classe'] != 'descartar']
        if not ls:
            rotulo, situacao = '', 'sem leitura'
        elif votos['descartar'] * 2 > len(ls):
            rotulo, situacao = 'descartar', 'maioria descarta'
        else:
            v = maioria(collections.Counter(r['classe'] for r in validos), a.minimo)
            rotulo = v or ''
            if v is None:
                situacao = 'decidir' if len(validos) >= a.minimo else 'poucos leitores'
            else:
                situacao = 'unânime' if all(r['classe'] == v for r in validos) else 'maioria'
        tracos, lux = '', ''
        if rotulo in CLASSES:
            com_fx = [r for r in validos if r['classe'] in ('1', '2', '3', '4')]
            if rotulo != 'NORMAL' and com_fx:
                tracos = ' '.join(t for t in TRACOS if sum(1 for r in com_fx if t in r['tracos'].split()) * 2 > len(com_fx))
            lux = maioria(collections.Counter(r['luxacao'] for r in validos if r['luxacao']), 1) or 'decidir'
        cont[situacao] += 1
        saida.append({'codigo': cod, 'leitores': len(ls), 'votos': ' '.join('%s:%d' % (c, n) for c, n in sorted(votos.items())),
                      'rotulo': rotulo, 'situacao': situacao, 'tracos': tracos, 'luxacao': lux, 'classe_base': r0.get('classe_base', '')})
    with open(os.path.join(a.base, 'consenso.csv'), 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=list(saida[0]))
        w.writeheader()
        w.writerows(saida)
    print('%d leitores: %s' % (len(leitores), ', '.join(leitores)))
    print('Casos: ' + '; '.join('%s %d' % (s, n) for s, n in cont.most_common()))
    # concordância, sem os descartes
    tab5, tab2, tablux = [], [], []
    for cod, ls in por_caso.items():
        v = [r for r in ls if r['classe'] != 'descartar']
        tab5.append(collections.Counter(r['classe'] for r in v))
        tab2.append(collections.Counter('fratura' if r['classe'] != 'NORMAL' else 'normal' for r in v))
        tablux.append(collections.Counter(r['luxacao'] for r in v if r['luxacao']))
    for nome, tab, cats in (('normal e partes de Neer (5 classes)', tab5, CLASSES), ('fratura sim ou não', tab2, ('fratura', 'normal')),
                            ('luxação', tablux, ('nao', 'anterior', 'posterior'))):
        k, n = fleiss(tab, cats)
        print('Kappa de Fleiss, %s: %s em %d casos' % (nome, 'não calculável' if k is None else '%.2f' % k, n))
    resp = {(r['codigo'], r['leitor']): r['classe'] for r in leituras if r['classe'] != 'descartar'}
    for x, y in itertools.combinations(leitores, 2):
        pares = [(resp[(c, x)], resp[(c, y)]) for c in por_caso if (c, x) in resp and (c, y) in resp]
        po, k, n = cohen(pares, CLASSES)
        if n:
            print('  %s x %s: concordância %.0f%%, kappa %s, em %d casos' % (x, y, 100 * po, 'n/c' if k is None else '%.2f' % k, n))
    print('Gravado em %s' % os.path.join(a.base, 'consenso.csv'))


def main():
    ap = argparse.ArgumentParser(description='Base externa: lotes para a tela Treino, respostas dos especialistas e consenso.')
    sub = ap.add_subparsers(dest='cmd', required=True)
    p1 = sub.add_parser('para-app')
    p1.add_argument('base')
    p1.add_argument('--nome', required=True, help='nome curto da base, aparece no app')
    p1.add_argument('--lote', type=int, default=60)
    p1.add_argument('--com-classe', action='store_true', help='pré-marca a classe que veio da base')
    p2 = sub.add_parser('volta')
    p2.add_argument('base')
    p2.add_argument('arquivos', nargs='+')
    p3 = sub.add_parser('consenso')
    p3.add_argument('base')
    p3.add_argument('--minimo', type=int, default=2, help='leitores mínimos de acordo para o rótulo valer')
    p4 = sub.add_parser('para-cloudflare')
    p4.add_argument('base')
    p4.add_argument('--nome', required=True, help='nome curto da base, aparece no app')
    p4.add_argument('--restrito', action='store_true', help='só o administrador vê os casos (bases cujo termo não deixa repassar, como o MURA)')
    p5 = sub.add_parser('baixar')
    p5.add_argument('base')
    p5.add_argument('--local', action='store_true', help='do simulador local (wrangler dev), não do servidor')
    p5.add_argument('--persist-to', help='pasta do simulador local')
    a = ap.parse_args()
    {'para-app': para_app, 'volta': volta, 'consenso': consenso, 'para-cloudflare': para_cloudflare, 'baixar': baixar}[a.cmd](a)


if __name__ == '__main__':
    main()
