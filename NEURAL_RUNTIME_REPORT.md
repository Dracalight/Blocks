# Runtime neuronal local

Se usa Transformers.js 4.3.2 con ONNX Runtime Web 1.31.0-dev.20260914-8d85527a0. Los binarios WASM y el módulo del navegador se copian del lockfile y se sirven desde el mismo origen. El Worker activa archivos locales y desactiva la descarga remota del propio runtime. Se ofrecen WASM de un hilo y WebGPU sujeto a los operadores disponibles. Las solicitudes tienen timeout, límites de entrada y salida, y terminación del Worker como mecanismo de cancelación.

WebLLM es candidato para modelos compilados orientados a WebGPU. Transformers.js permite usar un modelo ONNX también con WASM. El servidor legado admite Ollama o un endpoint compatible en loopback como elección del usuario de escritorio. El trabajo de escritorio con llama.cpp y la comparación WebLLM quedan **NOT_RUN**. Lc0 requiere su propia red y backend de inferencia. Su integración sigue **NOT_RUN**.

El manifiesto solo publica modelos bloqueados a un commit con licencia, tamaños y SHA-256 de cada recurso. El gestor no descarga pesos por el hecho de abrir el juego. La prueba de navegador neuronal usa descarga explícita, inferencia de arranque, recarga sin red e inferencia posterior. Consulta `results/v3-neural-chromium.json` cuando el pipeline lo haya generado. La ejecución física móvil sigue **PENDING_OWNER_VALIDATION** y el rendimiento de WebGPU, **NOT_VERIFIED**.
