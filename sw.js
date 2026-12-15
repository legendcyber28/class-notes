/* DevSpace class-notes service worker: offline shell + saved PDFs */
var SHELL = "dsp-shell-v202612150130";
var SAVED = "dsp-saved-notes";
var SHELL_FILES = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "mcq.json",
  "data.json",
  "studyaids.json",
  "announcements.json",
  "manifest.webmanifest",
  "assets/mascot.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(SHELL).then(function (c) {
      return Promise.all(SHELL_FILES.map(function (f) { return c.add(new Request(f, { cache: "reload" })).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== SHELL && k !== SAVED;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // PDFs: try network, fall back to saved cache (bookmarked notes work offline)
  if (url.pathname.indexOf("/pdfs/") !== -1 || url.pathname.endsWith(".pdf")) {
    e.respondWith(
      fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(SAVED).then(function (c) { c.put(e.request, copy); });
        return res;
      }).catch(function () {
        return caches.match(e.request).then(function (hit) {
          return hit || new Response("This note is not saved for offline use yet.", { status: 404 });
        });
      })
    );
    return;
  }
  // Chapter data and quizzes: network-first so new chapters show up immediately
  if (/\.(json)$/.test(url.pathname)) {
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(SHELL).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(e.request);
      })
    );
    return;
  }
  // App shell: cache-first, then network
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        if (res.ok && (url.origin === location.origin)) {
          var copy = res.clone();
          caches.open(SHELL).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      });
    })
  );
});
