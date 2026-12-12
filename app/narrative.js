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
  const compact = row => row && {
    ply: row.ply, SAN: row.san, clase: row.classification, pérdida_cp: row.lossCp,
    captura: row.captured, oferta: row.pieceOffered || undefined
  }
  const current = context.current
  const partida = {
    fen: context.fen,
    actual: {
      ...compact(current), UCI: current.uci, antes_cp: current.beforeCp, después_cp: current.afterCp,
      jaque: current.check || undefined, mejor_UCI: current.engineAlternativeUci,
      respuesta_real_SAN: current.actualReplySan
    },
    últimas_SAN: context.recentSan.slice(-6),
    decisiones: context.strategic.slice(0, 3).map(compact),
    recuerdo: compact(context.related),
    resultado: context.result
  }
  return [
    { role: 'system', content: 'Eres Nexus. Escribe una sola observación breve en español sobre esta partida. ' +
      'Usa solo hechos del JSON. Cita SAN exactas. Una oferta no es una captura. ' +
      'Las evaluaciones son estimaciones. Distingue metáforas de hechos. Evita ataques personales y markdown.' },
    { role: 'user', content: JSON.stringify({ personalidad: mode, intensidad: intensity, longitud: length, partida }) }
  ]
}
