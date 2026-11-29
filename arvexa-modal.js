/* ================================================================
   ARVEXA MODAL v2.0 — v8.83
   Feuilles du bas : le DEMI SUPÉRIEUR de la feuille ferme au glisser.

   Historique des demandes du propriétaire :
   (v8.54a) trait du milieu qui ferme au glisser, uniforme partout.
   (v8.63a) ligne entière cliquable + fermeture animée.
   (v8.65a) ouverture « du bas vers le haut », fermeture lisse.
   (v8.75)  pop-ups CENTRÉS (premium, déconnexion, confirmations) :
            pas de poignée, croix réaffichée.
   (v8.82)  glisser-fermer réséqué à la poignée (4 px) — TROP strict :
            l'élève n'y arrive pas, la prise est trop petite.
   (v8.83)  « c'est uniquement la ligne qui ferme ; ce que je veux,
            c'est le demi de la page : en prenant celui du haut ça
            peut fermer » — comportement des feuilles des autres
            sites (Material Design 3 : la partie HAUTE de la feuille
            est la zone de geste, pas seulement le trait) :
              · la POIGNÉE ferme (comme avant) ;
              · l'EN-TÊTE (titre + sous-titre, .modal-head) ferme au
                glisser vers le bas ;
              · TOUT POINT de la MOITIÉ SUPÉRIEURE de la feuille qui
                n'est ni un bouton, ni un champ, ni une zone
                défilable ferme aussi au glisser ;
              · le TAP sur la ligne du haut (44 px) ferme toujours ;
              · le contenu défilable garde son défilement naturel :
                là où ça peut défiler, le doigt fait défiler (jamais
                de fermeture accidentelle).

   Fonctionnement v2.0 :
   1. OUVERTURE animée du bas vers le haut (CSS pur, rejouée à chaque
      affichage — identique v1.3).
   2. Croix masquées mais cliquables programmatiquement (identique).
   3. Poignée 44×4 + ZONE DE GESTE MOITIÉ HAUTE (nouveau) :
      décision au pointerdown —
        · refusé sur bouton/champ/liens/label/[role=button] ;
        · refusé à l'intérieur d'une zone défilable qui peut
          réellement défiler (scrollHeight > clientHeight) ;
        · accepté si y ≤ 55 % de la hauteur de la feuille ;
      sinon le doigt suit et la feuille descend — seuil de distance
      OU de vitesse → fermeture animée, sinon retour en douceur.
   4. FERMETURE animée « la feuille descend et disparaît » (280 ms)
      AVANT d'appeler la logique de la page (identique v1.3).
   5. ✅ NOUVEAU : touche Échap ferme la feuille visible la plus haute
      (si aucune autre logique n'a déjà traité l'événement).
   6. Détection automatique : modales présentes ET injectées plus tard
      (MutationObserver), sur toutes les pages qui chargent ce fichier.
   ================================================================ */
(function () {
  'use strict';

  if (window.__arvexaModalInit) return;
  window.__arvexaModalInit = true;
  window.ARVEXA_MODAL_VERSION = '2.0';

  var REDUCED = false;
  try { REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* Racines de modales recensées sur toutes les pages du site (v8.54a) */
  var ROOT_SELECTOR = [
    '.modal',
    '.modal-sheet',
    '.modal-confirm',
    '.arvexa-confirm-modal',
    '.arvexa-popup',
    '.picker-sheet'
  ].join(',');

  /* ✅ v8.75 — pop-ups CENTRÉS (dialogues) : aucune poignée, aucune zone
     de prise, aucune fermeture par glissement ; la croix de fermeture est
     réaffichée pour garder une sortie claire. */
  var EXCLUDE_SELECTOR = [
    '.arvexa-confirm-modal',   /* déconnexion + toutes confirmations */
    '.arvexa-popup',           /* pop-up premium universelle */
    '.modal-confirm',          /* confirmation de suppression (Résumé) */
    '#premiumModal .modal',    /* pop-up premium ARV (arv.html) */
    '#confirmModal .modal',    /* terminer le test (exam.html) + supprimer (exam-history) */
    '#resumeModal .modal',     /* test en cours détecté (exam.html) */
    '#notesModal .modal',      /* mes notes (lecture.html, dialogue centré) */
    '#detailModal .modal',     /* détail d'épreuve (exam-history, dialogue centré) */
    '#paymentModal .modal'     /* confirmation de paiement (abonnement) */
  ].join(',');

  var CLOSE_BTN_SELECTOR = '.modal-close, .arvexa-confirm-close, .picker-close';

  /* ✅ v2.0 — zone de geste REFUSÉE sur les éléments interactifs :
     boutons, champs, liens, labels, sélecteurs, rôles bouton. */
  var INTERACTIVE_SELECTOR = 'a, button, input, textarea, select, label, [role="button"], [data-acq-del]';

  var CSS = [
    '/* ARVEXA MODAL v2.0 — montée du bas + demi supérieur glissable (v8.83) */',
    '.modal-close, .arvexa-confirm-close, .picker-close { display: none !important; }',
    '',
    '/* OUVERTURE « du bas vers le haut » : la modale MONTE depuis le bas',
    '   de l\'écran (100 % → 0), rejouée à CHAQUE affichage. */',
    '@keyframes arvexaModalRise {',
    '  from { transform: translateY(100%); opacity: 0.25; }',
    '  55%  { opacity: 1; }',
    '  to   { transform: translateY(0);    opacity: 1; }',
    '}',
    '.modal, .modal-sheet, .modal-confirm, .arvexa-confirm-modal, .arvexa-popup, .picker-sheet {',
    '  animation: arvexaModalRise 0.36s cubic-bezier(0.22, 1, 0.36, 1) backwards !important;',
    '}',
    '@media (prefers-reduced-motion: reduce) {',
    '  .modal, .modal-sheet, .modal-confirm, .arvexa-confirm-modal, .arvexa-popup, .picker-sheet { animation: none !important; }',
    '}',
    '/* poignée 44×4 — reste le repère visuel et une prise fiable */',
    '.arvexa-modal-handle {',
    '  position: absolute; top: 8px; left: 50%; transform: translateX(-50%);',
    '  width: 44px; height: 4px; border-radius: 8px;',
    '  background: rgba(224, 184, 74, 0.35);',
    '  cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none;',
    '  z-index: 6;',
    '}',
    '.arvexa-modal-handle.arvexa-flow { position: static; transform: none; margin: 12px auto 2px; }',
    '.arvexa-modal-handle:active { cursor: grabbing; }',
    '/* ✅ v2.0 — l\'en-tête devient une prise de glissement (curseur) */',
    '.arvexa-modal-dragtop { cursor: grab; }',
    '.arvexa-modal-dragtop:active { cursor: grabbing; }',
    '/* zone pleine largeur du haut (44 px) : TAP = ferme, glisser = ferme */',
    '.arvexa-modal-tapzone {',
    '  position: absolute; top: 0; left: 0; right: 0; height: 44px;',
    '  cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none;',
    '  z-index: 5; background: transparent; border: none; padding: 0; margin: 0;',
    '}',
    '.arvexa-modal-tapzone:active { cursor: grabbing; }',
    '.arvexa-modal-pos { position: relative !important; }',
    '.arvexa-modal-dragging { transition: none !important; }',
    '.arvexa-modal-releasing { transition: transform 0.28s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.28s ease !important; }',
    '/* fermeture douce : la feuille descend et s\'estompe AVANT que la page',
    '   ne la referme — plus aucune disparition brutale. */',
    '.arvexa-modal-closing {',
    '  transition: transform 0.28s cubic-bezier(0.55, 0, 0.85, 0.45), opacity 0.28s ease !important;',
    '  transform: translateY(100%) !important;',
    '  opacity: 0 !important;',
    '  pointer-events: none !important;',
    '}',
    'html[data-theme="light"] .arvexa-modal-handle { background: rgba(154, 114, 9, 0.30); }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .arvexa-modal-releasing, .arvexa-modal-closing { transition: none !important; }',
    '}',
    '/* pop-ups centrés : la croix de fermeture est réaffichée */',
    '.arvexa-modal-nosheet .modal-close, .arvexa-modal-nosheet .arvexa-confirm-close {',
    '  display: flex !important;',
    '}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('arvexa-modal-style')) return;
    var style = document.createElement('style');
    style.id = 'arvexa-modal-style';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  /* ── Fermeture ANIMÉE : 1) animation de sortie, 2) logique de la page
        (croix cachée, clic overlay, ou Échap). Idempotent. ── */
  function closeModal(root) {
    if (!root || root.__arvexaClosing) return;
    root.__arvexaClosing = true;

    var finish = function () {
      root.__arvexaClosing = false;
      var btn = root.querySelector(CLOSE_BTN_SELECTOR);
      if (btn && document.contains(btn)) {
        btn.click();
        resetInline(root);
        return;
      }
      var overlay = root.parentElement;
      if (overlay && /modal-overlay|modal-backdrop|arvexa-confirm-overlay|arvexa-popup-overlay|picker-overlay/.test(overlay.className || '')) {
        overlay.click();
        resetInline(root);
        return;
      }
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      } catch (e) {}
      resetInline(root);
    };

    if (REDUCED) { finish(); return; }
    root.classList.add('arvexa-modal-closing');
    setTimeout(finish, 290);
  }

  function resetInline(root) {
    setTimeout(function () {
      root.style.transform = '';
      root.style.opacity = '';
      root.classList.remove('arvexa-modal-dragging', 'arvexa-modal-releasing', 'arvexa-modal-closing');
    }, 60);
  }

  /* ── ✅ v2.0 — une seule mécanique de glisser, attachée à UN élément,
        avec filtre de prise :
        · grip = la poignée → toujours draggable ;
        · zone (root) = la feuille entière → on décide au pointerdown
          (moitié haute, pas interactif, pas défilable). ──
     La garde se fait PAR ÉLÉMENT (el.__arvexaDragAttached). */
  function attachDrag(root, el, opts) {
    if (!el || el.__arvexaDragAttached) return;
    el.__arvexaDragAttached = true;
    var mode = (opts && opts.mode) || 'handle'; /* 'handle' | 'zone' */
    var sheet = root;

    var dragging = false, startY = 0, dy = 0, lastY = 0, lastT = 0, startT = 0, vel = 0;
    var activePointer = null;

    /* ✅ v2.0 — un défilement entre la cible et la feuille (SHEET INCLUS)
       qui n'est PAS en haut → le doigt doit défiler, pas fermer
       (pattern « overscroll-dismiss » : on ne ferme qu'en tirant depuis
       le haut du contenu). Reviens à scrollTop ≤ 2 → la fermeture
       redevient possible. */
    function insideScrollable(target) {
      var n = target;
      while (n && n.nodeType === 1) {
        try {
          var st = getComputedStyle(n);
          var oy = st.overflowY || '';
          if ((oy.indexOf('auto') !== -1 || oy.indexOf('scroll') !== -1 || oy === 'overlay')
              && n.scrollHeight > n.clientHeight + 4) {
            if (n.scrollTop > 2) return true; /* déjà défilé → laisser défiler */
          }
        } catch (e) {}
        if (n === sheet) break;
        n = n.parentElement;
      }
      return false;
    }

    function accept(e) {
      if (mode === 'handle') return true;
      var t = e.target;
      if (!t || t.nodeType !== 1) return false;
      if (t.closest(INTERACTIVE_SELECTOR)) return false;
      if (t.closest('.arvexa-modal-handle, .picker-handle')) return false; /* déjà géré */
      if (insideScrollable(t)) return false;
      var rect = sheet.getBoundingClientRect();
      if (!rect || !rect.height) return false;
      return (e.clientY - rect.top) <= rect.height * 0.55;
    }

    function onDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (!accept(e)) return;
      var t = e.target;
      if (t && t.closest && t.closest('a, button, input, textarea, select, label')) return;
      dragging = true; dy = 0;
      activePointer = e.pointerId;
      startY = lastY = e.clientY;
      lastT = startT = e.timeStamp || performance.now();
      vel = 0;
      if (!REDUCED) sheet.classList.add('arvexa-modal-dragging');
      try { if (el.setPointerCapture && e.pointerId !== undefined) el.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.cancelable && mode === 'handle') e.preventDefault();
    }

    function onMove(e) {
      if (!dragging) return;
      /* ✅ v2.0 — le doigt remonte (intention de DÉFILER) → on rend la main
         au navigateur : geste abandonné, capture relâchée, défilement naturel. */
      if (mode === 'zone' && e.clientY < startY) {
        dragging = false; activePointer = null;
        sheet.classList.remove('arvexa-modal-dragging');
        try { if (el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch (er) {}
        return;
      }
      dy = e.clientY - startY;
      if (dy < 0) dy = 0; /* on ne ferme QUE vers le bas */
      var dt = (e.timeStamp || performance.now()) - lastT;
      if (dt > 0) vel = (e.clientY - lastY) / dt;
      lastY = e.clientY; lastT = e.timeStamp || performance.now();
      if (!REDUCED) {
        sheet.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
        sheet.style.opacity = dy ? String(Math.max(0.72, 1 - dy / 700)) : '';
      }
      if (e.cancelable && dy > 6) e.preventDefault();
    }

    function onUp(e, cancelled) {
      if (!dragging) return;
      dragging = false; activePointer = null;
      var dt = (e && e.timeStamp ? e.timeStamp : performance.now()) - startT;
      /* TAP sur la zone du haut (44 px) = fermer ; glisser loin ou vite = fermer. */
      var inTopStrip = false;
      try {
        var rect = sheet.getBoundingClientRect();
        inTopStrip = (startY - rect.top) <= 44;
      } catch (er) {}
      var isTap = !cancelled && dy < 8 && dt < 500;
      var shouldClose = (isTap && (mode === 'handle' || inTopStrip))
        || (dy > 90 || (dy > 24 && vel > 0.5) || (REDUCED && dy > 40));
      if (REDUCED) {
        if (shouldClose) { closeModal(sheet); return; }
      } else {
        sheet.classList.remove('arvexa-modal-dragging');
        if (shouldClose) {
          closeModal(sheet);
          return;
        }
        sheet.classList.add('arvexa-modal-releasing');
        sheet.style.transform = '';
        sheet.style.opacity = '';
        setTimeout(function () {
          sheet.classList.remove('arvexa-modal-releasing');
        }, 300);
      }
      dy = 0;
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', function (e) { onUp(e, false); });
    el.addEventListener('pointercancel', function (e) { onUp(e, true); });
    el.addEventListener('lostpointercapture', function (e) { onUp(e, true); });
    /* ✅ tactile : pendant NOTRE glisser vers le bas, aucun défilement natif
       (passive:false → preventDefault réel). Une montée du doigt ne bloque
       rien — le contenu défile naturellement. */
    el.addEventListener('touchmove', function (e) {
      if (dragging && dy > 6 && e.cancelable) e.preventDefault();
    }, { passive: false });
  }

  /* ── Préparation d'une modale : poignée + zone de geste + croix
        masquée + gestes ── */
  function ensure(root) {
    if (!root || !document.contains(root)) return;
    if (root.__arvexaModalDone) return;
    root.__arvexaModalDone = true;

    /* ✅ v8.75 — pop-ups centrés : PAS de poignée ni de glissement. */
    try {
      if (root.matches && root.matches(EXCLUDE_SELECTOR)) {
        root.classList.add('arvexa-modal-nosheet');
        return;
      }
    } catch (e) {}

    /* poignée existante ? (sélecteur de pays de l'inscription = flux normal) */
    var grip = null;
    var kids = root.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i] && (kids[i].classList.contains('picker-handle') || kids[i].classList.contains('arvexa-modal-handle'))) {
        grip = kids[i];
        grip.classList.add('arvexa-modal-handle', 'arvexa-flow');
        break;
      }
    }

    var isFlow = !!grip;
    if (!grip) {
      grip = document.createElement('div');
      grip.className = 'arvexa-modal-handle';
      grip.setAttribute('aria-hidden', 'true');
      root.insertBefore(grip, root.firstChild);
    }
    if (getComputedStyle(root).position === 'static') root.classList.add('arvexa-modal-pos');

    /* ✅ v2.0 — zone de geste : la feuille ENTIÈRE écoute, mais on n'accepte
       la prise que sur la MOITIÉ SUPÉRIEURE (hors boutons, champs et zones
       défilables). La poignée garde son traitement dédié. */
    attachDrag(root, grip, { mode: 'handle' });
    attachDrag(root, root, { mode: 'zone' });
    if (!isFlow) {
      /* marqueur cursor pour l'en-tête (affinité de prise visible) */
      var head = root.querySelector('.modal-head, .picker-head, .arvexa-popup-head');
      if (head) head.classList.add('arvexa-modal-dragtop');
    }
  }

  function scanAll() {
    var roots = document.querySelectorAll(ROOT_SELECTOR);
    for (var i = 0; i < roots.length; i++) ensure(roots[i]);
  }

  /* ── Modales injectées plus tard (innerHTML, createElement…) ── */
  var pending = false;
  function scheduleScan() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      scanAll();
    });
  }

  function initObserver() {
    if (!window.MutationObserver) return;
    var obs = new MutationObserver(function (mutations) {
      for (var m = 0; m < mutations.length; m++) {
        var added = mutations[m].addedNodes;
        for (var i = 0; i < added.length; i++) {
          var n = added[i];
          if (!n || n.nodeType !== 1) continue;
          if (n.matches && n.matches(ROOT_SELECTOR)) ensure(n);
          else if (n.querySelector) {
            var found = n.querySelectorAll(ROOT_SELECTOR);
            if (found.length) scheduleScan();
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  /* ── ✅ v2.0 — Échap ferme la feuille visible la plus haute ── */
  function onEscape(e) {
    if (!e || e.key !== 'Escape') return;
    if (e.defaultPrevented) return; /* une page a déjà traité */
    var roots = document.querySelectorAll(ROOT_SELECTOR);
    var target = null;
    for (var i = roots.length - 1; i >= 0; i--) {
      var r = roots[i];
      if (r.__arvexaClosing) continue;
      try {
        var st = getComputedStyle(r);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        if (!r.offsetParent && st.position !== 'fixed') continue;
      } catch (er) { continue; }
      target = r;
      break;
    }
    if (target) {
      e.preventDefault();
      closeModal(target);
    }
  }

  function init() {
    injectCss();
    scanAll();
    initObserver();
    document.addEventListener('keydown', onEscape, true);
    /* filet : contenu injecté pendant les premières secondes */
    setTimeout(scanAll, 400);
    setTimeout(scanAll, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* API publique (diagnostic + tests) */
  window.ArvexaModal = {
    scan: scanAll,
    close: function (root) { closeModal(root); }
  };
})();
