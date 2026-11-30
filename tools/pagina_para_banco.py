"""Prepara, para o banco de casos do HD, os casos salvos na página do app (o banco de casos da página, no Claude).

Quem busca os dados é o assistente, com as ferramentas da conversa:
  1. lista a coleção "casos" da página, gravando um JSON por caso numa pasta (docs);
  2. baixa cada imagem citada em "imagensNuvem" para outra pasta (o nome do arquivo começa com o id da imagem);
  3. roda este programa, que monta em _entrada um arquivo no mesmo formato da exportação do app;
  4. roda tools/importa_casos.py, que dá o código FUP, grava as imagens e preenche a planilha;
  5. anota em cada caso da página o código que ele recebeu (campo noBanco).

Uso: python tools/pagina_para_banco.py <pasta dos docs> <pasta das imagens> D:/UmeroProximalRX/casos
"""
import argparse, base64, datetime, glob, json, os, re, sys

RE_ID = re.compile(r'^[A-Za-z0-9_-]{1,40}$')
RE_IMG = re.compile(r'^[0-9a-f]{32}$')
VISTAS = (('ap', 'ap'), ('pf', 'perfil'), ('ax', 'axilar'))


def documento(o):
    """O arquivo pode trazer o documento direto ou dentro de um campo (data, fields, document)."""
    if isinstance(o, dict) and isinstance(o.get('dados'), dict):
        return o
    if isinstance(o, dict):
        for k in ('data', 'fields', 'document', 'doc'):
            if isinstance(o.get(k), dict) and isinstance(o[k].get('dados'), dict):
                return o[k]
    return None


def main():
    ap = argparse.ArgumentParser(description='Monta o arquivo de entrada do banco a partir dos casos da página.')
    ap.add_argument('docs')
    ap.add_argument('imagens')
    ap.add_argument('banco')
    ap.add_argument('--so-novos', action='store_true', help='ignora os casos que já têm o campo noBanco')
    a = ap.parse_args()
    entrada = os.path.join(a.banco, '_entrada')
    if not os.path.isdir(entrada):
        sys.exit('Não achei a pasta _entrada em ' + a.banco)
    arquivos = {}
    for p in glob.glob(os.path.join(a.imagens, '**', '*'), recursive=True):
        m = re.match(r'^([0-9a-f]{32})', os.path.basename(p))
        if m and os.path.isfile(p):
            arquivos[m.group(1)] = p
    casos, faltas = [], 0
    for p in sorted(glob.glob(os.path.join(a.docs, '**', '*.json'), recursive=True)):
        try:
            d = documento(json.load(open(p, encoding='utf-8-sig')))
        except Exception:
            d = None
        if not d or not isinstance(d.get('id'), str) or not RE_ID.match(d['id']):
            print('%s: não é um caso da página, pulei' % os.path.basename(p))
            continue
        if a.so_novos and d.get('noBanco'):
            continue
        ids = d.get('imagensNuvem') if isinstance(d.get('imagensNuvem'), dict) else {}
        imagens = {}
        for curta, nome in VISTAS:
            i = ids.get(curta)
            if not isinstance(i, str) or not RE_IMG.match(i):
                continue
            if i not in arquivos:
                faltas += 1
                print('%s: falta baixar a imagem %s (%s)' % (d['id'], nome, i))
                continue
            b = open(arquivos[i], 'rb').read()
            if b[:2] != b'\xff\xd8':
                faltas += 1
                print('%s: a imagem %s não é JPEG, pulei' % (d['id'], nome))
                continue
            imagens[nome] = 'data:image/jpeg;base64,' + base64.b64encode(b).decode('ascii')
        if not imagens:
            print('%s: sem imagem, pulei' % d['id'])
            continue
        casos.append({'id': d['id'], 'codigo': d.get('codigo') or None, 'criado': d.get('criado'), 'alterado': d.get('alterado'),
                      'conferido': d.get('conferido') is True, 'dados': d['dados'], 'imagens': {n: imagens.get(n) for _, n in VISTAS}})
        print('%s: %s | %s' % (d['id'], ' + '.join(imagens), 'conferido' if d.get('conferido') is True else 'a conferir'))
    if not casos:
        print('Nenhum caso para levar ao banco.')
        return
    agora = datetime.datetime.now()
    destino = os.path.join(entrada, 'uprx-pagina-%s.json' % agora.strftime('%Y%m%d-%H%M%S'))
    with open(destino, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'app': 'umero-proximal-rx', 'tipo': 'banco-de-casos', 'versao': 'pagina', 'exportado': agora.astimezone().isoformat(timespec='seconds'), 'casos': casos}, f, ensure_ascii=False)
    print('%d caso(s) em %s%s' % (len(casos), destino, (' | imagens faltando: %d' % faltas) if faltas else ''))
    print('Agora rode: python tools/importa_casos.py "%s"' % a.banco)


if __name__ == '__main__':
    main()
