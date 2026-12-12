# Mittens V3 P0 · Memoria distante: pruebas y decisión técnica

Base del ensayo: 3fb8ac420509f2e9a6c3c99f76b6acdb1893fde0. Los 32 contextos fijados incluyen ocho que enlazan decisiones reales en dos partidas completas: cuatro casos durante la partida y cuatro cierres de ambos lados. Cada recuerdo ajedrecístico pertenece al jugador y precede a la posición actual por 16–28 medias jugadas. El runtime mantiene un solo recuerdo de Alba para evitar introducir eventos personales del jugador.

## Generación real offline

Chromium Linux en un entorno sin GPU física disponible. Modelos y archivos verificados por SHA-256, instalación de diagnóstico y recarga sin red. Las dos ejecuciones WASM se solaparon parcialmente, y un tercer intento WebGPU también se solapó; por eso no se interpretan como un ranking de velocidad neutral. La repetición Qwen solo en cierres se hizo en serie.

| Ejecución | Salidas reales | Tiempo completo | Primer token | Filtro automático |
| --- | ---: | --- | --- | ---: |
| SmolLM2 360M q4 WASM, 8 casos | 6/8; un timeout y un caso no iniciado | 19,53–35,64 s | 7,24–8,96 s | 3/6 |
| Qwen2.5 0,5B q4 WASM, 8 casos | 4/8 antes del cierre inesperado del navegador | 40,39–42,77 s | 6,73–7,53 s | 0/4 |
| Qwen2.5 0,5B q4 WASM, repetición de los cuatro cierres, en serie | 4/4 | 37,47–39,43 s | 6,66–7,29 s | 0/4 |
| Qwen3 0,6B FP32 q4 WebGPU en SwiftShader | 0: la página se cerró al iniciar el modelo, también al repetirlo solo | No medido | No medido | No aplica |

No hubo cierre de calidad ni de rendimiento: el límite interactivo es 4 s, y todos los primeros tokens medidos superaron ese límite. Ejemplos de desanclaje: en un cierre que Mittens perdió tras Rd8#, una respuesta declaró Qxf2 no válido e ignoró el mate y el recuerdo; otro final sustituyó el dato real por Rd7# y un marcador 10–9. Una salida alteró Nxb8 y dxe5 a Nxb9 y dxe4. El paquete ciego retiene variantes ausentes como no ejecutadas; no las puntúa como respuestas. Los JSON contienen ejecuciones separadas, no comparaciones de Safari.

## Presupuesto y candidatos

El manifiesto exacto instala aproximadamente 390 MB para SmolLM2, 793 MB para Qwen2.5 0,5B q4 y 928 MB para Qwen3 0,6B FP32 q4. Son tamaños de archivos, no picos de memoria RAM. El cierre de Chromium no permite atribuir causa ni inferir picos en iOS. El Chromium disponible no ofreció un adaptador por defecto; solo un adaptador de software SwiftShader, sin FP16. No hubo evidencia de despachos WebGPU físicos.

El siguiente candidato razonable para Safari físico con shader-f16 es [Qwen3 0,6B DQ](https://huggingface.co/onnx-community/Qwen3-0.6B-DQ-ONNX/tree/5be3319ebc6661c3324182fab915a95d6b40c183/onnx), cuyo grafo y datos externos q4f16 suman 355.511.178 bytes, antes del tokenizador. No equivale a un rendimiento medido ni a una aprobación. Si Safari no admite FP16, habría que medir un q4 compatible antes de pasar a 1,5B o 2B. Gemma y otros candidatos de 1B o más quedan individualizados en el informe de candidatos, no probados en este pase. No se modifican las reglas de licencia o descarga para forzar una prueba.

## Cierre de alcance

El modo Procedural permanece activo durante la partida. La revisión independiente verificó el corpus y encontró dos defectos de filtro: notación SAN en español omitida y el prefijo ecolálico “Mi recuerdo (Mittens):”. La revisión actual los corrige y añade regresiones; las métricas de generación describen sus invocaciones anteriores y no se reinterpretan como otras corridas. Canon, catálogo y workflows sin cambios. No se publica Pages ni se declara aceptación final. Queda pendiente validar en Safari del iPhone 13 Pro Max físico un backend real, tiempo, memoria y retención offline; no se recomienda instalar un modelo interactivo hasta tener esas medidas y calidad narrativa suficiente.

Dos revisores IA evaluaron el mismo paquete sin conocer modelo, backend o tiempos: **0/12 respuestas generadas aprobaron**; hubo cuatro espacios sin texto (uno de ellos corresponde al timeout registrado). Ninguna conectó correctamente ambos hechos del tablero con el amor no correspondido de Mittens. En los casos de derrota, las frases omitieron el resultado o citaron otra jugada. Esta revisión es un diagnóstico reproducible, no aceptación humana.
