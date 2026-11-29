/* ═══════════════════════════════════════════════════════════════════
   ARVEXA-PRECACHE.JS — ✅ v8.75 — TÉLÉCHARGEMENT COMPLET À LA 1ʳE VISITE
   ─────────────────────────────────────────────────────────────────
   Demande du propriétaire : « lorsque l'utilisateur rentre pour la
   première fois, tout doit être téléchargé ; si le téléchargement
   complet des pages n'est pas terminé, l'utilisateur ne voit pas son
   espace ; une fois le téléchargement totalement fini, on lui présente
   son bureau. »

   FONCTIONNEMENT (chargé par index.html uniquement — la porte d'entrée) :
   1. PREMIÈRE VISITE (jamais téléchargé sur cet appareil) :
      · le splash d'accueil reste affiché et devient une VRAIE barre de
        progression « Préparation de ton espace… » ;
      · TOUTES les pages du site + leurs styles/scripts essentiels sont
        téléchargés en arrière-plan (via le service worker → cache) ;
      · à la FIN COMPLÈTE seulement, la porte 'precache' du splash est
        ouverte → le bureau apparaît (animé) + toast « Site prêt en
        mode rapide ».
   2. VISITES SUIVANTES : rien à attendre — navigation instantanée depuis
      le cache ; chaque page visitée se revalide silencieusement
      (contenu toujours à jour, vitesse conservée).
   3. FILETS : réseau indisponible ou trop lent → jamais enfermé
      (porte ouverte au bout de 25 s max ; le téléchargement continue
      en tâche de fond et se terminera à la prochaine visite).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__ARVEXA_PRECACHE_INIT__) return;
  window.__ARVEXA_PRECACHE_INIT__ = true;

  var FLAG = 'arvexa_precache_done';
  var FORCE_MS = 25000;      /* filet : jamais enfermé plus de 25 s */
  var BATCH = 4;             /* pages téléchargées en parallèle */
  var FETCH_TIMEOUT_MS = 12000; /* chaque page : 12 s max, puis reprise */
  var PASSES = 3;            /* jusqu'à 3 passages pour tout télécharger */

  /* Toutes les pages HTML du site (mêmes fichiers que le SW sert ensuite) */
  var PAGES = [
    'index.html', 'arv-progress.html', 'arv.html', 'exam.html',
    'quotidien.html', 'matiere.html', 'chapitre.html', 'lecture.html',
    'progression.html', 'profil.html', 'abonnement.html',
    'notifications.html', 'marketplace.html', 'flashcards.html', 'flashcards-deck.html', 'exam-history.html',
    'planificateur.html', 'calculatrice.html', 'formulaires.html',
    'tableau-periodique.html', 'mathmind.html', 'ambassadeur.html',
    'onboarding.html', 'outils.html', 'whatsapp.html',
    'auth-choice.html', 'login.html', 'register.html',
    'forgot-password.html', 'essai-gratuit.html', 'conditions.html', 'confidentialite.html',
    '404.html'
  ];

  var done = false;
  try { done = localStorage.getItem(FLAG) === '1'; } catch (e) {}

  /* ── Ouvre la porte du splash d'accueil (index.html) ── */
  function settle() {
    try { if (window.__arvexaReady) window.__arvexaReady('precache'); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('arvexa:precache-done')); } catch (e) {}
  }

  function markDone() {
    try { localStorage.setItem(FLAG, '1'); } catch (e) {}
    settle();
  }

  /* ── Progression visuelle dans le splash (1ʳᵉ visite uniquement) ── */
  var labelEl = null, fillEl = null;
  function initProgressUi() {
    if (done) return;
    try {
      var sp = document.getElementById('appSplash');
      if (!sp) return;
      labelEl = sp.querySelector('.splash-label');
      if (labelEl) labelEl.textContent = 'Préparation de ton espace… 0 %';
      var inner = sp.querySelector('.splash-inner');
      if (inner && !sp.querySelector('.splash-progress')) {
        var wrap = document.createElement('div');
        wrap.className = 'splash-progress';
        wrap.style.cssText = 'width:min(200px,64vw);height:4px;border-radius:99px;background:rgba(224,184,74,.16);overflow:hidden;margin-top:14px;';
        var fill = document.createElement('div');
        fill.className = 'splash-progress-fill';
        fill.style.cssText = 'width:0%;height:100%;border-radius:99px;background:linear-gradient(90deg,#B8860B,#E0B84A);transition:width .3s ease;';
        wrap.appendChild(fill);
        inner.appendChild(wrap);
        fillEl = fill;
      }
    } catch (e) {}
  }
  function setProgress(cur, total) {
    try {
      var pct = total ? Math.round((cur / total) * 100) : 0;
      if (labelEl) labelEl.textContent = 'Préparation de ton espace… ' + pct + ' %';
      if (fillEl) fillEl.style.width = pct + '%';
    } catch (e) {}
  }

  /* ── Toast « mode rapide » montré APRÈS la révélation du bureau ── */
  function showToastFast() {
    try {
      var t = document.createElement('div');
      t.setAttribute('role', 'status');
      t.textContent = '⚡ Site prêt en mode rapide — navigation instantanée';
      t.style.cssText = [
        'position:fixed', 'left:50%', 'transform:translateX(-50%) translateY(10px)',
        'bottom:calc(22px + env(safe-area-inset-bottom, 0px))',
        'z-index:99999', 'background:#141412', 'color:#E0B84A',
        'border:1px solid rgba(224,184,74,.45)', 'border-radius:999px',
        'padding:10px 18px', 'font:600 12.5px/1.25 Inter,system-ui,sans-serif',
        'box-shadow:0 6px 24px rgba(0,0,0,.5)', 'max-width:calc(100vw - 32px)',
        'text-align:center', 'opacity:0', 'transition:opacity .3s ease, transform .3s ease'
      ].join(';');
      document.body.appendChild(t);
      requestAnimationFrame(function () {
        t.style.opacity = '1';
        t.style.transform = 'translateX(-50%) translateY(0)';
      });
      setTimeout(function () {
        t.style.opacity = '0';
        t.style.transform = 'translateX(-50%) translateY(10px)';
        setTimeout(function () { try { t.remove(); } catch (e) {} }, 400);
      }, 3600);
    } catch (e) {}
  }

  /* ── Téléchargement complet des pages (via le SW → cache) ──
     ✅ v8.75-draft.5 — robuste : timeout par page + reprises. Le flag
     n'est posé QUE quand TOUTES les pages sont réellement en cache. */
  async function fetchOne(u) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS);
      try {
        const r = await fetch(u, { cache: 'reload', credentials: 'same-origin', signal: ctrl.signal });
        clearTimeout(timer);
        if (r.ok) return true;
      } catch (e) { /* timeout ou réseau : on retente */ }
      clearTimeout(timer);
      await new Promise(function (res) { setTimeout(res, 400 * (attempt + 1)); });
    }
    return false;
  }

  async function precacheAll() {
    var total = PAGES.length;
    var pending = PAGES.slice();
    var doneCount = 0, failed = [];
    for (var pass = 1; pass <= PASSES && pending.length; pass++) {
      var i = 0;
      async function worker() {
        while (i < pending.length) {
          var u = pending[i++];
          var ok = await fetchOne(u);
          if (ok) doneCount++; else failed.push(u);
          setProgress(doneCount, total);
        }
      }
      var ws = [];
      for (var k = 0; k < BATCH; k++) ws.push(worker());
      await Promise.all(ws);
      /* les pages non passées sont retentées au passage suivant */
      pending = failed.slice();
      failed = [];
      if (pending.length && pass < PASSES) {
        await new Promise(function (res) { setTimeout(res, 600); });
      }
    }
    /* succès si TOUT est passé ; sinon on retentera à la prochaine visite */
    if (pending.length === 0) markDone();
    else settle();
    /* toast montré APRÈS la révélation du bureau (splash dissipé) */
    setTimeout(showToastFast, 1700);
  }

  /* ── Lancement ── */
  function start() {
    initProgressUi();
    if (done) { settle(); return; }
    /* filet absolu : porte ouverte au bout de FORCE_MS quoi qu'il arrive ;
       le téléchargement, lui, continue jusqu'au bout en arrière-plan. */
    setTimeout(function () {
      if (!done) settle();
    }, FORCE_MS);
    (async () => {
      try {
        if ('serviceWorker' in navigator) {
          /* attendre le contrôle du SW (sans dépasser 4 s) : les
             téléchargements passent par lui et remplissent son cache */
          await Promise.race([
            (async () => {
              const reg = await navigator.serviceWorker.ready;
              if (!navigator.serviceWorker.controller) {
                await new Promise((res) => {
                  const h = () => res();
                  navigator.serviceWorker.addEventListener('controllerchange', h, { once: true });
                  setTimeout(res, 3000);
                });
              }
            })(),
            new Promise((r) => setTimeout(r, 4000))
          ]);
        }
      } catch (e) {}
      try { await precacheAll(); } catch (e) { settle(); setTimeout(showToastFast, 1700); }
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
