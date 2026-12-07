// Service worker: runs in the background on the phone, even when the app is closed.
// It receives push messages from our server and shows them as notifications.

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "House Cleaning", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/" },
    })
  );
});

// Tapping a notification opens (or focuses) the app
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if ("focus" in w) return w.focus();
      }
      return self.clients.openWindow(event.notification.data.url);
    })
  );
});

// Show a dot on the app icon when a notification arrives (the app sets the exact number when opened)
self.addEventListener("push", () => {
  if (self.navigator && "setAppBadge" in self.navigator) self.navigator.setAppBadge().catch(() => {});
});
