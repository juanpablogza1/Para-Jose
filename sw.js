/* Guarda la app para usarla sin conexión. Solo guarda la entrada y archivos cifrados o públicos. La versión la sube herramientas/cifrado.mjs. */
var VERSION = 'tubomx-1.3.3', V = '?v=1.3.3';
var ARCH = ['./', 'index.html', 'manifest.webmanifest', 'vendor/leaflet.css' + V, 'vendor/leaflet.js' + V, 'vendor/leaflet.markercluster.js' + V, 'js/geo.js' + V, 'app.bin' + V, 'llave.json' + V,
  'fonts/archivo.woff2', 'fonts/plex-sans-400.woff2', 'fonts/plex-sans-500.woff2', 'fonts/plex-sans-600.woff2', 'icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ARCH.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf('tubomx-') === 0 && x !== VERSION; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    /* La página: primero la red, con 2.5 s de espera; después la copia guardada */
    e.respondWith(new Promise(function (ok) {
      var listo = false, dar = function (r) { if (r && !listo) { listo = true; ok(r); } }, copia = function () { return caches.match('index.html').then(dar); }, t = setTimeout(copia, 2500);
      fetch(e.request).then(function (r) { clearTimeout(t); if (r.ok && /\/(index\.html)?$/.test(u.pathname)) { var c = r.clone(); caches.open(VERSION).then(function (k) { k.put('index.html', c); }); } dar(r); }, function () { clearTimeout(t); copia(); });
    }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (h) { return h || fetch(e.request).then(function (r) { if (r.ok) { var c = r.clone(); caches.open(VERSION).then(function (k) { k.put(e.request, c); }); } return r; }); }));
});
