// The 2024 site (Create React App) installed a service worker at this address, and browsers that visited
// it keep serving its cached pages until the worker is replaced. This replacement removes itself and those
// caches, then reloads any open tabs, so returning visitors get the current site. Safe to delete in 2027.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key)
    await self.registration.unregister()
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
  })())
})
