# Auditoría de seguridad V3

La revisión local cubre la ruta de datos del navegador y las dependencias instaladas. `npm audit` devolvió cero vulnerabilidades conocidas en el lockfile durante la verificación. La revisión independiente de este ciclo reprodujo fallos en detección SIMD, navegación offline y preservación de PGN, y revisó cachés, concurrencia neuronal y alcance de la credencial CI. Se corrigieron los hallazgos del ciclo. La auditoría integral del producto sigue **INCOMPLETE**.

- El modo predeterminado se ejecuta localmente. La prueba Chromium observó cero solicitudes fuera del origen durante una partida, archivo y recarga offline.
- El usuario activa la descarga. La descarga no incluye datos de partida, usa el repositorio y la revisión del manifiesto, y comprueba el tamaño y el SHA-256 antes de marcar el modelo como listo. Los ficheros se descargan uno por vez y se usa un bloqueo por revisión.
- El Worker neuronal recibe contexto compacto de ajedrez. La salida se inserta mediante textContent. La salida del modelo no controla movimientos ni ejecuta acciones.
- Las partidas y pesos viven en el perfil del navegador. Un cliente de ese origen y perfil puede leerlos. Se puede exportar PGN y eliminar pesos desde la interfaz. Borrar los datos del sitio elimina el almacenamiento del navegador asociado.
- El proveedor legado requiere selección explícita y un servidor configurable en loopback. Si el operador configura un destino externo, el evento de juego sí sale del equipo. Las claves se leen en el servidor.
- Los hashes protegen los recursos frente a contenido diferente del manifiesto. La confianza en el manifiesto depende del origen HTTPS y del proceso de publicación.
- La revisión factual automatizada, la medición del pico de memoria durante descarga y la verificación en Safari físico siguen pendientes.
