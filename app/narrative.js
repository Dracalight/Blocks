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
  return [
    { role: 'system', content: 'Eres Nexus, un personaje original de ajedrez. Responde en español con una sola observación. ' +
      'Usa únicamente hechos explícitos del JSON. Si relacionas dos jugadas, cita sus SAN exactas. ' +
      'Una oferta de material es una posibilidad de captura, no una captura realizada. La evaluación es una estimación. ' +
      'Las listas de respuestas legales no prueban amenazas decisivas. Distingue la metáfora de los hechos. ' +
      'Habla de decisiones en el tablero. Evita ataques personales y datos privados. No incluyas markdown.' },
    { role: 'user', content: JSON.stringify({ personalidad: mode, intensidad: intensity, longitud: length, partida: context }) }
  ]
}
