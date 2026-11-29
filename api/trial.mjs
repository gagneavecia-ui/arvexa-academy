// api/trial.mjs
// ═══════════════════════════════════════════════════════════════════
// ✅ v8.86 — SESSION D'ESSAI GRATUIT SANS COMPTE (demande du propriétaire :
// « l'élève peut résumer UN cours gratuitement avant même de faire son
// inscription — photo, images, audio, saisie ou PDF — et à la fin il reçoit
// une phrase de motivation pour s'inscrire »).
//
// Fonctionnement :
//   POST { action: 'start' }  → crée un compte Firebase éphémère via l'ADMIN
//   SDK (aucun réglage console requis), son profil Firestore avec
//   aiCreditsResume: 5 (l'OCR des photos/PDF passe par la MÊME réserve « resume »
//   que l'analyse : chaque lot d'images coûte 1, l'analyse complète coûte 1 —
//   la page d'essai n'autorise QU'UNE analyse côté client et la limite IP
//   borne l'abus), renvoie un CUSTOM TOKEN que la page essai-gratuit.html
//   échange avec signInWithCustomToken() : l'élève obtient une VRAIE session
//   Firebase → tout l'existant fonctionne (OCR /api/arv, analyse /api/progress
//   autoAddSection) sans rien casser aux règles de sécurité.
//
//   POST { action: 'status', sessionId } → le profil a-t-il déjà consommé son
//   résumé offert ? (la page vérifie au chargement d'une session sauvegardée)
//
// Garde-fous anti-abus :
//   - le compte d'essai est marqué trial:true, role:'student', sans premium
//   - aiCreditsResume: 5 (OCR + UNE analyse) / aiCreditsExam: 0 /
//     aiCreditsFlash: 0 / aiCreditsChat: 0 → aucune autre action IA possible
//   - la PAGE n'autorise qu'une seule analyse réussie (verrou client)
//   - limite 3 sessions d'essai par IP et par jour (collection trialSessions)
//   - chaque session expire (creditsExpiry = 24 h)
// ═══════════════════════════════════════════════════════════════════

import crypto from 'crypto';

const ADMIN_CREDENTIALS =
  process.env.FIREBASE_ADMIN_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT;

let adminServices = null;
async function getAdmin() {
  if (adminServices) return adminServices;
  if (!ADMIN_CREDENTIALS) throw new Error('firebase_admin_not_configured');
  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const adminAuth = (await import('firebase-admin/auth')).getAuth;
  const adminFs = (await import('firebase-admin/firestore')).getFirestore;
  const cred = cert(JSON.parse(ADMIN_CREDENTIALS));
  if (!getApps().length) initializeApp({ credential: cred });
  adminServices = { auth: adminAuth(), db: adminFs() };
  return adminServices;
}

function siteOrigin(req) {
  const envOrigin = (process.env.APP_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envOrigin) return envOrigin.startsWith('http') ? envOrigin : `https://${envOrigin}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : 'https://arvexa-academy.vercel.app';
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

// hash du WITHOUT salage : on ne stocke jamais l'IP brute dans Firestore
function ipHash(ip) {
  return crypto.createHash('sha256').update('arvexa-trial::' + String(ip) + '::' + new Date().toISOString().slice(0, 10)).digest('hex').slice(0, 32);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', siteOrigin(req));
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Méthode non autorisée.' });

  try {
    const { db, auth } = await getAdmin();
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const action = String(body.action || 'start');

    // ─── action: 'start' — crée la session d'essai ───────────────────
    if (action === 'start') {
      const ip = ipHash(clientIp(req));
      const day = new Date().toISOString().slice(0, 10);

      // Limite : 3 sessions d'essai par IP et par jour
      let createdToday = 0;
      try {
        const snap = await db.collection('trialSessions')
          .where('ipHash', '==', ip)
          .where('day', '==', day)
          .count().get();
        createdToday = snap.data().count || 0;
      } catch (e) {
        // la collection peut ne pas encore exister — 0 sessions alors
        createdToday = 0;
      }
      if (createdToday >= 3) {
        return res.status(429).json({
          success: false,
          code: 'TRIAL_LIMIT',
          error: "Tu as déjà utilisé ton essai gratuit aujourd'hui. Crée ton compte pour continuer !"
        });
      }

      // 1) Compte Firebase éphémère (admin SDK : pas de provider anonyme requis)
      // → l'utilisateur n'a NI email NI mot de passe : aucune adresse réelle
      //   n'est créée, il n'existe que le temps de l'essai.
      const user = await auth.createUser({
        displayName: 'Essai ARVEXA'
      });

      // 2) Profil Firestore conforme aux règles : UN résumé offert, rien d'autre
      const now = new Date();
      const expiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      await db.collection('users').doc(user.uid).set({
        uid: user.uid,
        firstName: 'Essai',
        lastName: '',
        fullName: 'Essai ARVEXA',
        email: '',
        establishment: '',
        classId: 'terminale_d',
        exam: 'national',
        role: 'student',
        onboardingCompleted: false,
        premium: false,
        isUnlocked: false,
        hasDeposited: false,
        subscriptionStatus: 'none',
        accountStatus: 'active',
        trial: true,
        trialStartedAt: now,
        aiCreditsResume: 5,
        aiCreditsExam: 0,
        aiCreditsFlash: 0,
        aiCreditsChat: 0,
        aiCredits: 0,
        creditsExpiry: expiry,
        createdAt: now,
        updatedAt: now
      });

      // 3) Traçabilité anti-abus (IP hachée, jamais l'IP brute)
      await db.collection('trialSessions').add({
        uid: user.uid,
        ipHash: ip,
        day,
        createdAt: now
      });

      // 4) Custom token → la page échange contre une vraie session
      const customToken = await auth.createCustomToken(user.uid, { trial: true });

      return res.status(200).json({
        success: true,
        customToken,
        uid: user.uid,
        trial: { resumeCredits: 5, expiresAt: expiry.toISOString() }
      });
    }

    // ─── action: 'status' — le résumé offert est-il déjà consommé ? ──
    if (action === 'status') {
      const uid = String(body.uid || '');
      if (!uid) return res.status(400).json({ success: false, error: 'uid requis.' });
      const snap = await db.collection('users').doc(uid).get();
      if (!snap.exists) return res.status(404).json({ success: false, error: 'Session introuvable.' });
      const d = snap.data();
      if (d.trial !== true) return res.status(200).json({ success: true, trial: false, isPremium: true });
      const remaining = Math.max(0, Number(d.aiCreditsResume || 0));
      return res.status(200).json({
        success: true,
        trial: true,
        used: remaining <= 0,
        remaining,
        expiresAt: d.creditsExpiry?.toDate ? d.creditsExpiry.toDate().toISOString() : null
      });
    }

    return res.status(400).json({ success: false, error: 'Action inconnue.' });
  } catch (err) {
    const msg = (err && err.message) ? err.message : String(err);
    console.error('[TRIAL]', err && err.stack ? err.stack : msg);
    if (msg === 'firebase_admin_not_configured') {
      return res.status(503).json({ success: false, error: "Essai momentanément indisponible. Réessaie dans un instant." });
    }
    return res.status(500).json({ success: false, error: "Essai momentanément indisponible. Réessaie dans un instant." });
  }
}
