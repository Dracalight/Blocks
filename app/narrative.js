import { characterLore, loreContext } from './character-lore.js'

// Rows are derived from legal chess.js moves and engine searches. Old rows
// without a ply still contribute to the immediate context.
export function narrativeContext(rows, current, fen, history) {
  const facts = row => ({
    ply: row.ply, side: row.color, piece: row.piece, san: row.move, uci: row.uci,
    classification: row.category, promotion: row.promotion, beforeCp: row.previous, afterCp: row.current,
    lossCp: row.loss, captured: row.capture, check: row.check,
    pieceOffered: Boolean(row.sacrifice),
    engineAlternativeUci: row.best, engineReplyUci: row.reply,
    actualReplySan: row.actualReplySan, actualReplyUci: row.actualReplyUci,
    opponentChecksOrCaptures: row.threats?.slice(0, 6)
  })
  const older = rows.slice(0, -4)
  const strategic = older.filter(row => row.loss >= 100 || row.sacrifice || row.promotion)
    .sort((a, b) => Number(b.sacrifice) - Number(a.sacrifice) || b.loss - a.loss)
    .slice(0, 4).sort((a, b) => a.ply - b.ply)
  const distant = older.find(row => Number.isInteger(row.ply) && current.ply - row.ply >= 16 &&
    (row.capture || row.sacrifice || row.loss >= 100) &&
    (row.piece === current.piece || row.capture === current.piece))
  return {
    fen, current: current ? facts(current) : null, recentSan: history.slice(-8),
    immediate: rows.slice(-4, -1).map(facts), strategic: strategic.map(facts),
    related: distant ? facts(distant) : null
  }
}

export function projectionPrompt(context, { mode, length, journal, gameId, summary = false }) {
  const { current, outcome, lastMove, related } = context
  const lore = loreContext(context, journal, gameId)
  const result = { win: 'Gané la partida', loss: 'El jugador me ganó', draw: 'Empatamos' }[outcome]
  const pieces = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama' }
  const move = current?.san
  let event = result && result + (lastMove ? ' tras ' + lastMove.san : '')
  if (!event && move) {
    if (current.classification === 'MISSED_OPPORTUNITY') event = 'Con ' + move + ' el jugador dejó escapar una ventaja'
    else if (current.pieceOffered) event = 'Con ' + move + ' el jugador dejó su ' +
      (pieces[current.piece] ?? 'pieza') + ' expuesta a captura' +
      (current.classification === 'BRILLIANT' ? ' y encontró una jugada brillante' : '')
    else if (current.promotion) event = 'El jugador coronó un peón con ' + move
    else if (pieces[current.captured]) event = 'El jugador capturó un ' + pieces[current.captured] + ' con ' + move
    else event = 'El jugador jugó ' + move
  }
  const voice = {
    'Filósofo': 'reflexivo', 'Melancólico': 'nostalgia', 'Competitivo': 'ironía seca',
    'Humorístico': 'humor sutil', 'Entrenador': 'claridad y calidez'
  }[mode] ?? 'ironía melancólica'
  return [
    { role: 'system', content: 'Eres Mittens. Escribe en español ' +
      (summary || length === 'Media' ? 'hasta dos frases' : 'una frase breve') +
      ' para el jugador. Cruza la jugada real con tu recuerdo de Alba. Háblale de tú solo por su ajedrez. ' +
      'Habla de tu pasado en primera persona. Deja el doble sentido implícito.' },
    { role: 'user', content: [
      'Tablero: ' + (event ?? 'No hay jugada registrada') + '.',
      related && Number.isInteger(related.ply) && 'Antes el jugador jugó ' + related.san + '.',
      'Pasado de Mittens: Alba quería su amistad. ' + lore.memory.fact,
      'Tono: ' + voice + '.'
    ].filter(Boolean).join('\n') }
  ]
}

export function conciseProjection(text, messages) {
  const phrase = text.trim().replace(/^["«“]+|["»”]+$/g, '').trim()
  const words = value => value.toLocaleLowerCase('es').match(/[\p{L}\p{N}]+/gu) ?? []
  const tokens = words(phrase)
  if (tokens.length < 5 || tokens.length > 32 || (phrase.match(/[.!?…]+(?=\s|$)/g) ?? []).length > 2 ||
      /<[^>]+>|^(tablero|tono|pasado de mittens|respuesta)\s*:/i.test(phrase)) return ''
  const triples = new Set()
  const input = messages.map(message => ' ' + words(message.content).join(' ') + ' ')
  for (let i = 0; i + 2 < tokens.length; i++) {
    const triple = tokens.slice(i, i + 3).join(' ')
    if (triples.has(triple)) return ''
    triples.add(triple)
    if (i + 6 <= tokens.length && input.some(line => line.includes(' ' + tokens.slice(i, i + 6).join(' ') + ' '))) return ''
  }
  return phrase
}

export function projectionIsProse(text) {
  const phrase = text.trim()
  return /[.!?…»”"]$/.test(phrase) && /\p{L}+(?:\s+[^\s]*\p{L}+){3}/u.test(phrase) &&
    !/[{}\[\]`]/.test(phrase) && !/^(personalidad|fen|intensidad|longitud|posición en fen|jugada actual)\s*:/i.test(phrase)
}

export function unsupportedNotation(text, context) {
  const candidates = [...text.matchAll(/(?:^|[^\p{L}\p{N}])((?:[KQRBN][a-h1-8]{0,2}x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][18]=[QRBN]|O-O(?:-O)?|[a-h][1-8][a-h][1-8][qrbn]?)[+#]?)(?=$|[^\p{L}\p{N}])/gu)]
    .map(match => match[1])
  const played = [context.current, context.lastMove, context.related, ...context.immediate, ...context.strategic]
    .filter(Boolean)
    .flatMap(row => [row.san, row.uci, row.actualReplySan, row.actualReplyUci])
    .filter(Boolean)
  const allowed = new Set([...played, ...context.recentSan, ...played.map(move => move.replace(/[+#]$/, ''))])
  return [...new Set(candidates.filter(move => !allowed.has(move)))]
}

export function projectionFitsLore(text, context) {
  if (!projectionIsProse(text) || unsupportedNotation(text, context).length) return false
  const phrase = text.toLocaleLowerCase('es')
  if (/\b(?:tu expareja|tu pareja|tu vida amorosa|te enamoraste|enamorado de ti|nadie te ama|nadie te quiere|alba te (?:rechazó|abandonó|amaba))(?=$|[^\p{L}])/u.test(phrase)) return false
  const claimsMittensWon = /\b(?:te gané|te derroté|gané la partida)(?=$|[^\p{L}])/u.test(phrase)
  const claimsPlayerWon = /\b(?:me ganaste|me derrotaste|perdí la partida)\b/u.test(phrase)
  if (context.outcome && ((claimsMittensWon && context.outcome !== 'win') ||
    (claimsPlayerWon && context.outcome !== 'loss'))) return false
  return true
}
