// Service worker: recibe las notificaciones y abre la web al tocarlas.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data.json(); } catch { d = { title: "Lotería", body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(d.title || "Lotería", {
      body: d.body || "",
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
      for (const w of ws) if ("focus" in w) return w.focus();
      return clients.openWindow(url);
    }),
  );
});
