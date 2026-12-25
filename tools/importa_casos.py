"""Traz para o banco de casos do HD os casos exportados pelo app.

O app guarda cada caso no aparelho e exporta um arquivo uprx-....json com as imagens e a marcação
(pontos, caixas da fratura, achados, dados do paciente). Este programa lê esses arquivos e, para cada caso:
  - dá o próximo código FUP a um caso novo, ou reconhece um caso que já veio antes e o atualiza;
  - grava ap.jpg, perfil.jpg e axilar.jpg na pasta do caso;
  - grava anotacao.json, com a marca de conferido que o médico deu no app;
  - preenche a linha do caso em casos.csv, sem apagar o que foi escrito à mão.
Uma imagem que seria trocada por outra diferente não é apagada: vai para _conferencia/substituidas.

Caso feito no modo residente (dono "r:<número>", app 0.26 em diante): a marcação é a leitura do residente, não padrão de
referência. Ele entra como "a conferir", com leitor "residente <ano>, no app"; as colunas de leitura da planilha (fraturas,
partes, impacção, luxação, head-split e conduta) ficam em branco para a leitura do staff; a leitura de antes travada e o
resultado confirmado vão para anotacao.json (leitorResidente, estudoServidor, desfecho). O nome do residente não é gravado.
O caso também é de residente quando o banco já o tem assim, ou quando a leitura de antes foi travada por um R1 a R4, mesmo que
o arquivo venha sem dono ou com o dono de outra conta; um arquivo que não traz leitorResidente, estudoServidor e desfecho não os
apaga. O "Conferi" só vira leitura do staff na volta do caso_para_app (arquivo sem dono, de caso de residente com número).
O resultado confirmado que chega depois, sem o caso ter mudado no app, entra só na anotacao.json.

Uso:
  python tools/importa_casos.py D:/UmeroProximalRX/casos                  lê todos os .json de _entrada
  python tools/importa_casos.py D:/UmeroProximalRX/casos arquivo.json     lê só esse arquivo
  python tools/importa_casos.py D:/UmeroProximalRX/casos --simula         mostra o que faria, sem gravar
"""
import argparse, base64, csv, datetime, glob, json, os, re, shutil, sys

RE_FUP = re.compile(r'^FUP-(\d{4})$')
RE_ID = re.compile(r'^[A-Za-z0-9_-]{1,40}$')
VISTAS = (('ap', 'ap.jpg'), ('perfil', 'perfil.jpg'), ('axilar', 'axilar.jpg'))
MAX_ARQUIVO = 600 * 1024 * 1024
SIMNAO = {True: 'sim', False: 'nao'}
RE_DONO_RES = re.compile(r'^r:(\d{1,9})$')
ANOS_RES = ('R1', 'R2', 'R3', 'R4', 'outro')
CONDUTAS = ('nao_operatorio', 'placa', 'haste', 'percutanea', 'fixacao_tuberosidade', 'hemiartroplastia', 'reversa', 'outra')
COLUNAS_LEITURA = ('fx_colo_cirurgico', 'fx_tub_maior', 'fx_tub_menor', 'fx_colo_anatomico', 'cominuicao_medial',
                   'partes_neer', 'impaccao', 'luxacao', 'head_split', 'conduta')
NOVIDADES = {'desfecho': 'resultado atualizado', 'estudoServidor': 'leitura de antes atualizada', 'leitorResidente': 'residente identificado',
             'conferido': 'marca de conferido retirada'}
ERA_DO_SERVICO = ' | ATENÇÃO: estava no banco como caso do serviço; confira a linha dele na planilha'


def residente_do_caso(caso):
    """{'id': n, 'ano': 'R2'} quando o caso foi feito no modo residente; None no caso do serviço."""
    m = RE_DONO_RES.match(caso.get('dono')) if isinstance(caso.get('dono'), str) else None
    if not m:
        return None
    ano = caso.get('anoNoCaso') if caso.get('anoNoCaso') in ANOS_RES else None
    if not ano:   # rascunho exportado do aparelho antes de subir: o ano marcado na leitura
        d = caso.get('dados') if isinstance(caso.get('dados'), dict) else {}
        e = d.get('estudo') if isinstance(d.get('estudo'), dict) else {}
        ano = e.get('nivelLeitor') if e.get('nivelLeitor') in ANOS_RES else None
    return {'id': int(m.group(1)), 'ano': ano}


def desfecho_limpo(caso):
    """O resultado confirmado (TC, cirurgia ou staff), só com os valores que o app usa."""
    d = caso.get('desfecho') if isinstance(caso.get('desfecho'), dict) else None
    if not d:
        return None
    r = {}
    for k, ok in (('partes', ('1', '2', '3', '4')), ('luxacao', ('nao', 'anterior', 'posterior')), ('conduta', CONDUTAS),
                  ('fonte', ('tc', 'cirurgia', 'staff', 'dois_staff', 'outro')), ('viuApp', ('sim', 'nao', 'nao_sei')),
                  ('headSplit', ('sim', 'nao', 'nao_avaliado')), ('fratura', ('sim', 'nao')), ('condutaDe', ('especialista',))):
        if isinstance(d.get(k), str) and d[k] in ok:
            r[k] = d[k]
    if r.get('partes'):
        r['fratura'] = 'sim'
    onde = [t for t in ('cc', 'tm', 'tme', 'ca') if isinstance(d.get('tracos'), list) and t in d['tracos']]   # 0.31: onde era a fratura
    if onde and r.get('fratura') != 'nao':
        r['fratura'], r['tracos'] = 'sim', onde
    if not r.get('conduta'):
        r.pop('condutaDe', None)
    if d.get('feita') in CONDUTAS:   # 0.31: a conduta do primeiro atendimento, quando a opinião do especialista entrou por cima
        r['feita'] = d['feita']
    if isinstance(d.get('viuRespostas'), bool):   # 0.31: o responsável abriu as respostas do residente e do app antes de marcar?
        r['viuRespostas'] = d['viuRespostas']
    if not (r.get('partes') or r.get('luxacao') or r.get('conduta') or r.get('fratura')):
        return None
    return {'resultado': r, 'quem': caso.get('desfechoQuem') if caso.get('desfechoQuem') in ('residente', 'responsavel') else None,
            'em': caso.get('desfechoEm')[:40] if isinstance(caso.get('desfechoEm'), str) else None,
            'trocas': caso.get('desfechoTrocas') if isinstance(caso.get('desfechoTrocas'), int) else 0}


def residente_guardado(anot):
    """O leitorResidente de uma anotação, só com id e ano; None quando ela não tem."""
    r = anot.get('leitorResidente')
    if not isinstance(r, dict):
        return None
    return {'id': r['id'] if isinstance(r.get('id'), int) else None, 'ano': r['ano'] if r.get('ano') in ANOS_RES else None}


def residente_pela_leitura(dados):
    """{'id': None, 'ano': 'R2'} quando a leitura de antes foi travada por um R1 a R4: o caso é de residente mesmo que o arquivo
    venha sem o dono dele (cópia do aparelho do responsável que ainda não subiu, ou app sem conta)."""
    e = dados.get('estudo') if isinstance(dados.get('estudo'), dict) else {}
    if isinstance(e.get('leituraAntes'), dict) and e['leituraAntes'] and e.get('nivelLeitor') in ('R1', 'R2', 'R3', 'R4'):
        return {'id': None, 'ano': e['nivelLeitor']}
    return None


def estudo_do_arquivo(caso):
    """A leitura de antes como o servidor a guarda (nível de cima do caso); None quando o arquivo não a traz."""
    e = caso.get('estudo')
    return e if isinstance(e, dict) and e and len(json.dumps(e)) < 20000 else None


def vale_o_resultado(novo, velho, sem_data):
    """O resultado confirmado do arquivo entra no lugar do que o banco tem? Fica o que foi marcado por último;
    quando um dos dois não tem a data, sem_data decide. Arquivo sem resultado nunca apaga o que existe."""
    if not novo or novo == velho:
        return False
    if not isinstance(velho, dict):
        return True
    if novo.get('em') and velho.get('em'):
        return novo['em'] > velho['em']
    return sem_data


def le_json(caminho):
    with open(caminho, encoding='utf-8-sig') as f:
        return json.load(f)


def grava_json(caminho, dados):
    with open(caminho, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(dados, f, ensure_ascii=False, indent=1)
        f.write('\n')


def imagem_jpeg(u):
    """Texto 'data:image/jpeg;base64,...' vira os bytes do JPEG; qualquer outra coisa vira None."""
    if not isinstance(u, str) or not u.startswith('data:image/jpeg;base64,'):
        return None
    try:
        b = base64.b64decode(u.split(',', 1)[1], validate=True)
    except Exception:
        return None
    return b if b[:2] == b'\xff\xd8' and len(b) > 1000 else None


def casos_do_banco(banco):
    out = {}
    for p in sorted(glob.glob(os.path.join(banco, 'FUP-*'))):
        cod = os.path.basename(p)
        if not RE_FUP.match(cod) or not os.path.isdir(p):
            continue
        a = {}
        f = os.path.join(p, 'anotacao.json')
        if os.path.isfile(f):
            try:
                a = le_json(f)
            except Exception:
                a = {}
        out[cod] = a if isinstance(a, dict) else {}
    return out


def proximo_codigo(usados):
    n = max([int(RE_FUP.match(c).group(1)) for c in usados if RE_FUP.match(c)] or [0]) + 1
    return 'FUP-%04d' % n


def acha_codigo(caso, banco_casos, reservados):
    """Devolve (codigo, situacao). O caso é reconhecido pelo identificador que o app deu a ele."""
    id_app = caso.get('id')
    for cod, a in banco_casos.items():
        if id_app and a.get('idApp') == id_app:
            return cod, 'atualiza'
    pedido = caso.get('codigo') or ''
    if isinstance(pedido, str) and RE_FUP.match(pedido) and pedido not in banco_casos and pedido not in reservados:
        return pedido, 'novo'
    return proximo_codigo(list(banco_casos) + list(reservados)), 'novo'


def le_planilha(caminho):
    if not os.path.isfile(caminho):
        return None, []
    with open(caminho, encoding='utf-8-sig', newline='') as f:
        r = csv.DictReader(f, delimiter=';')
        return list(r.fieldnames or []), [dict(x) for x in r]


def grava_planilha(caminho, colunas, linhas):
    with open(caminho, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=colunas, delimiter=';', extrasaction='ignore')
        w.writeheader()
        for x in linhas:
            w.writerow({c: x.get(c, '') or '' for c in colunas})


def texto_limpo(v, n=200):
    return re.sub(r'[\r\n;]+', ' ', v).strip()[:n] if isinstance(v, str) else ''


def preenche_linha(linha, cod, caso, vistas, res=None, do_staff=False):
    """Só escreve na célula quando o app trouxe um valor; o que foi digitado à mão na planilha fica.
    res: o residente, quando a leitura do arquivo é a dele. Caso de residente não escreve as colunas de leitura.
    do_staff: caso de residente que voltou conferido pelo staff (res vem None): a leitura entra, e o leitor escrito à mão fica."""
    d = caso.get('dados') if isinstance(caso.get('dados'), dict) else {}
    f = d.get('achados') if isinstance(d.get('achados'), dict) else {}
    c = d.get('paciente') if isinstance(d.get('paciente'), dict) else {}
    b = d.get('banco') if isinstance(d.get('banco'), dict) else {}
    conferido = caso.get('conferido') is True and not res

    def poe(col, val):
        if val not in (None, '') and not (res and col in COLUNAS_LEITURA):
            linha[col] = str(val)

    linha['caso'] = cod
    if not linha.get('data_inclusao'):
        poe('data_inclusao', str(caso.get('criado') or datetime.date.today().isoformat())[:7])
    if isinstance(c.get('idade'), (int, float)) and 16 <= c['idade'] <= 110:
        poe('idade', int(c['idade']))
    if b.get('sexo') in ('F', 'M'):
        poe('sexo', b['sexo'])
    poe('lado', {'direito': 'D', 'esquerdo': 'E'}.get(f.get('lado')))
    poe('dominante', {'sim': 'sim', 'nao': 'nao'}.get(c.get('dominante')))
    for nome, _ in VISTAS:
        linha[nome] = SIMNAO[nome in vistas]
    for col, chave in (('fx_colo_cirurgico', 'fx_cc'), ('fx_tub_maior', 'fx_tm'), ('fx_tub_menor', 'fx_tme'),
                       ('fx_colo_anatomico', 'fx_ca'), ('cominuicao_medial', 'com_med')):
        # caixa desmarcada só vale como "não" depois que o médico conferiu o caso
        if f.get(chave) is True:
            poe(col, 'sim')
        elif conferido and f.get(chave) is False:
            poe(col, 'nao')
    poe('partes_neer', f.get('partes') if f.get('partes') in ('1', '2', '3', '4') else None)
    poe('impaccao', f.get('impac') if f.get('impac') in ('valgo', 'varo', 'nao') else None)
    poe('luxacao', f.get('lux') if f.get('lux') in ('nao', 'anterior', 'posterior', 'nao_avaliavel') else None)
    poe('head_split', f.get('headsplit') if f.get('headsplit') in ('nao', 'suspeita') else None)
    # 0.27: o app passou a gravar 'sim' ou 'nao' (em branco = não informado); arquivo antigo traz True ou False
    if c.get('comorb') in (True, 'sim') and not linha.get('comorbidades'):
        linha['comorbidades'] = 'grave (ASA 4 ou Charlson acima de 5)'
    if c.get('tabaco') in (True, 'sim'):
        linha['tabagismo'] = 'sim'
    elif c.get('tabaco') == 'nao' and not linha.get('tabagismo'):
        linha['tabagismo'] = 'nao'
    elif conferido and c.get('tabaco') is False and not linha.get('tabagismo'):
        linha['tabagismo'] = 'nao'
    poe('demanda', c.get('demanda') if c.get('demanda') in ('baixa', 'moderada', 'alta') else None)
    poe('independencia', c.get('indep') if c.get('indep') in ('independente', 'parcial', 'dependente') else None)
    poe('conduta', b.get('conduta') if b.get('conduta') in CONDUTAS else None)
    leitor = linha.get('leitor') or ''
    do_importador = not leitor or leitor == 'a conferir' or leitor.startswith('residente')
    if res:   # não troca o leitor que o staff escreveu depois de ler o caso
        if do_importador:
            linha['leitor'] = 'residente %s, no app' % res['ano'] if res.get('ano') and res['ano'] != 'outro' else 'residente, no app'
    elif not do_staff or do_importador or leitor == 'medico, no app':
        linha['leitor'] = 'medico, no app' if conferido else 'a conferir'
    poe('observacoes', texto_limpo(b.get('obs')))


BASES_EXTERNAS = ('RBF', 'MUR')   # prefixos das bases externas (Roboflow, MURA): não são casos do serviço


def de_base_externa(caso):
    d = caso.get('dados') if isinstance(caso.get('dados'), dict) else {}
    for v in (caso.get('codigo'), d.get('caso'), caso.get('id')):
        if isinstance(v, str) and re.match(r'^(%s)-\d{4}$' % '|'.join(BASES_EXTERNAS), v, re.I):
            return True
    return False


def main():
    ap = argparse.ArgumentParser(description='Traz os casos exportados pelo app para o banco de casos.')
    ap.add_argument('banco')
    ap.add_argument('arquivos', nargs='*')
    ap.add_argument('--simula', action='store_true')
    a = ap.parse_args()
    if not os.path.isdir(a.banco):
        sys.exit('Pasta do banco de casos não encontrada: ' + a.banco)
    entrada = os.path.join(a.banco, '_entrada')
    arquivos = a.arquivos or sorted(glob.glob(os.path.join(entrada, '*.json')))
    if not arquivos:
        print('Nenhum arquivo .json para ler em ' + entrada)
        return
    planilha = os.path.join(a.banco, 'casos.csv')
    colunas, linhas = le_planilha(planilha)
    if colunas is None:
        sys.exit('Não achei casos.csv em ' + a.banco)
    banco_casos = casos_do_banco(a.banco)
    hoje = datetime.date.today().isoformat()
    marca = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
    novos = atualizados = iguais = recusados = externos = de_residente = so_estudo = 0
    reservados = []

    for arq in arquivos:
        if not os.path.isfile(arq) or os.path.getsize(arq) > MAX_ARQUIVO:
            print('%s: não li (arquivo ausente ou grande demais)' % os.path.basename(arq))
            continue
        try:
            o = le_json(arq)
        except Exception as e:
            print('%s: não é um JSON válido (%s)' % (os.path.basename(arq), e.__class__.__name__))
            continue
        if not isinstance(o, dict) or o.get('app') != 'umero-proximal-rx' or not isinstance(o.get('casos'), list):
            print('%s: não é um arquivo de casos exportado pelo app' % os.path.basename(arq))
            continue
        print('%s: %d caso(s)' % (os.path.basename(arq), len(o['casos'])))
        for caso in o['casos']:
            if not isinstance(caso, dict) or not isinstance(caso.get('id'), str) or not RE_ID.match(caso['id']):
                recusados += 1
                print('  caso sem identificador válido: ignorado')
                continue
            if de_base_externa(caso):
                externos += 1
                continue
            fonte = caso.get('imagens') if isinstance(caso.get('imagens'), dict) else {}
            imgs = {nome: imagem_jpeg(fonte.get(nome)) for nome, _ in VISTAS}
            imgs = {k: v for k, v in imgs.items() if v}
            if not imgs:
                recusados += 1
                print('  %s: sem imagem JPEG que eu consiga ler; ignorado' % caso['id'])
                continue
            cod, situacao = acha_codigo(caso, banco_casos, reservados)
            antigo = banco_casos.get(cod, {})
            alterado = caso.get('alterado') if isinstance(caso.get('alterado'), str) else ''
            res_arq = residente_do_caso(caso)
            velho = residente_guardado(antigo)
            if res_arq and not res_arq['ano'] and velho and velho['id'] == res_arq['id']:
                res_arq['ano'] = velho['ano']
            if situacao == 'atualiza' and antigo.get('alteradoNoApp') and alterado and alterado <= antigo['alteradoNoApp']:
                # O resultado confirmado é marcado depois e não muda "alterado". No caso de residente ele entra sozinho na anotação,
                # com a leitura de antes e o número do residente; imagens, marcação e planilha ficam como estão.
                muda = {}
                if res_arq or velho:
                    mesma = alterado == antigo['alteradoNoApp']
                    des, est = desfecho_limpo(caso), estudo_do_arquivo(caso)
                    if vale_o_resultado(des, antigo.get('desfecho'), mesma):
                        muda['desfecho'] = des
                    if est and est != antigo.get('estudoServidor') and (mesma or 'estudoServidor' not in antigo):
                        muda['estudoServidor'] = est
                    if res_arq and res_arq != velho:
                        muda['leitorResidente'] = res_arq
                        if not velho and antigo.get('conferido') is True:   # tinha entrado como caso do serviço: o "Conferi" não era do staff
                            muda['conferido'] = False
                if not muda:
                    iguais += 1
                    print('  %s: já está no banco nesta versão; nada a fazer' % cod)
                    continue
                antigo.update(muda)
                if not a.simula:
                    grava_json(os.path.join(a.banco, cod, 'anotacao.json'), antigo)
                so_estudo += 1
                print('  %s: já está no banco nesta versão; %s (imagens e planilha como estavam)%s' % (
                    cod, ', '.join(NOVIDADES[k] for k in muda), ERA_DO_SERVICO if 'leitorResidente' in muda and not velho else ''))
                continue
            pasta = os.path.join(a.banco, cod)
            dados = dict(caso.get('dados')) if isinstance(caso.get('dados'), dict) else {}
            # de residente também quando o banco já o tem assim, ou quando a leitura de antes foi travada por um R1 a R4
            res = res_arq or velho or residente_guardado(dados) or residente_pela_leitura(dados)
            # "Conferi" só vale como leitura do staff na volta do caso_para_app: arquivo sem dono (app sem conta), de caso que o banco
            # tem como de residente com número. Em qualquer outro arquivo não dá para saber quem marcou, e a leitura segue a do residente.
            do_staff = bool(velho and velho['id'] is not None and not res_arq and not caso.get('dono') and caso.get('conferido') is True)
            res_l = None if do_staff else res
            dados.update({'caso': cod, 'idApp': caso['id'], 'conferido': caso.get('conferido') is True and not res_l, 'alteradoNoApp': alterado or None, 'importadoEm': hoje})
            if res:   # leitura do residente: fica separada, com o resultado confirmado; o nome dele não vem para o HD
                for k in ('estudoServidor', 'desfecho'):   # o que o banco já tem não some quando o arquivo volta sem isso
                    if k in antigo:
                        dados[k] = antigo[k]
                dados['leitorResidente'] = res
                est, des = estudo_do_arquivo(caso), desfecho_limpo(caso)
                if est:
                    dados['estudoServidor'] = est
                if vale_o_resultado(des, dados.get('desfecho'), True):
                    dados['desfecho'] = des
                if res_l:
                    de_residente += 1
            if 'detector' in antigo and 'detector' not in dados:
                dados['detector'] = antigo['detector']
            trocas = []
            if not a.simula:
                os.makedirs(pasta, exist_ok=True)
                for nome, arquivo in VISTAS:
                    if nome not in imgs:
                        continue
                    destino = os.path.join(pasta, arquivo)
                    if os.path.isfile(destino):
                        with open(destino, 'rb') as f:
                            if f.read() == imgs[nome]:
                                continue
                        guarda = os.path.join(a.banco, '_conferencia', 'substituidas')
                        os.makedirs(guarda, exist_ok=True)
                        shutil.move(destino, os.path.join(guarda, '%s-%s-%s.jpg' % (cod, nome, marca)))
                        trocas.append(nome)
                    with open(destino, 'wb') as f:
                        f.write(imgs[nome])
                grava_json(os.path.join(pasta, 'anotacao.json'), dados)
            vistas = set(imgs)
            if os.path.isdir(pasta):
                vistas |= {nome for nome, arquivo in VISTAS if os.path.isfile(os.path.join(pasta, arquivo))}
            linha = next((x for x in linhas if x.get('caso') == cod), None)
            if linha is None:
                linha = {c: '' for c in colunas}
                linhas.append(linha)
            preenche_linha(linha, cod, caso, vistas, res_l, do_staff)
            banco_casos[cod] = dados
            reservados.append(cod)
            if situacao == 'novo':
                novos += 1
            else:
                atualizados += 1
            n_pontos = len(dados.get('pontos') or {})
            n_caixas = len(dados.get('regioes') or [])
            notas = (' | imagem trocada: ' + ', '.join(trocas)) if trocas else ''
            if res_l and not res_arq and caso.get('conferido') is True:
                notas += ' | o "Conferi" do arquivo não contou (não dá para saber se foi o staff que marcou): a leitura do staff vai na planilha'
            if res and not velho and situacao == 'atualiza':
                notas += ERA_DO_SERVICO
            if res_l and velho and antigo.get('conferido') is True:
                notas += ' | ATENÇÃO: o banco tinha este caso conferido pelo staff, e esta versão mais nova não é dele; confira de novo'
            print('  %s: %s | %s | %d ponto(s) | %d caixa(s) | %s%s' % (
                cod, 'novo' if situacao == 'novo' else 'atualizado', ' + '.join(n for n, _ in VISTAS if n in vistas), n_pontos, n_caixas,
                ('leitura de residente' + (' ' + res_l['ano'] if res_l.get('ano') else '') + (', com resultado confirmado' if dados.get('desfecho') else '')) if res_l
                else ('conferido pelo médico' + (' (caso de residente: a leitura de antes e o resultado continuam na anotação)' if do_staff else '') if dados['conferido'] else 'a conferir'),
                notas))
        if not a.simula and os.path.dirname(os.path.abspath(arq)) == os.path.abspath(entrada):
            feito = os.path.join(entrada, '_importados')
            os.makedirs(feito, exist_ok=True)
            shutil.move(arq, os.path.join(feito, os.path.basename(arq)))

    if not a.simula and (novos or atualizados):
        linhas.sort(key=lambda x: x.get('caso') or '')
        grava_planilha(planilha, colunas, linhas)
    print('%scasos novos: %d | atualizados: %d | sem mudança: %d | ignorados: %d' % ('SIMULAÇÃO, nada foi gravado. ' if a.simula else '', novos, atualizados, iguais, recusados))
    if de_residente:
        print('%d caso(s) de residente: entraram "a conferir", com as colunas de leitura em branco para o staff; a leitura de antes e o resultado confirmado estão no anotacao.json.' % de_residente)
    if so_estudo:
        print('%d caso(s) já estavam no banco nesta versão e receberam só o que é do estudo (resultado confirmado, leitura de antes ou número do residente), na anotacao.json.' % so_estudo)
    if externos:
        print('%d caso(s) de base externa (código %s-...) ficaram fora do banco do serviço. Para eles: python tools/base_externa.py volta <pasta da base> <arquivo>'
              % (externos, '/'.join(BASES_EXTERNAS)))
    if not a.simula and (novos or atualizados):
        print('Agora rode: python tools/confere_casos.py "%s" --folhas' % a.banco)


if __name__ == '__main__':
    main()
