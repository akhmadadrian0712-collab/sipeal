/* Service worker Sipeal: aplikasi tetap terbuka saat offline.
   Berkas aplikasi diambil dari internet bila bisa (jadi selalu terbaru), dan dari simpanan bila offline. */
var NAMA = 'sipeal-v5';
var INTI = ['./', 'index.html', 'excel.js', 'rekap.js', 'pengaturan.js', 'awan.js', 'firebase-config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
var LUAR = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(NAMA).then(function (c) { return c.addAll(INTI.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== NAMA && k.indexOf('sipeal-v') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  var sama = u.origin === location.origin;
  if (!sama && LUAR.indexOf(u.hostname) < 0) return;   // Firestore, login Google, dll. tidak disentuh
  e.respondWith(caches.open(NAMA).then(function (c) {
    return c.match(r, { ignoreSearch: sama }).then(function (hit) {
      var jaringan = fetch(r, sama ? { cache: 'no-cache' } : undefined).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
        return res;
      }).catch(function () { return hit; });
      // berkas aplikasi sendiri: ambil versi terbaru dulu (cadangan: simpanan); berkas luar: pakai simpanan dulu
      return sama ? jaringan : (hit || jaringan);
    });
  }));
});
