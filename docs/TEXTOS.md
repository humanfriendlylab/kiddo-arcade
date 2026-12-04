# Auditoría de textos

Revisión de todos los textos en pantalla (diciembre 2026). El objetivo es que ninguna
palabra se "empaste" a 1× en el celular y que el tono sea parejo.

## Reglas
- **Tipografía de titulares: Paytone One** (OFL, reemplaza a Lilita One, que se empastaba).
  Contorno solo por fuera de la letra: antes el contorno también llenaba los huecos de
  la e, a, o ("Nuevo récord" se leía como manchas).
- Todo texto tiene `maxW` (ancho disponible): si no entra, la fuente baja de a 2 px.
- **Fuente de titulares** (`display.at(N)`, `src/assets/fonts.ts`) para toda palabra:
  consignas, carteles, botones, avisos y resultados. Tamaños: 24 (resultado del
  microjuego), 20 (consignas), 16 (avisos, botones y textos chicos).
- **Pixelada 5×7** (`HUD_FONT`) solo para números chicos y carteles que son parte de la
  escena (tickets, etiquetas de bolsas).
- Separación de 1 px entre letras y avance acumulado en float: las letras ya no se
  tocan ni bailan al moverse (`src/engine/fb.ts` `text()`/`measure()`).
- Siempre con contorno INK cuando el texto va sobre el escenario o el fondo de damero.
- Todo en minúscula con mayúscula inicial. La consigna se escribe en mayúsculas en la
  ficha del juego (`verb: 'DALA VUELTA!'`) y el cartel la muestra como "Dala vuelta!"
  (`sentence()` en `src/shell/ui.ts`).
- Voseo, corto, sin signos de apertura (`¿`, `¡`).

## Cambios
| Lugar | Antes | Ahora |
|---|---|---|
| Menú | Cómo se juega (no entraba en el botón) | Cómo jugar |
| Hub | Dale, arrancamos. (no entraba en el cartel) | Arrancamos. / Otro pedido. |
| Game over | puntos/pedidos siempre en plural | 1 punto · 1 pedido |
| Arranque | KIDDO GAMES (5×7) | Kiddo Games (titulares 16) |
| Título | SOLO EN KIDDO. (5×7) | Solo en Kiddo. (titulares 16) |
| Barra de arriba | PEDIDO 07 (5×7) | Pedido 7 (titulares 16, contorno) |
| Dale sabor | MOVÉ EL SALERO! / LISTO! / SE PASÓ! / LE FALTA SAL / MÁS! (5×7) | Mové el salero! / Listo! / Se pasó! / Le falta sal / Más! (titulares 16) |
| Fachero | FACHERO! / NO VE NADA! (5×7 ampliada ×2) · CASI! / AHÍ NO! (5×7) | Fachero! / No ve nada! (titulares 24) · Casi! / Ahí no! (titulares 16) |
| Vuelta justa | JUSTO! / CRUDA / QUEMADA (fuente grande vieja) · ESPERÁ EL DORADO / AHORA! (5×7) | Justo! / Cruda / Quemada (titulares 24) · Esperá el dorado / Ahora! (titulares 16) |
| Hasta ahí | JUSTO! / REBALSÓ! / FALTÓ / TE PASASTE / TIEMPO! · MANTENÉ APRETADO / SOLTÁ! / SOLTÁ YA! | mismas palabras en minúscula |
| Al palito | ADENTRO! / AFUERA! / TIEMPO! | Adentro! / Doble! / Triple! (según aros embocados) / Afuera! / Tiempo! · `+50` por cada aro de más |
| Corta papas | LISTAS! / FALTARON · `+N` blanco sin contorno | Listas! / Faltaron · `+N` con contorno |
| Envuelta | LISTA! / SE ENFRIÓ | Lista! / Se enfrió |
| En su punto | EN SU PUNTO! / CRUDAS / PÁLIDAS / QUEMADAS / TARDE! | En su punto! / Crudas / Pálidas / Quemadas / Tarde! |
| En qué bolsa | título "¿En qué bolsa?" | En qué bolsa? |
| Fin de partida | Se cerró la cocina (una línea, se salía del panel) | Se cerró / la cocina (dos líneas) |
| Ranking vacío | Todavía no hay récords. Jugá y dejá tus iniciales. (se salía) | 4 líneas cortas |
| Menú | Cómo jugar → pantalla de instrucciones | Cómo jugar → tutorial con Kiddito |

## Pantallas nuevas
- Pausa: **Pausa** · Seguir · Menú.
- Fin de partida: **Se cerró la cocina** · Otra vuelta · Ranking · Menú.
- Iniciales: **Nuevo récord** · Dejá tus iniciales · Listo.
- Ranking: **Ranking** · Todavía no hay récords. Jugá y dejá tus iniciales.
- Presentación: **Human Friendly** (logo) · presenta.
- Tutorial: **Tutorial** · N/10 · Ayuda · Siguiente / Terminar · Otra vez · Jugar · Menú.
  Los textos de Kiddito están en `src/shell/tutorial.ts` (`INTRO`, `LESSONS`, `OUTRO`), un
  globo por página, voseo y frases cortas.

## Queda como está
- Power ON/OFF del arranque (es una perilla, 5×7).
- Tickets y etiquetas dentro de En qué bolsa y Sale esa (CHEESE, MELVIN, PARK, MIRÁ BIEN…):
  son carteles de la escena, en 5×7 a propósito.
- `src/i18n/es.ts`: textos de referencia que usan los tests unitarios.

Pendiente de personas: revisión de tono con la guía de Kiddo y prueba de lectura en el local.
