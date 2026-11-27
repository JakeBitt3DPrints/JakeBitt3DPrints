/* Service worker: lets saved receipts and gift card pages open offline.
   It only handles /r/*, /v/*, /receipt, /voucher and their shared files; everything else on the site passes straight through. */
var CACHE = 'jb-receipt-v2';
var SHELL = ['/receipt', '/voucher', '/jb-pages.css', '/jb-pages.js', '/jbprintslogotransparentsmall.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('jb-receipt-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var p = url.pathname;
  var page = null;
  if (/^\/r(\/|$)/.test(p) || p === '/receipt' || p === '/receipt.html') page = '/receipt';
  else if (/^\/v(\/|$)/.test(p) || p === '/voucher' || p === '/voucher.html') page = '/voucher';
  if (page && req.mode === 'navigate') {
    // network first, cached page when offline
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(page, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(page).then(function (m) { return m || Response.error(); });
    }));
    return;
  }
  if (SHELL.indexOf(p) > 0) {
    // shared files: always try the network first so updates show right away; cache is the offline fallback
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(p, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(p).then(function (m) { return m || Response.error(); });
    }));
  }
});
