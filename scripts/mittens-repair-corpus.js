import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { Chess } from '../app/chess.js'
import { narrativeContext } from '../app/narrative.js'
import { mittensOutcome } from '../app/character-lore.js'

const operaPrefix = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7'
const Q = '7k/8/5KQ1/8/8/8/8/8 w - - 0 1'
const R = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1'
const opposite = side => side === 'w' ? 'b' : 'w'

function mirrorFen(fen, files, colors) {
  let [board, turn, castle, ep, halfMove, fullMove] = fen.split(' ')
  if (castle !== '-' || ep !== '-') throw Error('El fixture de simetría no puede tener enroque ni al paso')
  if (files) board = board.split('/').map(rank => [...rank].reverse().join('')).join('/')
  if (colors) {
    board = board.split('/').reverse().join('/').replace(/[a-z]/gi, p =>
      p === p.toLowerCase() ? p.toUpperCase() : p.toLowerCase())
    turn = opposite(turn)
  }
  return [board, turn, castle, ep, halfMove, fullMove].join(' ')
}

function mirrorMove(lan, files, colors) {
  return lan.replace(/[a-h][1-8]/g, sq => (files ? 'hgfedcba'['abcdefgh'.indexOf(sq[0])] : sq[0]) +
    (colors ? String(9 - +sq[1]) : sq[1]))
}

function asMove(lan) {
  return { from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] }
}

const lastOf = m => ({ san: m.san, uci: m.lan, side: m.color })
function aRow(m, ply, data = {}) {
  return { move: m.san, uci: m.lan, piece: m.piece, color: m.color, capture: m.captured,
    promotion: m.promotion, check: /[+#]$/.test(m.san), ply, ...data }
}

export function buildRepairCorpus() {
  const corpus = []
  const add = (category, context) => corpus.push({ count: 1001 + corpus.length, category, context })

  const opera = new Chess()
  for (const san of operaPrefix.split(' ')) opera.move(san)
  const operaOffer = opera.move('Qb8+')
  const operaReply = opera.move('Nxb8')
  const operaMate = opera.move('Rd8#')
  for (const [files, colors] of [[false,false], [true,false], [false,true], [true,true]]) {
    // These fixtures replay only the final three moves. Strip irrelevant castling rights
    // before mirroring so we never assert that a mirrored castling move was played.
    const [board, turn, , , hm, fm] = operaOffer.before.split(' ')
    const start = [board, turn, '-', '-', hm, fm].join(' ')
    const game = new Chess(mirrorFen(start, files, colors))
    const move = m => game.move(asMove(mirrorMove(m.lan, files, colors)))
    const offer = move(operaOffer)
    const reply = move(operaReply)
    const fin = move(operaMate)
    if (offer.piece !== 'q' || reply.captured !== 'q' || !game.isCheckmate()) throw Error('Sacrificio no verificado')
    const row = aRow(offer, 31, { sacrifice: true, category: 'BRILLIANT', actualReplySan: reply.san, actualReplyUci: reply.lan })
    add('sacrificio_dama', narrativeContext([row], row, reply.after, [offer.san, reply.san], offer.color))
    if (!fin.san.endsWith('#')) throw Error('Continuación sin mate')
  }

  for (const [fen, files, colors] of [[Q,false,false], [Q,true,true], [R,false,false], [R,true,true]]) {
    const start = mirrorFen(fen, files, colors)
    const mate = new Chess(start)
    const moves = mate.moves({ verbose: true })
    const best = moves.find(m => m.san.endsWith('#'))
    const miss = moves.find(m => !m.san.endsWith('#'))
    if (!best || !miss) throw Error('Posición sin alternativa legal para evaluar')
    const last = mate.move(asMove(best.lan))
    if (!mate.isCheckmate()) throw Error('Mate no comprobado')
    const result = last.color === 'w' ? '1-0' : '0-1'
    // From the player's point of view, not Mittens's.
    for (const [side, category] of [[last.color, 'victoria'], [opposite(last.color), 'derrota']]) {
      add(category, { ...narrativeContext([], null, mate.fen(), [last.san], side),
        outcome: mittensOutcome(result, side), result: 'Jaque mate', lastMove: lastOf(last) })
    }
    const missed = new Chess(start)
    const moved = missed.move(asMove(miss.lan))
    if (missed.isCheckmate()) throw Error('La jugada perdida dio mate')
    const row = aRow(moved, 1, { category:'MISSED_OPPORTUNITY', best: best.lan })
    add('oportunidad_perdida', narrativeContext([row], row, missed.fen(), [moved.san], moved.color))
  }

  const repetition = new Chess()
  for (const san of 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8'.split(' ')) repetition.move(san)
  for (const game of [
    new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1'), new Chess('7k/8/8/8/8/8/8/K7 w - - 0 1'),
    new Chess('7k/8/8/8/8/8/8/KR6 w - - 100 1'), repetition
  ]) {
    if (!game.isDraw()) throw Error('Tablas no comprobadas')
    const h = game.history({ verbose:true })
    add('tablas', { ...narrativeContext([], null, game.fen(), h.map(m => m.san), 'w'),
      outcome:'draw', result:game.isStalemate()?'Ahogado':'Tablas', lastMove:h.length ? lastOf(h.at(-1)) : null })
  }

  const pawn = '7k/P7/8/8/8/8/8/4K3 w - - 0 1'
  for (const [promotion, files, colors] of [['q',false,false], ['r',true,false], ['b',false,true], ['n',true,true]]) {
    const game = new Chess(mirrorFen(pawn,files,colors))
    const moved = game.move(asMove(mirrorMove('a7a8'+promotion,files,colors)))
    if (moved.promotion !== promotion) throw Error('Promoción no comprobada')
    const row = aRow(moved,1)
    add('decision_irreversible', narrativeContext([row], row, game.fen(), [moved.san], moved.color))
  }
  // Long legal replays, not fabricated move pairs. Each row's color, ply,
  // notation and captured piece come from the same game's move history.
  const games = [
    { line: operaPrefix + ' Qb8+ Nxb8 Rd8#', anchors: ['Qb8+', 'Nxb8'] },
    { line: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
      anchors: ['Bxf4', 'Qxb2'] }
  ]
  function withReplay(moves, selectedPly, playerSide, terminal = false) {
    const prefix = moves.slice(0, selectedPly)
    const rows = prefix.flatMap((m, i) => {
      if (m.color !== playerSide) return []
      const reply = prefix[i + 1] ?? (!terminal && i === selectedPly - 1 ? moves[i + 1] : null)
      const offer = m.piece === 'q' && reply?.captured === 'q' && reply.to === m.to
      return [aRow(m, i + 1, { category: /#$/.test(m.san) ? 'CHECKMATE' : offer ? 'BRILLIANT' : undefined,
        sacrifice: offer, actualReplySan: reply?.san, actualReplyUci: reply?.lan })]
    })
    const current = rows.at(-1)
    const last = prefix.at(-1)
    const context = narrativeContext(rows, current, last.after, prefix.map(m => m.san), playerSide)
    if (!context.projectionMemory || context.projectionMemory.ply !== moves.findIndex((m, i) =>
      i + 1 === context.projectionMemory.ply && m.color === playerSide && m.san === context.projectionMemory.san) + 1) {
      throw Error('Enlace distante sin respaldo en la misma partida')
    }
    if (!terminal) return context
    return { ...context, outcome: mittensOutcome(last.color === 'w' ? '1-0' : '0-1', playerSide),
      result: 'Jaque mate', lastMove: lastOf(last) }
  }
  for (const { line, anchors } of games) {
    const game = new Chess()
    const moves = line.split(' ').map(san => game.move(san))
    if (!game.isCheckmate()) throw Error('El replay distante no terminó en mate')
    for (const san of anchors) {
      const index = moves.findIndex(m => m.san === san)
      if (index < 0) throw Error('No aparece el punto de anclaje: ' + san)
      add('memoria_jugada', withReplay(moves, index + 1, moves[index].color))
    }
    for (const color of ['w', 'b']) add('memoria_final', withReplay(moves, moves.length, color, true))
  }
  return corpus
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Indica una ruta para el JSON del corpus')
  await writeFile(process.argv[2], JSON.stringify({ schema: 2, corpus: buildRepairCorpus() }, null, 2) + '\n')
}
