import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loreContext, mittensOutcome, readLoreJournal, rememberEnding } from '../app/character-lore.js'
import { conciseProjection, narrativeContext, projectionFitsLore, projectionPrompt, unsupportedNotation } from '../app/narrative.js'

test('canon temático y desenlaces desde la perspectiva de Mittens', () => {
  for (const [move, theme] of [
    [{ pieceOffered: true }, 'sacrifice'], [{ captured: 'n' }, 'capture'],
    [{ classification: 'MISSED_OPPORTUNITY' }, 'missed'], [{ promotion: 'q' }, 'promotion'],
    [{ classification: 'BRILLIANT', pieceOffered: true }, 'brilliant']
  ]) assert.equal(loreContext({ current: move }).theme, theme)
  assert.equal(mittensOutcome('0-1', 'b'), 'loss')
  assert.equal(mittensOutcome('0-1', 'w'), 'win')
  assert.equal(mittensOutcome('1-0', 'w'), 'loss')
  assert.equal(mittensOutcome('1/2-1/2', 'b'), 'draw')
  const context = { ...narrativeContext([], null, 'FEN', []), outcome: 'loss',
    lastMove: { san: 'Qh4#', uci: 'd8h4', side: 'b' } }
  const [system, user] = projectionPrompt(context, { mode: 'Filósofo', intensity: 2, length: 'Breve' })
  assert.match(user.content, /Alba quería su amistad/)
  assert.match(system.content, /Háblale de tú solo por su ajedrez/)
  assert.match(user.content, /El jugador me ganó/)
  assert.match(user.content, /Qh4#/)
  assert.doesNotMatch(user.content, /undefined/)
  assert.equal(conciseProjection('Alba quería su amistad. Perdí nuestra última partida.', [system, user]), '')
  assert.equal(conciseProjection('No me lo digas. No me lo digas.', [system, user]), '')
  assert.equal(conciseProjection('Me ganaste. El andén tendrá que esperar.', [system, user]), 'Me ganaste. El andén tendrá que esperar.')
  assert.doesNotMatch(user.content, /FEN|UCI|cp/)
  assert.deepEqual(unsupportedNotation('Con Qh4# terminó mi espera.', context), [])
  assert.equal(projectionFitsLore('Me ganaste. El andén tendrá que esperar.', context), true)
  assert.equal(projectionFitsLore('Te gané y la estación se quedó atrás.', context), false)
  assert.equal(projectionFitsLore('Tu pareja también te dejó esperando.', context), false)
})

test('el diario persiste un máximo de 12 resultados, sin PGN ni duplicados', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  assert.equal(rememberEnding(storage, 'g0', 'win'), true)
  assert.equal(rememberEnding(storage, 'g0', 'draw'), false)
  for (let i = 1; i <= 15; i++) rememberEnding(storage, 'g' + i, 'loss')
  const journal = readLoreJournal(storage)
  assert.equal(journal.length, 12)
  assert.deepEqual(journal[0], { id: 'g15', outcome: 'loss' })
  assert.equal(loreContext({ outcome: 'draw' }, journal, 'g15').priorOutcome, 'loss')
  assert.deepEqual(readLoreJournal({ getItem: () => 'corrupt' }), [])
})
