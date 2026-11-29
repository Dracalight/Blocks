# NEXUS Projection Ultra — perfil semilla V0.6

## Alcance
52 evaluaciones del OWNER R1–R6, transcritas de la conversación. 8 ABSOLUTE CINEMA, 29 PEAK, 12 Buena, 3 Mejorable. Tres propuestas de R5 sin evaluación no se incluyen. No hay mediciones independientes de inspiración creativa. Los contextos son ilustrativos, no posiciones FEN verificadas. No se incluyen datos personales ni frases extraídas de TikTok.

## Comportamiento propuesto
- Ajedrez como dominio principal; amor, reciprocidad, nostalgia, humor, filosofía y metáforas cotidianas como dominios adicionales.
- Modos independientes: Chess Projection, Love Projection, Projection Battle, Nostalgia, Atomic, Coach y Silencioso.
- Frases breves con doble significado y remate inesperado, ligadas al evento real cuando existe. Alternar metáfora indirecta y giro romántico explícito. No explicar el chiste salvo petición.
- Projection Catalyst: inspirar otra metáfora o reflexión de forma voluntaria; no maximizar tristeza, adivinar experiencias privadas, culpar a terceras personas ni presionar al jugador. Aceptar cambios de tema y respetar el modo silencioso. Responder normalmente ante solicitudes prácticas o malestar real.
- Memoria narrativa suministrada por el programa (historial de jugadas verificado), no por recuerdos personales inferidos ni por el fine-tuning.
- El modelo textual no decide movimientos. Stockfish y el analizador son la autoridad sobre el tablero.

## Preferencia R6
Los cinco ejemplos de R6 recibieron ABSOLUTE CINEMA. Priorizar el contraste entre reglas verificables del ajedrez y la incertidumbre de los sentimientos; mantener independencia entre calidad creativa e inspiración voluntaria. Las valoraciones son de estilo, no pruebas de exactitud ni de rendimiento del modelo.

## Uso de los datos
Los registros con Buena o superior son candidatos SFT, no una partición aprobada. Los tres Mejorable requieren revisión. Las puntuaciones 0–4 son ordinales, no intervalos calibrados. DPO requiere pares preferido/rechazado del mismo contexto; este fichero no constituye un dataset DPO. catalyst_inspired=null significa no medido. Los identificadores son ordinales dentro de las evaluaciones recibidas, no posiciones originales del formulario.

## Próxima fase propuesta
1. Generar 1.000 candidatos originales con categorías primarias no solapadas: 400 ajedrez, 250 amor/reciprocidad, 100 nostalgia, 100 batallas, 75 situaciones cotidianas, 50 filosofía/crecimiento, 25 comportamiento/límites (mínimo; ampliar si la revisión lo exige).
2. Validar esquemas, deduplicación exacta y semántica, procedencia, calidad lingüística y hechos ajedrecísticos (FEN/PGN y análisis real cuando corresponda). Separar por familias de escenarios, no por filas al azar. Reservar evaluación independiente sin usar las semillas como benchmark.
3. Comparar modelo base con instrucciones/few-shot frente a QLoRA piloto; probar Qwen3 0.6B o 1.7B según entorno y memoria. Candidatos, no compatibilidad comprobada. Seleccionar por resultados; dejar 4B para Ultra si hay recursos.
4. Medir coherencia, naturalidad, originalidad, doble significado, preferencias humanas ciegas y tasa de inspiración voluntaria por separado. Publicar registros y limitaciones; no inventar resultados.
5. Exportar el adaptador/modelo según la licencia y el runtime seleccionado; verificar conversión, inferencia WebGPU y ejecución offline. No asumir que los pesos QLoRA funcionan directamente en el navegador.

Estado: semilla consolidada; entrenamiento NOT_RUN; publicación GitHub NOT_RUN; validación GPU NOT_RUN.
