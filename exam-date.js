/* ================================================================
   EXAM-DATE.JS — ARVEXA School (v8.80)
   Remplace l'ancien bac-date.js : date de la session d'examen
   national (label neutre), utilisée par le compte à rebours de
   l'accueil, le parcours et la page progression.
   ⚡ Modifier UNIQUEMENT ce fichier pour changer la date.
   ================================================================ */
(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════
     CONFIGURATION — prochaine session d'examen national
     month : 1 = janvier … 6 = juin ; day : 1 = 1er du mois.
     ══════════════════════════════════════════════════════════════ */
  window.ARVEXA_EXAM_DATE = {
    month: 6,
    day: 14,
    label: 'Examen national'
  };

  /* ══════════════════════════════════════════════════════════════
     UTILITAIRES — exposés globalement (API identique à l'ancien
     fichier pour les pages existantes, noms neutres).
     ══════════════════════════════════════════════════════════════ */

  /* Date de la prochaine session (Date JS, 9 h locale). */
  window.ARVEXA_getExamDate = function () {
    var cfg = window.ARVEXA_EXAM_DATE || { month: 6, day: 14 };
    var now = new Date();
    var y = now.getFullYear();
    var d = new Date(y, (cfg.month || 6) - 1, cfg.day || 14, 9, 0, 0);
    if (d.getTime() < now.getTime()) d = new Date(y + 1, (cfg.month || 6) - 1, cfg.day || 14, 9, 0, 0);
    return d;
  };

  /* Année de la session visée (nombre). */
  window.ARVEXA_getExamYear = function () {
    return window.ARVEXA_getExamDate().getFullYear();
  };

  /* Jours restants avant la session (entier ≥ 0). */
  window.ARVEXA_getExamDays = function () {
    return Math.max(0, Math.ceil((window.ARVEXA_getExamDate().getTime() - Date.now()) / 86400000));
  };
})();
