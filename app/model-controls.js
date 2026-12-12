import { NeuralRuntime } from './neural-runtime.js'
import { catalog, downloadModel, installed, removeModel } from './models.js'

export const neural = new NeuralRuntime()

export async function bindModelControls(canLoad) {
  const element = id => document.getElementById(id)
  const choice = element('model-choice')
  const status = element('model-status')
  const progress = element('model-progress')
  const start = element('model-download')
  const load = element('model-load')
  const remove = element('model-delete')
  const stop = element('model-cancel')
  let controller
  let working = false
  const models = await catalog().catch(error => {
    status.textContent = error.message
    return []
  })
  for (const model of models) choice.add(new Option(model.name, model.id))
  const current = () => models.find(model => model.id === choice.value)

  async function refresh() {
    const model = current()
    const available = model && await installed(model)
    choice.disabled = working || !model
    start.disabled = working || !model || available
    load.disabled = working || !available
    remove.disabled = working || !available
    stop.disabled = !working && !neural.ready
    if (!model) {
      element('model-info').textContent = 'El despliegue todavía no incluye un catálogo de modelos verificados.'
    } else {
      const bytes = model.files.reduce((sum, file) => sum + file.bytes, 0)
      element('model-info').textContent = Math.ceil(bytes / 1e6) + ' MB · ' + model.license +
        ' · ' + model.quantization + '. ' + model.requirements +
        (model.projectionQuality !== 'PASS' ? ' Modelo de diagnóstico. Sin aceptación para proyectadas en partida.' : '')
    }
  }

  async function perform(task) {
    if (working) return
    working = true
    await refresh()
    try { await task(current()) }
    catch (error) { status.textContent = error.message }
    finally {
      working = false
      controller = undefined
      progress.hidden = true
      await refresh()
    }
  }

  neural.addEventListener('change', () => {
    if (!neural.ready && !working) status.textContent = 'Runtime descargado de memoria. Generación procedural disponible.'
    refresh().catch(() => {})
  })
  choice.onchange = refresh
  start.onclick = () => perform(async model => {
    if (!model) return
    if (!navigator.serviceWorker?.controller) throw Error('Espera a que se prepare la caché de la aplicación.')
    controller = new AbortController()
    progress.hidden = false
    status.textContent = 'Descargando y verificando…'
    await downloadModel(model, controller.signal, (bytes, total) => {
      progress.max = total
      progress.value = bytes
    })
    status.textContent = 'Modelo verificado y guardado. Pulsa Cargar para iniciar una prueba.'
  })
  load.onclick = () => perform(async model => {
    if (!canLoad()) throw Error('Espera a que finalice la búsqueda de Stockfish.')
    let device = element('model-device').value
    if (device === 'auto') device = model.quantization !== 'q4f16' &&
      (!navigator.gpu || model.projectionQuality !== 'PASS') ? 'wasm' : 'webgpu'
    status.textContent = 'Cargando y ejecutando una prueba de inferencia…'
    const profileGpu = device === 'webgpu' && new URLSearchParams(location.search).get('ort-profile') === '1' &&
      (location.hostname === 'localhost' || (globalThis.isSecureContext && model.diagnostic === true))
    await neural.loadModel(model, device, { profileGpu })
    status.textContent = 'Inferencia local disponible · ' + device + ' · ' + Math.round(neural.metrics().lastMs) + ' ms'
    if (!neural.projectionEligible) status.textContent += ' · Diagnóstico'
  })
  remove.onclick = () => perform(async model => {
    if (neural.model === model.id) neural.unload()
    await removeModel(model)
    status.textContent = 'Modelo eliminado.'
  })
  stop.onclick = () => {
    controller?.abort()
    neural.unload()
    status.textContent = 'Runtime detenido. Generación procedural disponible.'
    refresh()
  }
  await refresh()
}
