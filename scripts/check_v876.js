// scripts/check_v876.js — audit statique v8.76
// Consigne du propriétaire : « le chargement d'une page ne disparaît que
// lorsque les données s'affichent ; si les données ne se présentent pas,
// le chargement ne disparaît pas » + boot sans nom de site (accueil intact).
const fs = require('fs');
const { execSync } = require('child_process');
let ok = 0, ko = 0;
const T = (cond, label) => { if (cond) { ok++; } else { ko++; console.log('  ❌ ' + label); } };
const R = (f) => fs.readFileSync(f, 'utf8');
/* Scanner à états : retire VRAIMENT les commentaires (// et \/\* \*\/) en
   respectant les chaînes '...', "..." et `...` — un motif comme 'x/*.json'
   dans une chaîne ne doit pas être pris pour un commentaire. La phrase
   d'exemple du boilerplate v8.70a (gate('packs') en commentaire) est
   neutralisée au préalable pour ne pas polluer la détection des portes. */
function codeOnly(src) {
  src = src.split("La page déclare ses sections (ARVSkel.gate('packs'))").join('La page déclare ses sections');
  let out = '';
  let i = 0;
  const n = src.length;
  let st = 0; /* 0 code · 1 ligne · 2 bloc · 3 '...' · 4 "..." · 5 `...` */
  while (i < n) {
    const c = src[i];
    const c2 = src.substr(i, 2);
    if (st === 0) {
      if (c2 === '//') { st = 1; i += 2; out += ' '; continue; }
      if (c2 === '/*') { st = 2; i += 2; out += ' '; continue; }
      if (c === '\'') { st = 3; out += c; i++; continue; }
      if (c === '"') { st = 4; out += c; i++; continue; }
      if (c === '`') { st = 5; out += c; i++; continue; }
      out += c; i++; continue;
    }
    if (st === 1) { if (c === '\n') { st = 0; out += c; } i++; continue; }
    if (st === 2) { if (c2 === '*/') { st = 0; i += 2; out += ' '; } else i++; continue; }
    if (st === 3 || st === 4 || st === 5) {
      const close = st === 3 ? '\'' : st === 4 ? '"' : '`';
      if (c === '\\') { i += 2; out += ' '; continue; }
      if (c === close) st = 0;
      out += c; i++; continue;
    }
  }
  return out;
}

const pages = fs.readdirSync('.').filter(f => f.endsWith('.html') && f !== 'index.html');
const bootPages = pages.filter(f => R(f).includes('id="bootLoader"'));

console.log('— 1. Écran de démarrage : cercle + « Chargement… », sans nom de site (' + bootPages.length + ' pages) —');
for (const f of bootPages) {
  const s = R(f);
  T(!s.includes('arvx-boot-word'), f + ' : plus de nom de site dans le boot');
  T(s.includes('.arv-boot{align-items:center;justify-content:center}'), f + ' : cercle + label centrés');
  T(s.includes('<div class="arvx-ring"></div>') && s.includes('<div class="arvx-label">Chargement…</div>'),
    f + ' : motif cercle + « Chargement… » (comme le chargement de matière)');
}

console.log('— 2. Plus aucune levée à time fixe —');
let bootBlocks = 0;
for (const f of pages) {
  const s = R(f);
  if (!s.includes('function looksDone')) continue; /* pas de bloc boot sur cette page */
  bootBlocks++;
  T(!s.includes('tries >= 36'), f + ' : levée 9 s retirée');
  T(!s.includes('setTimeout(hideBoot, 10000)'), f + ' : filet 10 s retiré');
  T(s.includes('window.__arvexaBootHide = verifiedHide'), f + ' : sortie vérifiée par les données conservée');
}
console.log('  (' + bootBlocks + ' blocs de boot vérifiés)');

console.log('— 3. Portes de données : chaque porte déclarée est réglée après peinture —');
for (const f of bootPages) {
  const code = codeOnly(R(f));
  const gates = [...code.matchAll(/ARVSkel\.gate\('([^']+)'\)/g)].map(m => m[1]);
  const settled = [...code.matchAll(/ARVSkel\.settled\('([^']+)'\)/g)].map(m => m[1]);
  const missing = gates.filter(g => !settled.includes(g));
  T(gates.length > 0 && missing.length === 0,
    f + ' : porte(s) ' + gates.join(', ') + (missing.length ? ' — MANQUANTE(S) : ' + missing.join(', ') : ' → réglée(s)'));
}

console.log('— 4. Fichiers partagés —');
const cap = R('arvexa-loading-cap.js');
T(!cap.includes('CAP_MS') && !cap.includes('__arvexaBootHide()') && !cap.includes('ARVSkel._g'),
  'arvexa-loading-cap.js : plus aucune levée forcée ni réglage forcé des portes');
T(cap.includes('arvx-hint') && cap.includes('18000'),
  'arvexa-loading-cap.js : note douce après 18 s — le chargement RESTE tant que les données ne s\'affichent pas');
const css = R('arvexa-ui.css');
T(!css.includes('arv-cap-done'), 'arvexa-ui.css : règles de masquage à time fixe retirées');
const ld = R('arvexa-loader.js');
T(!ld.includes('arvx-boot-word') && !ld.includes('ARVEX<span>'), 'arvexa-loader.js : bootHTML sans nom de site');
const idx = R('index.html');
T(idx.includes('id="appSplash"'), 'index.html : accueil chaleureux conservé (splash intact)');

console.log('— 5. Syntaxe —');
let synKo = 0, synN = 0;
for (const f of pages) {
  const s = R(f);
  const i = s.indexOf('window.__arvexaBootHide = verifiedHide');
  if (i === -1) continue;
  const a = s.lastIndexOf('<script>', i); const b = s.indexOf('</script>', i);
  const tmp = `/tmp/v876_${f.replace(/[^\w]/g, '_')}.js`;
  fs.writeFileSync(tmp, s.slice(a + 8, b), 'utf8');
  synN++;
  try { execSync(`node --check ${tmp}`, { stdio: 'pipe' }); }
  catch (e) { synKo++; console.log('  ❌ ' + f + ' : syntaxe invalide dans le bloc boot'); }
}
T(synKo === 0, 'blocs boot inline : ' + synN + '/' + synN + ' syntaxe valide');
try { execSync('node --check arvexa-loading-cap.js && node --check arvexa-loader.js', { stdio: 'pipe' }); T(true, 'arvexa-loading-cap.js + arvexa-loader.js : syntaxe valide'); }
catch (e) { T(false, 'syntaxe JS partagée'); }

console.log(`\n═══ AUDIT v8.76 : ${ok} PASS / ${ko} FAIL ═══`);
process.exit(ko ? 1 : 0);
