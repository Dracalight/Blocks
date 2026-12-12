# Compatibilidad de hardware

| Equipo | Perfil previsto | Evidencia |
|---|---|---|
| iPhone 13 Pro Max | Mobile Lite. Candidato a inferencia móvil según iOS, SIMD, WebGPU y prueba real | PENDING_OWNER_VALIDATION |
| iPad y otros iPhone | Lite por defecto, WASM o WebGPU según dispositivo | NOT_VERIFIED |
| Android | Lite por defecto, posible inferencia local y PWA según navegador | NOT_VERIFIED |
| Windows, Ryzen 9 8940HX y RTX 5060 Laptop | Full de uno o varios hilos, runtime local opcional | PENDING_OWNER_VALIDATION |
| Chromium Linux con y sin headers de aislamiento | Lite y Full con número de hilos apropiado | PASS |

NHAE valida un módulo WASM SIMD y consulta hardwareConcurrency, SharedArrayBuffer y crossOriginIsolated. WebGPU requiere adaptador y dispositivo, y se muestran características y límites declarados. El microbenchmark entero de 100000 iteraciones es una referencia de diagnóstico. La cuota de almacenamiento y los núcleos lógicos no indican memoria disponible. El sistema no infiere la identidad de GPU ni anuncia niveles neuronales a partir de un adaptador.
