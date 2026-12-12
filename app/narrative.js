import { characterLore, loreContext } from './character-lore.js'

// Rows are derived from legal chess.js moves and engine searches. Old rows
// without a ply still contribute to the immediate context.
export function narrativeContext(rows, current, fen, history) {
  const facts = row => ({
    ply: row.ply, side: row.color, san: row.move, uci: row.uci,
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

export function projectionPrompt(context, { mode, intensity, length, journal, gameId, summary = false }) {
  const current = context.current
  const lore = loreContext(context, journal, gameId)
  const result = { win: 'Mittens ganó; el jugador perdió', loss: 'el jugador derrotó a Mittens', draw: 'la partida terminó en tablas' }[context.outcome]
  const strategic = context.related ?? context.strategic.at(-1)
  const user = [
    'Personalidad: ' + mode + '. Intensidad: ' + intensity + '. Longitud: ' + length + '.',
    current && 'Jugada analizada: ' + current.san + (current.uci ? ' (' + current.uci + ')' : '') + ', ' + current.classification + '.',
    current && 'Estimación desde el lado que jugó: ' + current.beforeCp + ' a ' + current.afterCp +
      ' cp. Pérdida: ' + current.lossCp + ' cp.',
    current?.captured && 'Pieza capturada: ' + current.captured + '.',
    current?.pieceOffered && 'La mejor respuesta del motor puede capturar la pieza ofrecida.',
    current?.check && 'La jugada dio jaque.',
    current?.actualReplySan && 'El rival respondió ' + current.actualReplySan + '.',
    current?.promotion && 'Promoción registrada: ' + current.promotion + '.',
    Number.isInteger(strategic?.ply) && 'Memoria del tablero: en media jugada ' + strategic.ply +
      ' se jugó ' + strategic.san + ' (' + strategic.classification + ').',
    context.lastMove && 'Última jugada real: ' + context.lastMove.san + ' (' + context.lastMove.uci + ').',
    result && 'Desenlace confirmado: ' + result + '.',
    lore.priorOutcome && 'Capítulo previo, desde la perspectiva de Mittens: ' +
      { win: 'victoria', loss: 'derrota', draw: 'tablas' }[lore.priorOutcome] + '.',
    'Últimas jugadas: ' + context.recentSan.slice(-4).join(' ') + '.',
    'Posición en FEN: ' + context.fen + '.',
    context.result && 'Resultado de la partida: ' + context.result + '.',
    summary ? 'Escribe dos frases breves de cierre en español.' :
      'Responde con una frase breve y original en español. Deja implícita la metáfora.'
  ].filter(Boolean).join('\n')
  return [
    { role: 'system', content: characterLore.history + ' Recuerdo ficticio de Mittens: ' + lore.memory.fact +
      ' Habla en primera persona de tu pasado y trata de tú al jugador solo por lo que hizo en el tablero. ' +
      'Une un hecho comprobado y tu recuerdo con ironía o un doble sentido. No supongas nada de la vida del jugador. ' +
      'Respeta el desenlace y las SAN exactas. No copies el recuerdo ni expliques la metáfora.' },
    { role: 'user', content: user }
  ]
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
