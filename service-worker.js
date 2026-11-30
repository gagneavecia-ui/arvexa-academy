// ================================================================
// SERVICE WORKER — ARVEXA School — ✅ v8.91 AUTO-DESTRUCTION
// ─────────────────────────────────────────────────────────────────
// Décision du propriétaire (v8.91) : « pour la fiabilité des données
// on va enlever le SW pour regarder les vraies données ».
// ─────────────────────────────────────────────────────────────────
// RÔLE DE CE FICHIER (transitoire, quelques semaines) :
//   Les navigateurs des élèves ont encore un ANCIEN Service Worker
//   (cache-first v8.75 → v8.90) qui servait des pages PÉRIMÉES et
//   obligeait à rafraîchir. Un SW n'est jamais supprimé en servant
//   un fichier 404 : la méthode propre est de le REMPLACER par celui-ci,
//   qui s'installe, VIDE TOUS LES CACHES, se désinstalle lui-même et
//   n'intercepte RIEN (aucun gestionnaire fetch).
// Résultat : dès la première visite suivante, tous les élèves chargent
//   les vraies données, directement depuis le réseau / CDN Vercel.
// Le SW de notifications push Firebase (firebase-messaging-sw.js, scope
//   « firebase-cloud-messaging-push-scope ») est INDÉPENDANT et reste actif.
// Une fois cette version propagée partout, le fichier pourra être retiré
//   du dépôt (register-sw.js ne le réinstalle plus).
// ================================================================

let SW_VERSION = 'arvexa-fast-v8.91-off';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try { await self.skipWaiting(); } catch (e) {}
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    try {
      const all = await self.clients.matchAll({ includeUncontrolled: true });
      all.forEach((c) => c.postMessage({ type: 'SW_UNINSTALLED', version: SW_VERSION }));
    } catch (e) {}
  })());
});

/* Aucun gestionnaire « fetch » : plus rien n'est intercepté, jamais. */
