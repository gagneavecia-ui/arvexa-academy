// ================================================================
// REGISTER-SW.JS — ARVEXA School — ✅ v9.7 SW RAPIDE + MISE À JOUR
// SILENCIEUSE AUTOMATIQUE
// ─────────────────────────────────────────────────────────────────
// Demande du propriétaire (v9.6) : « les pages étaient plus rapides avec
// le SW ; on le remet, mais dès qu'il y a une mise à jour elle s'adapte
// directement SANS que l'utilisateur ne le sache — actualisation en
// arrière-plan, sans erreurs ni répétitions. »
// ─────────────────────────────────────────────────────────────────
// CE QUE FAIT CE FICHIER :
//   1. ENREGISTRE le Service Worker v9.7 (rapide + toujours frais).
//   2. MISE À JOUR TRANSPARENTE :
//      · le SW se réveille à chaque retour sur le site (visibilitychange,
//        toutes les 10 min pendant l'usage, une fois par heure) ;
//      · dès qu'une nouvelle version est installée, elle prend le
//        contrôle IMMÉDIATEMENT (SKIP_WAITING, aucun bouton) ;
//      · la page courante se recharge UNE SEULE FOIS, silencieusement,
//        pour peindre la nouvelle version — protégé contre les boucles
//        (garde par version) et jamais pendant que l'élève tape du
//        texte ou remplit un champ.
//   3. Filet anti-anciennes versions : les marqueurs de l'ancienne
//      génération (toast « nouvelle version ») sont supprimés.
// CE QUI RESTE (qualité conservée) :
//   • Barrière d'installation PWA (beforeinstallprompt) + bannière
//   • analytics.js
//   • PRÉCHARGEMENT FLUIDE des liens (pointerdown/survol)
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

  // ═══ 1. ENREGISTREMENT SW + MISE À JOUR SILENCIEUSE ═══
  if ('serviceWorker' in navigator) {

    /* Marqueurs de l'ancienne génération (toast) : purgés une bonne fois */
    try {
      localStorage.removeItem('arvexa-sw-version-toast');
      localStorage.removeItem('arvexa-sw-version');
    } catch (e) {}

    /* ── Recharge silencieux (une fois par version, jamais en boucle) ── */
    let pendingUpdate = false;
    let reloading = false;

    function lswVersionApplied() {
      try { return localStorage.getItem('arvexa-sw-applied'); } catch (e) { return null; }
    }
    function markVersionApplied(v) {
      try { localStorage.setItem('arvexa-sw-applied', String(v || '')); } catch (e) {}
    }

    /* L'élève est-il en train de taper / concentré sur un champ ?
       → on repousse le rechargede quelques secondes plutôt que de le
       casser au milieu d'une frappe. */
    function userIsTyping() {
      try {
        const el = document.activeElement;
        if (!el) return false;
        const tag = String(el.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
      } catch (e) { return false; }
    }

    function silentReload(version) {
      if (reloading) return;
      /* Garde anti-boucle : ce rechargement n'a déjà été fait pour CETTE version ? */
      const applied = lswVersionApplied();
      try {
        if (applied && version && applied === version) return;
      } catch (e) {}
      if (document.visibilityState !== 'visible') return; /* page en fond : la prochaine visite sera déjà à jour */
      if (userIsTyping()) {
        setTimeout(() => silentReload(version), 4000); /* on laisse finir la frappe */
        return;
      }
      reloading = true;
      markVersionApplied(version || lswVersionApplied());
      try {
        /* Rechargement propre : bfcache neutralisé par pageshow de arvexa-spa.js */
        window.location.reload();
      } catch (e) { reloading = false; }
    }

    /* Filet 1 : le nouveau SW prend le contrôle PENDANT la session */
    try {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!pendingUpdate) return;
        pendingUpdate = false;
        setTimeout(() => silentReload(lswVersionApplied() || 'arvexa-fast-v9.7'), 500);
      });
    } catch (e) {}

    /* Filet 2 : le SW notifie son activation (post-claim) — on note la
       version APPLIQUÉE pour l'anti-boucle. AUCUN toast : la mise à jour
       doit être invisible. */
    try {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.type !== 'SW_ACTIVATED' || !data.version) return;
        const known = lswVersionApplied();
        markVersionApplied(data.version);
        if (known && known !== data.version && pendingUpdate) {
          pendingUpdate = false;
          setTimeout(() => silentReload(data.version), 500);
        }
      });
    } catch (e) {}

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('service-worker.js', {
          scope: './',
          updateViaCache: 'none'
        })
        .then((registration) => {
          console.log('[SW] Enregistré. Scope:', registration.scope);

          // Un nouveau SW attend déjà au chargement → il prend le contrôle tout de suite
          if (registration.waiting && navigator.serviceWorker.controller) {
            pendingUpdate = true;
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          }

          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // ⚡ Nouvelle version détectée → application IMMÉDIATE et silencieuse
                pendingUpdate = true;
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });

          // Le SW v9.7 fait déjà skipWaiting à l'install ; ce second filet
          // ne sert qu'aux navigateurs qui ne l'ont pas encore appliqué.
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!pendingUpdate) return;
            pendingUpdate = false;
            setTimeout(() => silentReload('arvexa-fast-v9.7'), 500);
          });

          // Réveil régulier : le SW est vérifié à chaque retour sur le site
          // et toutes les 10 minutes pendant l'usage → l'élève voit les
          // modifications dès sa navigation suivante, sans jamais rien faire.
          setInterval(() => {
            if (document.visibilityState === 'visible') {
              registration.update().catch(() => {});
            }
          }, 10 * 60 * 1000);

          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              registration.update().catch(() => {});
            }
          });
        })
        .catch((error) => {
          console.warn('[SW] Erreur:', error.message);
        });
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
  window.addEventListener('online', () => console.log('[SW] En ligne'));
  window.addEventListener('offline', () => console.log('[SW] Hors ligne'));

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
