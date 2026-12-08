/* IronScoop — © 2026 Afrid Mohammed. All rights reserved. No part of this work
   may be copied or redistributed without prior written permission.
   Service worker — caches the app shell so it works offline after first load.
   Media (GIFs/stills) is cached opportunistically at runtime, cache-first. */
var CACHE = 'ironscoop-v49';
var CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './banner.jpg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  var sameOrigin = url.origin === self.location.origin;
  var isDoc = e.request.mode === 'navigate' || url.pathname.endsWith('/') ||
    url.pathname.endsWith('index.html') || url.pathname.endsWith('sw.js') ||
    url.pathname.endsWith('manifest.webmanifest');
  if (isDoc) {
    /* Network-first for the app shell: updates show up on the next open.
       The cache is only the offline fallback. */
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res && res.status === 200 && sameOrigin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('./index.html');
        });
      })
    );
    return;
  }
  /* Firebase SDK (versioned, immutable): cache-first so sign-in still loads
     offline after the first visit. */
  if (url.origin === 'https://www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(
      caches.match(e.request).then(function (hit) {
        if (hit) return hit;
        return fetch(e.request).then(function (res) {
          if (res && res.status === 200) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
          }
          return res;
        });
      })
    );
    return;
  }
  /* Media and other assets: cache-first (they are large and versioned by name). */
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        if (res && res.status === 200 && sameOrigin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        /* Only same-origin requests fall back to the app shell; a failed
           cross-origin fetch (e.g. the Firebase SDK) must fail cleanly so
           the app's offline fallback can run. */
        if (sameOrigin) return caches.match('./index.html');
        throw new Error('offline');
      });
    })
  );
});
