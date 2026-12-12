# Mittens V3 · Ensayo offline reducido, 12-dic-2026

Parche probado sobre Blocks edc9b498079adb7e80ccdd8ea08b47c49485f670. Se preservaron byte a byte el Character Lore Engine, la historia de Alba y ambos catálogos. El parche se aplicó en una copia limpia de los archivos fijados. Se verificaron 18 pruebas Node, compilación y una regresión de la PWA en Chromium que abarcó cinco tamaños, tablero táctil, promoción, restauración de partida, análisis y los tres desenlaces offline con diario persistente.

Los dos modelos se fijaron por revisión y SHA-256. El navegador verificó el contenido al instalarlo desde un origen local de diagnóstico. Después se apagó la red y se recargó: ambas sesiones generaron seis respuestas sobre exactamente los mismos seis casos, uno por categoría. El corpus completo de 24 está en el paquete; no se ejecutó completo con modelos. Las mediciones son de Chromium Linux con WASM; los diagnósticos se solaparon en parte. No son mediciones comparativas de rendimiento de Safari ni iPhone.

| Modelo | Generadas offline | Filtro automático | Generación completa min–max / mediana | Primer token min–max |
| --- | ---: | ---: | --- | --- |
| SmolLM2-360M Instruct q4 | 6/6 | 3/6 | 19,94–34,95 s / 27,44 s | 6,84–8,34 s |
| Qwen2.5-0,5B Instruct q4 | 6/6 | 1/6 | 26,69–40,32 s / 38,95 s | 6,35–6,80 s |

Ninguna de las doce respuestas entró en los 4 s de partida; ni siquiera el primer token entró en esos 4 s. La generación offline funciona, pero no califica para sustituir el modo Procedural. Se conservan ambos JSON de evidencia con el texto y los tiempos.

WebGPU: el entorno no ofreció adaptador por defecto. Con un modo de diagnóstico de software, Chromium identificó SwiftShader como adaptador de respaldo, sin shader-f16. Ese resultado no acredita WebGPU físico de un iPhone. No se ejecutaron en este ensayo las variantes de 1B, 1,5B ni 2B de la comparativa documental. El siguiente ensayo de aceptación debe medir un candidato compacto con WebGPU físico en Safari, con caché offline, sin abandonar el modo Procedural.

La segunda versión del parche conserva el estado PASS del benchmark legado y separa el estado GENERATED del ensayo nuevo. Este ajuste no cambia las rutas de ejecución de la app ni las métricas registradas. El parche no se ha publicado.

Dos evaluaciones independientes mediante IA, ciegas a la identidad, acelerador y tiempos, dieron **0/12** pases narrativos estrictos. Ejemplo: una salida cambió Qb8+ y Nxb8 por Qb2+ y Nxa2. Otra conservó parte del cierre, pero inventó una amnistía de Alba. Ninguna produjo un vínculo original y pertinente con el amor no correspondido. No sustituye evaluación humana. El paquete anónimo y ambos JSON están junto a este informe.

Esta ronda usó el prompt de hecho actual. Los 32 casos y el prompt de memoria se integran después; no se mezclan sus métricas con esta primera ronda.
