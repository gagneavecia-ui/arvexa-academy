// ================================================================
// arvexa-paywall.js — ARVEXA School — ✅ v8.85
// Pop-up « requêtes épuisées / Premium requis » UNIFORME.
//
// Demande du propriétaire (v8.85) : « les pop-ups de manque de requêtes ou
// "tu n'es pas premium" doivent être uniformes à celui du bouton de
// déconnexion — même format, même design, seuls les éléments diffèrent
// selon la page. »
//
// Le design est donc une copie EXACTE de la modale de confirmation du
// site (arvexa-confirm.js — modèle de référence index.html/profil.html) :
// overlay flouté, carte dégradée bord or, filet doré supérieur, boîte
// d'icône, titre Playfair, séparateur, message centré, boutons pilule.
//
// Utilisation :
//   1. <script type="module" src="./arvexa-paywall.js"></script>
//   2. window.arvexaPaywall('exam' | 'flash' | 'resume')
//      ou window.arvexaPaywall({ title, icon, message, primaryText,
//                                 primaryHref, secondaryText, secondaryHref,
//                                 cancelText })
// ═══════════════════════════════════════════════════════════════════

(() => {
  if (window.__arvexaPaywallLoaded) return;
  window.__arvexaPaywallLoaded = true;

  /* ── CSS : mêmes valeurs que arvexa-confirm.js (classes renommées pour
     ne jamais entrer en collision avec la modale de confirmation) ── */
  const CSS = `
    .arvexa-paywall-overlay {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.85);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.25s ease, visibility 0.25s ease;
    }
    .arvexa-paywall-overlay.show {
      opacity: 1;
      visibility: visible;
    }
    .arvexa-paywall-modal {
      background: linear-gradient(145deg, var(--bg-surface, #141414) 0%, var(--bg-dark, #0A0A0A) 100%);
      border: 1px solid rgba(184, 134, 11, 0.25);
      border-radius: 20px;
      padding: 32px 28px 24px;
      max-width: 400px;
      width: 100%;
      position: relative;
      overflow: hidden;
      transform: scale(0.96) translateY(10px);
      transition: transform 0.3s ease;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6), 0 0 40px rgba(184, 134, 11, 0.08);
    }
    .arvexa-paywall-overlay.show .arvexa-paywall-modal {
      transform: scale(1) translateY(0);
    }
    .arvexa-paywall-modal::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--accent-bright, #E0B84A), transparent);
      opacity: 0.9;
    }
    .arvexa-paywall-modal::after {
      content: '';
      position: absolute;
      top: -50%; left: -50%;
      width: 200%; height: 200%;
      background: radial-gradient(circle at center, rgba(184, 134, 11, 0.04), transparent 60%);
      pointer-events: none;
    }
    .arvexa-paywall-icon-wrap {
      display: flex;
      justify-content: center;
      margin-bottom: 18px;
      position: relative;
      z-index: 1;
    }
    .arvexa-paywall-icon-box {
      width: 64px;
      height: 64px;
      border-radius: 16px;
      background: linear-gradient(135deg, rgba(184, 134, 11, 0.15), rgba(184, 134, 11, 0.05));
      border: 1px solid rgba(184, 134, 11, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
      color: var(--accent-bright, #E0B84A);
      position: relative;
    }
    .arvexa-paywall-title {
      font-size: 22px;
      font-weight: 700;
      font-family: 'Playfair Display', Georgia, serif;
      color: var(--text-light, #F5F0E8);
      text-align: center;
      margin-bottom: 8px;
      line-height: 1.25;
      position: relative;
      z-index: 1;
    }
    .arvexa-paywall-divider {
      width: 40px;
      height: 2px;
      margin: 0 auto 16px;
      background: linear-gradient(90deg, transparent, var(--accent, #B8860B), transparent);
      position: relative;
      z-index: 1;
    }
    .arvexa-paywall-message {
      font-size: 14.5px;
      line-height: 1.65;
      color: var(--text-dim, #8A8A7A);
      text-align: center;
      margin-bottom: 24px;
      position: relative;
      z-index: 1;
    }
    .arvexa-paywall-message strong {
      color: var(--text-light, #F5F0E8);
      font-weight: 600;
    }
    .arvexa-paywall-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      position: relative;
      z-index: 1;
    }
    .arvexa-paywall-btn {
      flex: 1;
      padding: 13px 16px;
      border-radius: 999px;
      border: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: var(--transition-fast, all 0.15s ease);
      font-family: 'Inter', sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      letter-spacing: 0.2px;
      white-space: nowrap;
      min-width: fit-content;
      text-decoration: none;
    }
    .arvexa-paywall-btn.cancel {
      background: rgba(var(--rgb-soft, 255, 255, 255), 0.05);
      color: var(--text-dim, #8A8A7A);
      border: 1px solid rgba(var(--rgb-soft, 255, 255, 255), 0.08);
    }
    .arvexa-paywall-btn.cancel:hover {
      background: rgba(var(--rgb-soft, 255, 255, 255), 0.09);
      color: var(--text-light, #F5F0E8);
      border-color: rgba(var(--rgb-soft, 255, 255, 255), 0.12);
    }
    .arvexa-paywall-btn.cancel:active { transform: scale(0.97); }
    .arvexa-paywall-btn.premium {
      background: rgba(var(--rgb-soft, 255, 255, 255), 0.05);
      color: var(--accent-bright, #E0B84A);
      border: 1px solid rgba(184, 134, 11, 0.3);
    }
    .arvexa-paywall-btn.premium:hover {
      background: rgba(184, 134, 11, 0.12);
      border-color: rgba(184, 134, 11, 0.5);
    }
    .arvexa-paywall-btn.premium:active { transform: scale(0.97); }
    .arvexa-paywall-btn.primary {
      background: linear-gradient(135deg, var(--accent-bright, #E0B84A), var(--accent, #B8860B));
      color: var(--on-gold, #0A0A0A);
      box-shadow: 0 4px 16px rgba(184, 134, 11, 0.25);
    }
    .arvexa-paywall-btn.primary:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 22px rgba(184, 134, 11, 0.4);
    }
    .arvexa-paywall-btn.primary:active { transform: scale(0.97); }
    .arvexa-paywall-btn i { font-size: 13px; }
    .arvexa-paywall-close {
      position: absolute;
      top: 12px;
      right: 12px;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: none;
      background: rgba(var(--rgb-soft, 255, 255, 255), 0.03);
      color: var(--text-muted, #5A5A4A);
      cursor: pointer;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.3s cubic-bezier(0.25, 1, 0.5, 1);
      z-index: 2;
    }
    .arvexa-paywall-close:hover {
      background: rgba(var(--rgb-soft, 255, 255, 255), 0.08);
      color: var(--text-light, #F5F0E8);
    }
    html[data-theme="light"] .arvexa-paywall-modal {
      box-shadow: 0 20px 60px rgba(74, 58, 24, 0.18), 0 0 40px rgba(184, 134, 11, 0.10);
    }
    @media (max-width: 640px) {
      .arvexa-paywall-modal { padding: 26px 22px 20px; max-width: 360px; }
      .arvexa-paywall-icon-box { width: 56px; height: 56px; font-size: 23px; }
      .arvexa-paywall-title { font-size: 19px; }
      .arvexa-paywall-message { font-size: 13.5px; }
      .arvexa-paywall-btn { padding: 11px 14px; font-size: 13px; }
    }
    @media (max-width: 480px) {
      .arvexa-paywall-modal { padding: 22px 18px 18px; }
      .arvexa-paywall-title { font-size: 17px; }
      .arvexa-paywall-message { font-size: 13px; margin-bottom: 20px; }
    }
    @media (max-width: 360px) {
      .arvexa-paywall-modal { padding: 20px 16px 16px; }
      .arvexa-paywall-title { font-size: 16px; }
      .arvexa-paywall-message { font-size: 12.5px; }
      .arvexa-paywall-btn { padding: 10px 10px; font-size: 12.5px; gap: 6px; }
    }
  `;

  const MARKUP = `
    <div class="arvexa-paywall-overlay" id="arvexaPaywallModal" role="dialog" aria-modal="true" aria-labelledby="arvexaPaywallTitle">
      <div class="arvexa-paywall-modal">
        <button class="arvexa-paywall-close" id="arvexaPaywallClose" aria-label="Fermer">
          <i class="fas fa-times"></i>
        </button>
        <div class="arvexa-paywall-icon-wrap">
          <div class="arvexa-paywall-icon-box" id="arvexaPaywallIcon"><i class="fas fa-bolt"></i></div>
        </div>
        <h3 class="arvexa-paywall-title" id="arvexaPaywallTitle">Requêtes épuisées</h3>
        <div class="arvexa-paywall-divider"></div>
        <p class="arvexa-paywall-message" id="arvexaPaywallMessage">
          Recharge tes requêtes ou passe Premium.
        </p>
        <div class="arvexa-paywall-actions">
          <button class="arvexa-paywall-btn cancel" id="arvexaPaywallCancel">Plus tard</button>
          <a class="arvexa-paywall-btn premium" id="arvexaPaywallSecondary" href="abonnement.html"><i class="fas fa-crown"></i><span id="arvexaPaywallSecondaryText">Premium</span></a>
          <a class="arvexa-paywall-btn primary" id="arvexaPaywallPrimary" href="marketplace.html"><i class="fas fa-bolt"></i><span id="arvexaPaywallPrimaryText">Recharger</span></a>
        </div>
      </div>
    </div>
  `;

  function inject() {
    if (document.getElementById('arvexaPaywallModal')) return true;
    try {
      const style = document.createElement('style');
      style.setAttribute('data-arvexa-paywall', '');
      style.textContent = CSS;
      document.head.appendChild(style);
      (document.body || document.documentElement).insertAdjacentHTML('beforeend', MARKUP);
      wire();
      return true;
    } catch (e) {
      console.error('[ArvexaPaywall] injection impossible:', e);
      return false;
    }
  }

  /* ── Textes par outil (messages COURTS — demande propriétaire) ── */
  const TASKS = {
    exam: {
      title: 'Requêtes épuisées',
      icon: 'fa-bolt',
      message: 'Tes requêtes <strong>Épreuves</strong> sont finies. Recharge dans la Marketplace ou passe Premium — 1 requête = 1 épreuve complète + correction.',
      primaryText: 'Recharger',
      secondaryText: 'Premium'
    },
    flash: {
      title: 'Requêtes épuisées',
      icon: 'fa-layer-group',
      message: 'Tes requêtes <strong>Flash Cards</strong> sont finies. Recharge dans la Marketplace ou passe Premium — 1 paquet = 1 requête.',
      primaryText: 'Recharger',
      secondaryText: 'Premium'
    },
    resume: {
      title: 'Requêtes épuisées',
      icon: 'fa-book-open',
      message: 'Tes requêtes <strong>Résumé</strong> sont finies. Recharge dans la Marketplace ou passe Premium — 1 résumé complet = 1 requête.',
      primaryText: 'Recharger',
      secondaryText: 'Premium'
    }
  };

  let wired = false;
  function wire() {
    if (wired) return;
    const overlay = document.getElementById('arvexaPaywallModal');
    if (!overlay) return;
    wired = true;
    const close = () => {
      overlay.classList.remove('show');
      document.body.style.overflow = '';
    };
    overlay.querySelector('#arvexaPaywallClose').addEventListener('click', close);
    overlay.querySelector('#arvexaPaywallCancel').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('show')) close();
    });
    /* les deux CTA sont des <a href> : la navigation part naturellement,
       on ne fait que refermer la modale */
    overlay.querySelectorAll('.arvexa-paywall-btn.primary, .arvexa-paywall-btn.premium')
      .forEach((a) => a.addEventListener('click', () => setTimeout(close, 150)));
  }

  window.arvexaPaywall = function (options) {
    const opts = (typeof options === 'string') ? (TASKS[options] || TASKS.exam) : (options || {});
    const preset = (typeof options === 'string') ? (TASKS[options] || TASKS.exam) : {};
    if (!inject()) return;
    const overlay = document.getElementById('arvexaPaywallModal');
    const t = (k, d) => (opts[k] !== undefined && opts[k] !== null && opts[k] !== '') ? opts[k] : (preset[k] !== undefined ? preset[k] : d);

    const iconEl = overlay.querySelector('#arvexaPaywallIcon');
    iconEl.innerHTML = '<i class="fas ' + t('icon', 'fa-bolt') + '"></i>';
    overlay.querySelector('#arvexaPaywallTitle').textContent = t('title', 'Requêtes épuisées');
    overlay.querySelector('#arvexaPaywallMessage').innerHTML = t('message', preset.message || 'Recharge tes requêtes ou passe Premium.');

    const primary = overlay.querySelector('#arvexaPaywallPrimary');
    primary.querySelector('#arvexaPaywallPrimaryText').textContent = t('primaryText', 'Recharger');
    primary.setAttribute('href', t('primaryHref', 'marketplace.html'));
    primary.style.display = opts.showPrimary === false ? 'none' : '';

    const secondary = overlay.querySelector('#arvexaPaywallSecondary');
    secondary.querySelector('#arvexaPaywallSecondaryText').textContent = t('secondaryText', 'Premium');
    secondary.setAttribute('href', t('secondaryHref', 'abonnement.html'));
    secondary.style.display = opts.showSecondary === false ? 'none' : '';

    overlay.querySelector('#arvexaPaywallCancel').textContent = t('cancelText', 'Plus tard');

    overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  };

  /* pré-injection dès que le DOM existe (les pages appellent plus tard) */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }
})();
