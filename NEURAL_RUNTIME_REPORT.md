# Runtime neuronal local

Se usa Transformers.js 4.3.2 con ONNX Runtime Web 1.31.0-dev.20260914-8d85527a0. Los binarios WASM y el módulo del navegador se copian del lockfile y se sirven desde el mismo origen. El Worker activa archivos locales y desactiva la descarga remota del propio runtime. Se ofrecen WASM de un hilo y WebGPU sujeto a los operadores disponibles. Las solicitudes tienen timeout, límites de entrada y salida, y terminación del Worker como mecanismo de cancelación.

WebLLM es candidato para modelos compilados orientados a WebGPU. Transformers.js permite usar un modelo ONNX también con WASM. El servidor legado admite Ollama o un endpoint compatible en loopback como elección del usuario de escritorio. El trabajo de escritorio con llama.cpp y la comparación WebLLM quedan **NOT_RUN**. Lc0 requiere su propia red y backend de inferencia. Su integración sigue **NOT_RUN**.

El manifiesto solo publica modelos bloqueados a un commit con licencia, tamaños y SHA-256 de cada recurso. El gestor no descarga pesos por el hecho de abrir el juego. La versión 4.3.2 omite la detección automática de tokenizador cuando la ruta local es HTTP absoluta. El Worker lee ambos JSON del tokenizador directamente desde la caché verificada. El almacenamiento del modelo usa bloques de 4 MiB y SHA-256 incremental. La prueba de navegador neuronal usa descarga explícita, inferencia de arranque, recarga sin red e inferencia posterior. Consulta `results/v3-neural-chromium.json` cuando el pipeline lo haya generado. La ejecución física móvil sigue **PENDING_OWNER_VALIDATION** y el rendimiento de WebGPU, **NOT_VERIFIED**.

## Inferencia medida

GitHub Actions procesó SmolLM2-360M-Instruct q4 en Chrome 158 Linux con WASM de un hilo. La revisión del modelo es `a10cc1512eabd3dde888204e902eca88bddb4951` y el total de descarga verificada es de 390052544 bytes. La generación de prueba tardó 7538 ms con red y 7553 ms tras recargar y volver a cargar desde la caché sin red. Hubo seis generaciones de contexto sin salida vacía. Las seis copiaron el encabezado del JSON del ensayo inicial. Verificar inferencia fue PASS y la calidad de esa muestra fue FAIL. El filtro de la aplicación mantiene Procedural cuando una salida no supera la validación sintáctica o cita notación incompatible con su contexto. La semántica sigue sujeta a revisión.

[Evidencia de ejecución](https://github.com/Dracalight/Blocks/actions/runs/48945794422) · [Respuestas y latencias](results/v3-neural-chromium.json)

## Alternativas multilingües

La última corrida comprobó revisiones de los exports ONNX Qwen2.5-0.5B de ONNX Community y Mozilla y Qwen3-0.6B de ONNX Community. Para los candidatos accesibles, el SHA resolvió correctamente. Los metadatos y el encabezado exacto del README no aportaron la confirmación Apache-2.0 exigida por el bloqueo del catálogo. Los candidatos quedaron **BLOCKED** en el paso de verificación de licencia y no se incorporaron al juego. La inferencia y la calidad en esos exports quedan **NOT_RUN**. [Resultado de verificación](https://github.com/Dracalight/Blocks/actions/runs/48947324092)
