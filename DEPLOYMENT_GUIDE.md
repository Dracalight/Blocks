# Despliegue HTTPS

GitHub Pages es el destino preparado para el repositorio público. El workflow de V3 genera un artefacto con la carpeta app, los binarios Full y Lite, el runtime opcional, avisos y los archivos de fuente. La credencial de esta sesión recibió HTTP 403 al habilitar Pages, por lo que no hay una URL de producción verificada.

Para activar el destino, un administrador debe configurar **Settings → Pages → Build and deployment → GitHub Actions**. Agrega la variable de repositorio `NEXUS_PUBLISH_PAGES=true` y vuelve a ejecutar el workflow sobre V3 o lanza un nuevo push de V3. Si el entorno github-pages limita ramas, permite la rama V3 en la política de publicación. El workflow informa la URL si el despliegue termina. El flujo de publicación trabaja desde V3 y no requiere un merge a main.

Para otro host estático sirve el artefacto desde HTTPS y entrega WASM con `application/wasm`. Mantén los archivos fuente y los avisos de licencia disponibles junto al juego. Pages usa Full de un hilo porque no permite configurar COOP/COEP para esos archivos. Un host con cabeceras configurables puede enviar `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp` para la ruta aislada. Ejecuta la matriz desde la URL real antes de declarar la aceptación.
