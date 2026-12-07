// Offline cache for the installed app. Bump VERSION when files change.
const VERSION = 'zula-v49';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('peerjs.com') || u.hostname.endsWith('zgo.at') || u.hostname.endsWith('goatcounter.com')) return;
  // network first for the page and code (so updates arrive), cache first for media and libraries
  const media = /\.(webp|png|jpg|mp3|woff2|glb)$/.test(u.pathname) || u.hostname === 'cdn.jsdelivr.net';
  e.respondWith((media ? caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(cc => cc.put(e.request, c)); return res; }))
    : fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(cc => cc.put(e.request, c)); return res; }).catch(() => caches.match(e.request))));
});
