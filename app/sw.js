const cacheName = 'nexus-mittens-v3-01'
const files = [
  './', './index.html', './style.css', './game.js', './chess.js', './engine.js', './analyzer.js',
  './hardware.js', './neural-runtime.js', './resource-scheduler.js', './narrative.js',
  './models.js', './model-controls.js', './model-manifest.json', './neural-worker.js',
  './cat.svg', './manifest.json', './icon192.png', './icon512.png',
  ...['js', 'wasm'].map(ext => './engine/stockfish-19-lite-single.' + ext)
]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('nexus-mittens-') && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const path = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length)
  if (path.startsWith('local-models/')) {
    event.respondWith((async () => {
      const id = path.split('/')[1]
      if (!/^[a-z0-9-]+-[a-f0-9]{40}$/.test(id)) return new Response(null, { status: 404 })
      const name = 'nexus-model-v1-' + id
      if (!await caches.has(name)) return new Response(null, { status: 404 })
      const cache = await caches.open(name)
      const complete = await cache.match(new URL('local-models/' + id + '/complete', self.registration.scope))
      return complete && await cache.match(request) || new Response(null, { status: 404 })
    })())
    return
  }
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const cached = await cache.match(request)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok && /^(?:vendor\/|engine\/stockfish-19(?:-single)?\.)/.test(path)) {
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}))
    }
    return response
  })())
})
