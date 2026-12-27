self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {
    title: "Giovanni Vittorazze",
    body: "Há novidades no site.",
    url: "/",
    page: "gallery",
  };

  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/giovanni_vittorazze.JPEG",
      badge: "/giovanni_vittorazze.JPEG",
      data: {
        url: payload.url || "/",
        page: payload.page || "gallery",
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if ("navigate" in client) {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
  );
});
