import { AutoModelForCausalLM, AutoTokenizer, env, TextGenerationPipeline } from './vendor/transformers.web.min.js'

env.allowRemoteModels = false
env.allowLocalModels = true
env.useWasmCache = false
env.useBrowserCache = false
env.localModelPath = new URL('./local-models/', import.meta.url).href
env.backends.onnx.wasm.numThreads = 1
const vendor = new URL('./vendor/', import.meta.url)
function configureWasm(device) {
  const name = 'ort-wasm-simd-threaded' + (device === 'webgpu' ? '.asyncify' : '')
  env.backends.onnx.wasm.wasmPaths = {
    mjs: new URL(name + '.mjs', vendor).href,
    wasm: new URL(name + '.wasm', vendor).href
  }
}
let generator

self.onmessage = async ({ data }) => {
  const { id } = data
  try {
    if (data.type === 'load') {
      const { model, device } = data
      configureWasm(device)
      const modelPath = model.id + '-' + model.revision
      const options = { device, dtype: model.quantization, local_files_only: true }
      const tokenizer = await AutoTokenizer.from_pretrained(modelPath, options)
      const decoder = await AutoModelForCausalLM.from_pretrained(modelPath, options)
      generator = new TextGenerationPipeline({ task: 'text-generation', model: decoder, tokenizer })
      self.postMessage({ id, result: true })
    } else if (data.type === 'generate') {
      if (!Array.isArray(data.messages) || JSON.stringify(data.messages).length > 12000 ||
          !Number.isInteger(data.maxTokens) || data.maxTokens < 1 || data.maxTokens > 96) {
        throw Error('Se superó el presupuesto de contexto o salida')
      }
      const started = performance.now()
      const output = await generator(data.messages, {
        max_new_tokens: data.maxTokens, return_full_text: false
      })
      const generated = output[0]?.generated_text
      const text = Array.isArray(generated) ? generated.at(-1)?.content : generated
      if (typeof text !== 'string') throw Error('Respuesta del modelo inválida')
      self.postMessage({ id, result: { text, ms: performance.now() - started } })
    }
  } catch (error) {
    console.error(error)
    self.postMessage({ id, error: error.message })
  }
}
