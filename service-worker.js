// ================================================================
// SERVICE WORKER — ARVEXA School — ✅ v9.8 RAPIDE ET TOUJOURS FRAIS
// ─────────────────────────────────────────────────────────────────
// v9.8 : montée de version (requêtes séparées par outil + examen unique + étapes de correction —
// demande du propriétaire). La stratégie décrite ci-dessous est inchangée.
// Demande du propriétaire (v9.6) : « on va ajouter le SW parce que les
// pages étaient plus rapides, mais dès qu'il y a une mise à jour elle
// s'adapte directement sans que l'utilisateur ne le sache — il y a une
// actualisation en arrière-plan, et on ne tombe jamais sur des erreurs
// de répétitions / données en retard. »
// ─────────────────────────────────────────────────────────────────
// STRATÉGIE (le meilleur des deux mondes — vitesse ET fraîcheur) :
//   1. INSTALL  → précachage des ESSENTIELS (CSS/JS du site) puis
//      skipWaiting immédiat (la nouvelle version prend le contrôle tout
//      de suite, sans attendre que l'élève ferme ses onglets).
//   2. ACTIVATE → purge des caches d'anciennes versions + claim() +
//      message SW_ACTIVATED (la page se recharge silencieusement
//      si nécessaire — géré par register-sw.js).
//   3. FETCH   →
//      · PAGES HTML  : RÉSEAU D'ABORD (avec repli cache hors ligne) —
//        l'élève reçoit TOUJOURS la dernière version de la page : fini
//        les compteurs figés / données en retard, la cause historique
//        du retrait du SW en v8.91 ;
//      · FICHIERS STATIQUES même origine (css/js/json/svg/png/woff2) :
//        CACHE D'ABORD + revalidation silencieuse (stale-while-revalidate)
//        → navigation INSTANTANÉE, cache remplacé en arrière-plan à
//        chaque visite ;
//      · JAMAIS intercepté : /api/** (paiements, IA, progression),
//        PDF lourds (cours), tout domaine tiers (Firebase, gstatic,
//        cdnjs, Google Fonts — laissés au cache HTTP du navigateur).
// Fraîcheur garantie : les pages sont toujours servies du réseau quand
// le site est joignable — le cache ne sert qu'au hors ligne et aux
// fichiers statiques. Une erreur de réseau n'invente jamais des données.
// ================================================================

let SW_VERSION = 'arvexa-fast-v9.9';

const PRECACHE = 'arvexa-precache-v9.9';

/* Fichiers essentiels précachés à l'installation (petits, rapides) */
const CORE_ASSETS = [
  'arvexa-ui.css',
  'perf.css',
  'theme.js',
  'arvexa-modal.js',
  'arvexa-confirm.js',
  'arvexa-menu.js',
  'arvexa-sidebar.js',
  'arvexa-applock.js',
  'arvexa-loading-cap.js',
  'arvexa-soon.js',
  'arvexa-classes.js',
  'arvexa-contact.js',
  'arvexa-data.js',
  'arvexa-sync.js',
  'arvexa-credits.js',
  'arvexa-streak.js',
  'arvexa-vivant.js',
  'arvexa-cache.js',
  'auth-guard.js',
  'register-sw.js',
  'analytics.js',
  'wake-lock.js',
  'exam-date.js',
  'install-banner.js',
  'arvexa-refresh.js',
  'arvexa-extract-tracker.js',
  'arvexa-paywall.js'
];

const PAGE_RE = /\.html?($|\?)/i;
const STATIC_RE = /\.(css|js|mjs|json|svg|png|jpg|jpeg|webp|woff2?|ttf)($|\?)/i;
const NEVER_RE = /\/api\//i;
const HEAVY_RE = /\.(pdf|mp4|mp3|wav|ogg|zip)($|\?)/i;
const MAX_CACHE_BYTES = 5 * 1024 * 1024; /* ne rien cacher de > 5 Mo */

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PRECACHE);
      /* individuel : un fichier manquant n'annule pas tout le précachage */
      await Promise.all(CORE_ASSETS.map(async (u) => {
        try { await cache.add(new Request(u, { cache: 'reload' })); } catch (e) {}
      }));
    } catch (e) {}
    /* ✅ la nouvelle version s'applique IMMÉDIATEMENT (mise à jour
       transparente — l'élève ne fait rien) */
    try { await self.skipWaiting(); } catch (e) {}
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== PRECACHE).map((n) => caches.delete(n)));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    try {
      const all = await self.clients.matchAll({ includeUncontrolled: true });
      all.forEach((c) => c.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION }));
    } catch (e) {}
  })());
});

/* ── helpers ── */
async function cacheAndReport(request, response) {
  try {
    const len = Number(response.headers.get('content-length') || 0);
    if (len > MAX_CACHE_BYTES) return response;
    const cache = await caches.open(PRECACHE);
    await cache.put(request, response.clone());
  } catch (e) {}
  return response;
}

/* Revalidation silencieuse : rafraîchit le cache en arrière-plan (SWR) */
function revalidate(request) {
  const url = request.url;
  fetch(request).then((fresh) => {
    if (fresh && fresh.ok) {
      caches.open(PRECACHE).then((c) => c.put(request, fresh.clone())).catch(() => {});
    }
  }).catch(() => {});
}

/* ✅ RÉSEAU D'ABORD avec délai de garde : les pages HTML sont TOUJOURS
   récentes quand le réseau répond ; le cache ne dépanne qu'hors ligne.
   timeoutMs : au-delà, on retombe sur le cache (réseau très lent). */
async function networkFirst(request, timeoutMs) {
  let cacheMatched = null;
  try { cacheMatched = await caches.match(request); } catch (e) {}
  const network = fetch(request).then(async (fresh) => {
    if (fresh && (fresh.ok || fresh.type === 'opaqueredirect')) {
      await cacheAndReport(request, fresh);
    }
    return fresh;
  });
  /* ✅ si le cache répond avant le réseau (garde 3,5 s), la course réseau
     continue en arrière-plan pour rafraîchir le cache — ses erreurs sont
     absorbées (jamais de « unhandled rejection ») */
  network.catch(() => {});
  try {
    const winner = await Promise.race([
      network,
      new Promise((resolve) => setTimeout(() => resolve(cacheMatched), timeoutMs))
    ]);
    if (winner) return winner;
    /* réseau plus lent que la garde ET aucun cache → on attend le réseau */
    return await network;
  } catch (e) {
    if (cacheMatched) return cacheMatched;
    /* hors ligne et jamais visité : retombe sur l'ACCUEIL en cache —
       jamais de message brut bloquant */
    try {
      const home = await caches.match('index.html') || await caches.match(new URL('index.html', request.url).href);
      if (home && request.mode === 'navigate') return home;
    } catch (e2) {}
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* tiers (Firebase, gstatic, cdnjs, fonts…) → jamais intercepté */
  if (url.origin !== self.location.origin) return;
  /* API du site (paiements, IA, progression, analytics) → jamais caché */
  if (NEVER_RE.test(url.pathname)) return;
  /* PDF / vidéos / audio lourds → réseau direct */
  if (HEAVY_RE.test(url.pathname)) return;

  const isPage = req.mode === 'navigate' || PAGE_RE.test(url.pathname);
  const isStatic = !isPage && STATIC_RE.test(url.pathname);
  if (!isPage && !isStatic) return;

  if (isPage) {
    /* ✅ PAGES : réseau d'abord (garde 3,5 s) → toujours fraîches */
    event.respondWith((async () => {
      const key = (url.pathname === '/' || url.pathname === '/index.html')
        ? new URL('index.html', url.origin).href
        : req;
      return networkFirst(key, 3500);
    })());
    return;
  }

  /* ✅ STATIQUES : cache d'abord + revalidation en arrière-plan → ⚡ */
  event.respondWith((async () => {
    let cached = null;
    try { cached = await caches.match(req); } catch (e) {}
    revalidate(req);
    if (cached) return cached;
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) return await cacheAndReport(req, fresh);
      return fresh;
    } catch (e) {
      throw e;
    }
  })());
});

self.addEventListener('message', (event) => {
  try {
    const data = event.data || {};
    if (data.type === 'SKIP_WAITING') self.skipWaiting();
    if (data.type === 'GET_VERSION') {
      if (event.source && event.source.postMessage) {
        event.source.postMessage({ type: 'SW_ACTIVATED', version: SW_VERSION });
      }
    }
    if (data.type === 'PRECACHE_PAGES' && Array.isArray(data.urls)) {
      /* précachage piloté par la page (progression réelle côté page) */
      event.waitUntil((async () => {
        const cache = await caches.open(PRECACHE);
        for (const u of data.urls) {
          try {
            const fresh = await fetch(new Request(u, { cache: 'reload' }));
            if (fresh && fresh.ok) await cache.put(new Request(u), fresh.clone());
          } catch (e) {}
        }
      })());
    }
  } catch (e) {}
});
