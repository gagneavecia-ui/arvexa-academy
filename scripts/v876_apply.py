#!/usr/bin/env python3
# v876_apply.py — consigne v8.76 du propriétaire :
# « le chargement d'une page ne disparaît que lorsque les données s'affichent ;
#   si les données ne se présentent pas, le chargement ne disparaît pas »
#   + plus de nom de site dans l'écran de démarrage (sauf l'accueil, intact),
#   + même motif que le chargement de données (cercle + « Chargement… »).
#
# Supprime les 3 levées prématurées :
#   R1 wordmark « ARVEXA School » (13 pages à bootLoader)
#   R2 position du boot : flex-start → center (cluster centré, équilibré)
#   R3 levée forcée à 9 s (tries >= 36) dans verifiedHide()
#   R4 filet à 10 s (setTimeout(hideBoot, 10000)) même sans données
import re, glob, os

os.chdir('/home/z/my-project/arvexa-work/draft')

SKIP = {'index.html'}  # l'accueil garde son accueil chaleureux — JAMAIS touché

R1 = re.compile(r'\n[ \t]*<div class="arvx-boot-word">[^<]*<span>A</span> School</div>')
R2 = '.arv-boot{align-items:flex-start;justify-content:center}'
R2_NEW = '.arv-boot{align-items:center;justify-content:center}'
R3 = 'looksDone() || tries >= 36'
R3_NEW = 'looksDone()'
R4 = re.compile(r'\n[ \t]*/\* Filet[^\n]*\*/\n[ \t]*setTimeout\(hideBoot, 10000\);')

matrix = []
for f in sorted(glob.glob('*.html')):
    if f in SKIP:
        matrix.append((f, 'SAUTÉ (accueil intact)'))
        continue
    s0 = open(f, encoding='utf-8').read()
    s = s0
    acts = []
    n1 = len(R1.findall(s))
    if n1:
        s = R1.sub('', s)
        acts.append('wordmark retiré')
    if R2 in s:
        s = s.replace(R2, R2_NEW)
        acts.append('boot centré')
    n3 = s.count(R3)
    if n3:
        s = s.replace(R3, R3_NEW)
        acts.append('levée 9s retirée')
    n4 = len(R4.findall(s))
    if n4:
        s = R4.sub('', s)
        acts.append('filet 10s retiré')
    if s != s0:
        open(f, 'w', encoding='utf-8').write(s)
        matrix.append((f, ' + '.join(acts)))
    else:
        matrix.append((f, '— (rien à modifier)'))

print('Fichier'.ljust(26), 'Modifications v8.76')
print('-' * 78)
for f, a in matrix:
    print(f.ljust(26), a)

# ── Assertions de conformité ──────────────────────────────────────────────
errors = []
boot_pages = []
for f in sorted(glob.glob('*.html')):
    if f in SKIP:
        continue
    s = open(f, encoding='utf-8').read()
    has_boot = 'id="bootLoader"' in s
    if has_boot:
        boot_pages.append(f)
    if 'arvx-boot-word' in s:
        errors.append(f + ' : wordmark restant')
    if has_boot and 'align-items:flex-start;justify-content:center' in s:
        errors.append(f + ' : boot non centré')
    if 'tries >= 36' in s:
        errors.append(f + ' : levée 9 s restante')
    if 'setTimeout(hideBoot, 10000)' in s:
        errors.append(f + ' : filet 10 s restant')

print('-' * 78)
print('Pages avec écran de démarrage (' + str(len(boot_pages)) + ') :', ', '.join(boot_pages))
print('-' * 78)
if errors:
    print('❌ ERREURS :')
    for e in errors:
        print('  ' + e)
    raise SystemExit(1)
print('✅ Toutes les pages sont conformes à la v8.76.')
