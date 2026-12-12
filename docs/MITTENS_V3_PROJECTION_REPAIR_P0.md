# Mittens V3 · Proyectadas locales: reparación y aceptación P0

Base de trabajo: [edc9b498079adb7e80ccdd8ea08b47c49485f670](https://github.com/Dracalight/Blocks/tree/edc9b498079adb7e80ccdd8ea08b47c49485f670).
No se modifica la historia de Alba, el archivo de canon, el catálogo distribuido ni las opciones Procedural y WASM. No se aprueba ningún modelo con este parche.

## Cambio verificable

El prompt local contiene el hecho actual, como máximo una decisión anterior verificada del jugador y un recuerdo elegido por el Character Lore Engine, la perspectiva de Mittens y el tono. Distingue al jugador de Mittens; no afirma que una oferta fue capturada si la respuesta no confirma la captura de esa pieza. La decisión anterior tiene al menos 16 medias jugadas de distancia y se verifica su color. La notación local no puede citar ninguna otra historia omitida en el prompt. Los filtros de prosa, notación y contradicciones obvias son barreras, no un verificador literario/semántico. La proyectada Procedural aparece primero y permanece si el texto no califica o no llega antes de 4 s. Ningún token parcial se muestra.

La detección de WebGPU ocurre en el Worker sobre el adaptador real. Se verifica shader-f16 antes de crear una sesión q4f16; se puede medir q4 sin esa condición. Un adaptador de software o no identificado no habilita proyectadas interactivas. Se registran el primer token generado, la duración y, al perfilar, los despachos GPU observados. El caché de la app se versiona sin eliminar los modelos ya instalados.

## Candidatos y orden de prueba

| Familia | Variante | Qué se sabe / qué falta |
| --- | --- | --- |
| SmolLM2 | 360M q4, WASM | Control negativo: inferencia offline histórica; no apto por calidad/latencia. |
| Qwen2.5 | [0,5B Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/main/onnx) | Aproximadamente 786 MB q4 o 483 MB q4f16 del grafo. WASM histórico demasiado lento; siguiente comparador portable. |
| Qwen3 | [0,6B q4](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/tree/79346d370dfae34801d26993fda9ae2372900fd0/onnx) | El grafo FP32 q4 fijado es de 919096585 bytes, SHA-256 d43d836fc5e240df9013733ccd214972c5d21bd9ec47e574e4f1e359cf90aed0. Solo diagnóstico y perfil separado; supera el límite de archivo de catálogo. El intento q4f16 anterior no tuvo shader-f16. |
| Gemma | [Gemma 3 1B IT ONNX](https://huggingface.co/onnx-community/gemma-3-1b-it-ONNX/tree/main/onnx) | Aproximadamente 859 MB q4 con datos externos; evaluar licencia de Gemma antes de distribuir y fijar grafo/tokenizer/plantilla. |
| Qwen2.5 | [1,5B Instruct](https://huggingface.co/onnx-community/Qwen2.5-1.5B-Instruct/tree/main/onnx) | Aproximadamente 1,79 GB q4 o 1,22 GB q4f16. Comparador de calidad solo si los límites de Safari lo permiten. |
| Qwen3.5 | [2B ONNX OPT](https://huggingface.co/onnx-community/Qwen3.5-2B-ONNX-OPT/tree/main/onnx) | Experimental: cerca de 1,54 GB q4 o 1,38 GB q4f16 solo texto. Confirmar si el runtime fijado carga solo decoder y embeddings. |

Los tamaños son de descarga reportada para esas variantes, no RAM de ejecución. La cuantización q4f16 contiene operadores FP16 y usa otro grafo; usa perfiles separados por variante (la clave actual de caché no distingue dtype). No sustituyas dependencias ni publiques pesos para acelerar el ensayo. No supongas que tener WebGPU en [Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) o que un iPhone 13 Pro Max pueda instalar el sistema acredita memoria, rendimiento, shaders o preservación de caché.

## Comparación ciega repetible

1. Fija commit del código, dependencias, modelo, grafo y checksums. Ejecuta npm test y npm run build. Genera una sola copia del corpus con node scripts/mittens-repair-corpus.js results/v3-repair-corpus.json. Son 32 contextos legales. Los 24 básicos cubren cuatro por categoría: sacrificio de dama, victoria, derrota, tablas, oportunidad de mate perdida y promoción irreversible. Otros ocho casos enlazan jugadas distantes; cuatro son posiciones intermedias y cuatro son finales, desde ambas perspectivas. Los sacrificios básicos usan variantes simétricas de una misma combinación probada; no equivalen a cuatro partidas distintas.
2. En un perfil nuevo para cada candidato, carga el modelo, cierra la red y recarga desde caché. Conserva el presupuesto de 32 tokens, decodificación determinista y orden idéntico. Almacena el JSON del ensayo sin confundir texto generado con aceptación. NEXUS_REPAIR_ONLY_DISTANT=1 limita el ensayo a los ocho casos de memoria; NEXUS_REPAIR_PER_KIND=1 reduce cualquier ensayo a uno por categoría, sin acreditar el corpus entero.
3. Genera el paquete con node scripts/blind-projections.js CORPUS.json auditor/paquete.json custodio/clave.json PRUEBA_A.json PRUEBA_B.json. Los directorios deben existir y ser distintos. A cada evaluador le pasas solo el paquete, nunca la clave, fuentes, tiempos ni tipo de acelerador. Usa el corpus de la evidencia si hiciste un ensayo reducido. Una ejecución ausente permanece explícitamente sin salida.
4. Al menos dos lectores de español puntúan 0–4 naturalidad, originalidad, voz de Mittens, doble sentido emocional y pertinencia al hecho. Separan errores graves (lados, movimiento y resultado erróneos; atribuirle al jugador recuerdos o vida privada; inventar canon) de calidad literaria. La falta de respuesta no computa como muestra correcta. Solo después de cerrar ambos dictámenes se abre la clave. La revisión automática no sustituye este paso.
5. En Safari de un iPhone 13 Pro Max físico: registra build/iOS, bytes de caché, recarga, memoria/evicción y dos medidas de rendimiento (primer token y generación completa, incluido p95) sobre los mismos eventos, además de 30 turnos de estrés. Meta provisional: primer token p95 ≤ 1,5 s, salida completa p95 ≤ 3 s, ninguna respuesta que desplace al Procedural fuera de 4 s. En modo avión, prueba recarga y generación completa con el modelo instalado. El primer arranque sin pesos no cuenta como offline. Para WebGPU, exige despachos de prefill y decode medidos en hardware, no SwiftShader ni la existencia de navigator.gpu; si Safari no permite contadores, el resultado de aceleración queda sin confirmar. [Instrumentación oficial de ORT](https://onnxruntime.ai/docs/tutorials/web/performance-diagnosis.html).
6. Decisión: mantiene Procedural si falla factualidad, voz o rendimiento. Una candidata solo se promueve tras pasar las tres y la prueba offline física. Por defecto el diagnóstico no se presenta como modelo listo.

Corrida anterior (antes de esta reparación): [GitHub Actions 48951323727](https://github.com/Dracalight/Blocks/actions/runs/48951323727). Qwen2.5 0,5B WASM generó seis casos antiguos en 33,26–34,48 s; superó el filtro automático en uno, pero el texto no reflejó las tablas. SmolLM2-360M: 13,21–28,10 s, cero de seis. Qwen3-0,6B q4f16 no pudo arrancar en un adaptador sin shader-f16. Esas pruebas no son evidencia de Safari en iPhone ni se mezclan con el corpus nuevo.

Comparación offline reproducida: [ronda 1](../results/mittens-v3-p0/ronda-1.md) y [ronda 2 con memoria](../results/mittens-v3-p0/ronda-2.md). No autoriza aceptación final ni publicación en Pages.
