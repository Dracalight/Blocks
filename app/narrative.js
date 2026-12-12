// Rows are derived from legal chess.js moves and engine searches. Old rows
// without a ply still contribute to the immediate context.
export function narrativeContext(rows, current, fen, history) {
  const facts = row => ({
    ply: row.ply, side: row.color, san: row.move, uci: row.uci,
    classification: row.category, beforeCp: row.previous, afterCp: row.current,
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
    fen, current: facts(current), recentSan: history.slice(-8),
    immediate: rows.slice(-4, -1).map(facts), strategic: strategic.map(facts),
    related: distant ? facts(distant) : null
  }
}

export function projectionPrompt(context, { mode, intensity, length }) {
  const current = context.current
  const user = [
    'Personalidad: ' + mode + '. Intensidad: ' + intensity + '. Longitud: ' + length + '.',
    'Jugada actual: ' + current.san + ' (' + current.uci + '), ' + current.classification + '.',
    'Estimación desde el lado que jugó: ' + current.beforeCp + ' a ' + current.afterCp +
      ' cp. Pérdida: ' + current.lossCp + ' cp.',
    current.captured && 'Pieza capturada: ' + current.captured + '.',
    current.pieceOffered && 'La mejor respuesta del motor puede capturar la pieza ofrecida.',
    current.check && 'La jugada dio jaque.',
    current.actualReplySan && 'El rival respondió ' + current.actualReplySan + '.',
    context.related && 'Recuerdo: en media jugada ' + context.related.ply +
      ' se jugó ' + context.related.san + ' (' + context.related.classification + ').',
    'Últimas jugadas: ' + context.recentSan.slice(-4).join(' ') + '.',
    'Posición en FEN: ' + context.fen + '.',
    context.result && 'Resultado de la partida: ' + context.result + '.',
    'Escribe solo una frase original en español sobre esta decisión. Termina con un punto.'
  ].filter(Boolean).join('\n')
  return [
    { role: 'system', content: 'Hablas como Nexus, un personaje ficticio de ajedrez. ' +
      'Comenta la partida con una metáfora. Usa hechos de la descripción y SAN exactas. ' +
      'Evita ataques personales, código y la repetición de la descripción.' },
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
  const played = [context.current, context.related, ...context.immediate, ...context.strategic]
    .filter(Boolean)
    .flatMap(row => [row.san, row.uci, row.actualReplySan, row.actualReplyUci])
    .filter(Boolean)
  const allowed = new Set([...played, ...context.recentSan, ...played.map(move => move.replace(/[+#]$/, ''))])
  return [...new Set(candidates.filter(move => !allowed.has(move)))]
}
