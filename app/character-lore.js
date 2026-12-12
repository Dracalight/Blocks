// Canon ficticio de Mittens. Los recuerdos de este archivo nunca pertenecen al jugador.
export const characterLore = Object.freeze({
  version: 1,
  name: 'Mittens',
  history: 'Mittens se enamoró de Alba, su compañera de ajedrez en una estación. Alba quería su amistad. Mittens respetó su respuesta, pero tardó en dejar de esperar. Ahora lee el tablero con lucidez, nostalgia e ironía, también consigo mismo.',
  memories: Object.freeze({
    sacrifice: { fact: 'Cedí mi asiento junto a Alba. Ella agradeció el gesto y yo confundí gratitud con esperanza.', image: 'un asiento vacío' },
    capture: { fact: 'Guardé el caballo de madera que Alba me regaló y perdí el tren por volver a buscarlo.', image: 'un tren perdido' },
    missed: { fact: 'Mi carta quedó sin enviar. Cuando la releí, entendí que Alba ya había sido clara.', image: 'una carta sin enviar' },
    promotion: { fact: 'Cambié de estación esperando empezar de nuevo. Llegué con el mismo equipaje.', image: 'el mismo equipaje' },
    brilliant: { fact: 'Alba me enseñó una salida lateral. Yo llevaba horas buscando la puerta principal.', image: 'una puerta lateral' },
    win: { fact: 'Gané el torneo de la estación. El trofeo ocupó el asiento de enfrente.', image: 'un trofeo en el asiento de enfrente' },
    loss: { fact: 'Perdí nuestra última partida. Alba me estrechó la mano antes de subir al tren.', image: 'una despedida en el andén' },
    draw: { fact: 'Alba ofreció tablas en una partida de invierno. Nos quedamos un rato mirando la nieve.', image: 'nieve al otro lado del cristal' },
    waiting: { fact: 'Seguí yendo a la estación después de dejar de tomar el tren.', image: 'un reloj de estación' }
  })
})

const key = 'nexus-character-lore-v1'
const outcomes = ['win', 'loss', 'draw'] // Siempre desde la perspectiva de Mittens.

export function readLoreJournal(storage) {
  try {
    const journal = JSON.parse(storage.getItem(key))
    if (journal?.version !== characterLore.version || !Array.isArray(journal.entries)) return []
    return journal.entries.filter(entry => typeof entry?.id === 'string' &&
      entry.id.length <= 80 && outcomes.includes(entry.outcome)).slice(0, 12)
      .map(({ id, outcome }) => ({ id, outcome }))
  } catch { return [] }
}

export function rememberEnding(storage, id, outcome) {
  if (typeof id !== 'string' || id.length > 80 || !outcomes.includes(outcome)) return false
  try {
    const entries = readLoreJournal(storage)
    if (entries.some(entry => entry.id === id)) return false
    entries.unshift({ id, outcome })
    storage.setItem(key, JSON.stringify({ version: characterLore.version, entries: entries.slice(0, 12) }))
    return true
  } catch { return false }
}

export function mittensOutcome(result, playerSide) {
  if (result === '1/2-1/2') return 'draw'
  if (!['1-0', '0-1'].includes(result) || !['w', 'b'].includes(playerSide)) return null
  return (result === '1-0' ? 'w' : 'b') === playerSide ? 'loss' : 'win'
}

export function loreContext(context, journal = [], gameId) {
  const move = context.current
  const theme = outcomes.includes(context.outcome) ? context.outcome :
    move?.promotion ? 'promotion' : move?.classification === 'BRILLIANT' ? 'brilliant' :
    move?.pieceOffered ? 'sacrifice' : ['MISSED_OPPORTUNITY', 'BLUNDER'].includes(move?.classification) ? 'missed' :
    move?.captured ? 'capture' : 'waiting'
  const previous = journal.find(entry => entry.id !== gameId && outcomes.includes(entry.outcome))
  return { theme, memory: characterLore.memories[theme], priorOutcome: previous?.outcome }
}

export function proceduralEnding(outcome) {
  return {
    win: 'Gané la partida. Ya conozco los premios que dejan un asiento vacío.',
    loss: 'Me ganaste. Sé perder una partida y estrechar la mano: lo difícil, a veces, es dejar de esperar la revancha.',
    draw: 'Empatamos. Por una vez, cerrar la partida también fue una forma de quedarme.'
  }[outcome] ?? ''
}
