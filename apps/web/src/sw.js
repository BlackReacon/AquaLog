import { precacheAndRoute } from 'workbox-precaching';

// Vite-Plugin-PWA injiziert hier die Asset-Liste
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener('push', (event) => {
  if (!(self.Notification && self.Notification.permission === 'granted')) {
    return;
  }

  try {
    const data = event.data ? event.data.json() : {};
    const title = data.title || 'AquaLog';
    const options = {
      body: data.body || 'Neue Nachricht',
      icon: '/assets/icon-192.png',
      badge: '/assets/icon-192.png',
      tag: data.tag || 'aqualog-notification',
      data: data.url || '/',
      vibrate: [100, 50, 100]
    };

    event.waitUntil(
      self.registration.showNotification(title, options)
    );
  } catch (err) {
    console.error('Push event error:', err);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const urlToOpen = new URL(event.notification.data, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let client of windowClients) {
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
