import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from '../app/chess.js'
import { conciseProjection, narrativeContext, projectionFitsLore, projectionPrompt, unsupportedNotation } from '../app/narrative.js'
import { describeGpuAdapter, INTERACTIVE_DEADLINE_MS, NeuralRuntime } from '../app/neural-runtime.js'
import { blindProjections } from '../scripts/blind-projections.js'

test('el sacrificio de dama cita el jaque y la captura real, no suposiciones ni memorias del rival', () => {
  const game = new Chess()
  const gameLine = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7'
  for (const san of gameLine.split(' ')) game.move(san)
  const offer = game.move('Qb8+')
  const reply = game.move('Nxb8')
  assert.equal(reply.captured, 'q')
  const row = { move: offer.san, uci: offer.lan, piece: offer.piece, color: offer.color, ply: 31, check: true,
    sacrifice: true, actualReplySan: reply.san, actualReplyUci: reply.lan }
  const context = narrativeContext([row], row, offer.after, [offer.san, reply.san], 'w')
  const [, prompt] = projectionPrompt({ ...context, related: { ply: 7, san: 'Qh5', side: 'b' } }, { length: 'Breve' })
  assert.match(prompt.content, /El jugador jugó Qb8\+.*dama en oferta/)
  assert.match(prompt.content, /Nxb8 la capturó.*dio jaque/)
  assert.doesNotMatch(prompt.content, /Qh5|FEN|UCI/)
  assert.match(projectionPrompt({ ...context, playerSide: 'b' }, { length: 'Breve' })[1].content, /Mittens jugó/)
  const unrelatedReply = { ...context, current: { ...context.current, actualReplySan: 'Nxe5', actualReplyUci: 'd7e5' } }
  assert.doesNotMatch(projectionPrompt(unrelatedReply, { length: 'Breve' })[1].content, /la capturó/)
})

test('desenlaces verificados, prosa corta y rechazo de una contradicción o una jugada inventada', () => {
  const ctx = { ...narrativeContext([], null, '', []), outcome: 'draw', result: 'Ahogado' }
  const prompt = projectionPrompt(ctx, { length: 'Breve' })
  assert.match(prompt[1].content, /Empatamos por ahogado/)
  assert.equal(projectionFitsLore('Empatamos; tu silencio y el mío pesan lo mismo.', ctx), true)
  assert.equal(projectionFitsLore('Te derroté; tu silencio me recordó a Alba.', ctx), false)
  assert.equal(projectionFitsLore('Empatamos y la estación se quedó atrás.', { ...ctx, outcome: 'win' }), false)
  assert.equal(projectionFitsLore('GanÉ la partida y la estación se quedó atrás.', { ...ctx, outcome: null }), false)
  assert.deepEqual(unsupportedNotation('Con Qx4# y e4 todo se quedó atrás.', ctx), ['Qx4#', 'e4'])
  assert.deepEqual(unsupportedNotation('Con e4 la espera llegó a su fin.', { recentSan: ['e4'] }), [])
  const omitted = { ...ctx, outcome: null, current: { san: 'e4' }, related: { san: 'Qh5' } }
  const leaked = 'Tu Qh5 me recordó el tren que perdí.'
  assert.equal(projectionFitsLore(leaked, omitted), true)
  assert.equal(projectionFitsLore(leaked, omitted, { compact: true }), false)
  assert.equal(projectionFitsLore('Tu Dh5 me recordó el tren que perdí.', omitted, { compact: true }), false)
  assert.deepEqual(unsupportedNotation('Con Db8+ dejaste un asiento vacío.', { current: { san: 'Qb8+' } },
    { compact: true }), [])
  assert.equal(conciseProjection('Mi recuerdo (Mittens): jamás quise mirar atrás.', prompt), '')
  assert.equal(projectionFitsLore('Tu padre se fue y por eso aún me buscas.', ctx), false)
  assert.equal(conciseProjection('El tren se fue.Yo esperé.Alba nunca llegó.', prompt), '')
  assert.equal(conciseProjection('Vuelve. Se va. Nada se queda.', prompt), '')
  assert.equal(conciseProjection('<think> Voy a usar el tablero. </think>', prompt), '')
})

test('q4 WebGPU no exige f16, q4f16 falla antes de crear la sesión y el diagnóstico GPU no inventa hardware', () => {
  const sw = { features: new Set(['timestamp-query']), info: { isFallbackAdapter: true } }
  assert.equal(describeGpuAdapter(sw, { quantization: 'q4', profileGpu: true }).isFallbackAdapter, true)
  assert.throws(() => describeGpuAdapter(sw, { quantization: 'q4f16' }), /shader-f16/)
  assert.throws(() => describeGpuAdapter({ features: new Set(['shader-f16']) }, { profileGpu: true }), /timestamps/)
  const hw = { features: new Set(['shader-f16', 'timestamp-query']), info: { isFallbackAdapter: false } }
  assert.equal(describeGpuAdapter(hw, { quantization: 'q4f16', profileGpu: true }).shaderF16, true)
  assert.equal(describeGpuAdapter({ features: new Set() }, { quantization: 'q4' }).isFallbackAdapter, null)
  assert.throws(() => describeGpuAdapter(null), /adaptador/)
})

test('el límite real de partida es cuatro segundos y una respuesta simulada tardía mantiene el modo procedural', async () => {
  const oldWorker = globalThis.Worker
  const oldSet = globalThis.setTimeout
  let wait
  let nextSmoke = { text: 'simulado', ms: 1, adapter: { isFallbackAdapter: false } }
  class FakeWorker {
    postMessage({ id, type }) {
      if (type === 'load') queueMicrotask(() => this.onmessage({ data: { id, result: true } }))
      else if (type === 'generate' && !this.seenSmoke) {
        this.seenSmoke = true
        queueMicrotask(() => this.onmessage({ data: { id, result: nextSmoke } }))
      }
    }
    terminate() {}
  }
  globalThis.Worker = FakeWorker
  const runtime = new NeuralRuntime()
  const model = { id: 'fake', projectionQuality: 'PASS', projectionBackends: ['webgpu', 'wasm'] }
  try {
    await runtime.loadModel({ ...model, projectionQuality: 'NOT_VERIFIED' }, 'webgpu')
    assert.equal(runtime.projectionEligible, false)
    await assert.rejects(runtime.generate([], 1, { interactive: true }), /sin aceptación/)
    nextSmoke = { ...nextSmoke, adapter: { isFallbackAdapter: true } }
    await runtime.loadModel(model, 'webgpu')
    assert.equal(runtime.projectionEligible, false)
    nextSmoke = { ...nextSmoke, adapter: { isFallbackAdapter: false } }
    await runtime.loadModel(model, 'webgpu')
    assert.equal(runtime.projectionEligible, true)
    globalThis.setTimeout = (fn, ms) => {
      wait = ms
      return oldSet(fn, 1)
    }
    await assert.rejects(runtime.generate([], 1, { interactive: true }), /Tiempo de inferencia agotado/)
    assert.equal(wait, 4000)
    assert.equal(wait, INTERACTIVE_DEADLINE_MS)
    assert.equal(runtime.ready, false)
  } finally {
    globalThis.Worker = oldWorker
    globalThis.setTimeout = oldSet
    runtime.unload()
  }
})

test('el paquete ciego no filtra tiempos ni modelos y registra ejecuciones ausentes', () => {
  const corpus = [{ count: 9, context: { outcome: 'draw' }, category: 'draw' }]
  const sample = [{ ...corpus[0], neuralStatus: 'PASS', neuralText: 'Empatamos.', lastMs: 600, accepted: true }]
  const a = { source: 'qwen-secret', evidence: { model: 'qwen-secret', sample } }
  const b = { source: 'missing-sample', evidence: { model: 'gemma-secret', sample: [] } }
  const result = blindProjections(corpus, [a, b], 'seed-de-prueba')
  const visible = JSON.stringify(result.packet)
  assert.doesNotMatch(visible, /qwen|gemma|secret|600|latency|missing-sample/)
  assert.equal(result.packet.events[0].responses.length, 2)
  assert.deepEqual(new Set(result.packet.events[0].responses.map(r => r.text)), new Set(['Empatamos.', null]))
  assert.equal(result.key.entries.filter(e => e.status === 'NOT_RUN').length, 1)
  assert.throws(() => blindProjections(corpus, [{ ...a, evidence: { sample: [
    { ...sample[0], context: { outcome: 'win' } }
  ] } }, b], 'seed-de-prueba'), /contexto distinto/)
})

test('corpus estratificado legal y determinista de 32 casos, cuatro por categoría', async () => {
  const { buildRepairCorpus } = await import('../scripts/mittens-repair-corpus.js')
  const corpus = buildRepairCorpus()
  assert.equal(corpus.length, 32)
  assert.equal(new Set(corpus.map(c => c.count)).size, 32)
  assert.equal(new Set(corpus.map(c => c.category)).size, 8)
  for (const key of new Set(corpus.map(c => c.category))) assert.equal(corpus.filter(c => c.category === key).length, 4)
  assert.deepEqual(corpus, buildRepairCorpus())
  for (const { category, context } of corpus) {
    const [, prompt] = projectionPrompt(context, { length: 'Breve' })
    if (category === 'victoria') assert.match(prompt.content, /El jugador me ganó por jaque mate/)
    if (category === 'derrota') assert.match(prompt.content, /Gané la partida por jaque mate/)
    if (category === 'tablas') assert.match(prompt.content, /Empatamos/)
    if (category === 'sacrificio_dama') assert.match(prompt.content, /dama en oferta.*la capturó/)
    if (category === 'decision_irreversible') assert.match(prompt.content, /un peón se convirtió en/)
    if (category === 'oportunidad_perdida') assert.match(prompt.content, /se dejó escapar una ventaja/)
    if (category.startsWith('memoria_')) {
      const past = context.projectionMemory
      assert.equal(past.side, context.playerSide)
      assert.ok(context.current.ply - past.ply >= 16)
      assert.ok(prompt.content.includes('antes jugaste ' + past.san))
      assert.ok(prompt.content.includes('Mi recuerdo (Mittens)'))
      assert.deepEqual(unsupportedNotation(past.san + ' no era el final del andén.', context, { compact: true }), [])
      const foreign = { ...context, projectionMemory: { ...past, side: context.playerSide === 'w' ? 'b' : 'w' } }
      assert.doesNotMatch(projectionPrompt(foreign, { length: 'Breve' })[1].content, /antes jugaste/)
      if (category === 'memoria_final' && context.outcome === 'loss') assert.match(prompt.content, /concede la derrota/)
    }
    assert.doesNotMatch(prompt.content, /FEN|UCI| cp/)
  }
})
