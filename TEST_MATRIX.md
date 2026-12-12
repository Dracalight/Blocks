# Matriz de pruebas V3

| Prueba | Comando o evidencia | Estado |
|---|---|---|
| Legalidad, enroque, al paso, cuatro promociones, ahogado, mate, material, 50 movimientos y repetición | `npm test` | PASS |
| Serialización PGN y análisis básico | `npm test` | PASS |
| Memoria distante y cancelación del coordinador | `npm test` | PASS |
| Partida, promoción con toque, archivo, recuperación de sesión, cancelación UCI, MultiPV, Full y juego offline | [Chromium sin aislamiento](results/v3-browser-single.txt) | PASS |
| Importación de PGN terminado, enlace offline parametrizado y clasificación de mate con UCI | [Chromium](results/v3-browser-single.txt) | PASS |
| Full con dos hilos | [Chromium con aislamiento](results/v3-browser-isolated.txt) | PASS |
| asm.js resuelve una posición real con MultiPV al forzar la ruta sin SIMD en Chromium | [Evidencia Tier 0](results/v3-tier0.txt) | PASS |
| Corpus de 200 acontecimientos | [JSONL con evaluaciones de Stockfish](results/v3-projections.jsonl) | PASS |
| Descarga verificada de pesos, carga local, inferencia tras recarga offline y eliminación de modelo | [GitHub Actions](https://github.com/Dracalight/Blocks/actions/runs/48945794422) | PASS |
| Instalar desde Safari y jugar offline | [Protocolo iOS](IOS_VALIDATION.md) | PENDING_OWNER_VALIDATION |
| Robustez física iPad y Android | [Compatibilidad](HARDWARE_COMPATIBILITY.md) | NOT_RUN |
| Generación neuronal sin red sobre 150 acontecimientos | [Respuestas y métricas](results/v3-neural-benchmark.json) | PASS |
| Calidad de las proyectadas de SmolLM2 | [Comparación de calidad](PROJECTION_QUALITY_REPORT.md) | FAIL |

Para reproducir el navegador instala Python Playwright y Chromium. Sirve `app` en localhost:8765. Usa `NEXUS_FULL=1 python tests/v3_browser.py` después de `npm run maximum`. Para activar aislamiento ejecuta `python scripts/serve-isolated.py` y fija `NEXUS_URL=http://127.0.0.1:8766`.

| Verificación del Character Lore Engine | Evidencia | Estado |
|---|---|---|
| Selección de recuerdo, perspectivas del resultado, límites y deduplicación del diario | `npm test` | PASS |
| Victoria, derrota y tablas offline. Restauración, canon y modo silencioso | [Chromium](results/v3-lore-browser.txt) | PASS |
| Seis inferencias reales con historia y contexto de partida | [Chromium sin red](results/v3-lore-inference.json) | PASS |
| Originalidad, coherencia emocional y precisión del texto neuronal | [Auditoría de calidad](PROJECTION_QUALITY_REPORT.md#character-lore-engine) | FAIL |
