import { characterLore, loreContext } from './character-lore.js'

// Rows are derived from legal chess.js moves and engine searches. Old rows
// without a ply still contribute to the immediate context.
export function narrativeContext(rows, current, fen, history, playerSide = null) {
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
  const distant = current && older.find(row => Number.isInteger(row.ply) && current.ply - row.ply >= 16 &&
    (row.capture || row.sacrifice || row.loss >= 100) &&
    (row.piece === current.piece || row.capture === current.piece))
  const rankedMemory = current && ['w', 'b'].includes(playerSide) && Number.isInteger(current.ply)
    ? older.filter(row => row.color === playerSide && Number.isInteger(row.ply) && current.ply - row.ply >= 16 &&
      (row.check || row.capture || row.sacrifice || row.promotion || row.loss >= 100) &&
      (row.piece === current.piece || row.capture === current.piece ||
        (row.check && current.check) || (row.capture && current.capture) || current.move?.endsWith('#')))
      .sort((a, b) => Number(b.piece === current.piece) - Number(a.piece === current.piece) ||
        Number(Boolean(b.sacrifice || b.promotion || b.capture)) - Number(Boolean(a.sacrifice || a.promotion || a.capture)) ||
        b.ply - a.ply)[0] : null
  return {
    fen, playerSide, current: current ? facts(current) : null, recentSan: history.slice(-8),
    immediate: rows.slice(-4, -1).map(facts), strategic: strategic.map(facts),
    related: distant ? facts(distant) : null,
    projectionMemory: rankedMemory ? facts(rankedMemory) : null
  }
}

function confirmedOfferedCapture(current) {
  if (!current?.pieceOffered || current.classification === 'MISSED_OPPORTUNITY') return null
  const square = current.uci?.slice(2, 4)
  return /^[a-h][1-8]$/.test(square ?? '') && current.actualReplyUci?.slice(2, 4) === square &&
    /x/.test(current.actualReplySan ?? '') ? current.actualReplySan : null
}

function verifiedProjectionMemory(context) {
  const row = context.projectionMemory
  const now = context.current?.ply
  if (!row || !['w', 'b'].includes(context.playerSide) || row.side !== context.playerSide ||
      !Number.isInteger(now) || !Number.isInteger(row.ply) || now - row.ply < 16 ||
      typeof row.san !== 'string' || !/^[KQRBNa-hO][a-h0-9x=QRBN+#O-]{0,9}$/.test(row.san)) return null
  return row
}

export function projectionPrompt(context, { mode, length, journal, gameId, summary = false }) {
  const { current, outcome, lastMove, playerSide } = context
  const lore = loreContext(context, journal, gameId)
  const memory = verifiedProjectionMemory(context)
  const result = { win: 'Gané la partida', loss: 'El jugador me ganó', draw: 'Empatamos' }[outcome]
  const pieces = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' }
  const move = current?.san
  const actor = playerSide && current?.side
    ? (current.side === playerSide ? 'El jugador' : 'Mittens') : 'La jugada'
  const playedBy = actor === 'La jugada' ? 'Se jugó ' + move : actor + ' jugó ' + move
  let event
  if (result) {
    const cause = context.result === 'Ahogado' && outcome === 'draw' ? ' por ahogado'
      : context.result === 'Jaque mate' && outcome !== 'draw' ? ' por jaque mate' : ''
    event = result + cause + (lastMove?.san ? '; última jugada: ' + lastMove.san : '')
  } else if (move) {
    if (current.classification === 'MISSED_OPPORTUNITY') event = playedBy + ' y se dejó escapar una ventaja'
    else if (current.pieceOffered) {
      event = playedBy + ' y dejó ' + (pieces[current.piece] ?? 'una pieza') + ' en oferta'
      const capture = confirmedOfferedCapture(current)
      if (capture) event += '; la respuesta ' + capture + ' la capturó'
    } else if (current.promotion && pieces[current.promotion]) {
      event = playedBy + ' y un peón se convirtió en ' + pieces[current.promotion]
    } else if (pieces[current.captured]) event = playedBy + ' y capturó ' + pieces[current.captured]
    else event = playedBy
    if (current.check) event += '; la jugada dio jaque'
  }
  const voice = outcome === 'loss' ? 'nostalgia con ironía hacia ti mismo; concede la derrota con dignidad' : ({
    'Filósofo': 'reflexivo', 'Melancólico': 'nostalgia', 'Competitivo': 'ironía seca',
    'Humorístico': 'humor sutil', 'Entrenador': 'claridad y calidez'
  }[mode] ?? 'ironía melancólica')
  const past = memory && ('En esta partida, antes jugaste ' + memory.san +
    (pieces[memory.captured] ? ' y capturaste ' + pieces[memory.captured] :
      memory.promotion && pieces[memory.promotion] ? ' y coronaste ' + pieces[memory.promotion] :
        memory.check ? ' y diste jaque' : '') + '.')
  return [
    { role: 'system', content: 'Soy Mittens. Escribo en español, ' +
      (summary || outcome || length === 'Media' ? 'en una o dos frases' : 'en una frase breve') +
      '. Háblale de tú solo por su ajedrez. Une ' + (memory ? 'las dos jugadas' : 'el hecho del tablero') +
      ' con mi recuerdo de Alba: un doble sentido original, sin inventar ni explicar.' },
    { role: 'user', content: [
      'Tablero ahora: ' + (event ?? 'No hay jugada registrada') + '.',
      past,
      'Mi recuerdo (Mittens): Alba quería su amistad. ' + lore.memory.fact,
      'Tono: ' + voice + '.'
    ].filter(Boolean).join('\n') }
  ]
}

export function conciseProjection(text, messages) {
  const phrase = text.trim().replace(/^["«“]+|["»”]+$/g, '').trim()
  const words = value => value.toLocaleLowerCase('es').match(/[\p{L}\p{N}]+/gu) ?? []
  const tokens = words(phrase)
  if (tokens.length < 5 || tokens.length > 32 || (phrase.match(/[.!?…]+["»”]?(?=\s|$)/g) ?? []).length > 2 ||
      /[.!?…]["»”]?(?=\p{L})/u.test(phrase) ||
      /<[^>]+>|^(tablero(?: ahora)?|tono|pasado de mittens|mi recuerdo(?: \(mittens\))?|respuesta)\s*:/i.test(phrase)) return ''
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

export function unsupportedNotation(text, context, { compact = false } = {}) {
  const candidates = [...text.matchAll(/(?:^|[^\p{L}\p{N}])((?:[KQRBNDTCA][a-h1-8]{0,2}x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][18]=[QRBNDTCA]|O-O(?:-O)?|[a-h][1-8][a-h][1-8][qrbn]?|[KQRBNDTCA]x(?:[a-h]|[1-8])|[a-h][1-8])[+#]?)(?=$|[^\p{L}\p{N}])/gu)]
    .map(match => match[1])
  const played = compact
    ? [context.outcome ? context.lastMove?.san : context.current?.san,
      context.outcome ? null : confirmedOfferedCapture(context.current), verifiedProjectionMemory(context)?.san].filter(Boolean)
    : [context.current, context.lastMove, context.related, ...(context.immediate ?? []), ...(context.strategic ?? [])]
      .filter(Boolean)
      .flatMap(row => [row.san, row.uci, row.actualReplySan, row.actualReplyUci])
      .filter(Boolean)
  const allowed = new Set([...played, ...(compact ? [] : (context.recentSan ?? [])),
    ...played.map(move => move.replace(/[+#]$/, ''))])
  const es = { D: 'Q', T: 'R', C: 'N', A: 'B', R: 'K' }
  const translated = move => move.replace(/^[DTCAR]/, letter => es[letter])
    .replace(/=([DTCA])/, (_, letter) => '=' + es[letter])
  return [...new Set(candidates.filter(move => !allowed.has(move) && !allowed.has(translated(move))))]
}

export function projectionFitsLore(text, context, policy) {
  if (!projectionIsProse(text) || unsupportedNotation(text, context, policy).length) return false
  const phrase = text.toLocaleLowerCase('es')
  if (/\b(?:tu expareja|tu pareja|tu vida amorosa|tu padre|tu madre|tus padres|te enamoraste|enamorado de ti|nadie te ama|nadie te quiere|alba te (?:rechazó|abandonó|amaba))(?=$|[^\p{L}])/u.test(phrase)) return false
  const claimsMittensWon = /\b(?:te gané|te derroté|gané la partida)(?=$|[^\p{L}])/u.test(phrase)
  const claimsPlayerWon = /\b(?:me ganaste|me derrotaste|perdí la partida)(?=$|[^\p{L}])/u.test(phrase)
  const claimsDraw = /\b(?:empatamos|fue(?:ron)? tablas|la partida (?:acabó|terminó|quedó) en tablas)(?=$|[^\p{L}])/u.test(phrase)
  if ((claimsMittensWon && context.outcome !== 'win') || (claimsPlayerWon && context.outcome !== 'loss') ||
      (claimsDraw && context.outcome !== 'draw')) return false
  return true
}
