/* ================================================================
   ARVEXA SHELL — moteur de navigation instantanée (draft v10.1)
   ================================================================
   Principe (le même que les vraies applications type AXIA, amélioré) :
   - Le document racine n'est JAMAIS rechargé. Chaque page ARVEXA vit
     dans un iframe same-origin réel et complet : elle boote UNE fois,
     dans son propre document, avec ses propres écouteurs — rien n'est
     ré-exécuté, rien ne fuit (les maladies du moteur v1.x disparaissent
     par construction).
   - Pool LRU : les dernières pages visitées restent vivantes en
     mémoire → retour instantané, position de défilement conservée,
     formulaires et états intacts.
   - Préchargement au survol / à l'appui (mobile) : la page cible est
     déjà en train de booter AVANT le clic.
   - Routeur : URLs réelles via history.pushState (pas de hash) — les
     4 pages qui utilisent location.hash pour leur état interne ne
     sont jamais perturbées ; un rechargement dur d'une URL poussée
     sert la vraie page (repli MPA naturel).
   - Identité : la vue active est suivie par son id d'iframe, jamais
     par son URL — les redirections internes (auth) qui font muter les
     clés ne peuvent pas désynchroniser l'état.
   - Collisions : si deux vues converge vers la même clé, la vue
     VISIBLE (celle de l'utilisateur) gagne ; sinon la vue établie
     gagne et la nouvelle est détruite proprement.
   - Visibilité synchrone : après chaque montrer(), exactement UNE vue
     est visible — l'animation n'est que décorative.
   - Garde anti-nid : si la coquille se retrouve chargée dans un
     iframe (redirection vers index.html après login), elle se remplace
     immédiatement par accueil.html dans ce cadre.
   - Repli total : le moindre problème → navigation classique réelle,
     l'application continue de fonctionner exactement comme avant.
   ================================================================ */
(function () {
  'use strict';

  /* ── Garde anti-nid : jamais de coquille dans la coquille ── */
  if (window.self !== window.top) {
    try {
      var uTop = new URL(location.href);
      uTop.pathname = uTop.pathname.replace(/\/(index\.html)?(\?|$)/, '/accueil.html$2');
      if (uTop.href !== location.href) { location.replace(uTop.href); return; }
    } catch (e) { /* repli : page affichée telle quelle */ }
    return;
  }

  if (window.__ARVEXA_SHELL__) return;
  window.__ARVEXA_SHELL__ = true;

  /* ── Configuration ── */
  var MAX_VUES = 5;                 // vues vivantes dans le pool (active comprise)
  var TRANSITION_MS = 160;
  var PREFETCH_TEMPS_LIBRE = ['profil.html', 'notifications.html'];
  var PREFETCH_APRES_MS = 15000;
  var EXT_HORS_NAV_RE = /\.(pdf|png|jpe?g|gif|svg|webp|ico|css|js|json|zip|mp3|mp4|woff2?)(\?|$)/i;
  var REDUCED_MOTION = false;
  try { REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ── État ── */
  var vues = new Map();      // clé -> vue { id, url, iframe, prete, derniereUtilisation }
  var creation = new Map();  // clé -> Promise<vue> en cours
  var idActive = null;       // identité (iframe.id) de la vue visible — jamais une URL
  var compteurVues = 0;      // identifiants uniques (arv-vue-N)

  /* ── Aides URL ── */
  function normKey(url) { return String(url || '').split('#')[0]; }
  // index.html EST la coquille : les vues pointent toujours accueil.html
  // (la racine « / » sert aussi l'accueil)
  function mapIndex(path) {
    return String(path).replace(/\/(index\.html)?(\?|$)/, '/accueil.html$2');
  }
  function isSameOriginHtml(u) {
    if (u.origin !== location.origin) return false;
    var p = u.pathname;
    if (EXT_HORS_NAV_RE.test(p)) return false;
    return p === '/' || /\.html$/.test(p);
  }
  function connLente() {
    try {
      var c = navigator.connection || {};
      return !!c.saveData || /^(slow-)?2g$/.test(c.effectiveType || '');
    } catch (e) { return false; }
  }
  function vueVisible() {
    var trouvee = null;
    vues.forEach(function (v) { if (v.id === idActive) trouvee = v; });
    return trouvee;
  }

  /* ── Barre de progression (héritée du moteur v1.x) ── */
  var barre = null, barreTimer = null;
  function barreStart() {
    if (barre) return;
    barre = document.createElement('div');
    barre.id = 'arv-shell-bar';
    barre.setAttribute('style',
      'position:fixed;top:0;left:0;height:3px;width:0;z-index:2147483000;' +
      'background:linear-gradient(90deg,#B8860B,#E0B84A);' +
      'transition:width .25s ease;border-radius:0 2px 2px 0;pointer-events:none;');
    document.documentElement.appendChild(barre);
    requestAnimationFrame(function () { if (barre) barre.style.width = '70%'; });
    barreTimer = setTimeout(barreDone, 6000); // sécurité : la barre se retire seule
  }
  function barreDone() {
    clearTimeout(barreTimer);
    if (!barre) return;
    var b = barre; barre = null;
    b.style.width = '100%';
    setTimeout(function () { b.remove(); }, 260);
  }

  /* ── Cadrage : les vues sont superposées en plein écran ── */
  function ensureCadre() {
    var c = document.getElementById('arv-shell-cadre');
    if (c) return c;
    c = document.createElement('div');
    c.id = 'arv-shell-cadre';
    c.setAttribute('style', 'position:fixed;inset:0;overflow:hidden;background:transparent;');
    document.body.appendChild(c);
    return c;
  }

  /* ── Destruction propre d'une vue ── */
  function detruireVue(vue) {
    if (!vue) return;
    vues.forEach(function (v, k) { if (v === vue) vues.delete(k); });
    try { vue.iframe.src = 'about:blank'; } catch (e) {}
    try { vue.iframe.remove(); } catch (e) {}
  }

  /* ── Création d'une vue réelle (page complète dans un iframe) ── */
  function creerVue(cle) {
    if (vues.has(cle)) return Promise.resolve(vues.get(cle));
    if (creation.has(cle)) return creation.get(cle);

    var p = new Promise(function (resoudre) {
      var cadre = ensureCadre();
      var iframe = document.createElement('iframe');
      iframe.id = 'arv-vue-' + (++compteurVues);
      iframe.setAttribute('style',
        'position:absolute;inset:0;width:100%;height:100%;border:0;' +
        'background:#0A0A0A;visibility:hidden;');
      iframe.setAttribute('title', 'ARVEXA');
      iframe.setAttribute('loading', 'eager');
      iframe.setAttribute('allow',
        'camera; microphone; geolocation; clipboard-read; clipboard-write; fullscreen; autoplay');
      cadre.appendChild(iframe);

      var vue = { id: iframe.id, url: cle, iframe: iframe, prete: false, derniereUtilisation: Date.now() };
      vues.set(cle, vue);

      iframe.addEventListener('load', function () {
        // 1) La page a pu se rediriger elle-même (auth) : suivre la clé réelle.
        try {
          var reel = normKey(iframe.contentWindow.location.pathname +
                             iframe.contentWindow.location.search);
          reel = mapIndex(reel);
          if (reel !== vue.url) {
            var etaitActive = (vue.id === idActive);
            var etablie = vues.get(reel);
            if (etablie && etablie !== vue && etablie.prete && !etaitActive) {
              // Collision sans l'utilisateur derrière : la vue établie gagne,
              // la nôtre est retirée du pool sans douleur.
              detruireVue(vue);
              return;
            }
            if (etablie && etablie !== vue) detruireVue(etablie); // la visible gagne
            vues.delete(vue.url);
            vues.set(reel, vue);
            vue.url = reel;
            if (etaitActive) remplacerHistorique(reel);
          }
        } catch (e) { /* cross-origin improbable : garder la clé */ }

        // 2) Intercepter les clics / appuis du document fraîchement chargé.
        try { intercepterDocument(iframe); } catch (e) {}

        // 3) Déclarer la vue prête (premier chargement seulement).
        if (!vue.prete) { vue.prete = true; resoudre(vue); }

        // 4) Les préchargements accumulés ne doivent pas gonfler le pool :
        //    chaque chargement est l'occasion de tailler.
        evincer();
      });

      iframe.addEventListener('error', function () {
        // Repli total : navigation classique réelle.
        try { window.location.assign(vue.url); } catch (e) {}
      });

      iframe.src = cle;
    });
    creation.set(cle, p);
    p.then(function () { creation.delete(cle); });
    return p;
  }

  /* ── Interception des clics / appuis DANS chaque vue ── */
  function intercepterDocument(iframe) {
    var doc = iframe.contentDocument;
    if (!doc) return;

    function cibleDepuis(a) {
      var href = a.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#') return null;           // ancre interne
      if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(href)) return null;
      if (a.hasAttribute('download')) return null;
      if (a.target && a.target !== '_self') return null;          // _blank etc. : laisser faire
      var u;
      try { u = new URL(href, iframe.contentWindow.location.href); } catch (e) { return null; }
      if (!isSameOriginHtml(u)) return null;                      // externe : laisser faire
      return normKey(mapIndex(u.pathname)) + (u.search || '');
    }

    // Préchargement à l'appui / au survol : la page boote AVANT le clic.
    function rechauffer(e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var cle = cibleDepuis(a);
      if (!cle || (vueVisible() && cle === vueVisible().url)) return;
      creerVue(cle).catch(function () {});
    }
    doc.addEventListener('pointerdown', rechauffer, { capture: true, passive: true });
    doc.addEventListener('mouseover', rechauffer, { capture: true, passive: true });

    doc.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // ouvrir dans un onglet
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var cle = cibleDepuis(a);
      if (!cle) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      router(cle, { pousser: true });
    }, { capture: true });
  }

  /* ── Éviction LRU : on garde les MAX_VUES plus récentes, active incluse ── */
  function evincer() {
    if (vues.size <= MAX_VUES) return;
    var candidates = Array.from(vues.values())
      .filter(function (v) { return v.id !== idActive; })
      .sort(function (a, b) { return a.derniereUtilisation - b.derniereUtilisation; });
    while (candidates.length && vues.size > MAX_VUES) {
      detruireVue(candidates.shift());
    }
  }

  /* ── Changement de vue visible ── */
  function montrer(vue) {
    // Vue retirée entre-temps (collision perdue) : re-router vers sa clé.
    if (!vue.iframe.isConnected) { router(vue.url, { pousser: false }); return; }

    var idAncienne = idActive;
    idActive = vue.id;
    vue.derniereUtilisation = Date.now();

    // Balayage synchrone : exactement UNE vue visible, quoiqu'il arrive.
    vues.forEach(function (v) {
      v.iframe.style.visibility = (v === vue) ? 'visible' : 'hidden';
    });
    try { if (vue.iframe.contentWindow) vue.iframe.contentWindow.focus(); } catch (e) {}

    // Transition décorative (l'ancienne vue, identifiée avant le balayage).
    if (idAncienne && idAncienne !== vue.id && !REDUCED_MOTION) {
      var ancienne = null;
      vues.forEach(function (v) { if (v.id === idAncienne) ancienne = v; });
      if (ancienne) {
        vue.iframe.style.zIndex = '2';
        try {
          vue.iframe.animate(
            [{ opacity: 0, transform: 'translateY(8px)' },
             { opacity: 1, transform: 'translateY(0)' }],
            { duration: TRANSITION_MS, easing: 'ease-out' }
          ).onfinish = function () { vue.iframe.style.zIndex = ''; };
        } catch (e) { /* sans animation : le balayage suffit */ }
      }
    }

    // Titre de l'onglet = titre de la page visible.
    try { document.title = vue.iframe.contentDocument.title || 'ARVEXA School'; } catch (e) {}

    // Synchronisation douce de l'URL réelle affichée (suivi des
    // redirections internes type auth). Dans le cas popstate, l'URL
    // correspond déjà : aucun remplacement n'a lieu.
    var urlTop = normKey(location.pathname + location.search);
    if (urlTop !== vue.url) remplacerHistorique(vue.url);

    evincer();
  }

  /* ── Synchronisation de l'URL racine (URLs réelles, pas de hash) ── */
  function pousserHistorique(cle) {
    try { history.pushState({ arv: cle }, '', cle); } catch (e) {}
  }
  function remplacerHistorique(cle) {
    try { history.replaceState({ arv: cle }, '', cle); } catch (e) {}
  }

  /* ── Routeur central ── */
  function router(cle, opts) {
    opts = opts || {};
    cle = normKey(mapIndex(cle));
    var chemin = cle.split('?')[0];
    if (chemin !== '/' && !/\.html$/.test(chemin)) {
      // Ce n'est pas une page connue : repli navigation classique.
      try { window.location.assign(cle); return; } catch (e) {}
    }
    var active = vueVisible();
    if (active && active.url === cle) { montrer(active); return; }

    barreStart();
    creerVue(cle).then(function (vue) {
      if (opts.pousser) pousserHistorique(vue.url); // clé FINALE après redirections éventuelles
      montrer(vue);
      barreDone();
      planifierPrefetchTempsLibre();
    }).catch(function () {
      barreDone();
      try { window.location.assign(cle); } catch (e) {} // repli total
    });
  }

  /* ── Retour / avant du navigateur ── */
  window.addEventListener('popstate', function (e) {
    var cle = (e.state && e.state.arv) ? normKey(e.state.arv) : '/accueil.html';
    router(cle, { pousser: false });
  });

  /* ── Préchargement au temps libre (connexions respectueuses) ── */
  var prefetchFait = false, dernierT = Date.now();
  function planifierPrefetchTempsLibre() {
    dernierT = Date.now();
    if (prefetchFait || connLente()) return;
    setTimeout(function () {
      if (Date.now() - dernierT < PREFETCH_APRES_MS - 500 || prefetchFait) return;
      prefetchFait = true;
      PREFETCH_TEMPS_LIBRE.forEach(function (p) {
        var cle = '/' + p;
        if (!vues.has(cle)) creerVue(cle).catch(function () {});
      });
    }, PREFETCH_APRES_MS);
  }

  /* ── Diagnostic (console : window.__ARV_SHELL_DEBUG__()) ── */
  window.__ARV_SHELL_DEBUG__ = function () {
    var liste = [], visibles = [];
    vues.forEach(function (v, cle) {
      liste.push({ cle: cle, id: v.id, visible: v.iframe.style.visibility === 'visible',
                   prete: v.prete, urlReelle: (function () {
                     try { return v.iframe.contentWindow.location.pathname +
                                 v.iframe.contentWindow.location.search;
                     } catch (e) { return '(inaccessible)'; } })() });
      if (v.iframe.style.visibility === 'visible') visibles.push(v.id);
    });
    return { active: idActive, urlTop: location.pathname + location.search,
             vues: liste, visible: visibles };
  };

  /* ── Démarrage : URL poussée en deep-link ou accueil ── */
  function demarrer() {
    ensureCadre();
    var initiale = normKey(mapIndex(location.pathname + location.search));
    // L'URL affichée reste celle demandée (« / »), l'état interne vise la vraie page.
    try { history.replaceState({ arv: initiale }, '', location.pathname + location.search); } catch (e) {}
    router(initiale || '/accueil.html', { pousser: false });

    // Service worker neutre (comme les pages) : l'enregistrement est idempotent.
    try { navigator.serviceWorker.register('service-worker.js').catch(function () {}); } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrer);
  } else {
    demarrer();
  }
})();
