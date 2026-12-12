# Calidad de proyectadas

El corpus reproducible cubre 200 acontecimientos de cinco aperturas. Stockfish Lite NNUE analiza cada posición a profundidad 9 y MultiPV 3. Para cubrir errores y alternativas, el generador intercala selecciones de otras variantes y jugadas legales deterministas. La muestra contiene 152 cadenas procedurales distintas y 54 contextos con un recuerdo distante. La latencia mediana procedural observada es 0,0032 ms en Node. Estos recuentos describen diversidad superficial y selección de memoria. La corrección literaria o factual requiere revisión de respuestas.

| Evaluación | Estado |
|---|---|
| 200 acontecimientos legales con contexto y baseline procedural | PASS |
| Revisión humana de originalidad, profundidad, coherencia y fidelidad factual | NOT_RUN |
| Generación real con ambos backends sobre los mismos 150 eventos | PASS |
| Calidad de las proyectadas del modelo SmolLM2 | FAIL |
| Relación distante producida en prosa y validada por un lector | NOT_VERIFIED |

Para la comparación ciega, el lector registra puntuaciones de 0 a 4 en originalidad, coherencia, factualidad, variedad y profundidad, y cita los hechos que considere incorrectos con SAN y ply. Junto a cada texto se conservan latencia, modelo, backend, número de tokens pedido e identificador del evento. La inspección distingue una metáfora de una afirmación sobre la partida y verifica cualquier memoria distante contra las jugadas registradas.

## Muestra inicial de seis contextos

WASM en Chromium Linux generó texto en los seis contextos offline. El modelo repitió el comienzo del JSON en los seis. El formato de prosa fue **FAIL** para esa muestra. Las seis salidas procedurales cumplieron el filtro de formato. El resultado motivó el paso a una descripción breve en prosa y la validación automática de formato y notación explícita. Ni la detección de notación ni el filtro de formato cubren la factualidad semántica o la calidad literaria.

El workflow de comparación usa las mismas entradas para el procedural y para SmolLM2, distribuidas por índices del corpus. [Ensayo de 150 acontecimientos](https://github.com/Dracalight/Blocks/actions/runs/48946380839)

## Comparación de 150 acontecimientos

La segunda corrida usó una descripción breve en español, el corpus estratificado y SmolLM2-360M q4 en WASM sin red. Los 150 eventos devolvieron texto. Solo 23 de 150 salidas neuronales cumplieron el filtro de prosa, frente a 150 de 150 procedurales. Una salida neuronal citó una notación ausente del contexto. Hubo 77 salidas neuronales distintas frente a 117 procedurales. La forma más repetida por el modelo apareció 43 veces y fue un bucle de «no». Hubo 37 contextos con recuerdos distantes disponibles. La mediana neuronal fue 30,53 s y p95 41,13 s.

La prueba confirma inferencia reproducible y devuelve **FAIL** para la calidad del modelo en la función de proyectadas. Además de las repeticiones, aparecen copias del contexto, frases truncadas y afirmaciones vagas sobre el tablero. Los indicadores de formato y notación son parciales y no acreditan corrección semántica.

[Datos y latencias de los 150 casos](results/v3-neural-benchmark.json) · [Ejecución de CI](https://github.com/Dracalight/Blocks/actions/runs/48946380839)

La auditoría independiente revisó las 23 salidas admitidas y 15 descartadas. Entre las admitidas, identificó seis descripciones repetidas de una captura hipotética correcta y un jaque descrito correctamente. Detectó que el evento 109 ubica cxd5 en la primera jugada aunque ocurrió en la séptima media jugada. El evento 110 mezcla Nd6 con un recuerdo anterior. Ninguna de las diez salidas admitidas que tenían un recuerdo distante lo relacionó correctamente. SmolLM2 queda identificado como modelo de diagnóstico y el modo Procedural permanece activo durante la partida.

La revisión posterior incorporó recuerdos comprobados al modo procedural. La comparación de 150 eventos conserva el baseline original para mantener constantes las entradas y las versiones evaluadas. La nueva rama procedural de recuerdo tiene cobertura unitaria y su calidad comparativa sigue **NOT_RUN**.

## Character Lore Engine

Se auditó una corrida de SmolLM2-360M q4 en Chromium Linux después de recargar sin red. Las seis inferencias devolvieron texto real. La corrida usó el prompt de historia de Mittens y hechos obtenidos con chess.js y Stockfish. Los tres desenlaces usaron un mate legal desde ambas perspectivas y un ahogado validado. La promoción tiene cobertura de selección temática en Node y quedó fuera de esta muestra neuronal.

| Caso | Observación sobre la respuesta |
|---|---|
| Captura Nxe5 | Repite una frase genérica sobre el tablero. Omite la captura y el recuerdo. |
| Oportunidad perdida Be3 | Repite un fragmento genérico. Omite la decisión y su coste. |
| Brillante Rxb7+ con oferta de material | Copia instrucciones. Omite el jaque, la oferta y el pasado de Mittens. |
| El jugador derrota a Mittens | Copia instrucciones. Omite la derrota y el recuerdo de Alba. |
| Mittens gana | Supera el filtro superficial y repite una formulación confusa sobre el jugador. Omite el hecho decisivo y la voz del personaje. |
| Tablas por ahogado | Copia instrucciones y omite el desenlace. |

**Inferencia real offline PASS en Chromium. Calidad narrativa FAIL para este modelo.** Una de seis respuestas pasó el filtro automático. Ninguna de las seis unió un hecho de la partida con un recuerdo de Mittens mediante un giro original. El detector de notación no marcó citas ajedrecísticas inventadas en la muestra. Las respuestas omitieron los acontecimientos evaluados. Las inferencias tardaron entre 39,9 y 49,1 s.

SmolLM2 permanece en diagnóstico. Los cierres procedurales de victoria, derrota y tablas pasaron las pruebas offline de la aplicación. La aceptación neuronal y móvil continúa pendiente.

[Respuestas y contextos](results/v3-lore-inference.json) · [Prueba de inferencia](https://github.com/Dracalight/Blocks/actions/runs/48949327509) · [Prueba de cierres](results/v3-lore-browser.txt)

```sh
node scripts/audit-projections.js results/v3-lore-inference.json
```
