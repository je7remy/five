// Constante — service worker: guarda la app para abrir sin conexión.
// Al cambiar cualquier archivo, sube el número de CACHE.
const CACHE = 'five-v30';
const SHELL = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/definitions.js', './js/config.js', './js/dates.js', './js/storage.js', './js/record.js',
  './js/streaks.js', './js/levels.js', './js/xp.js', './js/shop.js', './js/ranks.js', './js/achievements.js', './js/challenges.js', './js/links.js', './js/stickers.js', './js/effects.js', './js/merge.js', './js/backup.js', './js/cloud.js', './js/push.js', './js/render.js', './js/stats.js', './js/profile.js', './js/share.js', './js/setup.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/badge-96.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Solo los archivos de la app; las peticiones a Supabase van directo a la red.
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});

// ── Recordatorios (Web Push) ────────────────────────────────
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Constante', {
    body: d.body || 'Tus cinco acciones te esperan.',
    tag: d.tag || 'constante',
    renotify: true,
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    lang: 'es',
    data: { url: './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => new URL(c.url).pathname.startsWith(new URL(self.registration.scope).pathname));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    })
  );
});
