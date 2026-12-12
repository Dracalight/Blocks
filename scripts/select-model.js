import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

const existing = JSON.parse(await readFile('MODEL_MANIFEST.json', 'utf8'))
if (existing.models.length) {
  console.log('Se conserva la revisión fijada en MODEL_MANIFEST.json')
  process.exit(0)
}

const candidates = [
  'onnx-community/Qwen2.5-0.5B-Instruct',
  'onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
  'onnx-community/SmolLM2-360M-Instruct',
  'onnx-community/SmolLM2-360M-Instruct-ONNX',
  'HuggingFaceTB/SmolLM2-360M-Instruct',
  'onnx-community/SmolLM2-135M-Instruct'
]
let selected = false
for (const id of candidates) {
  const response = await fetch('https://huggingface.co/api/models/' + id, {
    signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) continue
  const { sha } = await response.json()
  const result = spawnSync(process.execPath, ['scripts/lock-model.js', id, sha], { stdio: 'inherit' })
  if (result.status === 0) {
    console.log('Modelo bloqueado:', id, sha)
    selected = true
    break
  }
}
if (!selected) throw Error('No se encontró una versión compatible de los modelos candidatos')
