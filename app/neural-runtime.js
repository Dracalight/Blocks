export class NeuralRuntime extends EventTarget {
  #worker
  #request = 0
  #pending = new Map()
  #last
  model
  backend
  ready = false
  projectionEligible = false

  async loadModel(model, device, { profileGpu = false } = {}) {
    this.unload()
    this.#worker = new Worker(new URL('./neural-worker.js', import.meta.url), { type: 'module' })
    this.#worker.onmessage = ({ data }) => {
      const request = this.#pending.get(data.id)
      if (!request) return
      this.#pending.delete(data.id)
      clearTimeout(request.timer)
      if (data.error) request.reject(Error(data.error))
      else request.resolve(data.result)
    }
    this.#worker.onerror = event => {
      const detail = event.message ? ': ' + event.message : ''
      this.unload(Error('No se pudo iniciar el runtime neuronal' + detail))
    }
    try {
      await this.#send('load', { model, device, profileGpu }, 180000)
      this.model = model.id
      this.backend = device
      const smoke = await this.#send('generate', {
        messages: [{ role: 'user', content: 'Completa en español: El ajedrez es' }], maxTokens: 8
      }, 45000)
      if (!smoke.text.trim()) throw Error('La prueba de inferencia devolvió texto vacío')
      this.#last = smoke
      this.projectionEligible = model.projectionQuality === 'PASS' &&
        model.projectionBackends?.includes(device) === true && smoke.ms <= 5000
      this.ready = true
      this.dispatchEvent(new Event('change'))
    } catch (error) {
      this.unload()
      throw error
    }
  }

  get generating() {
    return this.ready && this.#pending.size > 0
  }

  async generate(messages, maxTokens, { interactive = false } = {}) {
    if (this.generating) throw Error('Ya hay una inferencia en curso')
    if (!this.ready) throw Error('Modelo sin cargar')
    if (interactive && !this.projectionEligible) throw Error('Backend sin aceptación para proyectadas en partida')
    this.#last = await this.#send('generate', { messages, maxTokens }, interactive ? 6000 : 90000)
    return this.#last.text
  }

  cancel() {
    if (this.#pending.size) this.unload()
  }

  unload(error = new DOMException('Cancelado', 'AbortError')) {
    this.#worker?.terminate()
    this.#worker = undefined
    for (const request of this.#pending.values()) {
      clearTimeout(request.timer)
      request.reject(error)
    }
    this.#pending.clear()
    const wasReady = this.ready
    this.ready = this.projectionEligible = false
    this.model = this.backend = this.#last = undefined
    if (wasReady) this.dispatchEvent(new Event('change'))
  }

  metrics() {
    return { ready: this.ready, model: this.model, backend: this.backend, lastMs: this.#last?.ms,
      gpuDispatches: this.#last?.gpuDispatches, adapter: this.#last?.adapter }
  }

  #send(type, payload, timeout) {
    return new Promise((resolve, reject) => {
      const id = ++this.#request
      const timer = setTimeout(() => this.unload(Error('Tiempo de inferencia agotado')), timeout)
      this.#pending.set(id, { resolve, reject, timer })
      this.#worker.postMessage({ type, id, ...payload })
    })
  }
}
