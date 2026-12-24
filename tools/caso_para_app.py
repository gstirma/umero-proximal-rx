"""Prepara casos do banco para serem abertos no app (aba Casos > Abrir arquivo de casos).

Serve para o médico conferir no app uma marcação feita antes, por exemplo os pontos que o assistente
pré-marcou: ele abre o arquivo, ajusta o que estiver errado, marca "Conferi" e exporta de volta.
O caso leva um identificador (idApp) gravado na anotação, para o importador reconhecer a volta
e atualizar a mesma pasta em vez de criar outra.
Caso de residente (leitorResidente na anotação) leva também, no nível de cima, o dono "r:<número>" e o resultado
confirmado, como o app exporta. É só reforço: o app não devolve esses campos, e o importador os mantém pelo que
já está no banco. O nome do residente não está no banco e não vai no arquivo.

Uso:
  python tools/caso_para_app.py D:/UmeroProximalRX/casos FUP-0001 FUP-0002
  python tools/caso_para_app.py D:/UmeroProximalRX/casos --todos-a-conferir
O arquivo sai em <banco>/_conferencia/para_o_app/. Ele contém as imagens: trate como dado do banco.
"""
import argparse, base64, datetime, glob, json, os, re, sys

RE_FUP = re.compile(r'^FUP-\d{4}$')
VISTAS = (('ap', 'ap.jpg'), ('perfil', 'perfil.jpg'), ('axilar', 'axilar.jpg'))


def le_json(caminho):
    with open(caminho, encoding='utf-8-sig') as f:
        return json.load(f)


def para_o_app(a):
    """Ajusta uma anotação antiga ao formato que o app lê."""
    d = dict(a)
    f = dict(d.get('achados') or {})
    f['lado'] = {'D': 'direito', 'E': 'esquerdo'}.get(f.get('lado'), f.get('lado'))
    d['achados'] = f
    c = dict(d.get('paciente') or {})
    b = dict(d.get('banco') or {})
    if c.get('sexo') in ('F', 'M') and not b.get('sexo'):
        b['sexo'] = c['sexo']
    d['paciente'], d['banco'] = c, b
    return d


def main():
    ap = argparse.ArgumentParser(description='Prepara casos do banco para abrir no app.')
    ap.add_argument('banco')
    ap.add_argument('casos', nargs='*')
    ap.add_argument('--todos-a-conferir', action='store_true')
    ap.add_argument('--saida')
    a = ap.parse_args()
    codigos = list(a.casos)
    if a.todos_a_conferir:
        for p in sorted(glob.glob(os.path.join(a.banco, 'FUP-*'))):
            f = os.path.join(p, 'anotacao.json')
            if RE_FUP.match(os.path.basename(p)) and os.path.isfile(f) and le_json(f).get('conferido') is not True:
                codigos.append(os.path.basename(p))
    codigos = sorted(set(codigos))
    if not codigos:
        sys.exit('Diga quais casos, por exemplo FUP-0001, ou use --todos-a-conferir.')
    agora = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    casos = []
    for cod in codigos:
        pasta = os.path.join(a.banco, cod)
        if not RE_FUP.match(cod) or not os.path.isdir(pasta):
            print('%s: pasta não encontrada, pulei' % cod)
            continue
        f = os.path.join(pasta, 'anotacao.json')
        anot = le_json(f) if os.path.isfile(f) else {}
        if not anot.get('idApp'):
            anot['idApp'] = cod.lower()
            if os.path.isfile(f):
                with open(f, 'w', encoding='utf-8', newline='\n') as g:
                    json.dump(anot, g, ensure_ascii=False, indent=1)
                    g.write('\n')
        imagens = {}
        for nome, arquivo in VISTAS:
            p = os.path.join(pasta, arquivo)
            if os.path.isfile(p):
                with open(p, 'rb') as g:
                    b = g.read()
                if b[:2] == b'\xff\xd8':
                    imagens[nome] = 'data:image/jpeg;base64,' + base64.b64encode(b).decode('ascii')
        if not imagens:
            print('%s: sem imagem JPEG, pulei' % cod)
            continue
        dados = para_o_app(anot)
        dados['caso'] = cod
        dados['semIdentificacao'] = True   # o banco do HD só guarda imagens sem identificação (ver casos/LEIA-ME.md)
        quando = anot.get('alteradoNoApp') or agora
        caso = {'id': anot['idApp'], 'codigo': cod, 'criado': quando, 'alterado': quando, 'conferido': anot.get('conferido') is True,
                'dados': dados, 'imagens': {n: imagens.get(n) for n, _ in VISTAS}}
        # caso de residente: de quem é a leitura e o resultado confirmado, nos mesmos campos em que o app os exporta
        lr = anot.get('leitorResidente') if isinstance(anot.get('leitorResidente'), dict) else None
        des = anot.get('desfecho') if isinstance(anot.get('desfecho'), dict) else {}
        if lr and isinstance(lr.get('id'), int):
            caso['dono'] = 'r:%d' % lr['id']
        if isinstance(des.get('resultado'), dict):
            caso.update({'desfecho': des['resultado'], 'desfechoQuem': des.get('quem'), 'desfechoEm': des.get('em'), 'desfechoTrocas': des.get('trocas') or 0})
        casos.append(caso)
        print('%s: %s | %d ponto(s) | %d caixa(s) | %s%s' % (cod, ' + '.join(imagens), len(dados.get('pontos') or {}), len(dados.get('regioes') or []),
                                                      'conferido' if anot.get('conferido') is True else 'a conferir', ' | leitura de residente' if lr else ''))
    if not casos:
        sys.exit('Nenhum caso preparado.')
    saida = a.saida or os.path.join(a.banco, '_conferencia', 'para_o_app')
    os.makedirs(saida, exist_ok=True)
    nome = 'uprx-%s-para-o-app.json' % (casos[0]['codigo'] if len(casos) == 1 else 'casos')
    destino = os.path.join(saida, nome)
    with open(destino, 'w', encoding='utf-8', newline='\n') as g:
        json.dump({'app': 'umero-proximal-rx', 'tipo': 'banco-de-casos', 'versao': 'banco', 'exportado': agora, 'casos': casos}, g, ensure_ascii=False)
    print('%d caso(s) em %s (%.1f MB)' % (len(casos), destino, os.path.getsize(destino) / 1e6))


if __name__ == '__main__':
    main()
