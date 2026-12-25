"""Base externa de treino: lotes para a tela Treino do app, respostas dos especialistas e consenso.

A pasta da base limpa tem `imagens/<CODIGO>.jpg` (sem identificação do paciente, já conferidas)
e `rotulos.csv` com pelo menos as colunas `codigo`, `classe_base` e `obs`.

1. Lotes para os especialistas (abrir no app em Treino > Abrir arquivo de treino; a aba Casos recusa):
     python tools/base_externa.py para-app <base> --nome "Roboflow humerus-f8eju"
   Sem pré-marcação: cada especialista lê sozinho. Com --com-classe, a classe que veio da base vem marcada.
   Com --cego, o arquivo não leva a classe, a observação nem o nome da base (lote de teste).
   Os casos são sorteados antes de virar lotes (--semente), para um lote não ser um bloco de uma classe só;
   o app ainda sorteia a ordem para cada leitor. Saem em <base>/para_o_app/, 60 casos por arquivo (--lote).

2. Respostas (o arquivo uprx-treino-<leitor>-....json que cada um exporta no app):
     python tools/base_externa.py volta <base> uprx-treino-....json [mais arquivos]
   Grava <base>/leituras.csv, uma linha por caso, leitor e rodada (rodada 2 = releitura do mesmo leitor).
   Aceita as duas versões do formulário: esquema 1 (app até a 0.20) e esquema 2 (0.21). Mandar de novo o
   arquivo do mesmo leitor atualiza as linhas dele. <base>/leitores.csv (colunas apelido,leitor), se existir,
   junta grafias diferentes do mesmo leitor; nomes parecidos sem apelido geram aviso.

   No servidor do projeto (Cloudflare), as respostas vão sozinhas para o banco. Para trazê-las:
     python tools/base_externa.py baixar <base>          (usa o wrangler já autorizado neste computador)

   Para pôr os casos no servidor do projeto:
     python tools/base_externa.py para-cloudflare <base> --nome "Roboflow humerus-f8eju" [--cego]
   Gera <base>/para_cloudflare/ com o arquivo das imagens (KV) e o das tabelas (D1) e mostra os dois
   comandos do wrangler que os enviam.

3. Consenso e concordância:
     python tools/base_externa.py consenso <base> [--minimo 2]
   Grava <base>/consenso.csv (uma linha por caso, uma coluna por característica) e <base>/concordancia.csv
   (kappa por característica com IC 95% por reamostragem de casos, kappa ponderado das partes de Neer,
   kappa de "entra ou não entra" e a concordância de cada leitor com ele mesmo na releitura).
   Situações: "leitor único" (só a leitura, sem consenso; nunca "unânime"), "unânime", "maioria",
   "terceiro leitor" (dois leitores discordam: falta um terceiro, que não seja um dos dois), "decidir",
   "adjudicado", "excluído", "poucos leitores", "sem leitura".
   As decisões do responsável ficam em <base>/adjudicacao.csv (codigo,caracteristica,valor,quem,data,motivo),
   que este programa lê e NUNCA reescreve: rodar o consenso de novo não perde nenhuma decisão.

Testes (CPU, sem rede): python -I tools/test_base_externa.py
"""
import argparse, base64, collections, csv, datetime, hashlib, itertools, json, os, random, re, shutil, struct, subprocess, sys, unicodedata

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
# Formulário da tela Treino: esquema 1 (app até a 0.20) e esquema 2 (0.21). As duas versões são aceitas; o que o esquema 1 não coletava fica vazio.
MOTIVOS_EXCLUI = ('sintese', 'crianca', 'nao_ombro', 'ilegivel')
MOTIVOS = MOTIVOS_EXCLUI + ('outra_doenca',)
LUXACOES = ('nao', 'anterior', 'posterior', 'nao_avaliavel')
FRATURAS = ('sim', 'nao', 'duvida')
INCIDENCIAS = ('ap', 'perfil', 'axilar', 'outra')
BINARIAS = ('cc', 'tm', 'tme', 'ca', 'cominuicao', 'sintese', 'antiga', 'fora_up')
# características com consenso próprio, na ordem das colunas do consenso.csv
CARACTERISTICAS = ('fratura', 'cc', 'tm', 'tme', 'ca', 'cominuicao', 'luxacao', 'sintese', 'antiga', 'fora_up')
VALORES = dict({c: ('1', '0') for c in BINARIAS}, fratura=FRATURAS, luxacao=LUXACOES, serve=('sim', 'nao'), partes=('1', '2', '3', '4'))
NEER = ('NORMAL', '1', '2', '3', '4')   # ordem do kappa ponderado: sem fratura, 1 a 4 partes
COLUNAS_LEITURA = ['codigo', 'leitor', 'rodada', 'esquema', 'classe', 'serve', 'motivo', 'fratura', 'cc', 'tm', 'tme', 'ca', 'cominuicao', 'partes',
                   'luxacao', 'sintese', 'antiga', 'fora_up', 'incidencias', 'segundos', 'tracos', 'alterado', 'arquivo']
COLUNAS_ADJUDICACAO = ['codigo', 'caracteristica', 'valor', 'quem', 'data', 'motivo']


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
        classe = r['classe_base'] if (a.com_classe and not a.cego and r['classe_base'] in CLASSES) else None
        dados = {
            'app': 'umero-proximal-rx', 'versao': 'base-externa', 'caso': cod, 'semIdentificacao': True,
            'imagens': {'ap': {'largura': w, 'altura': h, 'larguraOriginal': w, 'alturaOriginal': h, 'fatorReducao': 1},
                        'perfil': None, 'axilar': None},
            'treino': {'base': '' if a.cego else a.nome, 'classeBase': classe, 'obs': '' if a.cego else (r.get('obs') or '')[:160], 'cego': bool(a.cego)},
        }
        casos.append({'id': cod.lower(), 'codigo': cod, 'criado': agora, 'alterado': agora, 'conferido': False,
                      'dados': dados, 'imagens': {'ap': 'data:image/jpeg;base64,' + base64.b64encode(b).decode('ascii'),
                                                  'perfil': None, 'axilar': None}})
    for velho in os.listdir(saida):
        if velho.startswith('uprx-') and velho.endswith('.json'):
            os.remove(os.path.join(saida, velho))
    n = max(1, a.lote)
    # sorteio antes de fatiar: na ordem dos códigos, um lote podia ser um bloco de uma classe só
    casos.sort(key=lambda c: sorteio(a.semente, c['codigo']))
    lotes = [casos[i:i + n] for i in range(0, len(casos), n)]
    prefixo = casos[0]['codigo'].split('-')[0]
    for k, lote in enumerate(lotes, 1):
        nome = 'uprx-%s-lote%d-de-%d.json' % (prefixo, k, len(lotes))
        for c in lote:
            c['dados']['treino']['lote'] = '%s-lote%d' % (prefixo, k)   # entra na semente da ordem de cada leitor, no app
        with open(os.path.join(saida, nome), 'w', encoding='utf-8', newline='\n') as g:
            json.dump({'app': 'umero-proximal-rx', 'tipo': 'banco-de-casos', 'versao': 'base-externa', 'exportado': agora, 'casos': lote},
                      g, ensure_ascii=False)
        print('%s: %d casos sorteados, %.1f MB' % (nome, len(lote), os.path.getsize(os.path.join(saida, nome)) / 1e6))
    print('Pré-marcação com a classe da base: %s' % ('sim' if (a.com_classe and not a.cego) else 'não (leitura independente)'))
    if a.cego:
        print('Lote cego: sem classe, sem observação e sem o nome da base.')


def sorteio(semente, codigo):
    """Chave de ordenação estável (igual em qualquer computador) para sortear casos com uma semente."""
    return hashlib.sha256(('%s|%s' % (semente, codigo)).encode('utf-8')).hexdigest()


def bit(v):
    return '1' if v else '0'


def linha_de(l):
    """Leitura do app, nas duas versões do formulário -> colunas do leituras.csv (sem código nem leitor), ou None se estiver incompleta.

    Esquema 1: fratura sim ou não, traços, Neer obrigatório, luxação sem "não avaliável" e um "não serve" sem motivo.
    Esquema 2: motivo no lugar do "não serve" (o resto da leitura fica), fratura com "dúvida", Neer opcional, luxação "não avaliável",
    cominuição medial, material de síntese, fratura antiga, fratura fora do úmero proximal, incidência de cada imagem e segundos gastos."""
    if not isinstance(l, dict):
        return None
    tr = [t for t in l.get('tracos') if t in TRACOS] if isinstance(l.get('tracos'), list) else []
    r = {c: '' for c in COLUNAS_LEITURA}
    if l.get('esquema') != 2:
        classe = classe_de(l)
        if classe is None:
            return None
        r.update(esquema='1', rodada='1', classe=classe, serve='nao' if classe == 'descartar' else 'sim')
        if classe == 'descartar':
            return r
        fx = classe != 'NORMAL'
        r.update(fratura='sim' if fx else 'nao', partes=classe if fx else '', luxacao=l.get('lux') if l.get('lux') in ('nao', 'anterior', 'posterior') else '',
                 tracos=' '.join(tr) if fx else '', **{t: bit(fx and t in tr) for t in TRACOS})
        return r
    motivo = l.get('motivo') if l.get('motivo') in MOTIVOS else ''
    exclui = motivo in MOTIVOS_EXCLUI
    fx = l.get('fratura') if l.get('fratura') in FRATURAS else ''
    lux = l.get('lux') if l.get('lux') in LUXACOES else ''
    if not exclui and (not fx or not lux or (fx == 'sim' and not tr and l.get('ondeNaoSabe') is not True)):   # 0.32: o residente pode responder "não sei" onde
        return None
    partes = l.get('partes') if (fx == 'sim' and l.get('partes') in ('1', '2', '3', '4')) else ''
    rodada = l.get('rodada') if (isinstance(l.get('rodada'), int) and not isinstance(l.get('rodada'), bool) and 1 <= l.get('rodada') <= 9) else 1
    seg = l.get('segundos')
    inc = l.get('incid') if isinstance(l.get('incid'), list) else []
    classe = 'descartar' if exclui else ('NORMAL' if fx == 'nao' else ('DUVIDA' if fx == 'duvida' else (partes or 'FX')))
    r.update(esquema='2', rodada=str(rodada), classe=classe, serve='nao' if exclui else 'sim', motivo=motivo, fratura=fx, partes=partes, luxacao=lux,
             sintese=bit(l.get('sintese') is True or motivo == 'sintese'), antiga=bit(l.get('antiga') is True), fora_up=bit(l.get('foraUP') is True),
             incidencias='|'.join(x if x in INCIDENCIAS else '' for x in inc[:20]),
             segundos=str(int(seg)) if (isinstance(seg, (int, float)) and not isinstance(seg, bool) and 0 <= seg <= 7200) else '')
    if fx:
        com_fx = fx in ('sim', 'duvida')
        r.update(tracos=' '.join(tr) if com_fx else '', cominuicao=bit(com_fx and l.get('cominuicao') is True), **{t: bit(com_fx and t in tr) for t in TRACOS})
        if fx == 'sim' and not tr and l.get('ondeNaoSabe') is True:   # "não sei onde" não é "não há traço": as regiões ficam sem voto
            r.update({t: '' for t in TRACOS})
    return r


def linha_antiga(r):
    """Linha de um leituras.csv gravado antes do esquema 2 (codigo, leitor, classe, tracos, luxacao, ...) -> colunas atuais."""
    if r.get('esquema'):
        return {c: r.get(c, '') or '' for c in COLUNAS_LEITURA}
    n = {c: '' for c in COLUNAS_LEITURA}
    n.update({c: r.get(c, '') or '' for c in ('codigo', 'leitor', 'classe', 'tracos', 'luxacao', 'alterado', 'arquivo')})
    classe, tr = n['classe'], n['tracos'].split()
    n.update(esquema='1', rodada='1', serve='nao' if classe == 'descartar' else 'sim')
    if classe in CLASSES:
        fx = classe != 'NORMAL'
        n.update(fratura='sim' if fx else 'nao', partes=classe if fx else '', **{t: bit(fx and t in tr) for t in TRACOS})
    return n


def le_leituras(arq):
    with open(arq, encoding='utf-8') as f:
        return [linha_antiga(r) for r in csv.DictReader(f)]


def chave_nome(nome):
    """Nome de leitor sem acento, sem maiúscula e sem espaço sobrando: grafias que caem na mesma chave são, quase sempre, a mesma pessoa."""
    t = unicodedata.normalize('NFD', str(nome or ''))
    return re.sub(r'[^a-z0-9]+', '', ''.join(c for c in t if unicodedata.category(c) != 'Mn').casefold())


def le_apelidos(base):
    """<base>/leitores.csv, colunas apelido,leitor: qualquer grafia do apelido vira o nome oficial do leitor."""
    arq = os.path.join(base, 'leitores.csv')
    if not os.path.isfile(arq):
        return {}
    with open(arq, encoding='utf-8-sig') as f:
        return {chave_nome(r.get('apelido')): (r.get('leitor') or '').strip() for r in csv.DictReader(f)
                if chave_nome(r.get('apelido')) and (r.get('leitor') or '').strip()}


def nomes_parecidos(nomes):
    """Grupos de nomes de leitor que diferem só por maiúscula, acento, espaço ou pontuação."""
    g = collections.defaultdict(set)
    for n in nomes:
        g[chave_nome(n)].add(n)
    return [sorted(v) for k, v in sorted(g.items()) if len(v) > 1]


def classe_de(l):
    """Leitura do app no esquema 1 -> NORMAL, 1 a 4, descartar ou None (incompleta)."""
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
        # lote cego: a observação (rótulo da origem, nota do modelo) não vai para o servidor; a marca diz ao servidor e ao app para esconder também a base
        obs = '[cego]' if a.cego else (r.get('obs') or '')[:160]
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
                   % (sql_txt(cod), sql_txt(a.nome[:80]), sql_txt(obs), w, h, sql_txt(chave), sql_txt(agora),
                      len(bs), 1 if len(bs) > 1 else 0, 1 if a.restrito else 0))
    arq_kv, arq_sql = os.path.join(saida, 'imagens_kv.json'), os.path.join(saida, 'casos_d1.sql')
    with open(arq_kv, 'w', encoding='utf-8') as g:
        json.dump(kv, g)
    with open(arq_sql, 'w', encoding='utf-8', newline='\n') as g:
        g.write('\n'.join(sql) + '\n')
    print('%d casos, %d imagens, %.1f MB%s%s' % (len(kv), n_imgs, total / 1e6, '; só o administrador vê (restrito)' if a.restrito else '',
                                               '; lote cego (sem observação; a tela não mostra a base)' if a.cego else ''))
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
        hist = l.pop('historico', None) if isinstance(l, dict) else None   # respostas anteriores do mesmo leitor, guardadas na mesma coluna
        itens.append({'codigo': x.get('caso'), 'leitor': x.get('leitor'), 'base': x.get('base') or '', 'conferido': x.get('conferido') == 1,
                      'alterado': x.get('alterado'), 'leitura': l, 'historico': hist if isinstance(hist, list) else []})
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
    apelidos = le_apelidos(a.base)
    atual = {}
    if os.path.isfile(destino):
        atual = {(r['codigo'], r['leitor'], r['rodada']): r for r in le_leituras(destino)}
    for arq in a.arquivos:
        with open(arq, encoding='utf-8-sig') as f:
            o = json.load(f)
        if not (isinstance(o, dict) and o.get('app') == 'umero-proximal-rx' and o.get('tipo') == 'treino' and isinstance(o.get('itens'), list)):
            sys.exit('%s não é um arquivo exportado pela tela Treino do app' % arq)
        lidos = fora = sem_nome = nao_conferidos = incompletas = anteriores = 0
        nomes = set()
        for i in o['itens']:
            if not isinstance(i, dict) or i.get('codigo') not in codigos:
                fora += 1
                continue
            leitor = re.sub(r'\s+', ' ', str(i.get('leitor') or o.get('leitor') or '')).strip()[:40]
            leitor = apelidos.get(chave_nome(leitor), leitor)
            if not leitor:
                sem_nome += 1
                continue
            # respostas anteriores primeiro (de cada rodada fica a mais recente); a resposta que vale entra por último
            entradas = [(h.get('leitura'), h.get('alterado'), True) for h in i['historico'] if isinstance(h, dict)] if isinstance(i.get('historico'), list) else []
            entradas.append((i.get('leitura'), i.get('alterado'), False))
            for l, quando, velha in entradas:
                if not velha and i.get('conferido') is not True:
                    nao_conferidos += 1
                    continue
                r = linha_de(l)
                if r is None:
                    incompletas += 1
                    continue
                r.update(codigo=i['codigo'], leitor=leitor, alterado=quando or '', arquivo=os.path.basename(arq))
                atual[(i['codigo'], leitor, r['rodada'])] = r
                if velha:
                    anteriores += 1
                else:
                    lidos += 1
                    nomes.add(leitor)
        print('%s: %d respostas de %s%s%s%s%s%s' % (os.path.basename(arq), lidos, ', '.join(sorted(nomes)) or 'ninguém',
              '; %d respostas anteriores guardadas' % anteriores if anteriores else '',
              '; %d ainda não conferidas, puladas' % nao_conferidos if nao_conferidos else '',
              '; %d incompletas, puladas' % incompletas if incompletas else '',
              '; %d sem nome de leitor, ignoradas' % sem_nome if sem_nome else '',
              '; %d de outra base, ignoradas' % fora if fora else ''))
    with open(destino, 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=COLUNAS_LEITURA)
        w.writeheader()
        for k in sorted(atual):
            w.writerow(atual[k])
    por_leitor = collections.Counter(r['leitor'] for r in atual.values() if r['rodada'] == '1')
    reler = collections.Counter(r['leitor'] for r in atual.values() if r['rodada'] != '1')
    print('Em %s: %s' % (destino, '; '.join('%s %d%s' % (n, por_leitor[n], ' (+%d de releitura)' % reler[n] if reler[n] else '') for n in sorted(set(por_leitor) | set(reler)))))
    avisa_nomes(set(por_leitor) | set(reler))


def avisa_nomes(nomes):
    for g in nomes_parecidos(nomes):
        print('AVISO: nomes de leitor parecidos, contados como leitores diferentes: %s. Se forem a mesma pessoa, ponha em leitores.csv (apelido,leitor) e rode "volta" de novo.'
              % ', '.join(g))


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


def cohen_ponderado(pares, categorias):
    """Kappa de Cohen com peso linear para categorias em ordem (partes de Neer): discordar entre vizinhas pesa menos que entre extremos.
    kappa = 1 - (discordância observada ponderada) / (discordância esperada ponderada), com peso |i - j| / (k - 1)."""
    n, k = len(pares), len(categorias)
    if not n or k < 2:
        return None, None, 0
    pos = {c: i for i, c in enumerate(categorias)}
    ca, cb = collections.Counter(x for x, _ in pares), collections.Counter(y for _, y in pares)
    do = sum(abs(pos[x] - pos[y]) for x, y in pares) / (n * (k - 1))
    de = sum(abs(pos[x] - pos[y]) * ca[x] * cb[y] for x in categorias for y in categorias) / (n * n * (k - 1))
    return 1 - do, (None if de <= 0 else 1 - do / de), n


def ic95(itens, calcula, reamostras=1000, semente=2026):
    """IC 95% por reamostragem de casos (bootstrap, percentis 2,5 e 97,5). `calcula` recebe a lista de casos e devolve o kappa ou None."""
    if len(itens) < 2 or reamostras < 1:
        return None, None
    rnd, n, vs = random.Random(semente), len(itens), []
    for _ in range(reamostras):
        k = calcula([itens[rnd.randrange(n)] for _ in range(n)])
        if k is not None:
            vs.append(k)
    if len(vs) < max(20, reamostras // 2):   # kappa não calculável na maior parte das reamostras (quase todos na mesma categoria)
        return None, None
    vs.sort()
    return vs[int(0.025 * (len(vs) - 1))], vs[int(round(0.975 * (len(vs) - 1)))]


def maioria(votos, minimo):
    """Valor com mais da metade dos votos e pelo menos `minimo` votos; senão None."""
    total = sum(votos.values())
    if not total:
        return None
    v, c = votos.most_common(1)[0]
    return v if (c * 2 > total and c >= minimo) else None


def decide(votos, minimo):
    """Votos de uma característica -> (valor, estado). Estados: 'sem voto', 'leitor único' (um voto só: fica a leitura, sem consenso),
    'unânime', 'maioria', 'terceiro leitor' (dois votos que discordam), 'poucos leitores' e 'decidir'."""
    total = sum(votos.values())
    if not total:
        return '', 'sem voto'
    if total == 1:
        return next(iter(votos)), 'leitor único'
    v = maioria(votos, minimo)
    if v is not None:
        return v, ('unânime' if votos[v] == total else 'maioria')
    if total == 2 and len(votos) == 2:
        return '', 'terceiro leitor'
    return '', ('poucos leitores' if total < minimo or len(votos) == 1 else 'decidir')


def le_adjudicacao(base):
    """<base>/adjudicacao.csv: decisões do responsável. Só leitura: este programa nunca grava nesse arquivo.
    Devolve ({(codigo, característica): linha}, avisos)."""
    arq, out, avisos = os.path.join(base, 'adjudicacao.csv'), {}, []
    if not os.path.isfile(arq):
        return out, avisos
    with open(arq, encoding='utf-8-sig') as f:
        linhas = list(csv.DictReader(f))
    for n, r in enumerate(linhas, 2):
        cod, car, val = (r.get('codigo') or '').strip(), (r.get('caracteristica') or '').strip(), (r.get('valor') or '').strip()
        if not cod and not car:
            continue
        if car in BINARIAS:
            val = {'sim': '1', 'nao': '0', 'não': '0'}.get(val.lower(), val)
        if car not in VALORES or val not in VALORES[car]:
            avisos.append('adjudicacao.csv linha %d ignorada: característica %r ou valor %r fora do dicionário' % (n, car, val))
            continue
        if not (r.get('quem') or '').strip():
            avisos.append('adjudicacao.csv linha %d ignorada: falta dizer quem decidiu' % n)
            continue
        out[(cod, car)] = dict(r, codigo=cod, caracteristica=car, valor=val, quem=r['quem'].strip())
    return out, avisos


def classe_neer(r):
    """Linha de leitura -> classe na escala das partes de Neer (NORMAL, 1 a 4), ou None quando o leitor não classificou."""
    if r['serve'] != 'sim':
        return None
    if r['fratura'] == 'nao':
        return 'NORMAL'
    return r['partes'] if (r['fratura'] == 'sim' and r['partes'] in ('1', '2', '3', '4')) else None


SO_ESPECIALISTA = ('serve', 'cominuicao', 'sintese', 'antiga', 'fora_up')


def voto(r, car):
    """Voto de uma linha de leitura para uma característica, ou '' quando ela não vota (caso que o leitor tirou do treino, ou campo que o formulário dele não tinha)."""
    if eh_residente(r.get('leitor')):
        if car in SO_ESPECIALISTA:
            return ''          # a tela do residente não faz estas perguntas: o campo vazio dele não é "não"
        if car in TRACOS and r['fratura'] == 'duvida' and not r['tracos']:
            return ''          # não sabe se há fratura: não diz onde ela não está
    if car == 'serve':
        return r['serve']
    if car == 'sintese':
        return r['sintese']          # material de síntese vale mesmo quando o leitor tirou o caso do treino
    if r['serve'] != 'sim':
        return ''
    if car == 'neer':
        return classe_neer(r) or ''
    return r.get(car, '')


def eh_residente(leitor):
    return re.fullmatch(r'r:\d+', leitor or '') is not None


def consenso(a):
    rot = le_rotulos(a.base)
    arq = os.path.join(a.base, 'leituras.csv')
    if not os.path.isfile(arq):
        sys.exit('Ainda não há leituras: rode antes "volta" com os arquivos dos especialistas.')
    todas = le_leituras(arq)
    # 0.32: a resposta do residente (leitor r:<número>) é treino dele. Só entra no voto com --com-residentes; sem isso, o rótulo é só dos especialistas
    residentes = {r['leitor'] for r in todas if eh_residente(r['leitor'])}
    if residentes and not getattr(a, 'com_residentes', False):
        fora = sum(1 for r in todas if r['leitor'] in residentes)
        todas = [r for r in todas if r['leitor'] not in residentes]
        print('%d respostas de %d residentes ficaram fora do consenso. Para contar o voto deles, use --com-residentes.' % (fora, len(residentes)))
        if not todas:
            sys.exit('Só há respostas de residentes: falta a leitura do responsável ou de um especialista, que é a referência.')
    leituras = [r for r in todas if r['rodada'] == '1']           # o consenso usa a primeira leitura de cada leitor
    releituras = {(r['codigo'], r['leitor']): r for r in sorted(todas, key=lambda r: r['rodada']) if r['rodada'] != '1'}
    por_caso = collections.defaultdict(list)
    for r in leituras:
        por_caso[r['codigo']].append(r)
    leitores = sorted({r['leitor'] for r in leituras})
    adj, avisos = le_adjudicacao(a.base)
    codigos = {r0['codigo'] for r0 in rot}
    for (cod, car) in adj:
        if cod not in codigos:
            avisos.append('adjudicacao.csv: o código %s não é desta base' % cod)
    saida, cont, usadas = [], collections.Counter(), 0
    for r0 in rot:
        cod = r0['codigo']
        ls = por_caso.get(cod, [])
        linha = {'codigo': cod, 'leitores': len(ls), 'situacao': '', 'serve': '', 'motivo': ''}
        linha.update({c: '' for c in CARACTERISTICAS})
        linha.update(partes='', pendencias='', um_voto='', adjudicado='', adjudicador_leu='', votos='', rotulo='', tracos='', classe_base=r0.get('classe_base', ''))
        estados, adjudicadas = {}, []
        for car in ('serve',) + CARACTERISTICAS + ('partes',):
            votos = collections.Counter(v for v in (voto(r, car) for r in ls) if v)
            valor, estado = decide(votos, a.minimo)
            d = adj.get((cod, car))
            if d:   # decisão do responsável: vale sobre os votos e fica registrada
                valor, estado = d['valor'], 'adjudicado'
                adjudicadas.append('%s=%s(%s)' % (car, d['valor'], d['quem']))
                usadas += 1
                if chave_nome(d['quem']) in {chave_nome(r['leitor']) for r in ls}:
                    linha['adjudicador_leu'] = 'sim'
            linha[car], estados[car] = valor, estado
        excluido = linha['serve'] == 'nao'
        if excluido:   # caso fora do treino: ficam só "serve", o motivo e o material de síntese
            for car in CARACTERISTICAS + ('partes',):
                if car != 'sintese':
                    linha[car] = ''
            motivos = collections.Counter(r['motivo'] for r in ls if r['serve'] == 'nao' and r['motivo'])
            linha['motivo'] = motivos.most_common(1)[0][0] if motivos else ''
        vale = ('serve', 'sintese') if excluido else ('serve',) + CARACTERISTICAS   # as partes de Neer são opcionais: não geram pendência
        pend = ['%s:%s' % (c, estados[c]) for c in vale if estados[c] in ('terceiro leitor', 'decidir', 'poucos leitores')]
        um = [c for c in vale if estados[c] == 'leitor único']
        if not ls:
            situacao = 'sem leitura'
        elif len(ls) == 1 and not adjudicadas:
            situacao = 'leitor único'          # nunca "unânime": é só a leitura de uma pessoa
        elif pend:
            tipos = {p.split(':')[1] for p in pend}
            situacao = 'terceiro leitor' if tipos == {'terceiro leitor'} else ('poucos leitores' if tipos == {'poucos leitores'} else 'decidir')
        elif adjudicadas:
            situacao = 'adjudicado'
        elif excluido:
            situacao = 'excluído'
        else:
            situacao = 'unânime' if all(estados[c] in ('unânime', 'sem voto') for c in vale) else 'maioria'
        linha.update(situacao=situacao, pendencias=' '.join(pend), um_voto=' '.join(um) if len(ls) > 1 else '', adjudicado=' '.join(adjudicadas),
                     votos=' '.join('%s:%d' % (c, n) for c, n in sorted(collections.Counter(r['classe'] for r in ls).items())),
                     tracos=' '.join(t for t in TRACOS if linha[t] == '1'))
        # rótulo no formato antigo (normal, 1 a 4 partes, descartar), para quem já lia o consenso.csv
        linha['rotulo'] = 'descartar' if excluido else ('NORMAL' if linha['fratura'] == 'nao' else (linha['partes'] if linha['fratura'] == 'sim' else ''))
        cont[situacao] += 1
        saida.append(linha)
    with open(os.path.join(a.base, 'consenso.csv'), 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=list(saida[0]))
        w.writeheader()
        w.writerows(saida)
    print('%d leitores: %s' % (len(leitores), ', '.join(leitores)))
    print('Casos: ' + '; '.join('%s %d' % (s, n) for s, n in cont.most_common()))
    if cont['leitor único']:
        print('Leitor único em %d casos: o rótulo é a leitura dessa pessoa, sem consenso. A confiabilidade sai da releitura (rodada 2) do mesmo leitor.' % cont['leitor único'])
    if cont['terceiro leitor']:
        print('Terceiro leitor: %d casos em que dois leitores discordam; quem desempata não deve ser um dos dois.' % cont['terceiro leitor'])
    if adj:
        print('Adjudicação: %d decisões lidas de adjudicacao.csv, %d usadas. O arquivo não foi alterado.' % (len(adj), usadas))
    else:
        print('Para decidir um caso, crie %s com as colunas %s; o consenso lê esse arquivo e nunca o reescreve.' % (os.path.join(a.base, 'adjudicacao.csv'), ','.join(COLUNAS_ADJUDICACAO)))
    n_leu = sum(1 for l in saida if l['adjudicador_leu'])
    if n_leu:
        print('AVISO: em %d casos quem decidiu também foi leitor do caso (coluna adjudicador_leu).' % n_leu)
    for av in avisos:
        print('AVISO: ' + av)
    avisa_nomes({r['leitor'] for r in todas})
    conc = concordancia(leituras, releituras, leitores, getattr(a, 'reamostras', 1000), getattr(a, 'semente', 2026))
    with open(os.path.join(a.base, 'concordancia.csv'), 'w', encoding='utf-8', newline='') as g:
        w = csv.DictWriter(g, fieldnames=['caracteristica', 'medida', 'leitores', 'casos', 'kappa', 'ic95_inf', 'ic95_sup', 'concordancia', 'positivos'])
        w.writeheader()
        w.writerows(conc)
    for c in conc:
        if c['medida'] in ('fleiss', 'intraobservador') or c['caracteristica'] == 'neer':
            print('  %-11s %-24s %-22s kappa %s%s em %s casos' % (c['caracteristica'], c['medida'], c['leitores'], c['kappa'] or 'n/c',
                                                                 ' (IC 95%% %s a %s)' % (c['ic95_inf'], c['ic95_sup']) if c['ic95_inf'] else '', c['casos']))
    print('Gravado em %s e %s' % (os.path.join(a.base, 'consenso.csv'), os.path.join(a.base, 'concordancia.csv')))


def fmt(x):
    return '' if x is None else '%.3f' % x


def concordancia(leituras, releituras, leitores, reamostras=1000, semente=2026):
    """Linhas do concordancia.csv: kappa de Fleiss por característica (todos os leitores, casos com 2 votos ou mais), kappa de Cohen por par
    (ponderado para as partes de Neer) e, por leitor, a concordância da releitura com a primeira leitura. IC 95% por reamostragem de casos."""
    por_caso = collections.defaultdict(list)
    for r in leituras:
        por_caso[r['codigo']].append(r)
    resp = {(r['codigo'], r['leitor']): r for r in leituras}
    out = []

    def linha(car, medida, quem, n, k, po, itens, calcula, positivos=''):
        lo, hi = ic95(itens, calcula, reamostras, semente) if k is not None else (None, None)
        out.append({'caracteristica': car, 'medida': medida, 'leitores': quem, 'casos': n, 'kappa': fmt(k), 'ic95_inf': fmt(lo), 'ic95_sup': fmt(hi),
                    'concordancia': fmt(po), 'positivos': positivos})

    for car, cats in [('serve', VALORES['serve'])] + [(c, VALORES[c]) for c in CARACTERISTICAS] + [('neer', NEER)]:
        tab = [collections.Counter(v for v in (voto(r, car) for r in ls) if v) for ls in por_caso.values()]
        tab = [t for t in tab if sum(t.values()) >= 2]
        k, n = fleiss(tab, cats)
        negativo = {'serve': 'sim', 'fratura': 'nao', 'luxacao': 'nao', 'neer': 'NORMAL'}.get(car, '0')   # "positivo": caso com algum voto fora da categoria de base
        linha(car, 'fleiss', 'todos', n, k, None, tab, lambda t, cats=cats: fleiss(t, cats)[0], sum(1 for t in tab if any(c != negativo for c in t)))
        calc = cohen_ponderado if car == 'neer' else cohen
        for x, y in itertools.combinations(leitores, 2):
            pares = [(voto(resp[(c, x)], car), voto(resp[(c, y)], car)) for c in por_caso if (c, x) in resp and (c, y) in resp]
            pares = [p for p in pares if p[0] and p[1]]
            po, k, n = calc(pares, cats)
            if n:
                linha(car, 'cohen ponderado (linear)' if car == 'neer' else 'cohen', '%s x %s' % (x, y), n, k, po, pares, lambda ps, cats=cats, calc=calc: calc(ps, cats)[1])
        for x in leitores:   # o leitor com ele mesmo: primeira leitura contra a releitura
            pares = [(voto(resp[(c, x)], car), voto(r2, car)) for (c, l2), r2 in releituras.items() if l2 == x and (c, x) in resp]
            pares = [p for p in pares if p[0] and p[1]]
            po, k, n = calc(pares, cats)
            if n:
                linha(car, 'intraobservador', x, n, k, po, pares, lambda ps, cats=cats, calc=calc: calc(ps, cats)[1])
    return out


def main():
    ap = argparse.ArgumentParser(description='Base externa: lotes para a tela Treino, respostas dos especialistas e consenso.')
    sub = ap.add_subparsers(dest='cmd', required=True)
    p1 = sub.add_parser('para-app')
    p1.add_argument('base')
    p1.add_argument('--nome', required=True, help='nome curto da base, aparece no app')
    p1.add_argument('--lote', type=int, default=60)
    p1.add_argument('--com-classe', action='store_true', help='pré-marca a classe que veio da base')
    p1.add_argument('--cego', action='store_true', help='lote cego: sem classe, sem observação e sem o nome da base')
    p1.add_argument('--semente', default='uprx-lotes-1', help='semente do sorteio dos casos entre os lotes')
    p2 = sub.add_parser('volta')
    p2.add_argument('base')
    p2.add_argument('arquivos', nargs='+')
    p3 = sub.add_parser('consenso')
    p3.add_argument('base')
    p3.add_argument('--minimo', type=int, default=2, help='leitores mínimos de acordo para o rótulo valer')
    p3.add_argument('--com-residentes', action='store_true', help='conta também o voto dos residentes (sem isto, só os especialistas)')
    p3.add_argument('--reamostras', type=int, default=1000, help='reamostragens de casos para o IC 95%% do kappa')
    p3.add_argument('--semente', type=int, default=2026, help='semente da reamostragem')
    p4 = sub.add_parser('para-cloudflare')
    p4.add_argument('base')
    p4.add_argument('--nome', required=True, help='nome curto da base, aparece no app')
    p4.add_argument('--restrito', action='store_true', help='só o administrador vê os casos (bases cujo termo não deixa repassar, como o MURA)')
    p4.add_argument('--cego', action='store_true', help='lote cego: a observação não vai para o servidor e a tela não mostra a base')
    p5 = sub.add_parser('baixar')
    p5.add_argument('base')
    p5.add_argument('--local', action='store_true', help='do simulador local (wrangler dev), não do servidor')
    p5.add_argument('--persist-to', help='pasta do simulador local')
    a = ap.parse_args()
    {'para-app': para_app, 'volta': volta, 'consenso': consenso, 'para-cloudflare': para_cloudflare, 'baixar': baixar}[a.cmd](a)


if __name__ == '__main__':
    main()
