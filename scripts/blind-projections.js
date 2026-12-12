import { createHmac, randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}

export function blindProjections(corpus, sources, salt) {
  if (!Array.isArray(corpus) || !corpus.length || sources.length < 2 || typeof salt !== 'string' || !salt.length) {
    throw Error('Se necesitan un corpus, una semilla privada y al menos dos ejecuciones')
  }
  const events = new Map()
  for (const row of corpus) {
    const id = row.count
    if (!Number.isSafeInteger(id) || events.has(id) || !row.context) throw Error('Corpus inválido o evento duplicado')
    events.set(id, row.context)
  }
  const sourceNames = new Set()
  const candidates = sources.map(({ source, evidence }) => {
    if (typeof source !== 'string' || !source.length || sourceNames.has(source) || !Array.isArray(evidence.sample)) {
      throw Error('Ejecución inválida o duplicada')
    }
    sourceNames.add(source)
    const rows = new Map()
    for (const row of evidence.sample) {
      if (!events.has(row.count) || rows.has(row.count) || canonical(row.context) !== canonical(events.get(row.count))) {
        throw Error('Evento fuera del corpus, duplicado o con contexto distinto: ' + row.count)
      }
      rows.set(row.count, row)
    }
    return { source, evidence, rows }
  })
  const entries = []
  const packet = { schema: 1, events: corpus.map(({ count, category, context }) => {
    const responses = candidates.map(({ source, evidence, rows }) => {
      const response = rows.get(count)
      const code = createHmac('sha256', salt).update(JSON.stringify([count, source])).digest('hex').slice(0, 16)
      const text = typeof response?.neuralText === 'string' && response.neuralText.trim() ? response.neuralText : null
      entries.push({ count, code, source, model: response?.model ?? evidence.model ?? null,
        backend: response?.backend ?? evidence.requestedBackend ?? null,
        generationMs: response?.lastMs ?? null, firstTokenMs: response?.firstTokenMs ?? null,
        automaticAccepted: response?.accepted ?? null, status: response?.neuralStatus ?? (text ? 'GENERATED' : 'NOT_RUN') })
      return { code, text }
    }).sort((a, b) => a.code.localeCompare(b.code))
    return { count, category: category ?? null, context, responses }
  }) }
  return { packet, key: { schema: 1, entries } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [corpusPath, visiblePath, keyPath, ...inputPaths] = process.argv.slice(2)
  if (!keyPath || inputPaths.length < 2 || dirname(resolve(visiblePath)) === dirname(resolve(keyPath))) {
    throw Error('Uso: node scripts/blind-projections.js CORPUS JSON_CIEGO CLAVE_EN_OTRA_CARPETA PRUEBA1 PRUEBA2 …')
  }
  const raw = JSON.parse(await readFile(corpusPath, 'utf8'))
  const corpus = Array.isArray(raw) ? raw : raw.corpus
  const inputs = await Promise.all(inputPaths.map(async file => ({
    source: basename(file), evidence: JSON.parse(await readFile(file, 'utf8'))
  })))
  const { packet, key } = blindProjections(corpus, inputs, randomBytes(32).toString('hex'))
  // Write the key separately and refuse to overwrite existing files.
  await writeFile(keyPath, JSON.stringify(key, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  await writeFile(visiblePath, JSON.stringify(packet, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
}
