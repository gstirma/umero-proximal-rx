"""Confere o banco de casos do serviço antes de qualquer treino.

Para cada pasta de caso (FUP-0001, FUP-0002, ...):
  - quais incidências existem (ap, perfil, axilar) e se o caso está completo;
  - se há arquivo proibido (DICOM) ou imagem com dados do aparelho (EXIF: data, local, modelo);
  - se a anotação exportada pelo app (anotacao.json) pertence às imagens da pasta e o que já foi marcado;
  - se a planilha casos.csv tem uma linha para o caso, sem colunas de identificação.
Gera _conferencia/relatorio.csv e, com --folhas, folhas de miniaturas para olhar se algum nome
ou registro ficou visível na imagem. Isso o programa não enxerga: alguém precisa olhar.

Uso:
  python tools/confere_casos.py D:/UmeroProximalRX/casos
  python tools/confere_casos.py D:/UmeroProximalRX/casos --folhas
  python tools/confere_casos.py D:/UmeroProximalRX/casos --limpa     (regrava as imagens sem os dados do aparelho)
"""
import argparse, csv, json, os, re, sys

from PIL import Image, ImageDraw, ImageOps

INCIDENCIAS = ('ap', 'perfil', 'axilar')
EXT = ('.jpg', '.jpeg', '.png')
PADRAO_CASO = re.compile(r'^FUP-\d{4}$')
COLUNAS_PROIBIDAS = ('nome', 'paciente', 'prontuario', 'prontuário', 'registro', 'cpf', 'rg', 'nascimento', 'data_nascimento',
                     'telefone', 'endereco', 'endereço', 'mae', 'mãe', 'cns', 'cartao_sus')
# pontos que cada medida do app precisa
MEDIDAS = {
    'ap': {'ângulo cabeça-diáfise': ('H1', 'H2', 'H3', 'P1', 'P2', 'X1', 'X4'), 'DTI': ('X1', 'X2', 'X3', 'X4'),
           'tuberosidade maior': ('T1', 'T2'), 'calcar e dobradiça': ('S1', 'S2')},
    'perfil': {'angulação': ('L1', 'L2', 'Q1', 'Q2', 'Q3', 'Q4')},
    'axilar': {'centralização': ('A1', 'A2', 'A3', 'G1', 'G2'), 'tuberosidade menor': ('M1', 'M2')},
}


def eh_dicom(caminho):
    nome = os.path.basename(caminho).lower()
    if nome.endswith('.dcm') or nome == 'dicomdir':
        return True
    try:
        with open(caminho, 'rb') as f:
            f.seek(128)
            return f.read(4) == b'DICM'
    except OSError:
        return False


def acha_incidencias(pasta):
    """Devolve {incidência: caminho}, a lista de arquivos repetidos e a de arquivos estranhos."""
    achadas, repetidas, estranhos = {}, [], []
    for nome in sorted(os.listdir(pasta)):
        caminho = os.path.join(pasta, nome)
        if os.path.isdir(caminho):
            continue
        base, ext = os.path.splitext(nome.lower())
        if nome.lower() in ('anotacao.json', 'leitura.md'):
            continue
        if ext in EXT and base in INCIDENCIAS:
            if base in achadas:
                repetidas.append(nome)
            else:
                achadas[base] = caminho
        else:
            estranhos.append(nome)
    return achadas, repetidas, estranhos


def dados_do_aparelho(img):
    """Lista o que a imagem carrega além dos pixels."""
    achou = []
    exif = img.getexif()
    if len(exif):
        achou.append('EXIF')
        try:
            if exif.get_ifd(0x8825):
                achou.append('local (GPS)')
        except Exception:
            pass
    for chave in ('comment', 'photoshop', 'xmp', 'XML:com.adobe.xmp'):
        if chave in img.info:
            achou.append(chave)
    return achou


def limpa_imagem(caminho):
    """Regrava só os pixels, já na orientação em que a foto aparece na tela."""
    with Image.open(caminho) as img:
        img.load()
        limpa = ImageOps.exif_transpose(img)
        if limpa.mode not in ('RGB', 'L'):
            limpa = limpa.convert('RGB')
        sem = Image.new(limpa.mode, limpa.size)
        sem.paste(limpa)
        tmp = caminho + '.tmp'
        if caminho.lower().endswith('.png'):
            sem.save(tmp, format='PNG')
        else:
            sem.save(tmp, format='JPEG', quality=95, subsampling=0)
    with Image.open(tmp) as confere:
        confere.load()
        if confere.size != sem.size or len(confere.getexif()):
            os.remove(tmp)
            raise RuntimeError('a cópia limpa não conferiu')
    os.replace(tmp, caminho)


def le_planilha(caminho):
    if not os.path.exists(caminho):
        return None, [], []
    with open(caminho, encoding='utf-8-sig', newline='') as f:
        leitor = csv.DictReader(f, delimiter=';')
        linhas = list(leitor)
        colunas = list(leitor.fieldnames or [])
    proibidas = [c for c in colunas if c and c.strip().lower() in COLUNAS_PROIBIDAS]
    return {(l.get('caso') or '').strip(): l for l in linhas if (l.get('caso') or '').strip()}, colunas, proibidas


def confere_anotacao(pasta, nome_caso, imagens):
    """Devolve (resumo, avisos) da anotação exportada pelo app."""
    caminho = os.path.join(pasta, 'anotacao.json')
    if not os.path.exists(caminho):
        return {'anotado': False}, []
    avisos = []
    try:
        with open(caminho, encoding='utf-8-sig') as f:
            a = json.load(f)
    except (ValueError, OSError) as e:
        return {'anotado': False}, ['anotacao.json ilegível: ' + str(e)[:60]]
    if a.get('app') != 'umero-proximal-rx':
        avisos.append('anotacao.json não veio do app')
    if a.get('exemplo'):
        avisos.append('anotação feita sobre o desenho de exemplo, não sobre a radiografia')
    if a.get('conferido') is not True:
        avisos.append('marcação ainda não conferida pelo médico: não usar em treino')
    if a.get('caso') and a['caso'] != nome_caso:
        avisos.append('anotação com o código ' + str(a['caso']) + ' dentro da pasta ' + nome_caso)
    pts = a.get('pontos') or {}
    info = a.get('imagens') or {}
    medidas = []
    for inc, grupos in MEDIDAS.items():
        dims = info.get(inc)
        if dims and inc in imagens:
            w, h = imagens[inc]
            # os pontos valem na imagem como o app a guardou (largura x altura); a foto original também serve, com o fator de redução
            la, aa = dims.get('largura'), dims.get('altura')
            lo, ao = dims.get('larguraOriginal'), dims.get('alturaOriginal')
            if la and aa and (la, aa) != (w, h) and (lo, ao) != (w, h):
                avisos.append('%s: anotação feita em imagem de %sx%s, arquivo tem %sx%s' % (inc, la, aa, w, h))
        if dims and inc not in imagens:
            avisos.append(inc + ': anotado no app, mas a imagem não está na pasta')
        for nome, ids in grupos.items():
            if all(i in pts for i in ids):
                medidas.append(nome)
    caixas = [r for r in (a.get('regioes') or []) if isinstance(r, dict)]
    for r in caixas:
        inc = r.get('incidencia')
        if inc in imagens and not (0 <= min(r.get('x1', -1), r.get('x2', -1)) and max(r.get('x1', 0), r.get('x2', 0)) <= imagens[inc][0] + 1
                                   and 0 <= min(r.get('y1', -1), r.get('y2', -1)) and max(r.get('y1', 0), r.get('y2', 0)) <= imagens[inc][1] + 1):
            avisos.append('%s: caixa de %s fora da imagem' % (inc, r.get('traco')))
        if inc not in imagens:
            avisos.append('caixa de %s em incidência sem imagem (%s)' % (r.get('traco'), inc))
    return {'anotado': True, 'conferido': a.get('conferido') is True, 'versao': a.get('versao'), 'pontos': len(pts), 'caixas': len(caixas), 'medidas': medidas,
            'partes': (a.get('achados') or {}).get('partes'), 'idade': (a.get('paciente') or {}).get('idade')}, avisos


def folhas(casos, saida, lado=300, colunas=6, linhas=4):
    """Miniaturas com o código do caso, para conferir se sobrou nome ou registro na imagem."""
    itens = [(nome, inc, cam) for nome, c in casos for inc, cam in sorted(c['arquivos'].items())]
    por_folha = colunas * linhas
    feitas = []
    for n in range(0, len(itens), por_folha):
        folha = Image.new('RGB', (colunas * lado, linhas * (lado + 22)), (16, 20, 24))
        d = ImageDraw.Draw(folha)
        for k, (nome, inc, cam) in enumerate(itens[n:n + por_folha]):
            x, y = (k % colunas) * lado, (k // colunas) * (lado + 22)
            try:
                with Image.open(cam) as img:
                    mini = ImageOps.exif_transpose(img).convert('RGB')
                    mini.thumbnail((lado - 6, lado - 6))
                    folha.paste(mini, (x + (lado - mini.width) // 2, y + 22 + (lado - mini.height) // 2))
            except Exception:
                d.text((x + 8, y + 40), 'não abriu', fill=(240, 120, 120))
            d.text((x + 6, y + 5), nome + '  ' + inc, fill=(230, 237, 243))
        destino = os.path.join(saida, 'folha_%02d.jpg' % (n // por_folha + 1))
        folha.save(destino, quality=88)
        feitas.append(destino)
    return feitas


def main():
    ap = argparse.ArgumentParser(description='Confere o banco de casos.')
    ap.add_argument('pasta')
    ap.add_argument('--limpa', action='store_true', help='regrava as imagens sem os dados do aparelho (EXIF)')
    ap.add_argument('--folhas', action='store_true', help='gera folhas de miniaturas para conferência visual')
    args = ap.parse_args()
    raiz = args.pasta
    if not os.path.isdir(raiz):
        sys.exit('pasta não encontrada: ' + raiz)

    planilha, colunas, proibidas = le_planilha(os.path.join(raiz, 'casos.csv'))
    casos, problemas, fora_do_padrao = [], 0, []
    for nome in sorted(os.listdir(raiz)):
        pasta = os.path.join(raiz, nome)
        if not os.path.isdir(pasta) or nome.startswith('_'):
            continue
        if not PADRAO_CASO.match(nome):
            fora_do_padrao.append(nome)
            continue
        arquivos, repetidas, estranhos = acha_incidencias(pasta)
        avisos, erros, dims = [], [], {}
        for e in estranhos:
            if eh_dicom(os.path.join(pasta, e)):
                erros.append('DICOM na pasta (%s): carrega dados do paciente, retire' % e)
            else:
                avisos.append('arquivo fora do padrão: ' + e)
        for r in repetidas:
            avisos.append('incidência repetida: ' + r)
        for inc, cam in list(arquivos.items()):
            if eh_dicom(cam):
                erros.append(inc + ': arquivo DICOM com extensão de imagem')
                continue
            try:
                with Image.open(cam) as img:
                    extra = dados_do_aparelho(img)
                    dims[inc] = ImageOps.exif_transpose(img).size
                if extra and args.limpa:
                    limpa_imagem(cam)
                    avisos.append(inc + ': dados do aparelho retirados')
                elif extra:
                    erros.append(inc + ': traz ' + ', '.join(extra) + ' (rode com --limpa)')
                if min(dims[inc]) < 900:
                    avisos.append('%s: imagem pequena (%sx%s)' % ((inc,) + dims[inc]))
            except Exception as e:
                erros.append(inc + ': não abre como imagem (' + str(e)[:50] + ')')
        for falta in ('ap', 'perfil'):
            if falta not in arquivos:
                erros.append('falta a incidência ' + falta)
        resumo, av = confere_anotacao(pasta, nome, dims)
        avisos += av
        if planilha is not None and nome not in planilha:
            avisos.append('sem linha na planilha casos.csv')
        problemas += len(erros)
        casos.append((nome, {'arquivos': arquivos, 'erros': erros, 'avisos': avisos, 'resumo': resumo}))

    saida = os.path.join(raiz, '_conferencia')
    os.makedirs(saida, exist_ok=True)
    with open(os.path.join(saida, 'relatorio.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(['caso', 'ap', 'perfil', 'axilar', 'completo', 'anotado', 'conferido', 'pontos', 'caixas', 'medidas', 'erros', 'avisos'])
        for nome, c in casos:
            a, r = c['arquivos'], c['resumo']
            w.writerow([nome] + ['sim' if i in a else 'nao' for i in INCIDENCIAS] +
                       ['sim' if 'ap' in a and 'perfil' in a and not c['erros'] else 'nao', 'sim' if r.get('anotado') else 'nao',
                        ('sim' if r.get('conferido') else 'nao') if r.get('anotado') else '', r.get('pontos', ''), r.get('caixas', ''), ', '.join(r.get('medidas', [])), ' | '.join(c['erros']), ' | '.join(c['avisos'])])

    n = len(casos)
    conta = {i: sum(1 for _, c in casos if i in c['arquivos']) for i in INCIDENCIAS}
    completos = sum(1 for _, c in casos if 'ap' in c['arquivos'] and 'perfil' in c['arquivos'] and not c['erros'])
    anotados = sum(1 for _, c in casos if c['resumo'].get('anotado'))
    conferidos = sum(1 for _, c in casos if c['resumo'].get('anotado') and c['resumo'].get('conferido'))
    print('casos: %d | AP %d | perfil %d | axilar %d | completos (AP e perfil, sem erro) %d | com as três incidências %d | anotados %d, dos quais conferidos pelo médico %d'
          % (n, conta['ap'], conta['perfil'], conta['axilar'], completos,
             sum(1 for _, c in casos if all(i in c['arquivos'] for i in INCIDENCIAS)), anotados, conferidos))
    print('com caixa da fratura: %d | conferidos e com caixa (servem para treinar a localização): %d'
          % (sum(1 for _, c in casos if c['resumo'].get('caixas')), sum(1 for _, c in casos if c['resumo'].get('caixas') and c['resumo'].get('conferido'))))
    print('meta do modelo de pontos: 150 a 250 casos anotados por incidência')
    for nome, c in casos:
        for e in c['erros']:
            print('ERRO  %s: %s' % (nome, e))
        for a in c['avisos']:
            print('aviso %s: %s' % (nome, a))
    for p in fora_do_padrao:
        print('aviso pasta fora do padrão FUP-0000, não conferida: ' + p)
    if proibidas:
        problemas += 1
        print('ERRO  planilha com coluna de identificação: ' + ', '.join(proibidas))
    if planilha:
        for cod in sorted(set(planilha) - {nome for nome, _ in casos}):
            print('aviso linha na planilha sem pasta: ' + cod)
    if args.folhas and casos:
        for f in folhas(casos, saida):
            print('folha para olhar: ' + f)
    print('relatório: ' + os.path.join(saida, 'relatorio.csv'))
    print('TUDO OK' if not problemas else '%d erro(s) a resolver' % problemas)
    sys.exit(1 if problemas else 0)


if __name__ == '__main__':
    main()
