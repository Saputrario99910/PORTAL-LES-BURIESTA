/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';

// Versi baru langsung aktif (wajib untuk registerType 'autoUpdate' + injectManifest)
self.skipWaiting();
clientsClaim();

// Workbox Precache List yang diinjeksi oleh vite-plugin-pwa
precacheAndRoute(self.__WB_MANIFEST || []);
cleanupOutdatedCaches();

// Foto dan huruf disimpan di HP: dibuka lagi tanpa memakai kuota
const MEDIA_HOSTS = ['drive.google.com', 'lh3.googleusercontent.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const MEDIA_LIMIT = 60;

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !MEDIA_HOSTS.includes(new URL(request.url).hostname)) return;

  event.respondWith(
    caches.open('rbe-media').then(async (cache) => {
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') {
        await cache.put(request, response.clone()).catch(() => {});
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - MEDIA_LIMIT)).map((k) => cache.delete(k)));
      }
      return response;
    })
  );
});

// Event Listener Push Notification
self.addEventListener('push', (event) => {
  let title = 'Speak Now English Course';
  let options: NotificationOptions = {
    body: 'Ada pembaruan penting di portal belajar siswa.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    vibrate: [100, 50, 100],
    data: {
      url: '/',
    },
  };

  if (event.data) {
    try {
      const payload = event.data.json();
      if (payload.title) title = payload.title;
      if (payload.body) options.body = payload.body;
      if (payload.icon) options.icon = payload.icon;
      if (payload.url) options.data = { url: payload.url };
    } catch {
      options.body = event.data.text();
    }
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

// Event Listener saat Notifikasi diklik di HP
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
