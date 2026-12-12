const cacheName = 'nexus-mittens-v3-14'
const engineCache = 'nexus-stockfish-19.0.1'
const runtimeCache = 'nexus-browser-runtime-4.3.2-1'
const files = [
  './', './index.html', './style.css', './game.js', './chess.js', './engine.js', './analyzer.js',
  './hardware.js', './neural-runtime.js', './resource-scheduler.js', './narrative.js', './character-lore.js',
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
      const name = 'nexus-model-v2-' + id
      if (!await caches.has(name)) return new Response(null, { status: 404 })
      const cache = await caches.open(name)
      const complete = await cache.match(new URL('local-models/' + id + '/complete', self.registration.scope))
      const metadata = complete && await cache.match(request)
      if (!metadata || new URL(request.url).search) return new Response(null, { status: 404 })
      const { bytes, parts } = await metadata.json()
      let part = 0
      return new Response(new ReadableStream({
        async pull(controller) {
          if (part === parts) {
            controller.close()
            return
          }
          const block = await cache.match(request.url + '?part=' + part++)
          if (!block) {
            controller.error(Error('Recurso del modelo incompleto'))
            return
          }
          controller.enqueue(new Uint8Array(await block.arrayBuffer()))
        }
      }), { headers: { 'Content-Length': String(bytes), 'Content-Type': 'application/octet-stream' } })
    })())
    return
  }
  event.respondWith((async () => {
    const engineAsset = /^engine\/stockfish-19(?:-single|-asm)?\./.test(path)
    const runtimeAsset = path.startsWith('vendor/')
    const cache = await caches.open(engineAsset ? engineCache : runtimeAsset ? runtimeCache : cacheName)
    const shellNavigation = request.mode === 'navigate' && (path === '' || path === 'index.html')
    const cached = await cache.match(request, { ignoreSearch: shellNavigation })
    if (path === 'model-manifest.json') {
      try {
        const response = await fetch(request, { cache: 'no-cache' })
        if (response.ok) {
          event.waitUntil(cache.put(request, response.clone()).catch(() => {}))
          return response
        }
        if (!cached) return response
      } catch (error) {
        if (!cached) throw error
      }
      return cached
    }
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok && (engineAsset || runtimeAsset)) {
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}))
    }
    return response
  })())
})
