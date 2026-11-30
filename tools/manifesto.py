"""Monta a lista de imagens de ombro e úmero com rótulo de fratura, a partir dos .zip baixados (sem extrair).
Uso: py -3.10 -I manifesto.py <pasta_datasets> <saida.csv>
"""
import collections, csv, io, os, re, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
rows = []
def add(base, arquivo, membro, regiao, fratura, obs=''):
    rows.append({'base': base, 'arquivo_zip': arquivo, 'membro': membro, 'regiao': regiao, 'fratura': fratura, 'obs': obs})

# FracAtlas: tabela com região e fratura
zp = 'figshare_fracatlas/FracAtlas.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
names = {i.filename.split('/')[-1]: i.filename for i in z.infolist() if i.filename.lower().endswith('.jpg')}
for r in csv.DictReader(io.TextIOWrapper(z.open('FracAtlas/dataset.csv'), encoding='utf-8')):
    if r['shoulder'] == '1' and r['image_id'] in names:
        add('FracAtlas', zp, names[r['image_id']], 'ombro', r['fractured'], 'frontal' if r['frontal'] == '1' else ('lateral' if r['lateral'] == '1' else 'obliqua'))

# OrthoFrac-XR: metadados clínicos
zp = 'figshare_orthofrac_xr/OrthoFrac-XR.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
names = {i.filename.split('/')[-1].rsplit('.', 1)[0]: i.filename for i in z.infolist() if i.filename.lower().endswith(('.jpg', '.jpeg'))}
m = [i.filename for i in z.infolist() if i.filename.lower().endswith('.csv')][0]
for r in csv.DictReader(io.TextIOWrapper(z.open(m), encoding='utf-8-sig', errors='replace')):
    bt = r['bone_type'].strip().lower(); cid = r['id'].strip()
    if bt in ('humerus', 'shoulder') and cid in names:
        ft = r['fracture_type'].strip().lower()
        add('OrthoFrac-XR', zp, names[cid], 'umero' if bt == 'humerus' else 'ombro', '0' if ft == 'non_fracture' else '1', ft + '; idade ' + r['age'].strip())

# Yachay: úmero fraturado ou não (só os originais, sem aumento artificial)
zp = 'mendeley_umero_equador/original_data.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
for i in z.infolist():
    if not i.is_dir() and i.filename.lower().endswith(('.png', '.jpg')):
        add('Yachay', zp, i.filename, 'umero', '0' if 'no fracturados' in i.filename.lower() else '1', 'aparência de MURA; "fraturado" inclui material de síntese')

# Bone Frac (Zenodo): classes por arquivo de rótulo YOLO.
# Todas as classes desta base são de fratura: os polígonos contornam o foco da fratura. A classe 4, "humerus",
# marca fraturas do úmero (não úmeros normais), e não há imagens sem marcação. Ou seja, a base só tem positivos.
zp = 'zenodo_bone_frac/xray_frac_dateset.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
cls = {2: ('ombro', '1'), 4: ('umero', '1'), 6: ('umero', '1')}
imgs = {i.filename.split('/')[-1].rsplit('.', 1)[0]: i.filename for i in z.infolist() if i.filename.startswith('images/') and i.filename.lower().endswith('.jpg')}
for i in z.infolist():
    if i.filename.startswith('labels/') and i.filename.endswith('.txt'):
        ids = {int(l.split()[0]) for l in z.read(i).decode('utf-8', 'replace').splitlines() if l.strip() and l.split()[0].isdigit()}
        hit = [cls[c] for c in ids if c in cls]
        stem = i.filename.split('/')[-1][:-4]
        if hit and stem in imgs:
            add('BoneFrac-Zenodo', zp, imgs[stem], hit[0][0], '1', 'só fraturas; imagens com aparência de MURA')

# BoneFract: região "Arm", positivo ou negativo por paciente
zp = 'mendeley_bonefract/BoneFract.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
for i in z.infolist():
    p = i.filename.split('/')
    if len(p) >= 6 and p[2] == 'Arm' and i.filename.lower().endswith('.png'):
        add('BoneFract', zp, i.filename, 'braco', '1' if p[4].lower() == 'positive' else '0', p[1] + '; ' + p[3])

# Multiclasse (Mendeley): só os originais com ombro ou úmero no nome
zp = 'mendeley_multiclasse_fratura/Bone_Fracture_Dataset.zip'; z = zipfile.ZipFile(os.path.join(root, zp))
pat = re.compile(r'shoulder|humer', re.I)
for i in z.infolist():
    if '/original/' in i.filename and pat.search(i.filename.split('/')[-1]):
        add('Multiclasse-Mendeley', zp, i.filename, 'ombro ou umero', '0' if '/normal/' in i.filename else '1', 'simples' if 'simple' in i.filename else ('grave' if 'major' in i.filename else ''))

with open(out, 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
c = collections.Counter((r['base'], r['regiao'], r['fratura']) for r in rows)
print('total de imagens:', len(rows))
for b in sorted({r['base'] for r in rows}):
    print('  %-22s' % b, ' | '.join('%s %s: %d' % (reg, 'com fratura' if fx == '1' else 'sem fratura', n) for (bb, reg, fx), n in sorted(c.items()) if bb == b))
print('sem contar o BoneFract (braço inteiro):', sum(1 for r in rows if r['base'] != 'BoneFract'), '| com fratura:', sum(1 for r in rows if r['base'] != 'BoneFract' and r['fratura'] == '1'))
