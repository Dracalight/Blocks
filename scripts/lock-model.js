import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'

const [repo, revision, dtype = 'q4', mode] = process.argv.slice(2)
if (!['q4', 'q4f16'].includes(dtype)) throw Error('Cuantización sin soporte')
const diagnostic = mode === 'diagnostic'
const maxPart = diagnostic ? 1600000000 : 600000000
if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '') || !/^[a-f0-9]{40}$/.test(revision ?? '')) {
  throw Error('Uso: npm run lock-model -- OWNER/REPO SHA_DEL_COMMIT')
}
const host = 'https://huggingface.co'
async function request(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(response.status + ' ' + url)
  return response
}
const metadata = await (await request(host + '/api/models/' + repo + '/revision/' + revision + '?blobs=true')).json()
let apache = metadata.cardData?.license === 'apache-2.0' || metadata.tags?.includes('license:apache-2.0')
if (!apache && !metadata.cardData?.license && !metadata.tags?.some(tag => tag.startsWith('license:'))) {
  const readme = await fetch(host + '/' + repo + '/resolve/' + revision + '/README.md', {
    signal: AbortSignal.timeout(30000)
  })
  if (readme.ok) {
    const frontmatter = (await readme.text()).match(/^---\r?\n([\s\S]*?)\r?\n---/)
    apache = /^license:\s*["']?apache-2\.0["']?\s*$/mi.test(frontmatter?.[1] ?? '')
  }
}
let licenseSource
if (!apache && diagnostic && !metadata.cardData?.license &&
    !metadata.tags?.some(tag => tag.startsWith('license:'))) {
  const base = metadata.tags?.find(tag => /^base_model:quantized:Qwen\/[A-Za-z0-9.-]+$/.test(tag))
  if (base && repo.startsWith('onnx-community/')) {
    const upstream = base.slice('base_model:quantized:'.length)
    const licensed = await (await request(host + '/api/models/' + upstream)).json()
    apache = /^[a-f0-9]{40}$/.test(licensed.sha ?? '') &&
      (licensed.cardData?.license === 'apache-2.0' || licensed.tags?.includes('license:apache-2.0'))
    if (apache) licenseSource = host + '/' + upstream + '/tree/' + licensed.sha
  }
}
if (metadata.sha !== revision || !apache) {
  throw Error('Revisión o licencia Apache-2.0 sin verificar: ' + repo + ' ' +
    JSON.stringify({ revisionMatches: metadata.sha === revision, license: metadata.cardData?.license,
      tags: metadata.tags?.filter(tag => tag.startsWith('license:')) }))
}
const graph = 'onnx/model_' + dtype + '.onnx'
const external = metadata.siblings.filter(file => file.rfilename === graph + '_data')
const paths = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json',
  graph, ...external.map(file => file.rfilename)]
const files = []
for (const path of paths) {
  const entry = metadata.siblings?.find(file => file.rfilename === path)
  if (!entry && path === 'generation_config.json') continue
  if (!Number.isSafeInteger(entry?.size) || entry.size <= 0 || entry.size > maxPart) throw Error('Tamaño sin verificar: ' + path)
  const url = host + '/' + repo + '/resolve/' + revision + '/' + path
  let sha256 = entry.lfs?.sha256
  if (!sha256 && path.endsWith('.json') && entry.size < 32000000) {
    const data = Buffer.from(await (await request(url)).arrayBuffer())
    if (data.length !== entry.size) throw Error('Tamaño inesperado: ' + path)
    sha256 = createHash('sha256').update(data).digest('hex')
  }
  if (!/^[a-f0-9]{64}$/.test(sha256 ?? '')) throw Error('SHA-256 sin verificar: ' + path)
  files.push({ path, url, bytes: entry.size, sha256 })
}
if (metadata.siblings.some(file => file.rfilename.startsWith(graph + '_') && file.rfilename !== graph + '_data')) {
  throw Error('Fragmentación ONNX sin soporte en esta receta')
}
const model = {
  id: repo.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name: repo.split('/')[1],
  upstream: host + '/' + repo, revision, license: 'Apache-2.0',
  quantization: dtype, licenseSource, externalData: Boolean(external.length),
  projectionQuality: 'NOT_VERIFIED', diagnostic, requirements: 'WASM SIMD de 64 bits o WebGPU compatible. La RAM necesaria depende del navegador.',
  files
}
const json = JSON.stringify({ schema: 1, models: [model] }, null, 2) + '\n'
await writeFile('MODEL_MANIFEST.json', json)
await writeFile('app/model-manifest.json', json)
