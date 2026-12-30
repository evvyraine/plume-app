self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(version).then((cache) => cache.addAll(shell))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("plume-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  ),
);
// Same-origin static shell only. Module requests may have a different Origin header than cache.addAll.
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    shell.some((file) => new URL(file, self.location).href === e.request.url)
  )
    e.respondWith(
      caches
        .open(version)
        .then((cache) => cache.match(e.request, { ignoreVary: true }))
        .then((hit) => hit || fetch(e.request)),
    );
});
