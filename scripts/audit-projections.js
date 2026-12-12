import { readFile } from 'node:fs/promises'
import { projectionFitsLore, projectionIsProse, unsupportedNotation } from '../app/narrative.js'

const path = process.argv[2]
if (!path) throw Error('Indica el JSON de evidencia extraído del ensayo de navegador')
const record = JSON.parse(await readFile(path, 'utf8'))
const rows = record.results ?? record.sample
function measure(key) {
  const samples = rows.filter(row => typeof row[key] === 'string')
  return {
    samples: samples.length,
    characters: samples.reduce((sum, row) => sum + row[key].length, 0),
    proseFormat: samples.filter(row => projectionIsProse(row[key])).length,
    automaticLoreGate: samples.filter(row => projectionFitsLore(row[key], row.context)).length,
    unsupportedNotation: samples.flatMap(row => {
      const moves = unsupportedNotation(row[key], row.context)
      return moves.length ? [{ event: row.count, moves }] : []
    })
  }
}
console.log(JSON.stringify({
  events: rows.length,
  procedural: measure('procedural'),
  neural: measure('neuralText'),
  semanticFactuality: 'NOT_VERIFIED'
}, null, 2))
