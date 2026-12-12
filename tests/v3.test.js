import { test } from 'node:test'
import assert from 'node:assert/strict'
import { narrativeContext, projectionIsProse, projectionPrompt, unsupportedNotation } from '../app/narrative.js'
import { project } from '../app/analyzer.js'
import { ResourceScheduler } from '../app/resource-scheduler.js'
import { readFile } from 'node:fs/promises'

test('memoria enlaza hechos distantes y conserva las jugadas exactas', () => {
  const earlier = { ply: 9, move: 'Qxd5', uci: 'd1d5', piece: 'q', capture: 'p', loss: 20 }
  const current = { ply: 42, move: 'Qe5+', uci: 'e4e5', piece: 'q', check: true, loss: 100 }
  const rows = [earlier, ...[12, 14, 20, 30].map(ply => ({ ply, move: 'h3', piece: 'p', loss: 10 })), current]
  const context = narrativeContext(rows, current, 'test-fen', ['Qe5+'])
  assert.equal(context.related.san, 'Qxd5')
  assert.equal(context.related.ply, 9)
  assert.equal(context.current.uci, 'e4e5')
  assert.equal(context.immediate.length, 3)
  const [, user] = projectionPrompt(context, { mode: 'Filósofo', intensity: 2, length: 'Breve' })
  assert.match(user.content, /en media jugada 9 se jugó Qxd5/)
  assert.equal(projectionIsProse('La dama volvió tarde al centro.'), true)
  assert.equal(projectionIsProse('{"personalidad":"Filósofo"}'), false)
  assert.equal(projectionIsProse('Jugada actual: la dama volvió al centro.'), false)
  assert.deepEqual(unsupportedNotation('Con Qxd5 y Qe5+ la dama volvió al centro.', context), [])
  assert.deepEqual(unsupportedNotation('Tras Qxf7# volvió la dama.', context), ['Qxf7#'])
  assert.match(project(current, 'Filósofo', 6, 2, context), /Hace 33 medias jugadas se jugó Qxd5\. Ahora, Qe5\+/)
  assert.equal(project(current, 'Silencioso', 6, 2, context), '')
})

test('el coordinador cancela el trabajo anterior y descarta sesiones obsoletas', async () => {
  const scheduler = new ResourceScheduler()
  const token = scheduler.newGame()
  const first = scheduler.background(signal => new Promise(resolve =>
    signal.addEventListener('abort', () => resolve(signal.aborted), { once: true })))
  assert.equal(await scheduler.background(async () => 'ready'), 'ready')
  assert.equal(await first, true)
  scheduler.newGame()
  assert.equal(scheduler.current(token), false)
})

test('el catálogo del repositorio coincide con el servido por la PWA', async () => {
  const root = new URL('../', import.meta.url)
  const manifest = await readFile(new URL('MODEL_MANIFEST.json', root), 'utf8')
  assert.equal(await readFile(new URL('app/model-manifest.json', root), 'utf8'), manifest)
  assert.equal(JSON.parse(manifest).schema, 1)
})
