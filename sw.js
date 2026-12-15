// Constante — service worker: guarda la app para abrir sin conexión.
// Al cambiar cualquier archivo, sube el número de CACHE.
const CACHE = 'five-v5';
const SHELL = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/definitions.js', './js/config.js', './js/dates.js', './js/storage.js', './js/record.js',
  './js/streaks.js', './js/levels.js', './js/xp.js', './js/shop.js', './js/effects.js', './js/merge.js', './js/cloud.js', './js/render.js', './js/profile.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'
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
