# Benchmarks de rendimiento

| Caso | Resultado observado |
|---|---|
| Primera búsqueda Lite a 700 ms de presupuesto | 1039 ms incluyendo inicialización |
| Frames por segundo durante la muestra | 54,9 |
| Selección hasta el siguiente frame | 3,4 ms |
| Heap observado del hilo principal | 2,41 MB |
| 1000 proyectadas procedurales | 0,0009 ms de media por llamada |
| Corpus procedural de 200 eventos | 0,0032 ms de mediana |

Una muestra en Chromium headless sobre Linux, sin extrapolación a dispositivos físicos. El heap observado no cubre Workers, memoria WASM ni GPU. Ejecuta `python tests/performance.py` con el servidor local y consulta [la salida](results/v3-performance.txt). Las mediciones de consumo, temperatura, suspensión, estabilidad prolongada y orientación física siguen **NOT_RUN**.

Se completaron cuatro partidas Lite contra Lite para comprobar terminación legal. Hubo dos mates y dos tablas. Esta prueba de funcionamiento no estima diferencia de fuerza ni Elo. [PGN observados](results/v3-selfplay.txt)

## Inferencia WASM en CI

Chrome 158 sobre Linux, SmolLM2-360M q4. El arranque midió generación de 8 tokens de prueba y reportó 7,54 s con red y 7,55 s offline. Las seis generaciones contextuales iniciales tardaron entre 37,3 y 46,5 s con límite de 32 tokens. Las mediciones corresponden a inferencia real con el formato anterior y no predicen latencia sostenible en el iPhone. [Evidencia de navegador](results/v3-neural-chromium.json)
