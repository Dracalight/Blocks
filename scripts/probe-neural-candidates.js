const host = 'https://huggingface.co'
const candidates = [
  'onnx-community/Qwen2.5-0.5B-Instruct',
  'onnx-community/Qwen2.5-0.5B-Instruct-ONNX',
  'onnx-community/Qwen3-0.6B-ONNX',
  'onnx-community/Qwen3.5-0.8B-ONNX',
  'onnx-community/Qwen2.5-1.5B-Instruct-ONNX',
  'onnx-community/Qwen3-1.7B-ONNX',
  'onnx-community/gemma-3-1b-it-ONNX',
  'onnx-community/gemma-3-270m-it-ONNX',
  'onnx-community/EuroLLM-1.7B-Instruct-ONNX',
  'HuggingFaceTB/SmolLM2-1.7B-Instruct',
  'onnx-community/Llama-3.2-1B-Instruct-ONNX',
  'onnx-community/TinyLlama-1.1B-Chat-v1.0-ONNX',
  'onnx-community/StableLM-2-1.6B-Chat-ONNX',
  'onnx-community/InternLM2.5-1.8B-Chat-ONNX'
]
async function get(path) {
  return fetch(host + path, { signal: AbortSignal.timeout(20000) })
}
for (const id of candidates) {
  try {
    const base = await get('/api/models/' + id + '?blobs=true')
    if (!base.ok) {
      console.log(JSON.stringify({ id, status: base.status }))
      continue
    }
    const metadata = await base.json()
    const readme = await get('/' + id + '/resolve/' + metadata.sha + '/README.md')
    const card = readme.ok ? (await readme.text()).split('\n').slice(0, 25) : []
    const licenseFile = await get('/' + id + '/resolve/' + metadata.sha + '/LICENSE')
    const licenseHeader = licenseFile.ok ? (await licenseFile.text()).trim().slice(0, 150) : ''
    console.log(JSON.stringify({
      id, sha: metadata.sha, gated: metadata.gated, license: metadata.cardData?.license,
      tags: metadata.tags?.filter(tag => /^(?:license:|base_model:|es$)/.test(tag)),
      card, licenseHeader,
      files: metadata.siblings?.filter(file => /(?:q4|int4).*onnx|config\.json$/.test(file.rfilename))
        .map(file => [file.rfilename, file.size, file.lfs?.sha256])
    }))
  } catch (error) {
    console.log(JSON.stringify({ id, error: error.message }))
  }
}
