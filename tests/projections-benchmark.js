import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Chess } from '../app/chess.js'
import { analyze, project } from '../app/analyzer.js'
import { narrativeContext } from '../app/narrative.js'
import { performance } from 'node:perf_hooks'

const engine = spawn(process.execPath, ['node_modules/stockfish/bin/stockfish-19-lite-single.js'])
const lines = createInterface({ input: engine.stdout })[Symbol.asyncIterator]()
const send = line => engine.stdin.write(line + '\n')
const watchdog = setTimeout(() => engine.kill(), 120000)
async function until(prefix, onLine = () => {}) {
  while (true) {
    const { value, done } = await lines.next()
    if (done) throw Error('Stockfish terminó antes de ' + prefix)
    if (value.startsWith(prefix)) return value
    onLine(value)
  }
}
async function search(game) {
  const pv = {}
  const history = game.history({ verbose: true }).map(move => move.lan)
  send('position startpos' + (history.length ? ' moves ' + history.join(' ') : ''))
  send('go depth 9')
  const result = await until('bestmove ', line => {
    const info = line.match(/multipv (\d+).*?score (cp|mate) (-?\d+).*? pv (.+)/)
    if (info) pv[info[1]] = { type: info[2], value: Number(info[3]), line: info[4].split(' ') }
  })
  return { best: result.split(' ')[1], pv }
}
let count = 0
try {
  send('uci'); await until('uciok')
  send('setoption name Threads value 1')
  send('setoption name Hash value 16')
  send('setoption name MultiPV value 3')
  send('isready'); await until('readyok')
  for (const opening of ['e4 e5', 'd4 d5', 'c4 e5', 'Nf3 Nf6', 'g3 d5']) {
    send('ucinewgame'); send('isready'); await until('readyok')
    const game = new Chess()
    const rows = []
    for (const san of opening.split(' ')) game.move(san)
    let before = await search(game)
    for (let index = 0; index < 40 && !game.isGameOver(); index++) {
      const legal = game.moves({ verbose: true }).sort((a, b) => a.lan.localeCompare(b.lan, 'en'))
      const lan = index % 11 === 9 ? legal[(index * 17) % legal.length].lan :
        index % 4 === 2 ? before.pv[3]?.line[0] || before.best : before.best
      const move = game.move(legal.find(candidate => candidate.lan === lan))
      const after = game.isGameOver() ? null : await search(game)
      const row = Object.assign(analyze(move, before, after, legal.length, game), {
        ply: game.history().length, color: move.color, uci: move.lan, reply: after?.best
      })
      rows.push(row)
      const context = narrativeContext(rows, row, game.fen(), game.history())
      const started = performance.now()
      const procedural = project(row, 'Filósofo', count)
      console.log(JSON.stringify({ opening, count: ++count, context, procedural,
        proceduralMs: performance.now() - started, neuralStatus: 'NOT_RUN' }))
      before = after
    }
  }
  if (count < 150) throw Error('Muestra insuficiente: ' + count)
} finally {
  clearTimeout(watchdog)
  engine.kill()
}
