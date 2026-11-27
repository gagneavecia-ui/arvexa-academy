// ================================================================
// SERVICE WORKER — ARVEXA School
// ✅ v8.75-draft — MODE RAPIDE : précache des PAGES STATIQUES
// ─────────────────────────────────────────────────────────────────
// Demande du propriétaire : « dès que l'utilisateur rentre pour la
// première fois… il téléchargera toutes les pages pour apporter une
// rapidité, en les mettant en cache ; comme ça, peu importe la page
// où l'utilisateur veut rentrer, il aura une rapidité. »
// ─────────────────────────────────────────────────────────────────
// Succède au SW neutre v8.61a (« 100 % en ligne ») À LA MÊME URL :
// c'est lui qui évince proprement toute version précédente chez les
// appareils déjà installés. Les décisions v8.61a restent respectées :
//   • les DONNÉES restent 100 % en ligne — arvexa-cache.js lit toujours
//     Firestore côté serveur, et ce SW ne met JAMAIS en cache /api/*,
//     les requêtes authentifiées (Authorization), ni les réponses
//     Firestore/gstatic/SasPay (cross-origin non interceptées) ;
//   • chaque page servie du cache est un TEMPLATE vide de données :
//     aucun risque de mélange entre comptes (la cause historique du
//     passage en v8.61a est éliminée par construction).
// ─────────────────────────────────────────────────────────────────
// CONTRAT :
//   1. INSTALL  → skipWaiting immédiat (hérité de v8.61a).
//   2. ACTIVATE → purge des caches des ANCIENNES versions uniquement,
//      clients.claim(), annonce SW_ACTIVATED (contrat conservé), puis
//      PRÉCACHE EN ARRIÈRE-PLAN (3 téléchargements parallèles) des
//      pages + scripts + styles + icônes (~4 Mo). Idempotent.
//   3. FETCH    → pages & assets statiques en stale-while-revalidate :
//      réponse instantanée depuis le cache, version fraîche
//      re-téléchargée en tâche de fond si l'entrée a plus de 10 min.
//      Cache-miss → réseau (et mise en cache pour la prochaine fois).
//   4. MESSAGE  → SKIP_WAITING / GET_VERSION (contrat conservé) +
//      ARVEXA_PRECACHE (déclencheur supplémentaire, idempotent).
// Mise à jour du site : incrémenter SW_VERSION → l'ancienne cache est
// purgée et le précache repart sur le contenu frais.
// ═══════════════════════════════════════════════════════════════════

const SW_VERSION = 'arvexa-precache-v8.75-draft.2';
const CACHE_NAME = 'arvexa-pages-' + SW_VERSION;
const META_CACHE = 'arvexa-meta-' + SW_VERSION;
const REVALIDATE_MS = 10 * 60 * 1000; /* revalidation fond : 10 min */

/* ─── LISTE DE PRÉCACHE (pages HTML + assets statiques racine) ───
   Le worker PDF (1,1 Mo) n'est PAS préchargé : il sera mis en cache
   à la première utilisation (stale-while-revalidate). Les images
   lourdes (cours/, 245 Mo) ne sont pas préchargées : cache à l'usage. */
const PRECACHE_URLS = [
  /* Pages HTML (racine) */
  'index.html',
  'abonnement.html',
  'ambassadeur.html',
  'arv-progress.html',
  'arv.html',
  'arv-ia-demo.html',
  'auth-choice.html',
  'calculatrice.html',
  'chapitre.html',
  'conditions.html',
  'confidentialite.html',
  'demo.html',
  'diagnostic.html',
  'exam.html',
  'exam-history.html',
  'forgot-password.html',
  'formulaires.html',
  'lecture.html',
  'login.html',
  'marketplace.html',
  'mathmind.html',
  'matiere.html',
  'notifications.html',
  'onboarding.html',
  'outils.html',
  'planificateur.html',
  'probe-products.html',
  'profil.html',
  'progression.html',
  'quotidien.html',
  'register.html',
  'tableau-periodique.html',
  'whatsapp.html',
  '404.html',
  /* Scripts racine */
  'register-sw.js',
  'analytics.js',
  'install-banner.js',
  'katex-utils.js',
  'parcours.js',
  'theme.js',
  'wake-lock.js',
  'auth-guard.js',
  'register-fcm-sw.js',
  'arvexa-applock.js',
  'arvexa-cache.js',
  'arvexa-classes.js',
  'arvexa-confirm.js',
  'arvexa-contact.js',
  'arvexa-country.js',
  'arvexa-data.js',
  'arvexa-i18n.js',
  'arvexa-loading-cap.js',
  'arvexa-menu.js',
  'arvexa-modal.js',
  'arvexa-sidebar.js',
  'arvexa-soon.js',
  'arvexa-streak.js',
  'arvexa-sync.js',
  'arvexa-vivant.js',
  'arvx-ai.js',
  'bac-date.js',
  /* Styles racine */
  'arvexa-ui.css',
  'perf.css',
  /* Partagé */
  '_shared/arvx-ai-handler.js',
  /* PDF.js (léger) — le worker (1,1 Mo) se mettra en cache à l'usage */
  'assets/pdfjs/pdf.min.js',
  /* Icônes & QR (légers) */
  'icon.png',
  'notif-icon.png',
  'notif-logo.png',
  'amanata.png',
  'amanata_qr.png',
  'mynita.png',
  'mynita_qr.png',
  'wave.png',
  'wave_qr.png'
];

let precacheInFlight = false;

/* ─── Annonce aux clients ouverts ─── */
function broadcast(msg) {
  try {
    self.clients.matchAll({ includeUncontrolled: true }).then((all) => {
      all.forEach((c) => { try { c.postMessage(msg); } catch (e) {} });
    }).catch(() => {});
  } catch (e) {}
}

/* ─── PRÉCACHE ARRIÈRE-PLAN (idempotent, 3 téléchargements parallèles) ─── */
function precacheAll() {
  if (precacheInFlight) return Promise.resolve(0);
  precacheInFlight = true;
  return (async () => {
    let done = 0, fail = 0, idx = 0;
    let cache = null, meta = null;
    try { cache = await caches.open(CACHE_NAME); } catch (e) {}
    try { meta = await caches.open(META_CACHE); } catch (e) {}
    const CONCURRENCY = 3;
    const stamp = JSON.stringify({ ts: Date.now() });
    const worker = async () => {
      while (idx < PRECACHE_URLS.length) {
        const url = PRECACHE_URLS[idx++];
        try {
          const res = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
          if (res && res.ok) {
            const putReq = new Request(url, { method: 'GET' });
            if (cache) { try { await cache.put(putReq, res.clone()); } catch (e) {} }
            if (meta) { try { await meta.put(putReq, new Response(stamp)); } catch (e) {} }
          } else {
            fail++;
          }
        } catch (e) {
          fail++;
        }
        done++;
        if (done % 5 === 0) broadcast({ type: 'ARVEXA_PRECACHE_PROGRESS', done, total: PRECACHE_URLS.length });
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    precacheInFlight = false;
    broadcast({
      type: 'ARVEXA_PRECACHE_DONE',
      ok: done - fail,
      fail: fail,
      total: PRECACHE_URLS.length,
      version: SW_VERSION
    });
    return done;
  })();
}

/* ─── 1. INSTALL ─── */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

/* ─── 2. ACTIVATE : purge des ANCIENNES caches + claim + précache ─── */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names
        .filter((n) => n !== CACHE_NAME && n !== META_CACHE)
        .map((n) => caches.delete(n)));
    } catch (e) { /* purge best-effort */ }
    try { await self.clients.claim(); } catch (e) {}
    try {
      const all = await self.clients.matchAll({ includeUncontrolled: true });
      all.forEach((c) => c.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION }));
    } catch (e) {}
    /* ✅ v8.75-draft — première entrée (et chaque nouvelle version) :
       téléchargement de toutes les pages en arrière-plan. */
    try { precacheAll(); } catch (e) {}
  })());
});

/* ─── 3. FETCH : SWR statique — API et données JAMAIS interceptées ─── */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;           /* Firestore, gstatic, SasPay… → réseau */
  const p = url.pathname;
  if (p.startsWith('/api/')) return;                          /* API paiements/serveur → réseau */
  if (p === '/service-worker.js' || p === '/firebase-messaging-sw.js') return;
  if (p.startsWith('/firebase')) return;
  if (req.headers.has('authorization')) return;               /* requêtes authentifiées → réseau */
  if (!/^(https?:)?\/\//.test(url.href)) return;
  event.respondWith(handleGet(event, url));
});

async function handleGet(event, url) {
  let cache = null, meta = null;
  try { cache = await caches.open(CACHE_NAME); } catch (e) {}
  try { meta = await caches.open(META_CACHE); } catch (e) {}
  const req = event.request;
  const isNav = (req.mode === 'navigate');
  /* ✅ v8.75-draft.2 — la racine « / » (et /index.html) est servie depuis
     l'entrée « index.html » du cache : hors ligne, la racine affiche
     l'ACCUEIL au lieu du message de secours. */
  const HOME_HREF = new URL('index.html', url.origin).href;
  const keyHref = (isNav && (url.pathname === '/' || url.pathname === '/index.html'))
    ? HOME_HREF : url.href;
  const putReq = new Request(keyHref, { method: 'GET' });
  let cached = null;
  try { cached = cache ? await cache.match(putReq) : null; } catch (e) { cached = null; }

  if (cached) {
    /* ✅ Rapide d'abord : réponse du cache, puis revalidation en fond. */
    event.waitUntil((async () => {
      try {
        let ts = 0;
        if (meta) {
          const m = await meta.match(putReq);
          if (m) { const j = await m.json().catch(() => null); ts = (j && j.ts) || 0; }
        }
        if (Date.now() - ts > REVALIDATE_MS) {
          const fresh = await fetch(keyHref, { credentials: 'same-origin' }).catch(() => null);
          if (fresh && fresh.ok) {
            if (cache) { try { await cache.put(putReq, fresh.clone()); } catch (e) {} }
            if (meta) { try { await meta.put(putReq, new Response(JSON.stringify({ ts: Date.now() }))); } catch (e) {} }
          }
        }
      } catch (e) {}
    })());
    return cached;
  }

  /* Cache-miss → réseau (et mise en cache pour la prochaine fois). */
  try {
    const res = await fetch(req, { credentials: 'same-origin' });
    if (res && res.ok) {
      try {
        if (cache) await cache.put(putReq, res.clone());
        if (meta) await meta.put(putReq, new Response(JSON.stringify({ ts: Date.now() })));
      } catch (e) {}
    }
    return res;
  } catch (e) {
    /* ✅ v8.75-draft.2 — navigation impossible (hors ligne) : filet de
       sécurité — retombe sur l'ACCUEIL en cache plutôt qu'un message
       brut, pour que l'élève ne reste jamais bloqué. */
    if (isNav && cache) {
      try {
        const home = await cache.match(new Request(HOME_HREF, { method: 'GET' }));
        if (home) return home;
      } catch (e2) {}
    }
    return new Response(
      'ARVEXA School — page non encore téléchargée sur cet appareil. Reconnecte-toi à Internet puis réessaie.',
      { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
    );
  }
}

/* ─── 4. MESSAGE : contrat v8.61a conservé + déclencheur précache ─── */
self.addEventListener('message', (event) => {
  try {
    const data = event.data || {};
    if (data.type === 'SKIP_WAITING') self.skipWaiting();
    if (data.type === 'GET_VERSION') {
      if (event.source && event.source.postMessage) {
        event.source.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION });
      }
    }
    if (data.type === 'ARVEXA_PRECACHE') precacheAll();
  } catch (e) {}
});
