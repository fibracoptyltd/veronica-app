// Veronica service worker: keeps the app working with no signal.
const SHELL = 'v-shell-1.8.0';
const MAPC = 'v-map';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.js', 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.css',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('v-shell-') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co')) return;
  if (u.hostname.includes('openfreemap.org') || u.hostname.includes('fonts.g')) {
    // base map and fonts: use the stored copy first, keep a limited number of map pieces
    e.respondWith(caches.open(MAPC).then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) { c.put(e.request, r.clone()); c.keys().then((ks) => { if (ks.length > 3000) ks.slice(0, 500).forEach((k) => c.delete(k)); }); }
      return r;
    }));
    return;
  }
  // app files: newest from the web, stored copy when offline
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (u.origin === location.origin || u.hostname === 'cdn.jsdelivr.net')) { const cp = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || caches.match('index.html'))));
});
