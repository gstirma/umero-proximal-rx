"""Envia ao servidor (Cloudflare KV) um modelo que roda no aparelho, em partes de até 20 MB.

Serve ao app separado "Tem fratura?", que tem a própria cópia deste programa no repositório dele. O servidor do
Úmero Proximal RX (pasta servidor/ deste repositório) não entrega mais modelo: as rotas /api/modelo/* foram
removidas e respondem 404. Rodado daqui, este programa grava no KV deste servidor, onde o modelo não serve a nada:
use a cópia do app separado.

Lê <pasta>/info.json e o arquivo que ele aponta (gerados por ml/exporta_tem_fratura.py), divide o arquivo e grava:
  modelo/<nome>/parte1, parte2...   (binário)
  modelo/<nome>/info                (JSON, com "partes" acrescentado)
O app baixa as partes uma vez (só com código de acesso), confere o SHA-256 e guarda no aparelho.

Uso:
  python tools/envia_modelo.py <execucoes>/tem_fratura_v2/onnx            (servidor publicado)
  python tools/envia_modelo.py <pasta> --local --persist-to <pasta do simulador>
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile

SERVIDOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'servidor')
PARTE = 20 * 1000 * 1000


def wrangler(args, local, persist):
    npx = shutil.which('npx.cmd') or shutil.which('npx')
    cmd = [npx, 'wrangler'] + args + (['--local'] + (['--persist-to', persist] if persist else []) if local else ['--remote'])
    r = subprocess.run(cmd, cwd=os.path.abspath(SERVIDOR), capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        sys.exit('O wrangler não conseguiu: %s' % (r.stderr.strip()[-600:] or r.stdout.strip()[-600:]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pasta')
    ap.add_argument('--local', action='store_true')
    ap.add_argument('--persist-to')
    a = ap.parse_args()
    info = json.load(open(os.path.join(a.pasta, 'info.json'), encoding='utf-8'))
    dados = open(os.path.join(a.pasta, info['arquivo']), 'rb').read()
    if hashlib.sha256(dados).hexdigest() != info['sha256'] or len(dados) != info['bytes']:
        sys.exit('O arquivo do modelo não confere com o info.json.')
    partes = [dados[i:i + PARTE] for i in range(0, len(dados), PARTE)]
    info_app = {k: v for k, v in info.items() if k != 'resultados'}
    info_app['partes'] = len(partes)
    nome = info['nome']
    with tempfile.TemporaryDirectory() as tmp:
        for k, p in enumerate(partes, 1):
            arq = os.path.join(tmp, 'parte%d' % k)
            open(arq, 'wb').write(p)
            wrangler(['kv', 'key', 'put', 'modelo/%s/parte%d' % (nome, k), '--path', arq, '--binding', 'FOTOS'], a.local, a.persist_to)
            print('parte %d de %d enviada (%.1f MB)' % (k, len(partes), len(p) / 1e6), flush=True)
        arq = os.path.join(tmp, 'info.json')
        json.dump(info_app, open(arq, 'w', encoding='utf-8'), ensure_ascii=False)
        wrangler(['kv', 'key', 'put', 'modelo/%s/info' % nome, '--path', arq, '--binding', 'FOTOS'], a.local, a.persist_to)
    print('modelo %s: %d partes, %.1f MB, corte de triagem %.4f, sha256 %s...' % (nome, len(partes), len(dados) / 1e6, info['corte_triagem'], info['sha256'][:12]))


if __name__ == '__main__':
    main()
