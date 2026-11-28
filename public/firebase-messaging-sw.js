/* eslint-disable no-undef */
/**
 * PIONYX Firebase Cloud Messaging Service Worker (Free Spark Plan)
 * Supports Android Chrome & compatible browsers for background push alerts:
 * - New Direct Chat Messages
 * - Pi Order Updates
 * - NEED / OFFER Smart Match Alerts
 *
 * Uses only public Firebase Web App identifiers (never contains private keys).
 */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCvHSqQgDF1owelDhHG_0JSIpXWCRVQBsk',
  authDomain: 'steel-abacus-h01dl.firebaseapp.com',
  projectId: 'steel-abacus-h01dl',
  storageBucket: 'steel-abacus-h01dl.firebasestorage.app',
  messagingSenderId: '663470986521',
  appId: '1:663470986521:web:a5d935121ce7cffdda2188',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload && payload.notification && payload.notification.title) ||
    'PIONYX · Smart Pioneer Exchange';
  const body =
    (payload && payload.notification && payload.notification.body) ||
    'You have a new update on PIONYX.';
  const clickUrl = (payload && payload.data && payload.data.clickUrl) || '/';

  self.registration.showNotification(title, {
    body,
    tag: (payload && payload.data && payload.data.eventType) || 'pionyx-alert',
    data: { clickUrl },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.clickUrl) || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
