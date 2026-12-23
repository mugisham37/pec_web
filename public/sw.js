// Field app: network first, cached copy when offline. Of the API only what the door needs to open cold
// is kept (who I am, the events, the ticket list); the outbox covers writes.
const CACHE = "pec-field-v1";
const DATA = "pec-field-data-v1";
const KEPT = /^\/api\/v1\/(me|events|events\/[^/]+\/check-in\/(list|context))$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// What the page loaded before the worker took over, so a cold start offline has it all.
self.addEventListener("message", (event) => {
  const urls = event.data?.precache ?? [];
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(
        urls.map(async (url) => {
          if (await cache.match(url)) return;
          const res = await fetch(url);
          if (res.ok && !res.redirected) await cache.put(url, res);
        }),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  // Signing in or out must not leave the last person's data behind.
  if (url.pathname.startsWith("/api/v1/auth/")) return event.waitUntil(caches.delete(DATA));
  if (request.method !== "GET") return;
  const api = url.pathname.startsWith("/api/");
  if (api && !KEPT.test(url.pathname)) return;
  event.respondWith(
    fetch(request)
      .then((res) => {
        // Signed out, and we could ask: the copies go too.
        if (api && res.status === 401) event.waitUntil(caches.delete(DATA));
        // Redirects (signed out) and errors are not worth keeping.
        else if (res.ok && !res.redirected) {
          const copy = res.clone();
          event.waitUntil(caches.open(api ? DATA : CACHE).then((c) => c.put(request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  );
});
