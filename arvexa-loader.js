/* ═══════════════════════════════════════════════════════════════════
   ARVEXA-LOADER.JS — ✅ v8.75 — CHARGEMENT UNIFIÉ (sans squelettes)
   ─────────────────────────────────────────────────────────────────
   Demande du propriétaire (v8.75) : « supprime toute trace de chargement
   squelette ; à la place tu me mets un autre chargement meilleur et
   adapté au site ; tout ce qui a besoin de chargement de données doit
   utiliser le nouveau chargement » + « les apparitions doivent être
   animées, pas brutalement, avec un peu d'animation pour donner la
   fluidité à l'apparence et au site ».

   SYSTÈME UNIQUE SUR TOUTES LES PAGES :
   1. ANNEAU DORÉ ARVEXA — remplace tous les squelettes :
      · écran de démarrage de page (#bootLoader) : anneau + logo + label ;
      · chargement de données DANS la page : anneau + label inline.
   2. APPARITIONS ANIMÉES : tout contenu révélé ou repeint monte en
      fondu (arvFadeUp .45 s, courbe douce) — jamais d'apparition sèche.
   3. API POUR LES PAGES :
      · ARVXLoader.html(label)      → markup du loader inline ;
      · ARVXLoader.show(el, label)  → affiche le loader dans un conteneur ;
      · ARVXLoader.animateIn(el)    → apparition animée d'un bloc peint ;
      · ARVXLoader.bootReplace()    → filet : remplace un squelette de
        démarrage oublié par l'anneau doré.
   Aucune dépendance. Script classique (sans attendre les modules).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.ARVXLoader) return;
  window.ARVXLOADER_VERSION = '1.0';

  var REDUCED = false;
  try { REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var CSS = [
    '/* ARVEXA LOADER v1.0 — chargement unifié v8.75 (sans squelettes) */',
    '.arvx-loader{display:flex;flex-direction:column;align-items:center;justify-content:center;',
    '  gap:12px;width:100%;box-sizing:border-box;padding:36px 16px;text-align:center;}',
    '.arvx-loader.arvx-tight{padding:18px 10px;gap:9px;}',
    '.arvx-ring{width:34px;height:34px;border-radius:50%;',
    '  border:3px solid rgba(224,184,74,.18);border-top-color:#E0B84A;',
    '  animation:arvxSpin .9s linear infinite;flex-shrink:0;}',
    '.arvx-loader.arvx-tight .arvx-ring{width:26px;height:26px;border-width:2.5px;}',
    '.arvx-label{font-size:12.5px;font-weight:600;letter-spacing:.02em;',
    '  color:var(--text-muted,#8C8577);animation:arvxLabelPulse 1.6s ease-in-out infinite;}',
    '/* écran de démarrage de page : anneau + logo + label */',
    '.arvx-boot{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;width:100%;}',
    '.arvx-boot .arvx-ring{width:46px;height:46px;border-width:3.5px;}',
    '.arvx-boot-word{font-family:\'Playfair Display\',Georgia,serif;font-size:20px;font-weight:700;',
    '  letter-spacing:2px;color:var(--text-light,#ECE7DC);}',
    '.arvx-boot-word em,.arvx-boot-word span{',
    '  background:linear-gradient(90deg,#B8860B,#E0B84A,#B8860B);',
    '  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;',
    '  font-style:italic;}',
    "/* points de chargement discrets (nom de profil dans l'en-tête) */",
    '.arvx-dots{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;}',
    '.arvx-dots i{width:5px;height:5px;border-radius:50%;background:#E0B84A;',
    '  animation:arvxDot 1.2s ease-in-out infinite;}',
    '.arvx-dots i:nth-child(2){animation-delay:.15s;}',
    '.arvx-dots i:nth-child(3){animation-delay:.3s;}',
    '/* ✅ v8.75 — APPARITIONS ANIMÉES (demande du propriétaire : « les',
    '   apparitions doivent être animées, pas brutalement ») : le contenu',
    '   révélé ou repeint monte en fondu — jamais d\u2019apparition sèche. */',
    '@keyframes arvFadeUp{from{opacity:0;transform:translateY(12px);}to{opacity:1;transform:translateY(0);}}',
    '.arv-anim-in{animation:arvFadeUp .45s cubic-bezier(.22,1,.36,1) both;}',
    'html.arv-revealed main{animation:arvFadeUp .5s cubic-bezier(.22,1,.36,1) both;}',
    '@keyframes arvxSpin{to{transform:rotate(360deg)}}',
    '@keyframes arvxLabelPulse{0%,100%{opacity:.55}50%{opacity:1}}',
    '@keyframes arvxDot{0%,100%{opacity:.35;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}',
    '@media (prefers-reduced-motion:reduce){',
    '  .arvx-ring,.arvx-label,.arvx-dots i{animation:none!important}',
    '  .arv-anim-in,html.arv-revealed main{animation:none!important}',
    '}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('arvexa-loader-style')) return;
    var st = document.createElement('style');
    st.id = 'arvexa-loader-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ── Markup du loader inline (remplace tout squelette) ── */
  function loaderHTML(label, tight) {
    return '<div class="arvx-loader' + (tight ? ' arvx-tight' : '') + '" role="status" aria-label="Chargement des données">' +
      '<div class="arvx-ring"></div>' +
      '<div class="arvx-label">' + (label || 'Chargement…') + '</div>' +
      '</div>';
  }

  /* ── Markup de l'écran de démarrage (anneau + logo + label) ── */
  function bootHTML(label) {
    return '<div class="arvx-boot" role="status" aria-label="Chargement de la page">' +
      '<div class="arvx-ring"></div>' +
      '<div class="arvx-boot-word">ARVEX<span>A</span> School</div>' +
      '<div class="arvx-label">' + (label || 'Chargement…') + '</div>' +
      '</div>';
  }

  /* ── Apparition animée d'un bloc (repeint / révélé) ── */
  function animateIn(el) {
    if (!el || REDUCED) return;
    try {
      el.classList.remove('arv-anim-in');
      void el.offsetWidth; /* reflow : rejoue l'animation */
      el.classList.add('arv-anim-in');
    } catch (e) {}
  }

  /* ── Filet : tout #bootLoader contenant encore un squelette .arv-sk
        reçoit l'anneau doré à la place (pages non migrées, bfcache…) ── */
  function bootReplace() {
    var boot = document.getElementById('bootLoader');
    if (!boot || boot.dataset.arvxLoaderDone === '1') return;
    var sk = boot.querySelector('.arv-sk');
    if (!sk) return;
    try {
      sk.parentNode && sk.parentNode.removeChild(sk);
      boot.insertAdjacentHTML('beforeend', bootHTML('Chargement…'));
    } catch (e) {}
    boot.dataset.arvxLoaderDone = '1';
  }

  /* ── Révélation animée : quand l'écran de démarrage disparaît
        (#bootLoader ou #appSplash), le contenu monte en fondu. ── */
  function markRevealed() {
    if (document.documentElement.classList.contains('arv-revealed')) return;
    document.documentElement.classList.add('arv-revealed');
  }
  function watchReveal() {
    /* événement standard émis par les pages à la levée de leur cache */
    document.addEventListener('arvexa:revealed', markRevealed);
    /* filets : splash d'accueil supprimé OU plus aucun écran de démarrage */
    var check = function () {
      if (!document.getElementById('bootLoader') && !document.getElementById('appSplash')) markRevealed();
    };
    try {
      var mo = new MutationObserver(check);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(check, 700);
    setTimeout(markRevealed, 4000); /* filet absolu : jamais bloqué */
  }

  function init() {
    injectCss();
    bootReplace();
    watchReveal();
    /* remplacements tardifs (contenu injecté après DOMContentLoaded) */
    setTimeout(bootReplace, 400);
    setTimeout(bootReplace, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* API publique */
  window.ARVXLoader = {
    html: loaderHTML,
    boot: bootHTML,
    show: function (el, label, tight) {
      if (!el) return;
      try { el.innerHTML = loaderHTML(label, tight); } catch (e) {}
    },
    animateIn: animateIn,
    bootReplace: bootReplace
  };
})();
