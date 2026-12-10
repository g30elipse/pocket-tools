const CACHE = "pocket-tools-v3";
const ASSETS = [
  "./",
  "index.html",
  "scoreboard.html",
  "snooker.html",
  "matchmaker.html",
  "groups.html",
  "menu-poster.html",
  "manifest.webmanifest",
  "icon-scoreboard.png",
  "icon-snooker.png",
  "icon-matchmaker.png",
  "icon-groups.png",
  "icon-menu-poster.png"
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (ev) => {
  if (ev.request.method !== "GET") return;
  const url = new URL(ev.request.url);
  if (url.origin !== location.origin) return;
  ev.respondWith(
    fetch(ev.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(ev.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(ev.request, { ignoreSearch: true }))
  );
});
