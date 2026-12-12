const prefix = 'nexus-model-v2-'

export function modelCacheName(model) {
  return prefix + model.id + '-' + model.revision
}

export async function catalog() {
  const response = await fetch('./model-manifest.json')
  if (!response.ok) throw Error('Catálogo no disponible')
  const manifest = await response.json()
  if (manifest.schema !== 1 || !Array.isArray(manifest.models)) throw Error('Catálogo inválido')
  return manifest.models.filter(model =>
    /^[a-z0-9-]+$/.test(model.id) && /^[a-f0-9]{40}$/.test(model.revision) &&
    Array.isArray(model.files) && model.files.length && model.files.length <= 32 &&
    model.files.every(file =>
      /^(?:onnx\/)?[a-z0-9_.-]+$/i.test(file.path) && !file.path.includes('..') &&
      /^[a-f0-9]{64}$/.test(file.sha256) && Number.isSafeInteger(file.bytes) && file.bytes > 0 && file.bytes <= (model.diagnostic && model.projectionQuality !== 'PASS' ? 1600000000 : 600000000) &&
      /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\//.test(file.url) &&
      file.url.endsWith('/resolve/' + model.revision + '/' + file.path)))
}

export function modelURL(model) {
  return new URL('./local-models/' + model.id + '-' + model.revision + '/', location.href)
}

export async function installed(model) {
  if (!(await caches.has(modelCacheName(model)))) return false
  const cache = await caches.open(modelCacheName(model))
  return Boolean(await cache.match(new URL('complete', modelURL(model))))
}

function withModelLock(model, task, signal) {
  if (!navigator.locks) throw Error('Este navegador no ofrece bloqueos para instalar modelos de forma segura.')
  return navigator.locks.request(modelCacheName(model), { signal }, task)
}

export async function removeModel(model) {
  await withModelLock(model, () => caches.delete(modelCacheName(model)))
}

export async function downloadModel(model, signal, progress) {
  return withModelLock(model, () => install(model, signal, progress), signal)
}

async function install(model, signal, progress) {
  if (await installed(model)) return
  await caches.delete(modelCacheName(model))
  const total = model.files.reduce((sum, file) => sum + file.bytes, 0)
  const estimate = await navigator.storage?.estimate?.()
  if (estimate?.quota && estimate.quota - (estimate.usage || 0) < total) {
    throw Error('Espacio de almacenamiento insuficiente')
  }
  const { sha256 } = await import('./vendor/sha2.js')
  const base = modelURL(model)
  const cache = await caches.open(modelCacheName(model))
  let loaded = 0
  try {
    for (const file of model.files) {
      signal.throwIfAborted()
      const response = await fetch(file.url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!response.ok) throw Error('Descarga fallida: ' + file.path)
      const reader = response.body.getReader()
      const digest = sha256.create()
      const buffer = new Uint8Array(4 * 1024 * 1024)
      let offset = 0, filled = 0, part = 0

      async function persistPart() {
        try {
          await cache.put(new URL(file.path + '?part=' + part, base), new Response(buffer.slice(0, filled)))
        } catch (error) {
          throw Error('No se pudo guardar ' + file.path + ' (bloque ' + part + '): ' + error.message)
        }
        filled = 0
        part++
      }
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          if (offset + value.length > file.bytes) throw Error('Tamaño inesperado: ' + file.path)
          digest.update(value)
          offset += value.length
          for (let index = 0; index < value.length;) {
            const count = Math.min(buffer.length - filled, value.length - index)
            buffer.set(value.subarray(index, index + count), filled)
            filled += count
            index += count
            if (filled === buffer.length) await persistPart()
          }
          progress(loaded + offset, total)
        }
      } finally {
        await reader.cancel().catch(() => {})
      }
      if (offset !== file.bytes) throw Error('Descarga incompleta: ' + file.path)
      const hex = Array.from(digest.digest(), byte => byte.toString(16).padStart(2, '0')).join('')
      if (hex !== file.sha256) throw Error('SHA-256 incorrecto: ' + file.path)
      signal.throwIfAborted()
      if (filled) await persistPart()
      await cache.put(new URL(file.path, base), Response.json({ bytes: offset, parts: part }))
      loaded += offset
    }
    signal.throwIfAborted()
    await cache.put(new URL('complete', base), new Response('verified'))
  } catch (error) {
    await caches.delete(modelCacheName(model))
    throw error
  }
}
