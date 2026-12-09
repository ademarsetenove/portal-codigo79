// Service worker do Portal Código 79: deixa o portal instalável e abre a última versão salva quando estiver sem internet.
// Os dados (Supabase) e as fontes nunca ficam em cache aqui: sempre vêm da rede.
const CACHE = 'c79-v2';
const BASE = ['/', '/index.html', '/vendor/supabase.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  // rede primeiro: sempre a versão mais nova; o cache só entra sem internet
  e.respondWith(
    (r.mode === 'navigate' ? fetch(u.pathname + u.search, { cache: 'no-store', credentials: 'same-origin' }) : BASE.includes(u.pathname) ? fetch(u.href, { cache: 'no-store' }) : fetch(r)).then((res) => {
      if (res.ok && (r.mode === 'navigate' || BASE.includes(u.pathname))) {
        const cp = res.clone();
        caches.open(CACHE).then((c) => c.put(r.mode === 'navigate' ? '/index.html' : r, cp));
      }
      return res;
    }).catch(() => caches.match(r.mode === 'navigate' ? '/index.html' : r).then((m) => m || caches.match('/index.html')))
  );
});
