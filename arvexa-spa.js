/* ================================================================
   ARVEXA SPA ENGINE — navigation instantanée entre pages
   ================================================================
   Principe (comme les vraies applications) :
   - Le document n'est JAMAIS rechargé : on intercepte les clics sur
     les liens internes, on récupère le HTML de la page cible (cache
     mémoire → cache service worker → réseau), on remplace le corps
     du document et on exécute les scripts de la page.
   - Firebase / Auth / i18n / thème restent chargés UNE seule fois :
     plus aucune ré-initialisation à chaque page.
   - Prefetch : les pages sont téléchargées en silence (survol,
     appui, temps libre) → la navigation est déjà là quand on clique.
   - Repli total : le moindre problème → navigation classique, l'app
     continue de fonctionner exactement comme avant.
   ================================================================ */
(function () {
  'use strict';
  if (window.__ARVEXA_SPA__) return;
  window.__ARVEXA_SPA__ = true;

  var SPA_VERSION = 'v1.0';
  var MEM_MAX = 14;

  // Pages jamais interceptées (techniques / fallback)
  var SKIP_PATHS = ['/404.html', '/offline.html'];
  // Extension non-HTML : navigation ou téléchargement classique
  var SKIP_EXT_RE = /\.(pdf|png|jpe?g|gif|svg|webp|ico|css|js|json|zip|mp3|mp4|woff2?)$/i;

  var mem = new Map();          // url -> { text, ts }
  var loadedSrcs = new Set();   // scripts src déjà présents dans ce document
  var spaStyles = [];           // éléments <style>/<link> posés par le moteur
  var inflight = null;          // AbortController de la navigation en cours
  var currentKey = location.pathname + location.search;

  // ────────────────────────────────────────────────────────────────
  // Barre de progression (haut de l'écran)
  // ────────────────────────────────────────────────────────────────
  var bar = null, barTimer = null;
  function barStart() {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'arv-spa-bar';
    bar.setAttribute('style',
      'position:fixed;top:0;left:0;height:3px;width:0;z-index:2147483000;' +
      'background:linear-gradient(90deg,#B8860B,#E0B84A);' +
      'transition:width .25s ease;border-radius:0 2px 2px 0;pointer-events:none;');
    document.documentElement.appendChild(bar);
    requestAnimationFrame(function () { if (bar) bar.style.width = '70%'; });
    // Sécurité : si le swap n'arrive jamais, la barre disparaît d'elle-même
    barTimer = setTimeout(barDone, 4000);
  }
  function barDone() {
    clearTimeout(barTimer);
    if (bar) { bar.style.width = '100%'; }
    setTimeout(function () { if (bar) { bar.remove(); bar = null; } }, 180);
  }

  // ────────────────────────────────────────────────────────────────
  // CSS de transition (injecté une fois, indépendant des thèmes)
  // ────────────────────────────────────────────────────────────────
  var styleEl = document.createElement('style');
  styleEl.id = 'arv-spa-css';
  styleEl.textContent =
    '@keyframes arvSpaIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    'body.arv-spa-enter{animation:arvSpaIn .22s cubic-bezier(.25,1,.5,1)}' +
    '@media (prefers-reduced-motion:reduce){body.arv-spa-enter{animation:none}}';
  document.head.appendChild(styleEl);

  // ────────────────────────────────────────────────────────────────
  // Cache mémoire (LRU simple)
  // ────────────────────────────────────────────────────────────────
  function memGet(key) {
    var hit = mem.get(key);
    if (hit) { hit.ts = Date.now(); mem.delete(key); mem.set(key, hit); }
    return hit ? hit.text : null;
  }
  function memSet(key, text) {
    mem.set(key, { text: text, ts: Date.now() });
    if (mem.size > MEM_MAX) {
      var oldest = null, ots = Infinity;
      mem.forEach(function (v, k) { if (v.ts < ots) { ots = v.ts; oldest = k; } });
      if (oldest) mem.delete(oldest);
    }
  }

  // ────────────────────────────────────────────────────────────────
  // Chargement d'une page (texte HTML)
  // ────────────────────────────────────────────────────────────────
  function fetchText(url) {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    if (ctrl) inflight = ctrl;
    var opts = {
      headers: { 'Accept': 'text/html', 'x-arvexa-spa': '1' },
      redirect: 'follow',
      credentials: 'same-origin'
    };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      if (text && text.length > 200) memSet(url, text);
      return text;
    });
  }
  function abortInflight() {
    if (inflight) { try { inflight.abort(); } catch (e) {} inflight = null; }
  }

  // ────────────────────────────────────────────────────────────────
  // Écart de <head> : styles par page + nouveaux scripts
  // ────────────────────────────────────────────────────────────────
  function syncHead(doc) {
    // 1) Styles : retirer ceux posés par la page précédente, poser ceux de la nouvelle
    var wanted = [];
    Array.prototype.forEach.call(doc.head.querySelectorAll('style'), function (st) {
      wanted.push({ kind: 'style', text: st.textContent });
    });
    Array.prototype.forEach.call(doc.head.querySelectorAll('link[rel="stylesheet"]'), function (lk) {
      var href = lk.getAttribute('href');
      if (!href) return;
      try { href = new URL(href, location.href).href; } catch (e) {}
      wanted.push({ kind: 'link', href: href, media: lk.getAttribute('media') || '' });
    });

    // Styles déjà présents en permanence dans le document courant
    var havePermanent = [];
    Array.prototype.forEach.call(document.head.querySelectorAll('style'), function (st) {
      if (!st.hasAttribute('data-arv-spa')) havePermanent.push({ kind: 'style', text: st.textContent });
    });
    Array.prototype.forEach.call(document.head.querySelectorAll('link[rel="stylesheet"]'), function (lk) {
      var href = lk.getAttribute('href');
      if (!href) return;
      try { href = new URL(href, location.href).href; } catch (e) {}
      havePermanent.push({ kind: 'link', href: href, media: lk.getAttribute('media') || '' });
    });

    function sameItem(a, b) {
      if (a.kind !== b.kind) return false;
      if (a.kind === 'link') return a.href === b.href;
      return (a.text && b.text && a.text.trim() === b.text.trim());
    }
    function have(item) {
      return havePermanent.some(function (h) { return sameItem(h, item); }) ||
             spaStyles.some(function (h) { return sameItem(h, item); });
    }

    // Retrait des styles SPA qui ne servent plus
    spaStyles = spaStyles.filter(function (el) {
      var keep = wanted.some(function (w) { return sameItem(w, {
        kind: el.tagName === 'STYLE' ? 'style' : 'link',
        text: el.tagName === 'STYLE' ? el.textContent : undefined,
        href: el.tagName === 'LINK' ? (el.getAttribute('href') || '') : undefined,
        media: el.tagName === 'LINK' ? (el.getAttribute('media') || '') : undefined
      }); });
      if (!keep) { el.remove(); }
      return keep;
    });

    // Ajout des styles manquants
    wanted.forEach(function (w) {
      if (have(w)) return;
      var el;
      if (w.kind === 'style') {
        el = document.createElement('style');
        el.textContent = w.text;
      } else {
        el = document.createElement('link');
        el.rel = 'stylesheet'; el.href = w.href;
        if (w.media) el.media = w.media;
      }
      el.setAttribute('data-arv-spa', '1');
      document.head.appendChild(el);
      spaStyles.push(el);
    });

    // 2) Scripts <head src> jamais chargés → les charger
    Array.prototype.forEach.call(doc.head.querySelectorAll('script[src]'), function (s) {
      var src = s.getAttribute('src');
      if (!src) return;
      var abs;
      try { abs = new URL(src, location.href).href; } catch (e) { return; }
      if (loadedSrcs.has(abs)) return;
      loadedSrcs.add(abs);
      var el = document.createElement('script');
      Array.prototype.forEach.call(s.attributes, function (a) { el.setAttribute(a.name, a.value); });
      el.src = src;
      if (!el.getAttribute('type')) el.defer = true;
      document.head.appendChild(el);
    });
  }

  // ────────────────────────────────────────────────────────────────
  // Exécution des scripts inline du <head> (idempotents : thème, splash)
  // ────────────────────────────────────────────────────────────────
  function runHeadInline(doc) {
    Array.prototype.forEach.call(doc.head.querySelectorAll('script:not([src])'), function (s) {
      if (!s.textContent || !s.textContent.trim()) return;
      try {
        var el = document.createElement('script');
        Array.prototype.forEach.call(s.attributes, function (a) { el.setAttribute(a.name, a.value); });
        el.textContent = s.textContent;
        document.head.appendChild(el);
      } catch (e) { /* une page peut avoir des scripts non ré-exécutables : on ignore */ }
    });
  }

  // ────────────────────────────────────────────────────────────────
  // Exécution des scripts du corps (dans l'ordre du document)
  // ────────────────────────────────────────────────────────────────
  function runBodyScripts(container) {
    var scripts = container.querySelectorAll('script');
    var chain = Promise.resolve();
    Array.prototype.forEach.call(scripts, function (old) {
      chain = chain.then(function () {
        return new Promise(function (resolve) {
          try {
            var el = document.createElement('script');
            Array.prototype.forEach.call(old.attributes, function (a) { el.setAttribute(a.name, a.value); });
            if (old.src) {
              el.onload = function () { resolve(); };
              el.onerror = function () { resolve(); };
              el.src = old.src;
            } else {
              el.textContent = old.textContent;
            }
            old.replaceWith(el);
            if (!old.src) resolve(); // inline : exécution synchrone terminée
          } catch (e) { resolve(); }
        });
      });
    });
    return chain;
  }

  // ────────────────────────────────────────────────────────────────
  // Échange du corps + initialisation
  // ────────────────────────────────────────────────────────────────
  var scrollMemory = {};

  function swap(doc, url, mode) {
    try { document.dispatchEvent(new CustomEvent('arvexa:before-spa-swap', { detail: { url: url } })); } catch (e) {}

    // mémoriser la position de la page qu'on quitte
    scrollMemory[currentKey] = window.scrollY || 0;

    runHeadInline(doc);
    syncHead(doc);

    var newBody = document.importNode(doc.body, true);
    newBody.classList.add('arv-spa-enter');
    document.documentElement.replaceChild(newBody, document.body);

    document.title = doc.title || document.title;

    currentKey = url.split('#')[0];
    if (mode === 'pop' && scrollMemory[url] != null) {
      window.scrollTo(0, scrollMemory[url]);
    } else {
      window.scrollTo(0, 0);
    }

    var done = runBodyScripts(newBody);
    setTimeout(function () { newBody.classList.remove('arv-spa-enter'); }, 300);
    done.then(function () {
      try { document.dispatchEvent(new CustomEvent('arvexa:after-spa-swap', { detail: { url: url } })); } catch (e) {}
    });
  }

  // ────────────────────────────────────────────────────────────────
  // Navigation
  // ────────────────────────────────────────────────────────────────
  var navToken = 0;

  function navigate(url, mode) {
    mode = mode || 'push';
    var token = ++navToken;
    var t0 = performance.now();
    var fetchUrl = url.split('#')[0]; // ancre : pas de re-fetch, la page suffit

    var cached = memGet(fetchUrl);
    if (cached) {
      // ⚡ Page déjà en mémoire : échange immédiat (0 réseau)
      try {
        var doc0 = new DOMParser().parseFromString(cached, 'text/html');
        if (!doc0.body) throw new Error('corps vide');
        if (mode === 'push') history.pushState({ arvspa: true }, '', url);
        swap(doc0, url, mode);
        return Promise.resolve();
      } catch (e) { mem.delete(fetchUrl); /* retomber sur fetch */ }
    }

    barStart();
    abortInflight();
    return fetchText(fetchUrl)
      .then(function (text) {
        if (token !== navToken) return; // navigation plus récente déjà partie
        barDone();
        var doc = new DOMParser().parseFromString(text, 'text/html');
        if (!doc.body) throw new Error('corps vide');
        if (mode === 'push') history.pushState({ arvspa: true }, '', url);
        swap(doc, url, mode);
        // refresh silencieux du cache mémoire via le SW (déjà fait côté SW)
        console.info('[ARVEXA SPA]', fetchUrl, Math.round(performance.now() - t0) + 'ms');
      })
      .catch(function (err) {
        if (token !== navToken) return;
        barDone();
        // Repli total : navigation classique (comportement d'avant)
        try { location.assign(url); } catch (e2) {}
      });
  }

  // ────────────────────────────────────────────────────────────────
  // Interception des clics
  // ────────────────────────────────────────────────────────────────
  function linkUrl(a) {
    try {
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return null;
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      if (SKIP_PATHS.indexOf(u.pathname) !== -1) return null;
      if (SKIP_EXT_RE.test(u.pathname)) return null;
      if (a.hasAttribute('download')) return null;
      var tgt = a.getAttribute('target');
      if (tgt && tgt !== '_self' && tgt !== '') return null;
      if (a.closest('[data-spa="off"]')) return null;
      // même page, juste une ancre → laisser le navigateur gérer
      if (u.pathname + u.search === location.pathname + location.search && u.hash) return null;
      // page courante sans changement réel
      if (u.pathname + u.search === location.pathname + location.search && !u.hash) return null;
      return u.pathname + u.search + (u.hash || '');
    } catch (e) { return null; }
  }

  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var url = linkUrl(a);
    if (!url) return;
    ev.preventDefault();
    navigate(url, 'push');
  }, { capture: false });

  // ────────────────────────────────────────────────────────────────
  // Retour / avant du navigateur
  // ────────────────────────────────────────────────────────────────
  window.addEventListener('popstate', function () {
    var url = location.pathname + location.search;
    if (url === currentKey) return;
    navigate(url, 'pop');
  });

  // ────────────────────────────────────────────────────────────────
  // Prefetch : survol / appui → la page est déjà là au clic
  // ────────────────────────────────────────────────────────────────
  var prefetched = new Set();
  function prefetch(url) {
    if (prefetched.has(url) || memGet(url)) return;
    prefetched.add(url);
    fetch(url, { headers: { 'Accept': 'text/html', 'x-arvexa-spa': '1' }, credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) { if (t) memSet(url, t); })
      .catch(function () { prefetched.delete(url); });
  }

  document.addEventListener('pointerover', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var url = linkUrl(a);
    if (url) prefetch(url);
  }, { passive: true });

  document.addEventListener('touchstart', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var url = linkUrl(a);
    if (url) prefetch(url);
  }, { passive: true });

  // ────────────────────────────────────────────────────────────────
  // Précachage silencieux : pendant que l'utilisateur regarde la page,
  // les autres pages de l'app se téléchargent (une par une, tout doux)
  // ────────────────────────────────────────────────────────────────
  var IDLE_PAGES = [
    '/marketplace.html', '/ambassadeur.html', '/progression.html', '/arv.html',
    '/exam.html', '/exam-history.html', '/abonnement.html', '/notifications.html',
    '/outils.html', '/calculatrice.html', '/mathmind.html', '/matiere.html',
    '/chapitre.html', '/lecture.html', '/planificateur.html', '/quotidien.html',
    '/tableau-periodique.html', '/formulaires.html', '/arv-progress.html', '/profil.html'
  ];
  function startIdlePrecache() {
    var conn = navigator.connection || {};
    if (conn.saveData) return;
    if (conn.effectiveType && /2g$/.test(conn.effectiveType)) return;
    var i = 0;
    function step() {
      if (i >= IDLE_PAGES.length) return;
      var p = IDLE_PAGES[i++];
      if (p === location.pathname) { setTimeout(step, 900); return; }
      prefetch(location.origin + p);
      setTimeout(step, 1200);
    }
    setTimeout(step, 3500);
  }

  // ────────────────────────────────────────────────────────────────
  // Boot : recenser les scripts déjà chargés, puis démarrer
  // ────────────────────────────────────────────────────────────────
  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('script[src]'), function (s) {
      var src = s.getAttribute('src');
      if (!src) return;
      try { loadedSrcs.add(new URL(src, location.href).href); } catch (e) {}
    });
    startIdlePrecache();
    console.info('[ARVEXA SPA] moteur actif ' + SPA_VERSION);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
