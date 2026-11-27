/* ═══════════════════════════════════════════════════════════════
   ARVEXA-LOADING-CAP.JS — ✅ v8.76 — VEILLEUR DE CHARGEMENT
   ─────────────────────────────────────────────────────────────────
   Demande du propriétaire (v8.76) : « si les données ne se présentent
   pas, le chargement ne disparaît pas ». L'ancien cap de 2 secondes
   (v8.73a), qui levait l'écran de chargement à time fixe, est SUPPRIMÉ.

   Nouveau rôle — AUCUNE levée forcée :
   1. La durée du chargement reste pilotée par les DONNÉES réelles de
      chaque page (portes ARVSkel + sortie vérifiée __arvexaBootHide).
   2. Après 18 s d'attente continue, une note douce apparaît SOUS le
      cercle : « Cela prend plus de temps que prévu — vérifie ta
      connexion internet… ». Le cercle continue de tourner et l'écran
      RESTE tant que les données ne sont pas affichées.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var HINT_MS = 18000;
  var hinted = false;

  var CSS = [
    '/* ARVEXA veilleur v8.76 — note douce pendant une attente longue */',
    '.arvx-hint{font-size:11.5px;font-weight:500;letter-spacing:.01em;',
    '  color:#8C8577;opacity:.9;margin-top:2px;max-width:260px;line-height:1.45;',
    '  animation:arvxHintIn .6s ease both;text-align:center;}',
    '@keyframes arvxHintIn{from{opacity:0;transform:translateY(5px)}to{opacity:.9;transform:translateY(0)}}',
    '@media (prefers-reduced-motion:reduce){.arvx-hint{animation:none!important}}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('arvexa-cap-style')) return;
    try {
      var st = document.createElement('style');
      st.id = 'arvexa-cap-style';
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
  }

  function bootStillWaiting() {
    var boot = null;
    try { boot = document.getElementById('bootLoader'); } catch (e) {}
    return !!(boot && boot.dataset.gone !== '1');
  }

  function addHint() {
    if (hinted) return;
    hinted = true;
    if (!bootStillWaiting()) return;
    injectCss();
    try {
      var boot = document.getElementById('bootLoader');
      var holder = boot.querySelector('.arvx-boot') || boot;
      if (holder.querySelector('.arvx-hint')) return;
      var h = document.createElement('div');
      h.className = 'arvx-hint';
      h.setAttribute('role', 'note');
      h.textContent = 'Cela prend plus de temps que prévu — vérifie ta connexion internet…';
      holder.appendChild(h);
    } catch (e) {}
  }

  function arm() {
    injectCss();
    setTimeout(function () { if (bootStillWaiting()) addHint(); }, HINT_MS);
    /* Retour bfcache : si l'écran de chargement est encore là, re-vérifie. */
    window.addEventListener('pageshow', function (ev) {
      if (ev && ev.persisted && bootStillWaiting()) addHint();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arm);
  } else {
    arm();
  }
})();
