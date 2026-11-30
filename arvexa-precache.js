// ================================================================
// ARVEXA-PRECACHE.JS — ✅ v8.91 NEUTRALISÉ
// ─────────────────────────────────────────────────────────────────
// Décision du propriétaire (v8.91) : suppression du Service Worker
// pour garantir des données TOUJOURS fraîches. Le précachage pilotait
// le SW (PRECACHE_PAGES) : il n'a plus aucun rôle.
// Ce fichier reste déployé comme coquille vide pour les navigateurs
// qui auraient encore une ancienne page en cache — il ne fait RIEN.
// ================================================================
(function () {
  'use strict';
  /* no-op volontaire — v8.91 sans Service Worker */
  try { if (typeof window.__arvexaReady === 'function') window.__arvexaReady('precache'); } catch (e) {}
  console.log('[ARVEXA] Précachage retiré (v8.91) — données toujours fraîches.');
})();
