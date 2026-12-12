import { readFile } from 'node:fs/promises'
import { projectionIsProse, unsupportedNotation } from '../app/narrative.js'

const path = process.argv[2]
if (!path) throw Error('Indica el JSON de evidencia extraído del ensayo de navegador')
const record = JSON.parse(await readFile(path, 'utf8'))
const rows = record.results ?? record.sample
const measure = key => ({
  characters: rows.reduce((sum, row) => sum + row[key].length, 0),
  proseFormat: rows.filter(row => projectionIsProse(row[key])).length,
  unsupportedNotation: rows.flatMap(row => {
    const moves = unsupportedNotation(row[key], row.context)
    return moves.length ? [{ event: row.count, moves }] : []
  })
})
console.log(JSON.stringify({
  events: rows.length,
  procedural: measure('procedural'),
  neural: measure('neuralText'),
  semanticFactuality: 'NOT_VERIFIED'
}, null, 2))
