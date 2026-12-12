# NEXUS MITTENS · The Broken Gambit

Ajedrez en español contra Stockfish 19 NNUE. El tablero, la revisión de jugadas y las proyectadas procedurales funcionan en el navegador con la aplicación preparada para uso offline. El estado global de V3 es **INCOMPLETE**. Consulta el alcance probado y los requisitos pendientes en el [informe de aceptación](FINAL_ACCEPTANCE_REPORT.md).

## Arranque local

```sh
npm ci --ignore-scripts
npm run build
python -m http.server 8765 --directory app
```

Abre [localhost](http://localhost:8765). El motor Lite viene incluido. Para habilitar el motor Full ejecuta también `npm run maximum`. El [manual](USER_GUIDE.md) describe la partida, el archivo, el análisis, la instalación y la descarga voluntaria del modelo. Para desplegar en HTTPS consulta la [guía de publicación](DEPLOYMENT_GUIDE.md).

## Desarrollo

```sh
npm test
npm audit
python tests/v3_browser.py
python tests/performance.py
node tests/projections-benchmark.js
```

Las pruebas de navegador requieren Playwright para Python y Chromium en `/usr/bin/chromium`. Las configuraciones y las evidencias están en la [matriz de pruebas](TEST_MATRIX.md), los [resultados](results/) y el [informe de rendimiento](PERFORMANCE_BENCHMARKS.md). La [arquitectura](ARCHITECTURE.md) documenta el flujo UCI, la aplicación offline y el runtime opcional.

## Licencias

Juego y recursos originales bajo GPL-3.0-only. Chess.js 1.4.0 bajo BSD-2-Clause. Stockfish.js 19.0.1 bajo GPLv3 con su fuente correspondiente en [source](source/). Los avisos de distribución están en [app/licenses](app/licenses/). Transformers.js y ONNX Runtime se preparan localmente con avisos en `app/vendor/`. La licencia y la revisión de cada modelo que se ofrezca figuran en el [manifiesto](MODEL_MANIFEST.json).

La [rama V2](https://github.com/Dracalight/Blocks/tree/62d970d21d01d3fb7947183909973b3d02e244f4) conserva sus resultados históricos, el estudio de Stockfish y el origen del servidor opcional para proveedores locales.
