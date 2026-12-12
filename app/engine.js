import { supportsSIMD } from './hardware.js'

const simd = supportsSIMD()
let instance
let active

export function cancel() {
  active?.fail(new DOMException('Cancelado', 'AbortError'))
}

function variant(options) {
  if (!options.full) return simd ? 'stockfish-19-lite-single' : 'stockfish-19-asm'
  return crossOriginIsolated && typeof SharedArrayBuffer === 'function' && options.threads > 1
    ? 'stockfish-19' : 'stockfish-19-single'
}

export function search(position, options) {
  cancel()
  const name = variant(options)
  if (instance?.name !== name) {
    instance?.worker.terminate()
    instance = null
  }

  return new Promise((resolve, reject) => {
    if (!instance) instance = { name, worker: new Worker('./engine/' + name + '.js'), ready: false }
    const engine = instance
    const { worker } = engine
    const send = line => worker.postMessage(line)
    const pv = {}
    const timer = setTimeout(() => fail(Error('Tiempo de espera del motor agotado')), 30000 + options.ms)
    function fail(error) {
      if (active?.fail !== fail) return
      clearTimeout(timer)
      worker.terminate()
      instance = null
      active = null
      reject(error)
    }
    function configure() {
      const settings = {
        Threads: name === 'stockfish-19' ? options.threads : 1,
        Hash: options.hash,
        MultiPV: options.multiPV ?? 2,
        'Skill Level': options.skill ?? 20
      }
      for (const [key, value] of Object.entries(settings)) {
        if (key === 'Threads' && name !== 'stockfish-19') continue
        if (engine.settings?.[key] !== value) send('setoption name ' + key + ' value ' + value)
      }
      engine.settings = settings
      send('isready')
    }
    active = { fail }
    worker.onerror = () => fail(Error('No se pudo cargar el motor seleccionado'))
    worker.onmessage = ({ data }) => {
      if (active?.fail !== fail || typeof data !== 'string') return
      if (data === 'uciok') {
        engine.ready = true
        configure()
      }
      if (data === 'readyok') {
        send('position ' + position)
        send('go depth ' + options.depth + ' movetime ' + options.ms)
      }
      const info = data.match(/multipv (\d+).*?score (cp|mate) (-?\d+).*? pv (.+)/)
      if (info) pv[info[1]] = { type: info[2], value: Number(info[3]), line: info[4].split(' ') }
      if (data.startsWith('bestmove ')) {
        clearTimeout(timer)
        active = null
        resolve({ best: data.split(' ')[1], pv })
      }
    }
    if (engine.ready) configure()
    else send('uci')
  })
}
