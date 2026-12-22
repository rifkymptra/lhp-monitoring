/**
 * SIPANDU Service Worker (Ringan & Aman)
 * - Mengaktifkan instalasi PWA penuh (WebAPK) di Android Chrome.
 * - TIDAK pernah meng-cache endpoint /api/* maupun foto privat pengguna.
 * - Meng-cache aset statis build (/_next/static/*) secara ringan agar kamera & antrean
 *   Jepret Offline di halaman yang sudah terbuka tetap lancar saat sinyal hilang di lapangan.
 */

const CACHE_NAME = "sipandu-shell-v3";
const PRECACHE_URLS = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Jangan pernah intercept atau cache API / media privat
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first ringan khusus aset JS/CSS immutable Next.js agar halaman aktif tetap mulus saat offline
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Untuk navigasi halaman: network-first, fallback ke /offline.html bila sinyal putus
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match("/offline.html");
        return (
          cached ||
          new Response("Sedang offline. Periksa koneksi internet Anda.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      })
    );
    return;
  }

  // Untuk aset statis precache (offline page & ikon PWA): cache-first ringan
  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    );
  }
});
