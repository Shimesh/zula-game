// Offline cache for the installed app. Bump VERSION when code changes.
// Media (faces, 3D heads, voices, music) lives in its own cache that survives updates, so a new version doesn't make
// everyone download 15 MB again: it is served at once from the cache and quietly refreshed in the background.
const VERSION = 'zula-v81';
const MEDIA = 'zula-media-1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== MEDIA).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /\.mp4$/.test(u.pathname) || u.hostname.endsWith('peerjs.com') || u.hostname.endsWith('jasoncameron.dev') || u.hostname.endsWith('metered.ca')) return;
  const media = /\.(webp|png|jpg|mp3|woff2|glb|bin)$/.test(u.pathname) || u.hostname === 'cdn.jsdelivr.net';
  if (media) {
    // stale-while-revalidate: the cached copy now, a fresh copy for next time
    e.respondWith(caches.open(MEDIA).then(c => c.match(e.request).then(hit => {
      const net = fetch(e.request).then(res => { if (res.ok && res.status === 200) c.put(e.request, res.clone()); return res; });
      if (hit) { e.waitUntil(net.catch(() => { })); return hit; }
      return net;
    })));
    return;
  }
  // network first for the page and code (so updates arrive), the cache when offline
  e.respondWith(fetch(e.request).then(res => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then(cc => cc.put(e.request, c)); } return res; }).catch(() => caches.match(e.request)));
});
