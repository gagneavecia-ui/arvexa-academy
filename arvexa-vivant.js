/* ═══════════════════════════════════════════════════════════════════
   ARVEXA SCHOOL — ARVEXA-VIVANT.JS — v8.80 (neutralisé)
   ═══════════════════════════════════════════════════════════════════
   Historique : chargeait le moteur de sons arvexa-sound.js (mascotte
   retirée en v1.4). Ce fichier n'existe plus : le charger provoquait
   une erreur 404 sur CHAQUE page (une requête morte qui ralentit
   l'ouverture). Le chargeur est donc devenu un no-op silencieux.
   Pour réactiver un moteur de sons un jour : créer arvexa-sound.js
   puis remettre l'appel load('arvexa-sound.js') ci-dessous.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__ARVEXA_VIVANT__) return;
  window.__ARVEXA_VIVANT__ = true;
  /* v8.80 — aucun chargement : rien à sonner, zéro requête morte. */
})();
