const CACHE = 'ron-health-shell-v7'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const shell = await fetch('/', { cache: 'reload' })
    if (!shell.ok) throw new Error('App shell unavailable')
    const html = await shell.clone().text()
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])
    await cache.addAll(['/manifest.webmanifest', '/ron-health.svg', '/ron-health-192.png', '/ron-health-512.png', '/ron-ai-systems-mark.png', ...assets])
    await cache.put('/', shell)
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith('ron-health-shell-') && key !== CACHE).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(async () => (await (await caches.open(CACHE)).match('/')) || Response.error()))
  } else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/ron-health') || url.pathname === '/ron-ai-systems-mark.png' || url.pathname === '/manifest.webmanifest') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const existing = await cache.match(event.request)
      if (existing) return existing
      const response = await fetch(event.request)
      if (response.ok) await cache.put(event.request, response.clone())
      return response
    })())
  }
})
