// ================================================================
// REGISTER-SW.JS — ARVEXA School — ✅ v8.91 MODE SANS SERVICE WORKER
// ─────────────────────────────────────────────────────────────────
// Décision du propriétaire (v8.91) : « pour la fiabilité des données on
// va enlever le SW pour regarder les vraies données ».
// ─────────────────────────────────────────────────────────────────
// CE QUE FAIT CE FICHIER DÉSORMAIS :
//   1. DÉSINSTALLATION de tout Service Worker ARVEXA encore actif
//      (les anciens v8.75→v8.90 servaient du cache périmé → données
//      « en retard », pages à rafraîchir). Le SW de notifications push
//      Firebase (scope firebase-cloud-messaging-push-scope) est
//      PRÉSERVÉ — il ne touche jamais aux pages.
//   2. PURGE des caches « arvexa-* » (CacheStorage) côté page.
//   3. Suppression des marqueurs de version SW résiduels.
// CE QUI RESTE (qualité conservée) :
//   • Barrière d'installation PWA (beforeinstallprompt) + bannière
//   • analytics.js
//   • PRÉCHARGEMENT FLUIDE des liens (pointerdown/survol) : les pages
//     suivantes se chargent en tâche de fond — navigation quasi
//     instantanée, désormais TOUJOURS sur des données fraîches.
//   • arvexaClearSW() (console) pour tout nettoyer à la main.
// ================================================================

(function () {
  'use strict';

  // ═══ 0. BARRIÈRE D'INSTALLATION PWA (v5.6) — capture TÔT du prompt natif ═══
  try {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      window.__arvexaBIP = e;
      try { document.dispatchEvent(new CustomEvent('arvexa-bip')); } catch (err) {}
    });
  } catch (e) {}

  // ═══ 1. DÉSINSTALLATION COMPLÈTE DU SERVICE WORKER (v8.91) ═══
  if ('serviceWorker' in navigator) {

    // Filet : si un ancien SW envoie encore SW_ACTIVATED (version anormale),
    // on note sa disparition — plus aucun toast « nouvelle version ».
    try {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.type === 'SW_UNINSTALLED') {
          try { localStorage.removeItem('arvexa-sw-version'); } catch (e) {}
          try { localStorage.removeItem('arvexa-sw-version-toast'); } catch (e) {}
        }
      });
    } catch (e) {}

    window.addEventListener('load', async () => {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        let removed = 0;
        for (const reg of regs) {
          // ✅ le SW push Firebase est hors du site (scope dédié) : conservé.
          if (reg.scope && reg.scope.includes('firebase-cloud-messaging-push-scope')) continue;
          const ok = await reg.unregister().catch(() => false);
          if (ok) removed++;
        }
        if (removed > 0) console.log('[SW] ' + removed + ' service worker(s) désinstallé(s) — données toujours fraîches.');
        // Sécurité : si un SW contrôlait encore cette page, on force le
        // nettoyage immédiat des caches ARVEXA (l'ancien SW peut servir
        // cette session avant le prochain chargement).
        try {
          const names = await caches.keys();
          await Promise.all(names.filter((n) => /arvexa/i.test(n)).map((n) => caches.delete(n)));
        } catch (e) {}
        try { localStorage.removeItem('arvexa-sw-version'); } catch (e) {}
        try { localStorage.removeItem('arvexa-sw-version-toast'); } catch (e) {}
      } catch (e) { /* silencieux : la page marche toujours sans SW */ }
    });
  }

  // ═══ 2b. INJECTION barrière d'installation PWA (v5.6) ═══
  function injectInstallBanner() {
    if (document.getElementById('arvexaInstallBannerScript')) return;

    const path = window.location.pathname.toLowerCase();
    const SKIP = ['offline', '404', 'admin'];
    if (SKIP.some((p) => path.includes(p))) return;

    const script = document.createElement('script');
    script.id = 'arvexaInstallBannerScript';
    script.src = 'install-banner.js';
    script.defer = true;
    script.onerror = () => console.warn('[InstallBanner] non chargé');
    document.head.appendChild(script);
  }

  // ═══ 3. INJECTION analytics.js ═══
  function injectAnalytics() {
    if (document.getElementById('arvexaAnalyticsScript')) return;
    if (window.location.pathname.includes('admin')) return;

    const script = document.createElement('script');
    script.id = 'arvexaAnalyticsScript';
    script.src = 'analytics.js';
    script.async = true;
    script.type = 'module';
    script.onerror = () => console.warn('[Analytics] non chargé');
    document.head.appendChild(script);
  }

  // ═══ 2c. PRÉCHARGEMENT FLUIDE (v1.4) ═══
  // Dès que l'élève presse un lien (pointerdown ≈ 100 ms AVANT la navigation),
  // la page suivante commence à se charger en tâche de fond → la transition
  // entre les pages reste quasi instantanée, même en 2G. Desktop : survol.
  function injectPrefetch() {
    if (window.__arvexaPrefetchInit) return;
    window.__arvexaPrefetchInit = true;

    let saveData = false;
    try {
      const c = navigator.connection;
      if (c && (c.saveData || c.effectiveType === 'slow-2g')) saveData = true;
    } catch (e) {}
    if (saveData) return;

    const seen = new Set();
    const isPrefetchable = (a) => {
      try {
        if (!a || a.target === '_blank' || a.hasAttribute('download')) return false;
        if (a.hasAttribute('data-no-prefetch')) return false;
        const href = a.getAttribute('href') || '';
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return false;
        const u = new URL(a.href, location.href);
        if (u.origin !== location.origin) return false;
        if (!/\.html?$/i.test(u.pathname) && u.pathname !== '/') return false;
        if (/admin|logout|conditions|confidentialite/i.test(u.pathname)) return false;
        return true;
      } catch (e) { return false; }
    };

    const prefetch = (a) => {
      try {
        const href = a.href;
        if (seen.has(href)) return;
        seen.add(href);
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = href;
        link.as = 'document';
        document.head.appendChild(link);
      } catch (e) {}
    };

    // Mobile : pointerdown (le doigt touche ≈ 80-120 ms avant le tap)
    document.addEventListener('pointerdown', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (isPrefetchable(a)) prefetch(a);
    }, { capture: true, passive: true });

    // Desktop : survol (120 ms de délai anti-fausse-manœuvre)
    document.addEventListener('mouseover', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (isPrefetchable(a)) {
        setTimeout(() => { if (a.isConnected && isPrefetchable(a)) prefetch(a); }, 120);
      }
    }, { capture: true, passive: true });
  }

  // ═══ 4. LANCEMENT ═══
  function boot() {
    injectInstallBanner();
    injectAnalytics();
    injectPrefetch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // ═══ 5. LOGS ═══
  window.addEventListener('online', () => console.log('[ARVEXA] En ligne'));
  window.addEventListener('offline', () => console.log('[ARVEXA] Hors ligne'));

  // ═══ 6. NETTOYAGE MANUEL (console) ═══
  window.arvexaClearSW = async () => {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        if (reg.scope && reg.scope.includes('firebase-cloud-messaging-push-scope')) continue;
        await reg.unregister();
      }
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
      console.log('[SW] Tout nettoyé. Recharge la page.');
    } catch (e) {
      console.error(e);
    }
  };
})();
