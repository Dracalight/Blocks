import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { copyFile, mkdir, readdir } from 'node:fs/promises'

const target = new URL('../app/vendor/', import.meta.url)
await mkdir(target, { recursive: true })
await build({
  entryPoints: ['node_modules/@huggingface/transformers/dist/transformers.web.min.js'],
  outfile: fileURLToPath(new URL('transformers.web.min.js', target)),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  conditions: ['onnxruntime-web-use-extern-wasm']
})
for (const file of await readdir('node_modules/onnxruntime-web/dist')) {
  if (/^ort-wasm-simd-threaded(?:\.asyncify)?\.(wasm|mjs)$/.test(file)) {
    await copyFile('node_modules/onnxruntime-web/dist/' + file, new URL(file, target))
  }
}
await copyFile('node_modules/@huggingface/transformers/LICENSE', new URL('transformers-LICENSE', target))
await copyFile('app/licenses/onnxruntime', new URL('onnxruntime-LICENSE', target))

for (const file of ['sha2.js', '_md.js', '_u64.js', 'utils.js', 'LICENSE']) {
  await copyFile('node_modules/@noble/hashes/' + file, new URL(file === 'LICENSE' ? 'noble-hashes-LICENSE' : file, target))
}

await copyFile('node_modules/stockfish/bin/stockfish-19-asm.js',
  new URL('../app/engine/stockfish-19-asm.js', import.meta.url))
