/* Offline support for Mr Wakefield's Fount of Knowledge and Wisdom.
   Bump VERSION whenever index.html changes so students get the update. */
const VERSION = "fount-alevel-v300";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
/* The question bank is big and rarely changes, so it lives in its own file. Keep this ?v= in step with index.html. */
const DATA_FILE = "./data.js?v=11";

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(CORE);
    // Reuse the question bank from the previous version's cache instead of downloading it again.
    const old = await caches.match(DATA_FILE);
    if (old) await c.put(DATA_FILE, old); else await c.add(DATA_FILE);
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k.startsWith("fount-alevel-")).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Pages: try the network first (so updates arrive), fall back to the saved copy when offline or very slow.
  // Only the app itself is saved as index.html; other pages (homework, teacher) are saved under their own address.
  if (req.mode === "navigate") {
    const isApp = /\/(index\.html)?$/.test(url.pathname), key = isApp ? "./index.html" : req;
    e.respondWith(Promise.race([fetch(req), timeout(4000)])
      .then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(key, copy)); } return r; })
      .catch(() => caches.match(key).then(r => r || caches.match("./index.html")).then(r => r || caches.match("./"))));
    return;
  }
  // Our own files and Google Fonts: serve the saved copy straight away and refresh it in the background.
  if (url.origin === location.origin || /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => {
        if (r && (r.ok || r.type === "opaque")) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return r;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
