/* App Raiane Dias — guarda o essencial para abrir rápido e funcionar sem internet.
   O conteúdo vindo do painel (/api/) nunca é guardado: valores e fotos têm que vir sempre atuais. */
const V = 'rd-app-v2';
const SHELL = [
  '/', '/config.js', '/manifest.webmanifest',
  '/assets/favicon.png', '/assets/apple-touch-icon.png',
  '/assets/img/logo-rd2.webp', '/assets/img/hero.webp', '/assets/img/about.webp', '/assets/img/map.webp',
  '/assets/img/svc1.webp', '/assets/img/svc2.webp', '/assets/img/svc3.webp', '/assets/img/svc4.webp',
  '/assets/fonts/cardo.ttf', '/assets/fonts/pop-Light.ttf', '/assets/fonts/pop-Regular.ttf', '/assets/fonts/pop-Medium.ttf',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/admin')) return;

  // páginas: rede primeiro, cache como rede de segurança
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put('/', cp)); return r; })
        .catch(() => caches.match('/').then((hit) => hit || new Response('<h1>Sem conexão</h1>', { headers: { 'content-type': 'text/html; charset=utf-8' } })))
    );
    return;
  }

  // imagens, fontes e scripts do app: cache primeiro
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok && (u.pathname.startsWith('/assets/') || u.pathname === '/config.js')) {
        const cp = r.clone();
        caches.open(V).then((c) => c.put(req, cp));
      }
      return r;
    }).catch(() => hit))
  );
});
