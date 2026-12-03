// api/recharger-code.mjs
// ═══════════════════════════════════════════════════════════════════
// ⚡ v9.4 — RECHARGEMENT PAR CODE (demande du propriétaire)
// « comme lorsque tu achètes du crédit : on te donne une carte qui
//  contient un code, dès que tu saisis le code tu valides directement
//  la somme que tu as achetée et tu es crédité. »
//
// PRINCIPE :
//  1. L'élève appuie sur « Manuel » dans la Marketplace → sa demande
//     s'enregistre et WhatsApp s'ouvre avec le message prérempli.
//  2. Il paie → le propriétaire lui donne UN CODE (carte ARV-XXXX-XXXX)
//     généré par la console admin.
//  3. L'élève entre le code dans la Marketplace (« J'ai un code ») →
//     CETTE API vérifie le code CÔTÉ SERVEUR et crédite sa réserve.
//
// 🔒 SÉCURITÉ (fail-closed) :
//  - l'élève est authentifié par son JETON Firebase (Bearer) — l'uid
//    vient du token, jamais du body ;
//  - les codes vivent dans la collection `recharge_codes`, LISIBLE OU
//    ÉCRITABLE UNIQUEMENT par le SDK admin (firestore.rules : client
//    = false) → impossible de fabriquer ou de dévier un code ;
//  - transaction Firestore : un code ne peut être consommé qu'UNE FOIS,
//    même sous requêtes concurrentes ;
//  - le crédit ajouté (montant, réserve cible, validité) vient du DOC
//    du code, jamais du client ;
//  - rate limit mémoire par IP (30 req/min) — l'essai de codes au hasard
//    devient inutile : 33^8 combinaisons.
// ═══════════════════════════════════════════════════════════════════

import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { notifyTelegramBestEffort } from './_telegram.mjs';

// ✅ Miroir exact du catalogue serveur (api/creer-checkout.mjs) — la
// valeur créditée est relue depuis le DOC du code (posé par la console),
// jamais depuis le client.
const CREDIT_PACKS = {
  'resume-1':  { title: 'Résumé · 1 requête',     credits: 1,  validityDays: 30, price: 300,  creditPage: 'resume' },
  'resume-5':  { title: 'Résumé · 5 requêtes',    credits: 5,  validityDays: 30, price: 700,  creditPage: 'resume' },
  'resume-12': { title: 'Résumé · 12 requêtes',   credits: 12, validityDays: 30, price: 1500, creditPage: 'resume' },
  'exam-1':    { title: 'Examen · 1 requête',     credits: 1,  validityDays: 30, price: 350,  creditPage: 'exam' },
  'exam-5':    { title: 'Examen · 5 requêtes',    credits: 5,  validityDays: 30, price: 750,  creditPage: 'exam' },
  'exam-10':   { title: 'Examen · 10 requêtes',   credits: 10, validityDays: 30, price: 1500, creditPage: 'exam' },
  'flash-1':   { title: 'Flash Cards · 1 requête',  credits: 1,  validityDays: 30, price: 200,  creditPage: 'flash' },
  'flash-5':   { title: 'Flash Cards · 5 requêtes', credits: 5,  validityDays: 30, price: 500,  creditPage: 'flash' },
  'flash-12':  { title: 'Flash Cards · 12 requêtes', credits: 12, validityDays: 30, price: 1000, creditPage: 'flash' }
};

const PAGE_LABELS = { resume: 'Résumé', chat: 'Chat', exam: 'Examen', flash: 'Flash Cards', global: 'requêtes' };

let _db = null;
let _initError = null;

function ensureFirebase() {
  if (_db) return _db;
  if (_initError) throw _initError;
  try {
    const raw = (process.env.FIREBASE_ADMIN_CREDENTIALS
             || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) throw new Error('FIREBASE_ADMIN_CREDENTIALS manquante dans Vercel');
    let sa;
    try { sa = JSON.parse(raw); }
    catch (e) { sa = JSON.parse(raw.replace(/\\n/g, '\n')); }
    if (!sa || !sa.project_id || !sa.private_key || !sa.client_email) {
      throw new Error('Service account incomplet (project_id / private_key / client_email)');
    }
    if (!getApps().length) initializeApp({ credential: cert(sa) });
    _db = getFirestore();
    return _db;
  } catch (e) {
    _initError = e;
    throw e;
  }
}

// ── Rate limit mémoire (par instance — garde douce contre le brute-force) ──
const RATE = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const arr = (RATE.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  RATE.set(ip, arr);
  return arr.length > 30;
}

function resolveSiteUrl(req) {
  const envOrigin = (process.env.APP_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envOrigin) return envOrigin.startsWith('http') ? envOrigin : `https://${envOrigin}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) return `${proto}://${host}`;
  return 'https://arvexa-academy.vercel.app';
}

export default async function handler(req, res) {
  const SITE_URL = resolveSiteUrl(req);
  res.setHeader('Access-Control-Allow-Origin', SITE_URL);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  try {
    const db = ensureFirebase();
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
    if (rateLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'rate_limited' });
    }

    // ─── 1. L'élève est authentifié par son jeton (l'uid vient du TOKEN) ───
    let authUid = null;
    let authEmail = '';
    try {
      const authHeader = String(req.headers.authorization || '');
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!bearer) return res.status(401).json({ ok: false, error: 'non_connecte' });
      const decoded = await getAuth().verifyIdToken(bearer);
      authUid = decoded.uid;
      authEmail = decoded.email || '';
    } catch (authErr) {
      console.error('🔴 recharger-code : jeton invalide :', authErr.message);
      return res.status(401).json({ ok: false, error: 'session_invalide' });
    }

    // ─── 2. Le code saisi → forme canonique (majuscules, sans espaces) ───
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const normalized = String(body.code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!normalized || normalized.length < 8 || normalized.length > 24) {
      return res.status(400).json({ ok: false, error: 'code_vide' });
    }

    // ─── 3. TRANSACTION : le code n'est consommable qu'UNE FOIS ───
    const codeRef = db.collection('recharge_codes').doc(normalized);
    const userRef = db.collection('users').doc(authUid);
    const PAGE_FIELD = { resume: 'aiCreditsResume', chat: 'aiCreditsChat', exam: 'aiCreditsExam', flash: 'aiCreditsFlash' };

    const result = await db.runTransaction(async (tx) => {
      const codeSnap = await tx.get(codeRef);
      if (!codeSnap.exists) return { outcome: 'invalide' };
      const code = codeSnap.data() || {};
      const pack = CREDIT_PACKS[code.packId] || null;
      const credits = Math.max(1, Math.floor(Number(code.credits) || (pack ? pack.credits : 0)));
      if (!credits) return { outcome: 'invalide' };
      if (code.status === 'used') return { outcome: 'deja_utilise', usedByEmail: code.usedByEmail || null };

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) return { outcome: 'invalide' };
      const uData = userSnap.data() || {};

      // Crédit : réserve dédiée du pack, validité CUMULÉE à la fin du pack
      // courant (exactement comme le webhook SasPay — api/_credits.js).
      // ✅ v9.7 — les codes créés AVANT la division par page (ou créés sans
      // creditPage) retombaient dans la réserve globale → « Ancien forfait »
      // au lieu de la réserve de l'outil acheté. Le creditPage du CATALOGUE
      // fait foi en secours : un code « resume-5 » crédite la réserve Résumé.
      // ✅ v9.8 — FAIL-CLOSED DEMANDÉ PAR LE PROPRIÉTAIRE (« les requêtes
      // doivent être séparées, chacune a pour lui ») : un code dont on ne
      // PEUT PAS identifier la réserve cible (ni creditPage dans le doc,
      // ni packId relisible dans le catalogue) est REFUSÉ — il ne crédite
      // JAMAIS la réserve commune aiCredits (qui gonflait les 3 compteurs
      // à la fois). Le packId du doc est désormais réellement stocké par la
      // console (v4.1 admin), donc tout code récent est résoluble.
      const validityDays = Math.max(1, Math.floor(Number(code.validityDays) || (pack ? pack.validityDays : 30)));
      const pageKey = ['resume', 'chat', 'exam', 'flash'].includes(String(code.creditPage || ''))
        ? String(code.creditPage)
        : (pack ? pack.creditPage : null);
      if (!pageKey) return { outcome: 'invalide' }; /* jamais la réserve commune */
      const pageField = PAGE_FIELD[pageKey] || null;
      if (!pageField) return { outcome: 'invalide' };
      let expiryMs = 0;
      if (uData?.creditsExpiry?.toDate) expiryMs = uData.creditsExpiry.toDate().getTime();
      else if (uData?.creditsExpiry?.seconds) expiryMs = uData.creditsExpiry.seconds * 1000;
      const now = Date.now();
      const base = expiryMs > now ? expiryMs : now;
      const newExpiry = new Date(base + validityDays * 24 * 60 * 60 * 1000);

      let newBalance = 0;
      const userUpdate = { creditsExpiry: newExpiry, creditsUpdatedAt: new Date() };
      /* ✅ v9.8 — la réserve dédiée est la SEULE poche créditée : plus aucun
         chemin ne tombe dans aiCredits (réserve commune) côté rechargement. */
      const current = Math.max(0, Number(uData?.[pageField] || 0));
      newBalance = current + credits;
      userUpdate[pageField] = newBalance;
      tx.update(userRef, userUpdate);

      tx.update(codeRef, {
        status: 'used',
        usedBy: authUid,
        usedByEmail: uData.email || authEmail || '',
        usedAt: FieldValue.serverTimestamp(),
        usedAtIso: new Date().toISOString()
      });

      return {
        outcome: 'ok',
        code, credits, newBalance, newExpiry,
        title: code.title || (pack ? pack.title : 'Pack de requêtes'),
        /* ✅ v9.7 — le creditPage EFFECTIF (code validé, sinon catalogue) :
           la traçabilité (bibliothèque élève + console Finances) montre la
           réserve réellement créditée, jamais « global » (v9.8 fail-closed). */
        creditPage: pageKey,
        price: Number(code.price) || (pack ? pack.price : 0),
        email: uData.email || '',
        fullName: [uData.firstName, uData.lastName].filter(Boolean).join(' ') || uData.email || ''
      };
    });

    if (result.outcome === 'invalide') {
      return res.status(404).json({ ok: false, error: 'code_invalide' });
    }
    if (result.outcome === 'deja_utilise') {
      return res.status(409).json({ ok: false, error: 'code_deja_utilise', usedByEmail: result.usedByEmail });
    }

    // ─── 4. Traçabilité : bibliothèque de l'élève + alerte Telegram ───
    const prettyCode = result.code.code || normalized;
    const uEmailSafe = result.email || authEmail || '';
    const uNameSafe = result.fullName || uEmailSafe;
    const uEmail = uEmailSafe || authEmail || '';
    const uName = uNameSafe || uEmail;
    try {
      await userRef.collection('purchases').doc('code-' + normalized).set({
        kind: 'credits',
        packId: result.code.packId || null,
        title: result.title,
        credits: result.credits,
        creditPage: result.creditPage, /* ✅ v9.8 — toujours une réserve dédiée (jamais 'global') */
        validityDays: result.code.validityDays || 30,
        amount: result.price,
        method: 'code',
        status: 'granted',
        grantedAt: FieldValue.serverTimestamp(),
        expiresAt: result.newExpiry,
        reference: prettyCode
      });
    } catch (e) { console.warn('recharger-code : purchase non archivée :', e.message); }

    /* ✅ v9.5 — CHIFFRE D'AFFAIRES (audit finances du propriétaire : « un
       élève achète des requêtes à 300 FCFA, je valide son rechargement,
       le chiffre d'affaires n'a pas été crédité »). La console admin lit
       la collection RACINE `purchases` — le rechargement par code y
       était JAMAIS archivé (seulement la bibliothèque de l'élève), donc
       chaque recharge réussie restait invisible dans les finances.
       Désormais : la vente passe dans le CA, méthode « Code », avec
       l'email de l'élève, le montant du pack et la référence du code. */
    try {
      await db.collection('purchases').add({
        kind: 'credits',
        uid: authUid,
        email: uEmail,
        fullName: uName,
        packId: result.code.packId || null,
        title: result.title,
        credits: result.credits,
        creditPage: result.creditPage, /* ✅ v9.8 — toujours une réserve dédiée (jamais 'global') */
        validityDays: result.code.validityDays || 30,
        amount: result.price,
        method: 'code',
        methodLabel: 'Code de rechargement',
        status: 'granted',
        source: 'code',
        activatedBy: 'code_recharge',
        reference: prettyCode,
        note: 'Rechargement par code (carte ARV-XXXX-XXXX)',
        createdAt: FieldValue.serverTimestamp()
      });
    } catch (e) { console.warn('recharger-code : CA (purchases racine) non archivé :', e.message); }

    try {
      await userRef.collection('notifications').add({
        title: '⚡ Recharge réussie !',
        body: `+${result.credits} requête${result.credits > 1 ? 's' : ''} (${result.title}) via le code ${prettyCode}. Valable ${result.code.validityDays || 30} jours.`,
        type: 'success',
        read: false,
        createdAt: FieldValue.serverTimestamp()
      });
    } catch (e) { /* best-effort */ }

    try {
      await notifyTelegramBestEffort(
        `⚡ *Code rechargé* ${prettyCode}\n+${result.credits} requêtes (${result.title})\nÉlève : ${authEmail || authUid}\nNouveau solde : ${result.newBalance}`
      );
    } catch (e) { /* best-effort */ }

    return res.status(200).json({
      ok: true,
      added: {
        title: result.title,
        credits: result.credits,
        creditPage: result.creditPage, /* ✅ v9.8 — toujours une réserve dédiée (jamais 'global') */
        validityDays: result.code.validityDays || 30,
        reference: prettyCode
      },
      balance: {
        total: result.newBalance,
        expiryMs: result.newExpiry.getTime()
      }
    });
  } catch (err) {
    console.error('🔴 recharger-code :', err.message);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
}
