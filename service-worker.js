// ================================================================
// SERVICE WORKER — ARVEXA School — ✅ v8.75 MODE RAPIDE (précachage)
// ─────────────────────────────────────────────────────────────────
// Demande du propriétaire (v8.75) : « au premier accès au site, tout
// doit être téléchargé en cache ; l'élève ne voit son espace que quand
// le téléchargement est fini ; ensuite la navigation entre les pages
// est instantanée. »
// ─────────────────────────────────────────────────────────────────
// COMPORTEMENT :
//   1. INSTALL  → précachage des fichiers ESSENTIELS (scripts/CSS) puis
//      skipWaiting (remplace proprement toute version précédente).
//   2. ACTIVATE → suppression des caches d'anciennes versions, claim(),
//      message SW_ACTIVATED (contrat conservé avec register-sw.js).
//   3. FETCH    →
//      · pages HTML du site : CACHE-D'ABORD + revalidation silencieuse
//        en arrière-plan (stale-while-revalidate) → navigation
//        INSTANTANÉE et contenu toujours rafraîchi pour la fois suivante ;
//      · fichiers statiques même origine (css/js/json/svg/woff2) :
//        idem cache-d'abord + revalidation ;
//      · JAMAIS intercepté : /api/** (paiements, IA, progression), les
//        PDF lourds (cours), tout domaine tiers (Firebase, gstatic,
//        cdnjs, Google Fonts — laissés au cache HTTP du navigateur).
// Fraîcheur : la revalidation en arrière-plan remplace le cache après
// chaque visite — l'élève voit vite ET toujours la dernière version.
// ================================================================

let SW_VERSION = 'arvexa-fast-v8.75';

const PRECACHE = 'arvexa-precache-v8.75';

/* Fichiers essentiels précachés à l'installation (rapide, sans HTML) */
const CORE_ASSETS = [
  'arvexa-ui.css',
  'perf.css',
  'arvexa-loader.js',
  'arvexa-modal.js',
  'arvexa-confirm.js',
  'arvexa-menu.js',
  'arvexa-sidebar.js',
  'arvexa-applock.js',
  'arvexa-loading-cap.js',
  'arvexa-i18n.js',
  'arvexa-soon.js',
  'arvexa-classes.js',
  'arvexa-contact.js',
  'arvexa-country.js',
  'arvexa-data.js',
  'arvexa-sync.js',
  'arvexa-streak.js',
  'arvexa-vivant.js',
  'arvexa-cache.js',
  'auth-guard.js',
  'register-sw.js',
  'arvexa-precache.js',
  'analytics.js',
  'theme.js',
  'wake-lock.js',
  'bac-date.js',
  'install-banner.js'
];

/* Pages HTML du site (précachées par arvexa-precache.js côté page,
   re-servies instantanément par le SW ; revalidées en arrière-plan) */
const PAGE_RE = /\.html?($|\?)/i;
const STATIC_RE = /\.(css|js|mjs|json|svg|png|jpg|jpeg|webp|woff2?|ttf)($|\?)/i;
const NEVER_RE = /\/api\//i;
const HEAVY_RE = /\.(pdf|mp4|mp3|wav|ogg|zip)($|\?)/i;
const MAX_CACHE_BYTES = 5 * 1024 * 1024; /* ne rien cacher de > 5 Mo */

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
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PRECACHE);
      /* individuel : un fichier manquant n'annule pas tout le précachage */
      await Promise.all(CORE_ASSETS.map(async (u) => {
        try { await cache.add(new Request(u, { cache: 'reload' })); } catch (e) {}
      }));
    } catch (e) {}
    self.skipWaiting();
  })());
});

/* ─── 2. ACTIVATE : purge des ANCIENNES caches + claim + précache ─── */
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
    /* ✅ v8.75-draft — première entrée (et chaque nouvelle version) :
       téléchargement de toutes les pages en arrière-plan. */
    try { precacheAll(); } catch (e) {}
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

/* Revalidation silencieuse : rafraîchit le cache en arrière-plan */
function revalidate(request) {
  const url = request.url;
  fetch(request).then((fresh) => {
    if (fresh && fresh.ok) {
      caches.open(PRECACHE).then((c) => c.put(request, fresh.clone())).catch(() => {});
    }
  }).catch(() => {});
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

  event.respondWith((async () => {
    let cached = null;
    try { cached = await caches.match(req, { ignoreSearch: isPage && url.search !== '' ? false : false }); } catch (e) {}
    if (!cached) {
      try { cached = await caches.match(url.href); } catch (e) {}
    }
    if (cached) {
      revalidate(req); /* à jour pour la prochaine fois */
      return cached;   /* ⚡ instantané */
    }
    /* pas en cache : réseau, puis mise en cache */
    try {
      const fresh = await fetch(req);
      if (fresh && (fresh.ok || fresh.type === 'opaqueredirect')) {
        return await cacheAndReport(req, fresh);
      }
      return fresh;
    } catch (e) {
      /* hors ligne et absent du cache : page d'accueil en dernier recours */
      if (isPage) {
        try {
          const home = await caches.match('index.html');
          if (home) return home;
        } catch (e2) {}
      }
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
