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
