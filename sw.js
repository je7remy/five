// Constante — service worker: guarda la app para abrir sin conexión.
// Al cambiar cualquier archivo, sube el número de CACHE.
const CACHE = 'five-v38';
const SHELL = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/definitions.js', './js/config.js', './js/dates.js', './js/storage.js', './js/record.js', './js/sleep.js',
  './js/streaks.js', './js/levels.js', './js/xp.js', './js/shop.js', './js/ranks.js', './js/achievements.js', './js/challenges.js', './js/missions.js', './js/links.js', './js/stickers.js', './js/effects.js', './js/merge.js', './js/backup.js', './js/cloud.js', './js/push.js', './js/render.js', './js/stats.js', './js/profile.js', './js/share.js', './js/setup.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/badge-96.png'
];

// `cache: 'reload'` pide cada archivo al servidor saltándose la caché HTTP del navegador: GitHub Pages
// sirve con unos minutos de caché y, sin esto, una versión nueva podía guardar el JavaScript anterior.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
  // Una página (navegación) sin conexión recibe la app guardada; cualquier otro archivo que falte
  // falla como un error de red normal, nunca con el HTML en su lugar.
  const page = e.request.mode === 'navigate';
  e.respondWith(
    caches.match(e.request, { ignoreSearch: page }).then(hit => hit || fetch(e.request).catch(() =>
      page ? caches.match('./index.html') : Response.error()))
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

// El navegador puede cambiar o caducar la suscripción (renovación de claves, limpieza del servicio push).
// Se vuelve a suscribir aquí mismo para no perder avisos. El SW no tiene la sesión de la nube (vive en
// localStorage), así que la app guarda la nueva suscripción en cuanto se abre (push.refresh) y borra
// la antigua; si está abierta, se le avisa ya. Mientras tanto el servidor borra la vieja al recibir 410.
const VAPID = 'BMETz2IA_Y6t_mL-_JjhqM4rChEZBzsLNreo6L8dN0NnsMV5lanQibneUHP7tFtyPWwmKKShbeQhCckKKsxcvh0';
function vapidBytes() {
  const s = atob(VAPID.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - VAPID.length % 4) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
self.addEventListener('pushsubscriptionchange', e => {
  const old = e.oldSubscription;
  const key = (old && old.options && old.options.applicationServerKey) || vapidBytes();
  e.waitUntil(
    (e.newSubscription ? Promise.resolve(e.newSubscription)
      : self.registration.pushManager.getSubscription().then(sub => sub ||
          self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })))
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then(list => list.forEach(c => c.postMessage({ type: 'push-renewed', old: old ? old.endpoint : '' })))
      .catch(() => {})
  );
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
