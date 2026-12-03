/* ==========================================================================
   DCN Móvil — Service Worker
   ========================================================================== */
const CACHE = "dcn-app-v2";
const ASSETS = [
  "/app/",
  "/app/app.css",
  "/app/app.js",
  "/app/manifest.webmanifest",
  "/app/icons/icon-180.png",
  "/app/icons/icon-192.png",
  "/app/icons/icon-512.png",
  "/dcn/assets/logo-dcn-wide.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "reload" }).then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put("/app/", copy));
        return response;
      }).catch(() => caches.match("/app/"))
    );
    return;
  }

  if (url.pathname.startsWith("/app/")) {
    event.respondWith(
      fetch(request, { cache: "reload" }).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && url.origin === location.origin) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {
    payload = { title: "DCN Internacional", body: "Nuevo registro en la iglesia." };
  }
  const title = payload.title || "DCN Internacional";
  const options = {
    body: payload.body || "Hay un nuevo registro.",
    icon: payload.icon || "/app/icons/icon-192.png",
    badge: payload.badge || "/app/icons/icon-192.png",
    tag: payload.tag || `dcn-${Date.now()}`,
    data: { url: payload.url || "/app/" },
    vibrate: [90, 40, 90],
    renotify: true
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/app/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/app/") && "focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
