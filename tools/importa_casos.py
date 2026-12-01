"""Traz para o banco de casos do HD os casos exportados pelo app.

O app guarda cada caso no aparelho e exporta um arquivo uprx-....json com as imagens e a marcação
(pontos, caixas da fratura, achados, dados do paciente). Este programa lê esses arquivos e, para cada caso:
  - dá o próximo código FUP a um caso novo, ou reconhece um caso que já veio antes e o atualiza;
  - grava ap.jpg, perfil.jpg e axilar.jpg na pasta do caso;
  - grava anotacao.json, com a marca de conferido que o médico deu no app;
  - preenche a linha do caso em casos.csv, sem apagar o que foi escrito à mão.
Uma imagem que seria trocada por outra diferente não é apagada: vai para _conferencia/substituidas.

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


def preenche_linha(linha, cod, caso, vistas):
    """Só escreve na célula quando o app trouxe um valor; o que foi digitado à mão na planilha fica."""
    d = caso.get('dados') if isinstance(caso.get('dados'), dict) else {}
    f = d.get('achados') if isinstance(d.get('achados'), dict) else {}
    c = d.get('paciente') if isinstance(d.get('paciente'), dict) else {}
    b = d.get('banco') if isinstance(d.get('banco'), dict) else {}
    conferido = caso.get('conferido') is True

    def poe(col, val):
        if val not in (None, ''):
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
            linha[col] = 'sim'
        elif conferido and f.get(chave) is False:
            linha[col] = 'nao'
    poe('partes_neer', f.get('partes') if f.get('partes') in ('1', '2', '3', '4') else None)
    poe('impaccao', f.get('impac') if f.get('impac') in ('valgo', 'varo', 'nao') else None)
    poe('luxacao', f.get('lux') if f.get('lux') in ('nao', 'anterior', 'posterior', 'nao_avaliavel') else None)
    poe('head_split', f.get('headsplit') if f.get('headsplit') in ('nao', 'suspeita') else None)
    if c.get('comorb') is True and not linha.get('comorbidades'):
        linha['comorbidades'] = 'grave (ASA 4 ou Charlson acima de 5)'
    if c.get('tabaco') is True:
        linha['tabagismo'] = 'sim'
    elif conferido and c.get('tabaco') is False and not linha.get('tabagismo'):
        linha['tabagismo'] = 'nao'
    poe('demanda', c.get('demanda') if c.get('demanda') in ('baixa', 'moderada', 'alta') else None)
    poe('independencia', c.get('indep') if c.get('indep') in ('independente', 'parcial', 'dependente') else None)
    poe('conduta', b.get('conduta') if b.get('conduta') in ('nao_operatorio', 'placa', 'haste', 'fixacao_tuberosidade', 'hemiartroplastia', 'reversa', 'outra') else None)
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
    novos = atualizados = iguais = recusados = externos = 0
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
            if situacao == 'atualiza' and antigo.get('alteradoNoApp') and alterado and alterado <= antigo['alteradoNoApp']:
                iguais += 1
                print('  %s: já está no banco nesta versão; nada a fazer' % cod)
                continue
            pasta = os.path.join(a.banco, cod)
            dados = dict(caso.get('dados')) if isinstance(caso.get('dados'), dict) else {}
            dados.update({'caso': cod, 'idApp': caso['id'], 'conferido': caso.get('conferido') is True, 'alteradoNoApp': alterado or None, 'importadoEm': hoje})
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
            preenche_linha(linha, cod, caso, vistas)
            banco_casos[cod] = dados
            reservados.append(cod)
            if situacao == 'novo':
                novos += 1
            else:
                atualizados += 1
            n_pontos = len(dados.get('pontos') or {})
            n_caixas = len(dados.get('regioes') or [])
            print('  %s: %s | %s | %d ponto(s) | %d caixa(s) | %s%s' % (
                cod, 'novo' if situacao == 'novo' else 'atualizado', ' + '.join(n for n, _ in VISTAS if n in vistas), n_pontos, n_caixas,
                'conferido pelo médico' if dados['conferido'] else 'a conferir',
                (' | imagem trocada: ' + ', '.join(trocas)) if trocas else ''))
        if not a.simula and os.path.dirname(os.path.abspath(arq)) == os.path.abspath(entrada):
            feito = os.path.join(entrada, '_importados')
            os.makedirs(feito, exist_ok=True)
            shutil.move(arq, os.path.join(feito, os.path.basename(arq)))

    if not a.simula and (novos or atualizados):
        linhas.sort(key=lambda x: x.get('caso') or '')
        grava_planilha(planilha, colunas, linhas)
    print('%scasos novos: %d | atualizados: %d | sem mudança: %d | ignorados: %d' % ('SIMULAÇÃO, nada foi gravado. ' if a.simula else '', novos, atualizados, iguais, recusados))
    if externos:
        print('%d caso(s) de base externa (código %s-...) ficaram fora do banco do serviço. Para eles: python tools/base_externa.py volta <pasta da base> <arquivo>'
              % (externos, '/'.join(BASES_EXTERNAS)))
    if not a.simula and (novos or atualizados):
        print('Agora rode: python tools/confere_casos.py "%s" --folhas' % a.banco)


if __name__ == '__main__':
    main()
