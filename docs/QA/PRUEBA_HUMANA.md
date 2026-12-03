# Prueba con personas (5–10 minutos por persona)

Lo técnico lo verifican los tests; **comprensión, diversión y dificultad solo se miden con personas**. No se simulan resultados.

## Preparación
- Celular con el juego abierto (misma Wi-Fi que la compu con `Abrir juego`, o el link que se publique). Volumen alto; anotá si la persona tiene el teléfono en silencio.
- Personas que **no** conozcan el juego (clientes en la fila, idealmente 5 o más). Una a la vez.
- No expliques nada. Solo: "Es un jueguito de Kiddo, probalo".

## Qué observar (sin intervenir)
| Momento | Anotar |
|---|---|
| Pantalla de encendido | ¿Toca sola? ¿Cuánto tarda? |
| Cada microjuego | ¿Actúa a tiempo? ¿Hace el gesto correcto (toque / mantener / deslizar / arrastrar)? ¿Dónde se equivoca? |
| Después de perder | ¿Entiende por qué perdió? |
| Final | ¿Pide otra vuelta sin que se lo ofrezcas? |

## Preguntas al terminar (3)
1. ¿Qué había que hacer en el juego que más te costó?
2. ¿Hubo algo que no entendiste?
3. ¿Lo jugarías mientras esperás tu pedido?

## Registro
Una fila por persona y microjuego en `docs/QA/resultados-humanos.csv`: `fecha, persona, microjuego, velocidad, entendió (s/n), gano (s/n), error observado, comentario`. Con `?debug` se ve el rendimiento; el registro técnico de cada ronda (tiempo al primer toque, resultado) está en `window.__kiddo.state().log` desde la consola.

## Criterios orientativos
- Un microjuego se entiende si 4 de 5 personas actúan con el gesto correcto en su **primer** intento.
- Una ventana de tiempo es justa si 4 de 5 ganan en el segundo intento a velocidad 0.
