// Keeps the app opening when there's no signal. Fresh files first, saved copy if the network is slow or gone.
const CACHE = 'oba-app-v20';
const SHELL = ['/app/', '/app/app.css', '/app/manifest.webmanifest', '/assets/fonts.css', '/app/img/mark.svg',
  '/assets/fonts/Archivo-normal-100_900-latin.woff2', '/assets/fonts/Barlow-normal-400-latin.woff2', '/assets/fonts/Barlow-normal-500-latin.woff2', '/assets/fonts/Barlow-normal-600-latin.woff2',
  ...['lower', 'upper', 'speed', 'full', 'food'].map(n => `/app/img/${n}.webp`),
  ...['access', 'app', 'api', 'blocks', 'calories', 'client', 'clips', 'coach', 'cooking', 'core', 'demo', 'diets', 'eat', 'food', 'guide', 'habitplan', 'habits', 'library', 'mealpics', 'pack', 'parse', 'plan', 'prep', 'profile', 'review', 'roster', 'sample', 'shrink', 'training', 'ui', 'util', 'video', 'videos', 'weight', 'workout'].map(n => `/app/js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('oba-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (!url.pathname.startsWith('/app') && !url.pathname.startsWith('/assets/')) return;
  // The release number in /app/v/20/js/app.js only gets past the browser's own cache. It's the same file.
  const key = e.request.mode === 'navigate' ? '/app/' : url.pathname.replace(/^\/app\/v\/\d+\//, '/app/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(key, { ignoreSearch: true });
    // The browser may hold on to our files for hours, so always ask the server if there's a newer one.
    const fresh = fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(r => { if (r.ok && !r.redirected) cache.put(key, r.clone()); return r; });
    if (!saved) return fresh;
    fresh.catch(() => {});
    return Promise.race([fresh, new Promise(r => setTimeout(() => r(saved.clone()), 2500))]).catch(() => saved);
  })());
});
