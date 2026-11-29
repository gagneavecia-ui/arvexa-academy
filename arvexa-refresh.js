/* ═══════════════════════════════════════════════════════════════════
   ARVEXA — ARVEXA-REFRESH.JS (✅ v8.82 — NOUVEAU)
   BOUTON ↻ RAFFRAÎCHIR UNIVERSAL — fiable sur TOUTES les pages.
   ═══════════════════════════════════════════════════════════════════
   Demande du propriétaire : « le bouton de rafraîchissement de chaque
   page — il y a d'autres pages ça ne fonctionne pas, ça ne rafraîchit
   pas les pages — tu le rends fonctionnel et fiable ».

   CONSTAT : le bouton #refreshBtn existe sur ~23 pages mais n'était
   réellement branché que sur 9 d'entre elles — ailleurs il était mort.

   FONCTIONNEMENT (un seul modèle partout) :
   1. La page définit window.__arvexaRefresh = async () => {…} quand elle
      a un rafraîchissement SPÉCIFIQUE (marketplace : solde + bibliothèque ;
      flashcards : cours + solde ; Résumé : caches + vue courante…).
      → le clic exécute CE hook (avec animation ↻, min 450 ms).
   2. Sans hook → repli UNIVERSEL fiable :
      · SPA active → la page est ré-adoptée (arvexa-spa.js) : le contenu
        et les scripts repartent à neuf = données rechargées, sans écran
        blanc, transition fluide conservée ;
      · sinon (page hors SPA) → location.reload().
   3. Un seul déclenchement par clic (busy), aucune page où le bouton
      reste mort, aucune double exécution.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__ARVEXA_REFRESH__) return;
  window.__ARVEXA_REFRESH__ = true;
  window.ARVEXA_REFRESH = { version: '1.0', run: run };

  var busy = false;
  var activeBtn = null;

  function spin(on) {
    var btn = activeBtn;
    if (!btn) return;
    try {
      var icon = btn.querySelector('i');
      if (icon) icon.classList.toggle('fa-spin', !!on);
      btn.style.pointerEvents = on ? 'none' : '';
      btn.style.opacity = on ? '.65' : '';
    } catch (e) {}
  }

  function run() {
    if (busy) return Promise.resolve();
    busy = true;
    spin(true);
    var minDelay = new Promise(function (r) { setTimeout(r, 450); });
    var work;
    try {
      if (typeof window.__arvexaRefresh === 'function') {
        work = Promise.resolve(window.__arvexaRefresh());
      } else if (window.__ARV_SPA__ && window.__ARV_SPA__.navigate &&
                 document.documentElement.getAttribute('data-arv-spa') === '1') {
        /* repli universel : la page se ré-adopte (scripts réexécutés =
           données rechargées), transition fluide, pas de coupure */
        work = Promise.resolve(window.__ARV_SPA__.navigate(location.pathname + location.search));
      } else {
        work = new Promise(function (r) { setTimeout(function () { window.location.reload(); }, 60); });
      }
    } catch (e) {
      work = Promise.resolve();
    }
    return Promise.all([work.catch(function () {}), minDelay]).then(function () {
      spin(false);
      busy = false;
    });
  }

  /* Interception CAPTURE : passe avant les handlers historiques des pages
     pour garantir un comportement unique — les pages converties au modèle
     __arvexaRefresh continuent de fonctionner via le hook ci-dessus. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('#refreshBtn') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    activeBtn = btn;
    run();
  }, true);
})();
