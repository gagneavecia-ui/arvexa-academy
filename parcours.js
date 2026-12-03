/* ================================================================
   parcours.js v2.0 — ARVEXA School — MODÈLE A « Ton parcours vers la réussite »
   - Données : parcours.json (généré au build, plan indicatif)
   - Progression : localStorage « arv-parcours-v1 » (étapes validées)
     + auto-détection des chapitres lus via « arvexa_read_parts »
   - ✅ v8.51a — S'affiche UNIQUEMENT sur index.html (#parcoursCard) :
     la carte est EN DUR dans le HTML et cette librairie ne fait que
     METTRE À JOUR ses valeurs (aucune reconstruction du DOM). L'ancienne
     page parcours.html est supprimée (fusionnée dans progression.html) ;
     renderPage() ne tourne que si un #pcApp existe (aucun aujourd'hui).
   ================================================================ */
(function () {
  'use strict';

  var STORE = 'arv-parcours-v1';
  var READ_KEY = 'arvexa_read_parts';

  /* ---------- CSS injecté (carte d'accueil) ---------- */
  var CSS = [
    '.parcours-card{--pc-b:var(--accent-bright,#E0B84A);position:relative;overflow:hidden}',
    '.pc-wrap{font-family:Inter,sans-serif}',
    '.pc-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}',
    '.pc-badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;letter-spacing:.4px;text-transform:uppercase;color:var(--pc-b);background:rgba(var(--rgb-soft,224,184,74),.10);border:1px solid rgba(var(--rgb-soft,224,184,74),.25);padding:6px 12px;border-radius:999px}',
    '.pc-week{margin-left:auto;font-size:12px;color:var(--text-dim,#8A8A7A)}',
    '.pc-subject{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#0A0A0A;padding:6px 14px;border-radius:999px}',
    '.pc-title{font-family:\'Playfair Display\',serif;font-size:26px;font-weight:700;color:var(--text-light,#F5F0E8);line-height:1.25;margin:12px 0 6px;overflow-wrap:anywhere}',
    '.pc-meta{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--text-dim,#8A8A7A);margin-bottom:16px}',
    '.pc-meta i{color:var(--pc-b)}',
    '.pc-bar{height:10px;border-radius:999px;background:var(--bg-surface,#141414);overflow:hidden;margin-bottom:8px}',
    '.pc-bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent,#B8860B),var(--accent-bright,#E0B84A));transition:width .5s ease}',
    '.pc-stats{display:flex;justify-content:space-between;font-size:13px;color:var(--text-dim,#8A8A7A);margin-bottom:18px;gap:8px;flex-wrap:wrap}',
    '.pc-stats strong{color:var(--text-light,#F5F0E8)}',
    '.pc-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}',
    '.pc-btn{display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px;text-decoration:none;border:none;cursor:pointer}',
    '.pc-btn-main{background:linear-gradient(135deg,var(--accent-bright,#E0B84A),var(--accent,#B8860B));color:var(--on-gold,#0A0A0A);box-shadow:0 6px 18px rgba(184,134,11,.25)}',
    '.pc-btn-ghost{background:var(--bg-surface,#141414);color:var(--text-light,#F5F0E8);border:1px solid rgba(255,255,255,.12)}',
    '.pc-links{margin-top:14px;font-size:13px}',
    '.pc-links a{color:var(--text-dim,#8A8A7A);text-decoration:none}',
    '.pc-links a:hover{color:var(--pc-b)}',
    '.pc-done-note{display:inline-flex;align-items:center;gap:8px;color:#7AE04A;font-weight:600}',
    '.pc-class{display:inline-flex;align-items:center;gap:7px;font-size:13px;color:var(--text-dim,#8A8A7A);margin:2px 0 12px}',
    '.pc-class i{color:var(--pc-b)}',
    '.pc-class strong{color:var(--text-light,#F5F0E8);font-weight:600}',
    '.pc-hero .pc-class{margin:0 0 6px}',
    /* ✅ v8.46a — CARTE INTELLIGENTE de l\'accueil : PLUS PETITE, MOINS
       D\'ÉLÉMENTS, PLUS MAGNIFIQUE (demande propriétaire : « tu l\'as rendu un
       peu comme basique donc rend le plus petit moins d\'éléments et plus
       magnifique »). UNE ligne d\'en-tête (parcours + objectif), UNE phrase fine,
       UNE ligne métrique (temps + trait de progression + %), UNE action.
       Fini les 3 boîtes de statistiques — le luxe est dans la sobriété. */
    '.ps-wrap{display:flex;flex-direction:column;gap:9px;cursor:pointer}',
    '.ps-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '.ps-title{display:inline-flex;align-items:center;gap:7px;font-size:10.5px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:var(--text-dim,#8A8A7A)}',
    '.ps-title i{color:var(--accent-bright,#E0B84A);font-size:11px}',
    '.ps-exam{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;letter-spacing:.5px;color:var(--accent-bright,#E0B84A);background:rgba(var(--rgb-soft,224,184,74),.10);border:1px solid rgba(var(--rgb-soft,224,184,74),.22);padding:3px 9px;border-radius:999px;white-space:nowrap}',
    '.ps-phrase{font-size:13.5px;font-weight:600;line-height:1.5;color:var(--text-light,#F5F0E8);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
    '.ps-phrase em{font-style:normal;color:var(--accent-bright,#E0B84A);font-weight:700}',
    '.ps-meta{display:flex;align-items:center;gap:9px}',
    '.ps-time{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;color:var(--text-dim,#8A8A7A);white-space:nowrap}',
    '.ps-time i{color:var(--accent-bright,#E0B84A);font-size:10.5px}',
    '.ps-bar{flex:1;height:4px;border-radius:999px;background:var(--bg-surface,#141414);overflow:hidden}',
    '.ps-bar-fill{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent,#B8860B),var(--accent-bright,#E0B84A));transition:width .5s ease;box-shadow:0 0 8px rgba(224,184,74,.35)}',
    '.ps-pct{font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--accent-bright,#E0B84A);min-width:30px;text-align:right}',
    '.ps-cta{display:flex;align-items:center;gap:9px;font-size:12.5px;font-weight:700;color:var(--text-light,#F5F0E8);background:linear-gradient(135deg,rgba(var(--rgb-soft,224,184,74),.14),rgba(var(--rgb-soft,224,184,74),.07));border:1px solid rgba(var(--rgb-soft,224,184,74),.28);border-radius:999px;padding:9px 14px;transition:transform .2s ease,background .2s ease;overflow:hidden;white-space:nowrap}',
    '.ps-cta > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ps-cta i{margin-left:auto;color:var(--accent-bright,#E0B84A);flex-shrink:0}',
    '.ps-wrap:active .ps-cta{transform:scale(.985);background:rgba(var(--rgb-soft,224,184,74),.18)}',
    '@media (max-width:560px){.pc-title{font-size:21px}.pc-btn{width:100%;justify-content:center}}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('pc-style')) return;
    var s = document.createElement('style');
    s.id = 'pc-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- données ---------- */
  var M = null;            // manifest
  var validated = {};      // numéro d'étape -> true (validation manuelle)
  var readParts = {};      // "subject_idx" -> {section lue -> true}

  function loadLocal() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || '{}');
      validated = raw.validated || {};
    } catch (e) { validated = {}; }
    try {
      var parts = JSON.parse(localStorage.getItem(READ_KEY) || '[]') || [];
      readParts = {};
      parts.forEach(function (k) {
        var pp = String(k).split('_');
        if (pp.length >= 3) {
          var key = pp[0] + '_' + pp[1];
          (readParts[key] = readParts[key] || {})[pp.slice(2).join('_')] = true;
        }
      });
    } catch (e) { readParts = {}; }
  }

  function saveValidated() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ validated: validated }));
    } catch (e) { /* quota */ }
  }

  function readCount(step) {
    var s = readParts[step.subject + '_' + step.chapterIdx];
    return s ? Object.keys(s).length : 0;
  }

  function status(step) {
    if (validated[step.n] || (step.totalSections && readCount(step) >= step.totalSections)) return 'done';
    if (readCount(step) > 0) return 'started';
    return 'todo';
  }

  function doneCount() {
    return M.steps.filter(function (s) { return status(s) === 'done'; }).length;
  }

  /* ---------- helpers ---------- */
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function chapterLink(step) {
    // ✅ v8.50a — pages matières/chapitres déconnectées : le plan renvoie
    // vers la page Résumé (cahier IA), nouvelle porte d'entrée du contenu.
    return 'arv-progress.html';
  }

  function daysToExam() {
    try {
      if (window.ARVEXA_getExamDate) {
        return Math.max(0, Math.ceil((window.ARVEXA_getExamDate() - Date.now()) / 86400000));
      }
    } catch (e) { /* fallback */ }
    if (M && M.examDate) {
      var d = new Date(M.examDate + 'T09:00:00');
      return Math.max(0, Math.ceil((d - Date.now()) / 86400000));
    }
    return null;
  }

  function fmtDate(iso) {
    try {
      return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    } catch (e) { return iso; }
  }

  /* ✅ v8.34 — la VRAIE classe complète de l'élève (index.html publie
     window.ARVEXA_USER_PROFILE + l'événement « arvexa:profile ») :
     « Terminale C », « Troisième », « Bac Pro comptabilité »… */
  function classLineHtml() {
    var c = '';
    try {
      var up = window.ARVEXA_USER_PROFILE || {};
      var CL = window.ARVEXA_CLASSES;
      if (CL && (up.classId || up.customClass)) {
        c = CL.full(up.classId, up.customClass, up.series) || '';
      }
    } catch (e) { c = ''; }
    return c
      ? '<div class="pc-class"><i class="fas fa-graduation-cap"></i> Ta classe : <strong>' + esc(c) + '</strong></div>'
      : '';
  }

  function currentStep() {
    for (var i = 0; i < M.steps.length; i++) {
      if (status(M.steps[i]) !== 'done') return M.steps[i];
    }
    return null; // parcours terminé
  }

  /* ---------- carte « étape » (réutilisée index + page) ---------- */
  function stepCardHtml(step) {
    var st = status(step);
    var pct = Math.round(doneCount() / M.steps.length * 100);
    var subj = M.subjects[step.subject] || {};
    var finish = M.finishDate ? fmtDate(M.finishDate) : '';
    var d = daysToExam();
    var head = st === 'done'
      ? '<span class="pc-done-note"><i class="fas fa-circle-check"></i> Chapitre maîtrisé</span>'
      : '<span class="pc-badge"><i class="fas fa-route"></i> Étape ' + step.n + ' / ' + M.steps.length + '</span>'
        + '<span class="pc-week">Semaine ' + step.week + ' · ' + fmtDate(step.dateStart) + ' → ' + fmtDate(step.dateEnd) + '</span>';
    var action = st === 'done'
      ? '<button class="pc-btn pc-btn-ghost" data-pc-unvalidate="' + step.n + '"><i class="fas fa-rotate-left"></i> Reprendre cette étape</button>'
      : '<a class="pc-btn pc-btn-main" href="' + chapterLink(step) + '"><i class="fas fa-play"></i> ' + (st === 'started' ? 'Reprendre ce chapitre' : 'Commencer ce chapitre') + '</a>'
        + '<button class="pc-btn pc-btn-ghost" data-pc-validate="' + step.n + '"><i class="fas fa-circle-check"></i> Je valide cette étape</button>';
    return ''
      + '<div class="pc-top">' + head + '</div>'
      + '<span class="pc-subject" style="background:' + subj.color + '"><i class="fas ' + subj.icon + '"></i> ' + esc(subj.label) + '</span>'
      + '<div class="pc-title">' + esc(step.title) + '</div>'
      + classLineHtml()
      + '<div class="pc-meta">'
      +   '<span><i class="fas fa-clock"></i> ~' + step.durationMin + ' min</span>'
      +   '<span><i class="fas fa-list-check"></i> ' + step.totalSections + ' sections</span>'
      +   (d != null && hasExamSafe() ? '<span><i class="fas fa-flag-checkered"></i> ' + esc(goalTargetSafe()) + ' dans ' + d + ' j</span>' : '')
      + '</div>'
      + '<div class="pc-bar"><div class="pc-bar-fill" style="width:' + pct + '%"></div></div>'
      + '<div class="pc-stats"><span><strong>' + doneCount() + '</strong> / ' + M.steps.length + ' étapes</span>'
      +   '<span><strong>' + pct + '%</strong> du parcours</span>'
      +   (finish ? '<span>Fin prévue : <strong>' + finish + '</strong></span>' : '')
      + '</div>'
      + '<div class="pc-actions">' + action + '</div>'
      + '<div class="pc-links"><a href="progression.html"><i class="fas fa-chart-line"></i> Voir ma progression</a>'
      +   ' &nbsp;·&nbsp; <a href="arv-progress.html"><i class="fas fa-book"></i> Toutes les matières</a></div>';
  }

  function doneBannerHtml() {
    return '<div class="pc-top"><span class="pc-badge"><i class="fas fa-trophy"></i> Parcours terminé</span></div>'
      + '<div class="pc-title">Les 57 chapitres sont maîtrisés !</div>'
      + classLineHtml()
      + '<div class="pc-meta">'
      +   (hasExamSafe() && daysToExam() != null
      ?     '<span><i class="fas fa-stopwatch"></i> Il reste ' + daysToExam() + ' jours avant ' + esc(goalTargetSafe()) + ' : passe dans Test moi.</span>'
      :     '<span><i class="fas fa-stopwatch"></i> Passe dans Test moi pour t\'entraîner sur toutes tes matières.</span>')
      + '</div>'
      + '<div class="pc-actions"><a class="pc-btn pc-btn-main" href="exam.html"><i class="fas fa-stopwatch"></i> Test moi</a>'
      + '<a class="pc-btn pc-btn-ghost" href="progression.html"><i class="fas fa-chart-line"></i> Voir ma progression</a></div>';
  }

  /* ---------- rendu index ---------- */
  // ✅ v8.43 — CARTE INTELLIGENTE « Ton parcours vers la réussite » : simple et
  // luxueuse. La carte COMPARE le temps passé entre les chapitres/sections
  // (getSmartCard — instantané depuis le cache, puis frais) et détecte la
  // LACUNE ; au toucher, elle mène DIRECTEMENT au chapitre concerné
  // (demande propriétaire : « il compare les temps entre les différentes
  // chapitres et sections qu'on a passés, en fonction de ce temps il
  // déterminera là où l'utilisateur a des lacunes, et quand l'utilisateur
  // touche la carte il mène directement au chapitre concerné »).
  var SMART_CACHE_KEY = 'arv_smart_cache_v1';
  var DASH_CACHE_KEY = 'arvexa_dash_cache_v1'; // écrit par la page Résumé (bloc smart v8.43)

  /* ✅ v8.63a — garde anti-croisement par compte : le cache de la carte
     intelligente est estampillé uid ; un cache d'un AUTRE compte n'est
     jamais adopté (les vraies données arrivent de Firebase). */
  function __smartUid() {
    try {
      if (window.__ARVEXA_CURRENT_UID) return window.__ARVEXA_CURRENT_UID;
      var s = JSON.parse(localStorage.getItem('arvexa_session') || 'null');
      return (s && s.uid) || '';
    } catch (e) { return ''; }
  }

  function readSmartCache() {
    var uid = __smartUid();
    try {
      var d = JSON.parse(localStorage.getItem(SMART_CACHE_KEY) || 'null');
      if (d && d.success && d.study && (!uid || !d._uid || d._uid === uid)) return d;
    } catch (e) {}
    try {
      var dash = JSON.parse(localStorage.getItem(DASH_CACHE_KEY) || 'null');
      if (dash && dash._uid && uid && dash._uid !== uid) dash = null;
      if (dash && dash.smart && dash.subjects) {
        return { success: true, study: dash.smart.study || dash.studyTime, summary: dash.summary, subjects: dash.subjects, lacune: dash.smart.lacune || null };
      }
    } catch (e) {}
    return null;
  }

  function fetchSmart() {
    if (typeof window.__arvexaGetIdToken !== 'function') return Promise.resolve(null);
    return Promise.resolve()
      .then(function () { return window.__arvexaGetIdToken(); })
      .then(function (token) {
        if (!token) return null;
        return fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
          body: JSON.stringify({ action: 'getSmartCard' })
        });
      })
      .then(function (r) { return r ? r.json() : null; })
      .then(function (data) {
        if (data && data.success && data.study) {
          try {
            localStorage.setItem(SMART_CACHE_KEY, JSON.stringify({
              at: Date.now(), success: true, _uid: __smartUid(),
              study: data.study, summary: data.summary,
              subjects: data.subjects, lacune: data.lacune,
              streak: data.streak || null
            }));
          } catch (e) {}
          renderIndexCard();
          return data;
        }
        return null;
      })
      .catch(function () { return null; });
  }

  function fmtMinLocal(m) {
    m = Math.max(0, Math.round(Number(m) || 0));
    if (m < 1) return '0 min';
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return r === 0 ? h + ' h' : h + ' h ' + (r < 10 ? '0' : '') + r;
  }

  function smartPhrase(d) {
    var subjects = (d && Array.isArray(d.subjects) ? d.subjects : [])
      .filter(function (s) { return (s.sectionsCount || 0) > 0; })
      .slice()
      .sort(function (a, b) { return (b.minutes || 0) - (a.minutes || 0); });
    var nS = (d && d.summary && d.summary.totalSections) || 0;
    if (subjects.length === 0 || nS === 0) {
      return { html: 'Ajoute ton premier cours dans <em>Résumé</em> — l\'IA le classe pour toi.', cta: 'Ouvrir le Résumé', href: 'arv-progress.html' };
    }
    var top = subjects[0];
    var lac = d.lacune || null;
    // ✅ v8.61a — PRÉCISION : quand la carte intelligente connaît la
    // SECTION exacte à travailler (sectionId renvoyé par getSmartCard),
    // la cta ouvre DIRECTEMENT cette section — plus de clics en trop,
    // plus d'ambiguïté sur le choix matière/chapitre/section.
    var lacHref = null;
    if (lac && lac.subject && lac.id) {
      lacHref = (lac.sectionId)
        ? 'arv-progress.html#/section/' + lac.subject + '/' + lac.id + '/' + lac.sectionId
        : 'arv-progress.html#/chapter/' + lac.subject + '/' + lac.id;
    }
    var lacCta = lac ? ('Reprendre ' + (lac.sectionTitle || lac.title)) : '';
    // ✅ v8.46a — phrases COURTES (carte plus petite, moins d\'éléments) :
    // l\'essentiel tient en 1-2 lignes, la cta porte l\'action précise.
    if (lac && lac.subject && lac.id) {
      if ((lac.studyMinutes || 0) < 5) {
        return {
          html: 'Ton temps va surtout à ' + esc(top.label) + ' — <em>' + esc(lac.title) + '</em> attend encore : c\'est ta lacune du moment.',
          cta: lacCta,
          href: lacHref
        };
      }
      return {
        html: '<em>' + esc(lac.title) + '</em> en ' + esc(lac.subjectLabel) + ' est ta lacune — ' + esc(fmtMinLocal(lac.studyMinutes)) + ' pour ' + lac.sectionsCount + ' section' + (lac.sectionsCount > 1 ? 's' : '') + '. Un point à revoir.',
        cta: lacCta,
        href: lacHref
      };
    }
    return { html: 'Temps bien réparti sur ' + subjects.length + ' matière' + (subjects.length > 1 ? 's' : '') + ' — chaque chapitre compte.', cta: 'Ouvrir le Résumé', href: 'arv-progress.html' };
  }

  /* ✅ v8.51a — CARTE EN DUR : la carte « Ton parcours » de l'index est
     ÉCRITE STATIQUEMENT dans index.html (squelette + styles ps-*). Cette
     fonction ne RECONSTRUIT plus jamais le DOM : elle MET À JOUR les
     valeurs du squelette (puce examen, phrase, temps, trait, %, cta) —
     plus aucun re-rendu visible, la carte ne « charge » plus. Les données
     restent vivantes : cache local puis getSmartCard (Firebase) en fond. */
  var __psHref = 'arv-progress.html';

  /* ✅ cible adaptative de la carte (multi-niveaux) :
     « ton examen national » (Terminale), « le BEPC » (3ᵉ/4ᵉ), « ta licence » (L1-L3),
     « ton objectif » (6ᵉ/5ᵉ/classe libre) — via arvexa-classes.js. */
  function goalTargetSafe() {
    try {
      var CL = window.ARVEXA_CLASSES;
      var up = window.ARVEXA_USER_PROFILE || {};
      if (CL && CL.goalTarget && (up.classId || up.customClass)) return CL.goalTarget(up.classId);
    } catch (e) {}
    return 'ton objectif';
  }

  /* ✅ v8.82 — la puce de droite affiche la CLASSE de l'élève (demande
     propriétaire : « au lieu de mettre l'objectif on va décrire la classe »). */
  function classLabelSafe() {
    try {
      var CL = window.ARVEXA_CLASSES;
      var up = window.ARVEXA_USER_PROFILE || {};
      if (CL && CL.full && (up.classId || up.customClass)) {
        return CL.full(up.classId, up.customClass || '', up.series || '');
      }
    } catch (e) {}
    return 'Ta classe';
  }

  /* ✅ v8.55a — garde « examen national » : TRUE seulement pour les
     classes qui ont un vrai examen national — même logique que la
     carte intelligente (isLegacy + exam). Évite tout compte à rebours hors examen
     pour une licence, une 6ᵉ ou une classe libre. */
  function hasExamSafe() {
    try {
      var CLx = window.ARVEXA_CLASSES;
      var uPx = window.ARVEXA_USER_PROFILE || {};
      if (CLx && uPx.classId) return (CLx.isLegacy && CLx.isLegacy(uPx.classId)) ? true : !!CLx.exam(uPx.classId);
    } catch (e) {}
    return true;
  }

  /* ✅ v9.7 — INSTANTANÉ DE PEINTURE (carte « FIXE ») — demande du
     propriétaire : « la carte ton parcours, à chaque fois qu'on revient à
     l'accueil ça se charge ; on va rendre la carte fixe, ça ne bouge pas —
     mais les données changent bien sûr ».
     PRINCIPE : chaque peinture mémorise le rendu EXACT (chaînes déjà
     calculées). Au retour sur l'accueil — chargement complet OU navigation
     SPA — un script inline de index.html applique cet instantané PENDANT
     le parse du body : la carte naît avec ses vraies valeurs (plus jamais
     « Ton parcours se prépare… » ni de saut de hauteur), puis les données
     vivantes (cache local + getSmartCard) la repeignent derrière, sans
     reconstruction du DOM. */
  var PAINT_KEY = 'arv_parcours_paint_v1';

  function savePaintSnapshot(d, ph, pct, lacT) {
    var byId = function (id) { return document.getElementById(id); };
    try {
      localStorage.setItem(PAINT_KEY, JSON.stringify({
        uid: __smartUid(), at: Date.now(),
        examTxt: (byId('psExamTxt') || {}).textContent || '',
        phrase: ph.html || '',
        time: (byId('psStatTime') || {}).textContent || '',
        streak: (byId('psStatStreak') || {}).textContent || '',
        sections: (byId('psStatSections') || {}).textContent || '',
        bar: (pct != null ? pct : 0),
        pct: (pct != null ? pct + ' %' : ''),
        lacV: !!(d && d.lacune && d.lacune.title),
        lacT: lacT || '',
        cta: ph.cta || '',
        href: ph.href || 'arv-progress.html'
      }));
    } catch (e) {}
  }

  function applyPaintSnapshot() {
    var el = document.getElementById('parcoursCard');
    if (!el) return false;
    var d = null;
    try { d = JSON.parse(localStorage.getItem(PAINT_KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object' || !d.phrase) return false;
    var uid = __smartUid();
    if (d.uid && uid && d.uid !== uid) return false; /* autre compte : jamais adopté */
    var byId = function (id) { return document.getElementById(id); };
    var examTxt = byId('psExamTxt'), examEl = byId('psExam');
    if (examTxt && d.examTxt) examTxt.textContent = d.examTxt;
    if (examEl && d.examTxt) examEl.style.display = '';
    var phrase = byId('psPhrase');
    if (phrase && d.phrase) phrase.innerHTML = d.phrase;
    var stT = byId('psStatTime'); if (stT && d.time) stT.textContent = d.time;
    var stS = byId('psStatStreak'); if (stS && d.streak) stS.textContent = d.streak;
    var stN = byId('psStatSections'); if (stN && d.sections) stN.textContent = String(d.sections);
    var fill = byId('psBarFill'); if (fill && d.bar != null) fill.style.width = d.bar + '%';
    var pctEl = byId('psPct');
    if (pctEl && d.pct) { pctEl.textContent = d.pct; pctEl.style.display = ''; }
    var lacEl = byId('psLacune'), lacTxt = byId('psLacuneTxt');
    if (lacEl) lacEl.classList.toggle('ps-on', !!d.lacV);
    if (lacTxt && d.lacV && d.lacT) lacTxt.textContent = d.lacT;
    var ctaTxt = byId('psCta'); if (ctaTxt && d.cta) ctaTxt.textContent = d.cta;
    if (d.href) __psHref = d.href;
    return true;
  }
  window.ARVEXA_PARCOURS_SNAPSHOT = { apply: applyPaintSnapshot };
  /* ✅ v9.7 — TRUE si le dernier rendu connu a été appliqué à cette carte :
     quand le cache intelligent local est vide (autre appareil, cache
     purgé…), on ne JAMAIS repeindre par-dessus avec la phrase d'accueil
     par défaut — la carte reste FIXE avec ses vraies valeurs, les données
     fraîches de getSmartCard prendront le relais. */
  var __psSnapApplied = false;

  function updateSmartCard(el, d) {
    if (!el) return;
    /* ✅ v9.7 — CARTE FIXE : aucune donnée locale ET un instantané déjà
       appliqué → on ne touche à rien (pas de retour à « Ton parcours se
       prépare… » qui ferait « recharger » la carte au retour accueil). */
    if (!d && __psSnapApplied) return;
    var ph = smartPhrase(d || {});
    var study = (d && d.study) || {};
    var summary = (d && d.summary) || {};
    var lac = (d && d.lacune) || null;
    var pct = M ? Math.round(doneCount() / Math.max(1, M.steps.length) * 100) : null;
    var byId = function (id) { return document.getElementById(id); };

    /* ✅ v8.82 — titre FIGÉ : « Ton parcours » (plus d'objectif variable). */
    var target = goalTargetSafe();
    var titleEl = byId('parcoursTitle');
    if (titleEl) titleEl.textContent = '🧭 Ton parcours';
    var cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };

    /* Puce cible — jours affichés SEULEMENT pour les classes à examen
       national : le compte à rebours n'a pas de sens pour une
       licence ou une classe libre. */
    var days = daysToExam();
    var hasExam = true;
    try {
      var CLx = window.ARVEXA_CLASSES;
      var uPx = window.ARVEXA_USER_PROFILE || {};
      if (CLx && uPx.classId) hasExam = (CLx.isLegacy && CLx.isLegacy(uPx.classId)) ? true : !!CLx.exam(uPx.classId);
    } catch (eH) {}
    var examEl = byId('psExam'), examTxt = byId('psExamTxt');
    /* ✅ v8.82 — la puce de droite décrit la CLASSE de l'élève. */
    if (examTxt) examTxt.textContent = classLabelSafe();
    if (examEl) examEl.style.display = '';

    var phrase = byId('psPhrase');
    if (phrase) phrase.innerHTML = ph.html;

    /* ✅ v8.53a — rangée de stats en dur (temps total · série · sections) */
    var stT = byId('psStatTime');
    if (stT) stT.textContent = study.totalLabel || fmtMinLocal(study.totalMinutes || 0);
    var stS = byId('psStatStreak');
    if (stS) {
      /* ✅ v9.6 — SÉRIE FIDÈLE (bugs signalés : « ça ne fonctionne pas comme
         il faut ») : le MAXIMUM entre la série SERVEUR (activité réelle
         multi-appareils, getDashboard → d.streak.current) et la série LOCALE
         du module multi-appareils. Jamais 0 si l'élève a bossé.
         ✅ v9.8 — AFFICHAGE STABLE : la règle unique ARVEXA_STREAK.display
         (max serveur/local) est partagée par TOUTES les pages — le compteur
         ne peut plus basculer d'une source à l'autre ni retomber à « … »
         pendant une session. */
      var sSrv = 0;
      try { sSrv = Math.max(0, Math.floor(Number((d && d.streak && (d.streak.current || d.streak.count)) || 0))); } catch (eS0) {}
      var sTxt = '';
      try {
        if (window.ARVEXA_STREAK && typeof window.ARVEXA_STREAK.display === 'function') {
          sTxt = window.ARVEXA_STREAK.display(sSrv) + ' j';
        } else {
          var sLoc = ((window.ARVEXA_STREAK && window.ARVEXA_STREAK.get().count) || 0);
          sTxt = Math.max(sSrv, sLoc) + ' j';
        }
      } catch (eS1) { sTxt = sSrv + ' j'; }
      stS.textContent = sTxt;
    }
    var stN = byId('psStatSections');
    if (stN) stN.textContent = String(summary.totalSections || 0);

    var fill = byId('psBarFill');
    if (fill) fill.style.width = (pct != null ? pct : 0) + '%';
    var pctEl = byId('psPct');
    if (pctEl) {
      /* ✅ v9.7 — plus de display:none : la carte garde SA structure
         constante (fixe), seule la valeur change. */
      pctEl.textContent = pct != null ? pct + ' %' : '—';
      pctEl.style.display = '';
    }

    /* ✅ v8.53a — chip LACUNE (détectée par getSmartCard : le chapitre qui
       reçoit le moins de temps par section) affiché en dur sur la carte.
       ✅ v9.7 — CARTE FIXE : la puce réserve DÉSORMAIS sa place
       (visibility, jamais display:none) → la hauteur de la carte est
       constante, rien ne « saute » au retour sur l'accueil. */
    var lacEl = byId('psLacune'), lacTxt = byId('psLacuneTxt');
    if (lacEl) lacEl.classList.toggle('ps-on', !!(lac && lac.title));
    var lacT = '';
    if (lac && lac.title) {
      lacT = 'Lacune : ' + lac.title
        + (lac.studyMinutes != null ? ' — ' + fmtMinLocal(lac.studyMinutes) + ' pour ' + (lac.sectionsCount || 0) + ' section' + ((lac.sectionsCount || 1) > 1 ? 's' : '') : '');
      if (lacTxt) lacTxt.textContent = lacT;
    }

    var ctaTxt = byId('psCta');
    if (ctaTxt) ctaTxt.textContent = ph.cta;
    __psHref = ph.href || 'arv-progress.html';
    var wrap = byId('psWrap');
    if (wrap && !wrap.__psBound) {
      wrap.__psBound = true;
      wrap.addEventListener('click', function () { window.location.href = __psHref; });
    }

    /* ✅ v9.7 — mémorise le rendu exact pour la prochaine arrivée sur
       l'accueil (script inline index.html) — carte fixe, données vivantes. */
    savePaintSnapshot(d, ph, pct, lacT);
  }

  function renderIndexCard() {
    var el = document.getElementById('parcoursCard');
    injectCss(); /* classes pc-* partagées (inertes sur l'index : le style ps-* y est déjà statique) */
    if (el) el.classList.add('parcours-card', 'pc-wrap');
    /* ✅ v9.7 — peinture immédiate du DERNIER rendu connu (aucun « … »,
       aucune carte qui « se charge ») — puis valeurs du cache local, puis
       données vivantes getSmartCard en fond. */
    __psSnapApplied = applyPaintSnapshot();
    updateSmartCard(el, readSmartCache());
    /* ✅ v8.51a — PORTE PARCOURS : la carte est peinte (valeurs à jour) →
       la porte « parcours » du splash peut se fermer. Idempotent. */
    try { if (window.__arvexaReady) window.__arvexaReady('parcours'); } catch (e) {}
  }

  /* ---------- rendu page plan (aucune page ne porte #pcApp depuis v8.51a — conservé par sécurité) ---------- */
  function renderPage() {
    var root = document.getElementById('pcApp');
    if (!root) return;
    injectCss(); /* les classes pc-* partagées (carte étape) sont injectées aussi ici */
    var cur = currentStep();
    var pct = Math.round(doneCount() / M.steps.length * 100);
    var weekNow = cur ? cur.week : (M.steps.length ? M.steps[M.steps.length - 1].week : 1);

    var html = '<section class="pc-hero">'
      + '<div class="pc-hero-badge"><i class="fas fa-route"></i> Ton parcours vers ' + goalTargetSafe() + '</div>'
      + '<h1 class="pc-hero-title">Une seule route, ' + M.steps.length + ' étapes, <em>zéro hésitation</em></h1>'
      + '<p class="pc-hero-sub">Le programme mêle toutes les matières semaine par semaine jusqu\'à ton objectif. '
      + 'Valide une étape dès que tu maîtrises son chapitre — le parcours avance, toi aussi.</p>'
      + classLineHtml()
      + '<div class="pc-hero-stats">'
      +   '<div class="pc-stat"><strong>' + doneCount() + '</strong><span>étapes faites</span></div>'
      +   '<div class="pc-stat"><strong>' + pct + '%</strong><span>du parcours</span></div>'
      +   '<div class="pc-stat"><strong>S' + weekNow + '</strong><span>semaine actuelle</span></div>'
      +   '<div class="pc-stat"><strong>' + fmtDate(M.finishDate) + '</strong><span>fin prévue</span></div>'
      + '</div></section>';

    html += '<section class="pc-current"><h2 class="pc-h2"><i class="fas fa-location-dot"></i> Ton étape maintenant</h2>'
      + '<div class="pc-card">' + (cur ? stepCardHtml(cur) : doneBannerHtml()) + '</div></section>';

    /* frise par semaines */
    html += '<section class="pc-timeline"><h2 class="pc-h2"><i class="fas fa-map"></i> Le plan complet</h2>';
    var byWeek = {};
    M.steps.forEach(function (s) { (byWeek[s.week] = byWeek[s.week] || []).push(s); });
    Object.keys(byWeek).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
      var ms = (M.milestones || []).find(function (m) { return m.week === w; });
      if (ms) {
        html += '<a class="pc-milestone" href="' + ms.link + '"><i class="fas fa-stopwatch"></i><span>'
          + esc(ms.label) + ' — semaine ' + w + '</span><strong>' + fmtDate(ms.date) + '</strong></a>';
      }
      html += '<div class="pc-weekblock"><div class="pc-weekhead"><strong>Semaine ' + w + '</strong><span>'
        + fmtDate(byWeek[w][0].dateStart) + ' → ' + fmtDate(byWeek[w][byWeek[w].length - 1].dateEnd) + '</span></div>';
      byWeek[w].forEach(function (s) {
        var st = status(s);
        var dot = st === 'done' ? '<span class="pc-dot done"><i class="fas fa-check"></i></span>'
          : st === 'started' ? '<span class="pc-dot started"><i class="fas fa-half-stroke-circle"></i></span>'
          : '<span class="pc-dot"></span>';
        html += '<div class="pc-row ' + st + '">' + dot
          + '<span class="pc-num">' + s.n + '</span>'
          + '<span class="pc-ico" style="background:' + (M.subjects[s.subject] || {}).color + '"><i class="fas ' + (M.subjects[s.subject] || {}).icon + '"></i></span>'
          + '<div class="pc-rowmain"><div class="pc-rowtitle">' + esc(s.title) + '</div>'
          + '<div class="pc-rowsub">' + esc((M.subjects[s.subject] || {}).label) + ' · ~' + s.durationMin + ' min · ' + s.totalSections + ' sections</div></div>'
          + '<a class="pc-mini" href="' + chapterLink(s) + '"><i class="fas fa-' + (st === 'todo' ? 'play' : 'arrow-right') + '"></i> ' + (st === 'todo' ? 'Commencer' : 'Ouvrir') + '</a>'
          + '<button class="pc-mini pc-val' + (st === 'done' ? ' on' : '') + '" data-pc-toggle="' + s.n + '" title="Valider / annuler"><i class="fas fa-check"></i></button>'
          + '</div>';
      });
      html += '</div>';
    });
    /* ✅ v8.50a — jalon adapté à la classe figée localement (BEPC 2027 pour la 3ᵉ, etc.) */
    var mGoal = 'Objectif ' + (M.examDate ? new Date(M.examDate).getFullYear() : '');
    try {
      var mCl = window.ARVEXA_CLASSES || null;
      var mProf = window.ARVEXA_USER_PROFILE || {};
      if (mCl && mCl.goal && mProf.classId) {
        mGoal = mCl.goal(mProf.classId, M.examDate ? new Date(M.examDate).getFullYear() : null);
      }
    } catch (mE) {}
    html += '<a class="pc-milestone exam" href="index.html"><i class="fas fa-graduation-cap"></i><span>' + mGoal + ' — le grand jour</span><strong>'
      + fmtDate(M.examDate) + '</strong></a></section>';

    /* matières (accès complet conservé) */
    html += '<section class="pc-subjects" id="matieres"><h2 class="pc-h2"><i class="fas fa-book"></i> Toutes les matières</h2>'
      + '<p class="pc-note">Le parcours décide de l\'ordre — mais garde la main : ouvre une matière librement.</p><div class="pc-subjgrid">';
    Object.keys(M.subjects).forEach(function (k) {
      var s = M.subjects[k];
      html += '<a class="pc-subjcard" href="arv-progress.html">'
        + '<span class="pc-ico lg" style="background:' + s.color + '"><i class="fas ' + s.icon + '"></i></span>'
        + '<strong>' + esc(s.label) + '</strong><span class="pc-subjn">' + s.chapters + ' chapitres</span></a>';
    });
    html += '</div></section>'
      + '<p class="pc-footnote">Plan indicatif généré le ' + fmtDate(M.generated.slice(0, 10)) + ' — v1.0 Modèle A.</p>';

    root.innerHTML = html;
  }

  /* ---------- interactions ---------- */
  function onClick(e) {
    var t = e.target.closest('[data-pc-validate],[data-pc-unvalidate],[data-pc-toggle]');
    if (!t) return;
    e.preventDefault();
    var n = parseInt(t.getAttribute('data-pc-validate') || t.getAttribute('data-pc-unvalidate') || t.getAttribute('data-pc-toggle'), 10);
    if (isNaN(n)) return;
    if (t.hasAttribute('data-pc-unvalidate')) {
      delete validated[n];
    } else if (t.hasAttribute('data-pc-toggle')) {
      if (validated[n]) delete validated[n]; else validated[n] = true;
    } else {
      validated[n] = true;
    }
    saveValidated();
    renderIndexCard();
    renderPage();
  }

  function init(manifest) {
    M = manifest;
    loadLocal();
    document.addEventListener('click', onClick);
    renderIndexCard();
    renderPage();
    // ✅ v8.43 — temps réels de la carte intelligente : au démarrage + à
    // chaque retour sur l'accueil (visible).
    setTimeout(fetchSmart, 1200);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { loadLocal(); renderIndexCard(); renderPage(); setTimeout(fetchSmart, 400); }
    });
    /* ✅ v9.6 — COMPTEURS TOUJOURS VIVANTS : la carte du parcours se repeint
       dès que le tableau de bord serveur arrive (fetchBadgeDashboard diffuse
       'arvexa-progress-updated' sur l'accueil) et à chaque évolution de la
       série 🔥 (module arvexa-streak, même depuis un autre onglet). Fini les
       compteurs restés à 0 alors que les données sont déjà là. */
    window.addEventListener('arvexa-progress-updated', function () {
      loadLocal();
      renderIndexCard();
    });
    window.addEventListener('arvexa-streak-change', function () {
      loadLocal();
      renderIndexCard();
    });
  }

  function boot() {
    fetch('parcours.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(init)
      .catch(function (err) {
        console.warn('[parcours] manifest indisponible :', err);
        // ✅ v8.43 — même sans le manifest, la carte INTELLIGENTE reste
        // fonctionnelle (cache local + getSmartCard) : seul le trait de
        // progression du plan officiel disparaît.
        M = null;
        renderIndexCard();
        setTimeout(fetchSmart, 800);
      });
  }

  /* ✅ v8.34 — quand le profil arrive (index.html), la carte affiche
     immédiatement la vraie classe, sans attendre un re-rendu. */
  window.addEventListener('arvexa:profile', function () {
    renderIndexCard(); // ✅ v8.43 — la carte intelligente n'a pas besoin du manifest
    if (!M) return;
    renderPage();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
