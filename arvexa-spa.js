/* ═══════════════════════════════════════════════════════════════════
   ARVEXA — ARVEXA-SPA.JS (✅ v8.82 — transitions fluides + garde-fou)
   NAVIGATION SANS CHARGEMENT — coquille SPA sur pages réelles same-origin
   ═══════════════════════════════════════════════════════════════════
   Demande du propriétaire : « ajoute SPA pour garantir plus la rapidité
   entre les pages pour avoir un sans chargement ».

   PRINCIPE (Turbo-like, sans framework) :
     · Les liens internes (*.html même origine) sont interceptés.
     · La page cible est récupérée (SW précache v8.75 → quasi instantané),
       analysée, puis SON CONTENU RÉEL remplace celui de la page courante :
       head (styles de page, méta) + body (avec ré-exécution des scripts).
     · pushState → l'URL est la vraie URL ; retour/avant (popstate) rejoue
       l'échange avec restauration du scroll.
     · L'écran de chargement de la page cible est retiré avant insertion :
       AUCUN écran « Chargement… » entre deux pages — la coquille se peint
       à l'instant, les données Firebase arrivent ensuite par-dessus
       (snapshots ARVData restaurés à l'adoption du body).

   FIABILITÉ (leçons de la coquille v10 retirée) :
     · Scripts partagés ré-exécutés APRÈS adoption du body (thème, menu,
       i18n, contact, streak, parcours…) → jamais d'éléments orphelins.
     · Script UNIQUEMENT-UNE-FOIS (SW, précache, analytics, bannières) :
       jamais ré-exécutés — registre SKIP.
     · Timers : setInterval d'une page sont balayés quand on la quitte ;
       les services partagés se recrée à chaque échange (ils ré-exécutent).
     · Modules ES (Firebase, confirm) : le navigateur les évalue UNE fois
       par document — réinsertion sans effet, zéro double boot.
     · FIRET TOTAL : la moindre erreur → navigation classique native
       (location.assign) — l'élève n'est JAMAIS coincé.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__ARV_SPA__) return; /* déjà installé (idempotent) */

  /* ── 0. Balayage des timers par génération ────────────────────────
     Chaque échange ouvre une génération ; les setInterval de la
     génération précédente sont tués (les setTimeout se résolvent seuls
     et ne fuient pas). Les services partagés ré-exécutés après l'échange
     recréent les leurs dans la NOUVELLE génération. */
  var _si = window.setInterval;
  var _ci = window.clearInterval;
  var __gen = 0;
  var __genIntervals = {};
  __genIntervals[0] = [];
  window.setInterval = function () {
    var id = _si.apply(window, arguments);
    try {
      if (!__genIntervals[__gen]) __genIntervals[__gen] = [];
      __genIntervals[__gen].push(id);
    } catch (e) {}
    return id;
  };
  function sweepGen(prev) {
    var list = __genIntervals[prev];
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      try { _ci.call(window, list[i]); } catch (e) {}
    }
    delete __genIntervals[prev];
  }

  /* ── 1. Pages HORS SPA (navigation native conservée) ──────────────
     Auth, administration, pages de démonstration : redirects, sessions
     et états fragiles → jamais échangées. */
  var EXCLUDED = {
    'login.html': 1, 'register.html': 1, 'forgot-password.html': 1,
    'auth-choice.html': 1, 'onboarding.html': 1, '404.html': 1,
    'formulaires.html': 1
    /* ✅ v8.91 — entrées retirées : probe-products.html (fichier supprimé),
       essai-gratuit.html / arv-ia-demo.html / demo.html / diagnostic.html
       (pages de démonstration orphelines en cours de retrait du dépôt). */
  };

  /* Scripts qui ne doivent JAMAIS être ré-exécutés (orchestrateurs
     une-fois-par-session : SW, précachage, statistiques, bannières,
     écrans de démarrage pilotés par la page native uniquement). */
  var SKIP_SRC = {
    'register-sw.js': 1, 'register-fcm-sw.js': 1, 'install-banner.js': 1,
    'analytics.js': 1, 'arvexa-precache.js': 1, 'arvexa-loading-cap.js': 1,
    'arvexa-loader.js': 1, 'firebase-messaging-sw.js': 1,
    /* ✅ v8.82 — traqueur d'extraction/analyse : une seule instance par
       session (son UI, détruite par l'échange de body, est recréée par sa
       boucle interne) — jamais de pop-up en double. */
    'arvexa-extract-tracker.js': 1
  };

  function fileName(u) {
    try {
      var p = String(u).split('?')[0].split('#')[0];
      var i = p.lastIndexOf('/');
      return i >= 0 ? p.slice(i + 1) : p;
    } catch (e) { return String(u); }
  }

  function isExcluded(u) {
    var f = fileName(u).toLowerCase();
    if (!f || f === 'index.html' || f === '/') return false;
    return !!EXCLUDED[f];
  }

  function internalHref(a) {
    if (!a || a.dataset.arvSpaSkip === '1') return null;
    if (a.target && a.target !== '_self') return null;
    if (a.hasAttribute('download')) return null;
    var rel = a.getAttribute('rel') || '';
    if (/\bexternal\b/i.test(rel)) return null;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:|whatsapp:|sms:|data:)/i.test(href)) return null;
    var url;
    try { url = new URL(href, location.href); } catch (e) { return null; }
    if (url.origin !== location.origin) return null;
    var file = fileName(url.pathname).toLowerCase();
    var isPage = file === '' || file === '/' || /\.html?$/i.test(file);
    if (!isPage) return null;
    if (isExcluded(url.pathname)) return null;
    return url;
  }

  /* ── 2. Barre de progression (2 px dorée — jamais d'écran plein) ── */
  var barEl = null, barTimer = null, barRAF = null;
  function barStart() {
    if (barEl) return;
    barEl = document.createElement('div');
    barEl.id = 'arvSpaBar';
    barEl.setAttribute('aria-hidden', 'true');
    barEl.style.cssText = 'position:fixed;top:0;left:0;height:2.5px;width:0;z-index:2147483000;' +
      'background:linear-gradient(90deg,#B8860B,#E0B84A);box-shadow:0 0 8px rgba(224,184,74,.5);' +
      'transition:width .25s ease,opacity .3s ease;border-radius:0 3px 3px 0;pointer-events:none;';
    document.documentElement.appendChild(barEl);
    barRAF = requestAnimationFrame(function () { if (barEl) barEl.style.width = '62%'; });
    barTimer = setTimeout(function () { if (barEl) barEl.style.width = '86%'; }, 900);
  }
  function barDone() {
    if (barTimer) { clearTimeout(barTimer); barTimer = null; }
    if (barRAF) { cancelAnimationFrame(barRAF); barRAF = null; }
    if (barEl) {
      var el = barEl; barEl = null;
      el.style.width = '100%';
      el.style.opacity = '0';
      setTimeout(function () { try { if (el.parentNode) el.parentNode.removeChild(el); } catch (e) {} }, 350);
    }
  }

  /* ── 3. Préchargage léger (survol / appui / temps libre) ────────── */
  var prefetchCache = new Map(); /* url absolue → texte HTML */
  var PREFETCH_MAX = 8;
  var prefetchHoverTimer = null, prefetchHoverUrl = null;

  function cachePut(url, text) {
    if (prefetchCache.has(url)) prefetchCache.delete(url);
    prefetchCache.set(url, text);
    while (prefetchCache.size > PREFETCH_MAX) {
      var oldest = prefetchCache.keys().next().value;
      prefetchCache.delete(oldest);
    }
  }

  function prefetch(url) {
    if (prefetchCache.has(url)) return;
    try {
      fetch(url, { credentials: 'same-origin', priority: 'low' })
        .then(function (r) {
          if (!r.ok || r.redirected) return null;
          var ct = r.headers.get('content-type') || '';
          if (ct.indexOf('text/html') < 0) return null;
          return r.text();
        })
        .then(function (t) { if (t) cachePut(url, t); })
        .catch(function () {});
    } catch (e) {}
  }

  document.addEventListener('pointerenter', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || e.target !== a) return;
    var url = internalHref(a);
    if (!url) return;
    prefetchHoverUrl = url.href;
    if (prefetchHoverTimer) clearTimeout(prefetchHoverTimer);
    prefetchHoverTimer = setTimeout(function () {
      if (prefetchHoverUrl) prefetch(prefetchHoverUrl);
    }, 90);
  }, true);
  document.addEventListener('pointerleave', function (e) {
    if (prefetchHoverTimer) { clearTimeout(prefetchHoverTimer); prefetchHoverTimer = null; }
    prefetchHoverUrl = null;
  }, true);
  document.addEventListener('touchstart', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var url = internalHref(a);
    if (url) prefetch(url.href);
  }, { passive: true, capture: true });

  /* ── 3bis. Transitions fluides (✅ v8.81 — HOTFIX écran noir) ──────
     Demande du propriétaire : « lorsqu'on revient en arrière… que ça
     soit fluide, pas trop brutal, pas de coupures ». Deux mouvements
     discrets en Web Animations API (aucune règle CSS permanente, rien
     ne fuite entre les pages) :
       · SORTIE : la page quittée s'estompe (110 ms) pendant que la page
         cible se télécharge déjà — le passage ne « coupe » pas.
       · ENTRÉE : la page adoptée glisse en fondu (260 ms) — retour et
         avant (popstate) compris.
     ✅ HOTFIX v8.81 (« les pages deviennent noires ») : le fondu de
     sortie utilisait fill:'forwards', qui MAINTIENT opacity:0 sur le
     body après la navigation. Le fondu d'entrée (sans fill) le masquait
     260 ms… puis l'effet reprenait : body invisible, fond sombre du
     html visible = PAGE ENTIÈRE NOIRE après chaque navigation SPA.
     Correctif : TOUTES nos animations de fondu sont tracées dans
     fadeAnims et ANNULÉES (killFades) avant l'entrée, au filet d'erreur
     et avant tout repli natif — plus aucun maintien résiduel.
     prefers-reduced-motion : aucun mouvement (respect de l'accessibilité). */
  var REDUCED = false;
  try { REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var fadeAnims = []; /* nos animations d'opacité sur le body (avec fill) */
  function killFades() {
    for (var i = 0; i < fadeAnims.length; i++) {
      try { fadeAnims[i].cancel(); } catch (e) {}
    }
    fadeAnims = [];
    try { document.body.style.opacity = ''; } catch (e) {}
  }
  /* ✅ v8.89 — ANTI-FUITE DE LISTENERS FIRESTORE (SPA)
     Les scripts inline des pages sont réévalués à CHAQUE navigation : chaque
     onSnapshot(users/{uid}) y vivait donc en double (voire plus) au fil des
     clics — et chaque écriture sur users/{uid} (temps d'étude, série, FCM…)
     redeliverait N fois le même document = lectures Firestore multipliées.
     Solution : on enveloppe onSnapshot du module firestore PARTAGÉ (le
     navigateur met en cache l'instance du module pour toutes les pages), on
     étiquette chaque listener avec sa « génération » de navigation, et à
     chaque échange SPA on désabonne les générations de pages PRÉCÉDENTES.
     La génération 0 = modules transversaux chargés au démarrage du document
     (extract-tracker, sync…) est toujours conservée. */
  (function () {
    var GEN = 0;
    var REG = [];
    function patchFsMod(mod) {
      if (!mod || mod.__arvSnapPatched) return;
      try {
        var orig = mod.onSnapshot;
        if (typeof orig !== 'function') return;
        mod.__arvSnapPatched = true;
        mod.onSnapshot = function () {
          var unsub = orig.apply(this, arguments);
          try { unsub.__arvGen = GEN; REG.push(unsub); } catch (e) {}
          return unsub;
        };
      } catch (e) {}
    }
    function reapOldPageListeners() {
      GEN++;
      for (var i = REG.length - 1; i >= 0; i--) {
        var u = REG[i];
        if (u && u.__arvGen > 0 && u.__arvGen < GEN) {
          try { u(); } catch (e) {}
          REG.splice(i, 1);
        }
      }
    }
    window.__arvReapPageListeners = reapOldPageListeners;
    try {
      import('https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js')
        .then(patchFsMod)
        .catch(function () {});
    } catch (e) {}
  })();

  function pageOut() {
    if (REDUCED || !document.body || !document.body.animate) return Promise.resolve();
    try {
      var a = document.body.animate(
        [{ opacity: 1 }, { opacity: 0.0 }],
        { duration: 110, easing: 'ease-out', fill: 'forwards' });
      fadeAnims.push(a);
      return a.finished.catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  function pageIn() {
    /* ✅ v8.81 — on annule D'ABORD tout maintien d'opacité hérité de la
       sortie (sinon, dès que ce fondu d'entrée de 260 ms se termine, le
       fill:forwards de la sortie reprend la main → écran noir). */
    killFades();
    if (REDUCED || !document.body || !document.body.animate) return;
    try {
      var a = document.body.animate(
        [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
      a.finished.catch(function () {});
    } catch (e) {}
  }
  function pageRestore() {
    /* filet : si la navigation a échoué pendant la sortie, on ANNULE le
       maintien (v8.81) au lieu d'empiler un autre fill:forwards */
    killFades();
  }

  /* ── 4. Échange réel (fetch → parse → remplacement) ─────────────── */
  var navAbort = null; /* { url, ctrl } */
  var scrollMemory = {}; /* href → scrollY */
  /* scripts SESSION déjà exécutés dans ce document (repérés au démarrage) */
  var RAN_SRC = {};
  try {
    document.querySelectorAll('script[src]').forEach(function (s) {
      RAN_SRC[fileName(s.getAttribute('src'))] = 1;
    });
  } catch (e) {}

  /* ✅ v8.78a — les <style> NATIFS de la page d'origine sont tagués dès
     l'installation de la coquille : le 1ᵉʳ échange les retire comme les
     styles adoptés (sinon le CSS de la page d'origine fuit dans la page
     cible et déforme sa mise en page). */
  try {
    document.querySelectorAll('head style:not([data-arv-spa-page])').forEach(function (st) {
      st.setAttribute('data-arv-spa-page', '1');
    });
  } catch (e) {}

  try { history.scrollRestoration = 'manual'; } catch (e) {}

  function currentHref() { return location.pathname + location.search; }

  function adoptHead(newDoc) {
    var head = document.head;
    /* styles de page précédents → retirés (tagués à l'adoption) */
    head.querySelectorAll('style[data-arv-spa-page]').forEach(function (n) { n.remove(); });

    newDoc.head.querySelectorAll(':scope > style').forEach(function (st) {
      var clone = document.importNode(st, true);
      clone.setAttribute('data-arv-spa-page', '1');
      head.appendChild(clone);
    });

    newDoc.head.querySelectorAll(':scope > link').forEach(function (lk) {
      var href = lk.getAttribute('href');
      if (!href) return;
      var rel = (lk.getAttribute('rel') || '').toLowerCase();
      if (rel.indexOf('stylesheet') < 0 && rel.indexOf('icon') < 0 && rel.indexOf('apple-touch') < 0 && rel.indexOf('manifest') < 0 && rel.indexOf('preconnect') < 0 && rel.indexOf('preload') < 0) return;
      var sel = 'link[href="' + href.replace(/"/g, '\\"') + '"]';
      if (head.querySelector(sel)) return;
      head.appendChild(document.importNode(lk, true));
    });

    newDoc.head.querySelectorAll(':scope > meta').forEach(function (mt) {
      var name = mt.getAttribute('name');
      if (name === 'description' || name === 'theme-color') {
        var sel = name === 'description' ? 'meta[name="description"]' : 'meta[name="theme-color"]';
        var old = head.querySelector(sel);
        if (old) old.remove();
        head.appendChild(document.importNode(mt, true));
      }
    });

    /* importmap : UN SEUL par document — recréé FRAÎCHEMENT (un importmap
       importé depuis DOMParser ne s'enregistre pas non plus) */
    newDoc.head.querySelectorAll(':scope > script[type="importmap"]').forEach(function (sc) {
      if (!head.querySelector('script[type="importmap"]')) {
        var im = document.createElement('script');
        im.type = 'importmap';
        im.textContent = sc.textContent;
        head.appendChild(im);
      }
    });
    /* modules externes : la carte des modules du document les évalue une
       seule fois — insertion seulement s'ils sont absents (sans effet sinon) */
    newDoc.head.querySelectorAll(':scope > script[type="module"][src]').forEach(function (sc) {
      var srcM = sc.getAttribute('src');
      if (srcM && !head.querySelector('script[type="module"][src="' + srcM.replace(/"/g, '\\"') + '"]')) {
        head.appendChild(document.importNode(sc, true));
      }
    });
    /* scripts classiques : gérés APRÈS adoption par postPass (ils doivent
       voir le NOUVEAU body) — rien à faire ici. */
  }

  function adoptBody(newDoc) {
    var liveBody = document.body;
    var newBody = newDoc.body;

    /* attributs du body (classes, data-*) copiés */
    try {
      Array.prototype.forEach.call(liveBody.attributes, function (at) {
        liveBody.removeAttribute(at.name);
      });
      Array.prototype.forEach.call(newBody.attributes, function (at) {
        liveBody.setAttribute(at.name, at.value);
      });
    } catch (e) {}

    /* écran de chargement de la page cible : RETIRÉ avant insertion
       (demande du propriétaire : navigation SANS écran de chargement) */
    var boot = newBody.querySelector('#bootLoader');
    if (boot) boot.remove();
    newBody.querySelectorAll('.arv-boot').forEach(function (n) { n.remove(); });
    /* ✅ v8.78a — splash de l'accueil retiré AUSSI : après la première
       ouverture du site, l'écran de chargement de l'accueil doit rester
       caché (demande du propriétaire) — y compris en retour/avant via les
       boutons de navigation de l'écran (popstate). Sans lui, le script
       splash de la page réadoptée devient un no-op (il teste getElementById). */
    var splash = newBody.querySelector('#appSplash');
    if (splash) splash.remove();

    var frag = document.createDocumentFragment();
    Array.prototype.forEach.call(newBody.childNodes, function (n) {
      frag.appendChild(document.importNode(n, true));
    });

    /* ✅ CRUCIAL (constat testé) : les <script> importés depuis un document
       DOMParser NE S'EXÉCUTENT PAS à l'insertion (Chromium/Firefox). Chaque
       script est donc remplacé par un élément FRAÎCHEMENT CRÉÉ (mêmes
       attributs + même code) — c'est lui qui s'exécute, dans l'ordre du
       document. Les modules inline sont réévalués ; les modules src sont
       dédoublonnés par la carte des modules du document (pas de double
       boot Firebase). Les scripts SESSION (SKIP_SRC : SW, analytics,
       bannières…) déjà exécutés dans ce document sont RETIRÉS du fragment
       — jamais rejoués (sinon bannière d'installation répétée…). */
    var deadScripts = frag.querySelectorAll ? Array.prototype.slice.call(frag.querySelectorAll('script')) : [];
    for (var ds = 0; ds < deadScripts.length; ds++) {
      var old = deadScripts[ds];
      var oldSrc = old.getAttribute && old.getAttribute('src');
      if (oldSrc && SKIP_SRC[fileName(oldSrc)] && RAN_SRC[fileName(oldSrc)]) {
        if (old.parentNode) old.parentNode.removeChild(old);
        continue;
      }
      if (oldSrc) RAN_SRC[fileName(oldSrc)] = 1;
      var fresh = document.createElement('script');
      for (var at = 0; at < old.attributes.length; at++) {
        var a = old.attributes[at];
        try { fresh.setAttribute(a.name, a.value); } catch (e) {}
      }
      fresh.textContent = old.textContent;
      if (old.parentNode) old.parentNode.replaceChild(fresh, old);
    }

    /* ✅ v8.89 — avant l'adoption du nouveau body : désabonner les listeners
       Firestore de la page PRÉCÉDENTE (sinon ils s'accumulent au fil des
       navigations et multiplient les lectures à chaque écriture). */
    try { if (window.__arvReapPageListeners) window.__arvReapPageListeners(); } catch (e) {}

    liveBody.replaceChildren(frag);
  }

  function postPass(newDoc, onDone) {
    /* Scripts externes CLASSIQUES de la page → ré-exécutés APRÈS adoption
       dans l'ORDRE DU DOCUMENT, via une chaîne de chargements (chaque
       script attend le précédent → katex → mhchem → auto-render →
       katex-utils fonctionnent comme au chargement natif). Les passés
       précédents sont retirés (tag data-arv-spa-run) → le head ne grossit
       jamais. Les modules ES ne se réévaluent pas (carte des modules du
       document) — zéro double boot Firebase. */
    var tagged = document.querySelectorAll('script[data-arv-spa-run]');
    for (var t = 0; t < tagged.length; t++) { tagged[t].remove(); }

    var list = [];
    newDoc.head.querySelectorAll(':scope > script[src]').forEach(function (sc) {
      var type = (sc.getAttribute('type') || '').toLowerCase();
      if (type === 'module' || type === 'importmap') return;
      var file = fileName(sc.getAttribute('src'));
      if (SKIP_SRC[file]) return;
      list.push(sc.getAttribute('src'));
    });

    if (!list.length) { if (onDone) onDone(); return; }

    var i = 0;
    function next() {
      if (i >= list.length) { if (onDone) onDone(); return; }
      var src = list[i++];
      var cl = document.createElement('script');
      cl.setAttribute('data-arv-spa-run', '1');
      cl.addEventListener('load', next);
      cl.addEventListener('error', next);
      cl.src = src;
      document.head.appendChild(cl);
    }
    next();
  }

  function finalizeSwap(newDoc, url, opts) {
    /* URL réelle AVANT le post-pass : les scripts ré-exécutés (menu
       latéral…) voient la BONNE page pour surligner le lien actif. */
    try {
      if (opts.push) {
        history.pushState({ arvSpa: 1, url: url.href }, '', url.href);
      } else {
        history.replaceState({ arvSpa: 1, url: url.href }, '', url.href);
      }
    } catch (e) {}

    try { document.title = newDoc.title || document.title; } catch (e) {}
    /* ✅ v8.80 — entrée en douceur : la nouvelle page glisse en fondu
       (y compris au retour/avant via popstate) — plus de coupe sèche. */
    pageIn();
    /* ✅ v8.82 — GARDE-FOU anti-écran noir : 700 ms après l'adoption, si
       l'opacité du body n'est pas revenue à 1 (animation de sortie qui
       se serait maintenue, extension, onglet en arrière-plan qui a gelé
       les animations…), on force le retour à la normale. Jamais vu en
       conditions saines — pure ceinture de sécurité. */
    setTimeout(function () {
      try {
        var op = parseFloat(getComputedStyle(document.body).opacity);
        if (isFinite(op) && op < 0.95) {
          killFades();
          document.body.style.opacity = '';
          if (!REDUCED && document.body && document.body.animate) {
            document.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
          }
        }
      } catch (e) {}
    }, 700);
    /* ✅ v8.78a — marque « retour dans la session » : posé au 1ᵉʳ échange,
       toute page réadoptée est traitée comme un retour (l'accueil masque
       son splash par CSS en plus de la suppression physique). */
    try { document.documentElement.classList.add('arv-return'); } catch (e) {}
    postPass(newDoc, function () {
      /* scroll : en haut pour une nouvelle page, restauré pour retour/avant */
      try {
        if (opts.push) window.scrollTo(0, 0);
        else window.scrollTo(0, opts.scrollY || 0);
      } catch (e) {}

      /* focus : sorti de l'élément actif (détruit avec l'ancien body) */
      try {
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      } catch (e) {}

      /* événements pour les autres scripts (menu latéral, analytics…) —
         envoyés APRÈS que les scripts de la page sont re-liés */
      try { document.dispatchEvent(new CustomEvent('arvexa:spa:navigated', { detail: { url: url.href } })); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('arvexa:revealed')); } catch (e) {}
    });
  }

  function swapTo(url, opts) {
    opts = opts || { push: true };
    var ctrl = new AbortController();
    if (navAbort && navAbort.ctrl) { try { navAbort.ctrl.abort(); } catch (e) {} }
    navAbort = { url: url.href, ctrl: ctrl };
    var myNav = navAbort;

    /* mémorise le scroll de la page QUITTÉE (restauré au retour/avant) */
    try { scrollMemory[currentHref()] = Math.round(window.scrollY || 0); } catch (e) {}

    var started = Date.now();
    var barArmed = setTimeout(function () { if (navAbort === myNav) barStart(); }, 220);

    var cached = prefetchCache.get(url.href);

    /* ✅ v8.80 — fondu de sortie immédiat (110 ms) en parallèle du fetch :
       le passage de page n'attend jamais le réseau pour commencer à
       bouger — aucune sensation de coupure sèche. */
    var outP = pageOut();

    var p = cached
      ? Promise.resolve(cached)
      : fetch(url.href, { credentials: 'same-origin', signal: ctrl.signal })
          .then(function (r) {
            if (r.redirected) { /* la cible a redirigé (auth…) → natif */ return { __redirect: r.url }; }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var ct = r.headers.get('content-type') || '';
            if (ct.indexOf('text/html') < 0) throw new Error('not html');
            return r.text();
          });

    Promise.all([Promise.resolve(p), outP]).then(function (res) {
      var out = res[0];
      clearTimeout(barArmed);
      if (navAbort !== myNav) return; /* navigation plus récente */
      if (out && out.__redirect) {
        barDone();
        pageRestore(); /* ✅ v8.81 — page visible pendant le repli natif */
        window.location.replace(out.__redirect);
        return;
      }
      var htmlText = out;
      if (htmlText != null) cachePut(url.href, htmlText);
      var newDoc = new DOMParser().parseFromString(htmlText, 'text/html');
      if (!newDoc || !newDoc.body) throw new Error('parse vide');

      sweepGen(__gen);
      __gen++;
      adoptHead(newDoc);
      adoptBody(newDoc);
      finalizeSwap(newDoc, url, opts);
      navAbort = null;
      barDone();
    }).catch(function (err) {
      clearTimeout(barArmed);
      if (navAbort === myNav) { navAbort = null; barDone(); }
      pageRestore();
      if (err && (err.name === 'AbortError')) return;
      /* ✅ FILET TOTAL : la moindre erreur → navigation native classique */
      try { console.warn('[SPA] repli navigation native :', err && err.message); } catch (e) {}
      window.location.assign(url.href);
    });
  }

  /* ── 5. Interception des clics (délégation globale) ─────────────── */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.__arvSpaHandled) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var url = internalHref(a);
    if (!url) return;
    e.preventDefault();
    e.__arvSpaHandled = true;

    /* ✅ v8.89 — JOB VERROUILLÉ (demande propriétaire : « la page doit rester
       bloquée, on ne peut ni fermer ni faire d'action jusqu'à ce que
       l'extraction termine ») : pendant une extraction/analyse en cours,
       aucune navigation n'est permise — un tap hors de la fenêtre est
       refusé avec un message calme, JAMAIS de job coupé ni de requête
       gaspillée. */
    if (window.__ARV_JOB_LOCK__) {
      try { if (typeof window.__ARV_JOB_LOCK_MSG__ === 'function') window.__ARV_JOB_LOCK_MSG__(); } catch (e0) {}
      return;
    }

    if (fileName(url.pathname).toLowerCase() === (fileName(location.pathname).toLowerCase())) {
      /* même page : refresh doux — scroll haut + rechargement des données
         par la page elle-même via son bouton ↻ si besoin */
      if (url.search === location.search) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    swapTo(url, { push: true });
  }, false);

  /* ── 6. Retour / avant (popstate) ───────────────────────────────── */
  window.addEventListener('popstate', function (ev) {
    /* ✅ v8.89 — job verrouillé : le retour navigateur ne quitte PAS la
       page — on repousse l'URL courante dans l'historique (la vue reste
       exactement là où elle est) + message calme. */
    if (window.__ARV_JOB_LOCK__) {
      try {
        history.pushState({ arvSpa: true, url: location.pathname + location.search + location.hash }, '', location.href);
      } catch (e0) {}
      try { if (typeof window.__ARV_JOB_LOCK_MSG__ === 'function') window.__ARV_JOB_LOCK_MSG__(); } catch (e1) {}
      return;
    }
    var target = location.pathname + location.search;
    var isExcl = isExcluded(location.pathname);
    if (isExcl) { window.location.reload(); return; }
    if (ev.state && ev.state.arvSpa && ev.state.url) {
      try {
        var u = new URL(ev.state.url, location.href);
        swapTo(u, { push: false, scrollY: ev.state.scrollY || scrollMemory[target] || 0 });
        return;
      } catch (e) {}
    }
    /* entrée hors-SPA (page ouverte nativement) → recharge natif */
    swapTo(new URL(target, location.href), { push: false, scrollY: scrollMemory[target] || 0 });
  });

  /* ✅ v8.82 — retour bfcache (persisted) : la page réapparaît TELLE
     QUELLE — aucun fondu de sortie ne doit survivre à la mise en cache
     du document ; on réarme la visibilité du body. */
  window.addEventListener('pageshow', function (ev) {
    if (ev && ev.persisted) {
      try { killFades(); } catch (e) {}
      try { document.body.style.opacity = ''; } catch (e2) {}
    }
  });

  /* ── 7. Marqueurs globaux + API publique ────────────────────────── */
  window.__ARV_SPA__ = {
    version: '8.84a',
    prefetch: function (u) { try { prefetch(new URL(u, location.href).href); } catch (e) {} },
    navigate: function (u) {
      try { swapTo(new URL(u, location.href), { push: true }); } catch (e) { window.location.href = u; }
    },
    prefetchCache: prefetchCache
  };
  try { document.documentElement.setAttribute('data-arv-spa', '1'); } catch (e) {}
})();
