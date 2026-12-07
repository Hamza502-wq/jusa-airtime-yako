// Caches static files for fast loads. Supabase calls are cross-origin and never cached.
var CACHE = 'jusa-static-v13';
var FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/ui.js', 'js/util.js', 'js/supabase.js', 'js/config.js', 'assets/jusa-logo.png', 'assets/jusa-logo-192.png', 'assets/jusa-logo-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(FILES.map(function (f) { return c.add(f).catch(function () {}); })); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== CACHE; }).map(function (x) { return caches.delete(x); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // network first so deploys show up immediately; cache is the offline fallback
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put(e.request, c); }); }
    return r;
  }).catch(function () { return caches.match(e.request); }));
});
