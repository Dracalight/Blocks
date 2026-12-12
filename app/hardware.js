// NEXUS Hardware Adaptation Engine. All hardware values are capability probes,
// never promises about available memory or physical GPU utilization.
const timeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Error('probe timeout')), ms))])

export function supportsSIMD() {
  try {
    // WebAssembly function returning i8x16.splat(0).
    const simdProbe = new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123,
      3, 2, 1, 0, 10, 8, 1, 6, 0, 65, 0, 253, 15, 11
    ])
    return WebAssembly.validate(simdProbe)
  } catch { return false }
}

export async function inspectHardware() {
  const result = {
    webgpu: { available: !!navigator.gpu, adapter: false, device: false, backend: 'unavailable', features: [], limits: {} },
    wasm: { available: typeof WebAssembly === 'object', simd: supportsSIMD() },
    sharedArrayBuffer: typeof SharedArrayBuffer === 'function', isolated: !!globalThis.crossOriginIsolated,
    logicalCores: navigator.hardwareConcurrency || null, storage: null, tier: 0, profile: 'Universal',
    notes: []
  }
  try {
    if (navigator.storage?.estimate) {
      const { quota, usage } = await navigator.storage.estimate()
      if (Number.isFinite(quota)) result.storage = { quota, usage: usage || 0, available: Math.max(0, quota - (usage || 0)) }
    }
  } catch { result.notes.push('Storage estimate unavailable') }
  if (navigator.gpu) try {
    const adapter = await timeout(navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), 2500)
    if (adapter) {
      result.webgpu.adapter = true
      result.webgpu.features = [...adapter.features]
      result.webgpu.limits = { maxBufferSize: adapter.limits.maxBufferSize, maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize }
      const device = await timeout(adapter.requestDevice(), 2500)
      result.webgpu.device = !!device
      result.webgpu.backend = device ? 'WebGPU device ready (physical/software adapter not identifiable reliably)' : 'adapter only'
      device?.destroy()
    }
  } catch (e) { result.notes.push(`WebGPU probe failed: ${e.message}`) }
  // A capability probe can select a chess profile. Neural tiers require
  // a successful inference and are deliberately not inferred here.
  const started = performance.now()
  let checksum = 1
  for (let i = 0; i < 100000; i++) checksum = Math.imul(checksum ^ i, 2654435761)
  result.microbenchmark = { name: 'integer-mix-100k', ms: performance.now() - started, checksum }
  if (result.wasm.simd) {
    result.tier = 1
    result.profile = 'Mobile Lite'
  }
  return result
}

export const hardwareStatus = () => inspectHardware()
