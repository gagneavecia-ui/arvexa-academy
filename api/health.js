// api/health.js
// ✅ Diagnostic de configuration — ajouté le 2026-10-26
// Permet de vérifier en un coup d'œil (sans accès aux logs Vercel) que
// toutes les variables d'environnement critiques sont présentes et que
// Firebase admin fonctionne réellement.
// Aucune donnée sensible n'est exposée : uniquement des booléens.

function resolveSiteUrl(req) {
  const envOrigin = (process.env.APP_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envOrigin) return envOrigin.startsWith('http') ? envOrigin : `https://${envOrigin}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : 'https://arvexa-academy.vercel.app';
}



export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', resolveSiteUrl(req));
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const checks = {
    firebaseAdminCredentials: !!(process.env.FIREBASE_ADMIN_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT),
    saspayApiKey: !!process.env.SASPAY_API_KEY,
    saspayWebhookSecret: !!process.env.SASPAY_WEBHOOK_SECRET,
    groqKey: !!process.env.GROQ_API_KEY,
    openrouterKey: !!process.env.OPENROUTER_API_KEY,
    mistralKey: !!process.env.MISTRAL_API_KEY,
    geminiKey: !!process.env.GEMINI_API_KEY
  };

  // Test réel d'initialisation de Firebase admin (même logique que les API)
  let firebaseWorks = false;
  let firebaseError = null;
  if (checks.firebaseAdminCredentials) {
    try {
      const { initializeApp, cert, getApps } = await import('firebase-admin/app');
      const raw = (process.env.FIREBASE_ADMIN_CREDENTIALS
               || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
      let sa;
      try { sa = JSON.parse(raw); }
      catch (e) { sa = JSON.parse(raw.replace(/\\n/g, '\n')); }
      if (!sa || !sa.project_id || !sa.private_key || !sa.client_email) {
        throw new Error('incomplete');
      }
      if (!getApps().length) initializeApp({ credential: cert(sa) });
      const { getFirestore } = await import('firebase-admin/firestore');
      getFirestore();
      firebaseWorks = true;
    } catch (e) {
      firebaseError = e.message || 'unknown';
    }
  } else {
    firebaseError = 'FIREBASE_ADMIN_CREDENTIALS absente';
  }

  const allCriticalOk = checks.firebaseAdminCredentials && checks.saspayApiKey
    && checks.saspayWebhookSecret && firebaseWorks;

  // ✅ v2 — Banc d'essai RÉEL de chaque fournisseur IA (?providers=1).
  // Un ping minimal (16 tokens) par fournisseur : ok, latence, message d'erreur.
  let providers = null;
  if ((req.query && req.query.providers) || String(req.url || '').includes('providers=1')) {
    const probe = async (endpoint, model, key, extraHeaders) => {
      if (!key) return { configured: false };
      const t0 = Date.now();
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 15000);
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${key}`,
            'User-Agent': 'ARVEXA-School/1.0 (health probe)',
            ...(extraHeaders || {})
          },
          body: JSON.stringify({
            model,
            max_tokens: 220,
            messages: [{ role: 'user', content: 'Réponds uniquement : OK' }]
          }),
          signal: ctrl.signal
        });
        const raw = await r.text();
        let d = null;
        try { d = JSON.parse(raw); } catch (e) {}
        if (!r.ok) {
          const msg = (d && d.error && d.error.message) || `HTTP ${r.status} — corps : ${raw.slice(0, 160)}`;
          return { configured: true, ok: false, status: r.status, error: msg, ms: Date.now() - t0 };
        }
        const msg0 = (d && d.choices && d.choices[0] && d.choices[0].message) || {};
        const content = String(msg0.content || '').trim();
        const hasReasoning = Boolean(msg0.reasoning || (d.choices[0] && d.choices[0].finish_reason));
        return {
          configured: true,
          ok: content.length > 0,
          contentPreview: content.slice(0, 24) || '(vide)',
          finishReason: (d.choices && d.choices[0] && d.choices[0].finish_reason) || null,
          ms: Date.now() - t0,
          _dbg: content.length > 0 ? undefined : (hasReasoning ? 'content vide mais finish_reason présent' : raw.slice(0, 120))
        };
      } catch (e) {
        return { configured: true, ok: false, error: e.name === 'AbortError' ? 'timeout 15s' : (e.message || 'erreur réseau'), ms: Date.now() - t0 };
      } finally { clearTimeout(to); }
    };
    const candidates = [process.env.MISTRAL_MODEL, 'mistral-small-latest', 'open-mistral-nemo', 'ministral-8b-latest']
      .filter(Boolean).filter((m, i, a) => a.indexOf(m) === i);
    const mistralResults = {};
    for (const model of candidates) {
      mistralResults[model] = await probe('https://api.mistral.ai/v1/chat/completions', model, process.env.MISTRAL_API_KEY);
      if (mistralResults[model].ok) break;
    }
    providers = {
      groq: await probe('https://api.groq.com/openai/v1/chat/completions', process.env.GROQ_MODEL || 'openai/gpt-oss-120b', process.env.GROQ_API_KEY),
      // ✅ v8.65a — la sonde teste la VRAIE chaîne :free (plus gpt-oss-120b payant)
      openrouter: await probe('https://openrouter.ai/api/v1/chat/completions', process.env.OPENROUTER_MODEL || 'particle-ai/particle-1:free', process.env.OPENROUTER_API_KEY, {
        'HTTP-Referer': (process.env.APP_ORIGIN || '').startsWith('http') ? process.env.APP_ORIGIN : 'https://arvexa-academy.vercel.app',
        'X-Title': 'ARVEXA Notebook'
      }),
      mistral: mistralResults,
      /* ✅ v8.82 — Gemini (1re source de la chaîne exam) enfin sondé :
         appel generateContent réel, même convention que api/exam.js. */
      gemini: (async () => {
        if (!process.env.GEMINI_API_KEY) return { configured: false };
        const t0g = Date.now();
        const ctrlg = new AbortController();
        const tog = setTimeout(() => ctrlg.abort(), 15000);
        try {
          const rg = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Réponds OK.' }] }], generationConfig: { maxOutputTokens: 16, temperature: 0 } }),
            signal: ctrlg.signal
          });
          const dg = await rg.json().catch(() => null);
          const parts = (dg && dg.candidates && dg.candidates[0] && dg.candidates[0].content && dg.candidates[0].content.parts) || [];
          const txtg = parts.map((p) => (p && typeof p.text === 'string') ? p.text : '').join('');
          return { configured: true, ok: rg.ok && !!String(txtg).trim(), status: rg.status, ms: Date.now() - t0g };
        } catch (eg) {
          return { configured: true, ok: false, error: eg.name === 'AbortError' ? 'timeout 15s' : (eg.message || 'erreur réseau'), ms: Date.now() - t0g };
        } finally { clearTimeout(tog); }
      })()
    };
  }

  // ✅ v8.88 — SONDE FIRESTORE RÉELLE (?fsprobe=1) : une lecture + une
  // écriture de sonde, pour connaître le CODE D'ERREUR exact (quota
  // RESOURCE_EXHAUSTED, règle refusée, DB absente…) sans accéder aux logs.
  // N'expose aucune donnée : uniquement des booléens / codes.
  let fsProbe = null;
  if (String(req.query && req.query.fsprobe || '') === '1' && firebaseWorks) {
    fsProbe = { read: null, write: null };
    try {
      const { initializeApp, cert, getApps } = await import('firebase-admin/app');
      const rawp = (process.env.FIREBASE_ADMIN_CREDENTIALS
               || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
      let sap;
      try { sap = JSON.parse(rawp); }
      catch (e) { sap = JSON.parse(rawp.replace(/\\n/g, '\n')); }
      if (!getApps().length) initializeApp({ credential: cert(sap) });
      const { getFirestore } = await import('firebase-admin/firestore');
      const db = getFirestore();
      try {
        const snap = await db.collection('_arvexa_probe').doc('health').get();
        fsProbe.read = { ok: true, exists: snap.exists };
      } catch (e) {
        fsProbe.read = { ok: false, code: e.code || null, msg: String(e.message || '').slice(0, 200) };
      }
      try {
        await db.collection('_arvexa_probe').doc('health').set({ t: Date.now() }, { merge: true });
        fsProbe.write = { ok: true };
      } catch (e) {
        fsProbe.write = { ok: false, code: e.code || null, msg: String(e.message || '').slice(0, 200) };
      }
    } catch (e) {
      fsProbe = { error: String(e.message || e).slice(0, 200) };
    }
  }

  return res.status(200).json({
    ok: allCriticalOk,
    time: new Date().toISOString(),
    firebase: { works: firebaseWorks, error: firebaseError },
    fsProbe,
    env: checks,
    models: {
      groq: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      openrouter: process.env.OPENROUTER_MODEL || 'particle-ai/particle-1:free',
      mistral: process.env.MISTRAL_MODEL || 'open-mistral-nemo'
    },
    providers
  });
}
