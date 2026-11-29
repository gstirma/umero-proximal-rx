"""Extrai só as radiografias de ombro do FracAtlas (e suas anotações), gravando com o nome base de cada arquivo.
Uso: py -3.10 -I extrai_fracatlas_ombro.py <FracAtlas.zip> <pasta_destino>
"""
import csv, io, os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(src)
rows = [r for r in csv.DictReader(io.TextIOWrapper(z.open('FracAtlas/dataset.csv'), encoding='utf-8')) if r['shoulder'] == '1']
ids = {r['image_id'] for r in rows}
stems = {os.path.splitext(i)[0] for i in ids}
os.makedirs(os.path.join(dst, 'imagens'), exist_ok=True)
os.makedirs(os.path.join(dst, 'anotacoes'), exist_ok=True)
n_img = n_ann = 0
for info in z.infolist():
    if info.is_dir():
        continue
    base = os.path.basename(info.filename)
    stem, ext = os.path.splitext(base)
    if stem not in stems or not base or base.startswith('.'):
        continue
    if ext.lower() in ('.jpg', '.jpeg', '.png'):
        out = os.path.join(dst, 'imagens', base); n_img += 1
    elif ext.lower() in ('.txt', '.xml', '.json'):
        sub = info.filename.split('/')[-2].replace(' ', '_')[:20]
        out = os.path.join(dst, 'anotacoes', sub + '__' + base); n_ann += 1
    else:
        continue
    with open(out, 'wb') as f:
        f.write(z.read(info))
with open(os.path.join(dst, 'ombro.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
fx = [r for r in rows if r['fractured'] == '1']
print('imagens de ombro:', n_img, '| anotações:', n_ann, '| com fratura:', len(fx))
print('incidências entre as fraturadas: frontal', sum(r['frontal'] == '1' for r in fx), '| lateral', sum(r['lateral'] == '1' for r in fx), '| oblíqua', sum(r['oblique'] == '1' for r in fx), '| com material de síntese', sum(r['hardware'] == '1' for r in fx))
print('exemplos com fratura, frontal, sem material:', [r['image_id'] for r in fx if r['frontal'] == '1' and r['hardware'] == '0'][:12])
