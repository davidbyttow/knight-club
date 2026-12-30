self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const { id, title, body, test, chatAt, badge } = event.data.json();
  event.waitUntil(
    (async () => {
      const jobs = [
        self.registration.showNotification(title, {
          body,
          icon: "/icon-192.png",
          tag: test ? "club-test" : chatAt !== undefined ? "chat-" + id : id,
          renotify: true,
          data: { id, test, chatAt },
        }),
      ];
      if (!test && chatAt === undefined && self.navigator.setAppBadge)
        jobs.push(self.navigator.setAppBadge(badge ?? 1));
      await Promise.allSettled(jobs);
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        client.postMessage({ type: test ? "test-received" : "game-update", id });
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { id, test } = event.notification.data;
  const href = new URL(id ? "/?match=" + encodeURIComponent(id) : "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      const existing = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        existing.postMessage({ type: test ? "test-received" : "open-game", id });
      } else await self.clients.openWindow(href);
    }),
  );
});
