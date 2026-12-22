/* Offline support for Mr Wakefield's Fount of Knowledge and Wisdom.
   Don't edit the version numbers by hand: after any change run   node tools/bump.js
   It fingerprints app.css, app.js and data.js (?v=) and sets VERSION. */
const VERSION = "fount-alevel-7a1b3f3edb";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
/* Fingerprinted files: the address changes whenever the contents do, so a saved copy never goes out of date. */
const FILES = ["./app.css?v=23cf7f6b5f", "./app.js?v=ff9a8e5b06", "./data.js?v=f8020bdd9a"];
const fingerprinted = url => /\.(css|js)$/.test(url.pathname) && /^\?v=\w+$/.test(url.search);

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(CORE);
    // Keep any file that hasn't changed from the previous version's cache: students only download what's new.
    for (const f of FILES) { const old = await caches.match(f); if (old) await c.put(f, old); else await c.add(f); }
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
  // Fingerprinted app files: the saved copy is always right, so there's no need to check the network.
  if (url.origin === location.origin && fingerprinted(url)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r && r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    })));
    return;
  }
  // Our other files and Google Fonts: serve the saved copy straight away and refresh it in the background.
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
