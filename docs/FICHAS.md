# Fichas de los 10 microjuegos

Fuente: *KIDDO ARCADE Creative Pitch* (fichas M01–M13) adaptado al **ritmo WarioWare** (decisión del 1/12): cada juego dura **8 beats** = 3,43 s a 140 BPM, 3,0 s a 160 y 2,5 s a 192 (velocidades 0/1/2). Los parámetros del PDF estaban pensados para 7/6/5 s; acá están convertidos a beats y son **de prototipo, sin balance validado** (se ajustan con la prueba humana). La consigna sigue la guía de tono: mayúsculas, sin signo de apertura.

Puntaje común: 100 por ganar + hasta 50 de bonus (`bonus01`). Escenario 160×240.

| # | id | Juego | Consigna | Gesto | Éxito | Fracaso | Dificultad (vel. 0 / 1 / 2) | Assets finales (Fase 4) | Depende de |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `vuelta-justa` | Vuelta Justa (M03) | DALA VUELTA! | tap con timing (press) | Tap dentro de la ventana dorada. Bonus: cercanía al centro. | Tap temprano = cruda. Sin tap / tarde = quemada. | Ventana 2,5 / 2 / 1,75 beats; centro entre beats 4,25 y 5,75 | patty (crudo/dorado/quemado), plancha, espátula | `_shared/cook` |
| 2 | `en-su-punto` | En su punto (M08) | FREÍLAS! | swipe ↓ (bajar) y swipe ↑ (sacar) | Bajar la canasta (salpica) y sacarla con las papas doradas. Se cocinan solo sumergidas. Sin indicador: el punto se lee en las papas (cruda → inicial → intermedia → dorada → pasada), en el burbujeo (fuerte al entrar, se calma al dorarse) y en el humo si se pasan. Bonus: centro de la ventana. | Sacarlas antes = crudas / pálidas. Tarde = quemadas. Sin sacarlas se carbonizan antes del timeout; sin bajarlas = crudas al timeout. Un gesto que no corresponde avisa y no pierde. | Ventana dorada 2,5 / 2 / 1,75 beats, nunca menos de 400 ms; empieza entre 2,75 y 3,25 beats de fritura | fondo, freidora (atrás/frente), aceite (2 reflejos), canasta (atrás/frente/mango/mango agarrado), papas (5 estados) | — |
| 3 | `corta-papas` | Cortá las papas (concepto M02 con papa) | CORTALAS! | tap repetido, sin tope | Cada toque es un corte (cuchillo en primera persona): 4 cortes = 5 bastones que saltan a la bandeja y entra otra papa enseguida; los toques durante la entrada cuentan para la nueva. Al terminar el tiempo gana si completó la meta de papas (la comanda en la pared la muestra); se puede seguir cortando. Bonus: cortes de más (máximo con 2 papas extra). | Menos papas completas que la meta al terminar el tiempo. | Meta 2 / 2 / 3 papas (8 / 8 / 12 cortes) | fondo (3 versiones), tabla, papa (4 etapas de corte), bastón (3 variantes), cuchillo con guante (arriba/abajo), guante que sostiene, bandeja (7 niveles de pila) | — |
| 4 | `dale-sabor` | Dale sabor (M11) | SAZONÁ! | arrastre horizontal | Las 3 zonas de papas llegan al mínimo de cobertura sin pasar el máximo. El salero emite **solo mientras se mueve**. Bonus: uniformidad. | Una zona saturada (pierde al instante) o cobertura incompleta al timeout. | Banda 40–90 % / 45–85 % / 50–80 % | papas en 3 conos, salero, partículas | — |
| 5 | `hasta-ahi` | Hasta ahí (M07) | LLENÁ! | mantener y soltar | Soltar con la gaseosa entre el mínimo y el máximo de la banda (marcas a los costados del vaso). Bonus: cercanía al 85 % (línea blanca punteada, curva como la boca: está justo cuando el borde del líquido la toca). | Soltar fuera de la banda, pasar el 100 % (rebalsa) o timeout. | Flujo 16 % por beat en las 3; banda 78–92 % / 80–90 % / 81–89 % | fondo (3 versiones), máquina con pico (quieta/sirviendo), vaso-atrás, vaso-máscara, vaso-frente (alfa soft: reflejos, franja a cuadros), texturas de gaseosa y espuma; por código: superficie que ondula, espuma que crece y baja, burbujas, chorro, rebalse | (validar con Kiddo: ¿vaso o lata?) |
| 6 | `envuelta` | Envuelta y lista (M04) | ENVOLVÉ! | swipe hacia adentro | Papel cuadrado Kiddo con la burger al centro y 4 solapas: cada swipe hacia adentro pliega la opuesta (↑ la de abajo, ↓ la de arriba, ← la derecha, → la izquierda), en cualquier orden. La solapa gira sobre su pliegue (se ve el dorso), se superpone y queda apilada; con la cuarta se cierra el paquete y aparece el sello. Bonus: tiempo sobrante. | Timeout con solapas abiertas. Repetir una solapa plegada avisa (la levanta un poco), no avanza ni pierde. | 4 solapas en todas las velocidades | fondo (3 estados), papel (frente/dorso), burger (vista cenital), sello | burgers compartidas |
| 7 | `al-palito` | Al palito (M13) | EMBOCÁ! | tap con timing | El aro de cebolla oscila de lado a lado arriba; tap = cae vertical; entra si queda alineado con el palillo de comandas dentro de la tolerancia. 2 intentos. Bonus: alineación del acierto. | Dos fallos o timeout. | Tolerancia 12 / 10 / 8 px; período de oscilación 2 / 1,75 / 1,5 beats | aro de cebolla, palillo con banderín, mostrador | — |
| 8 | `sale-esa` | Sale esa (M10) | ELEGÍ! | tap de selección | Tocar la burger que pide el ticket (CHEESE, MELVIN o PARK), N pedidos seguidos. Los 3 lugares no cambian. Bonus: tiempo sobrante. | Una elección incorrecta o timeout. | 2 / 3 / 3 pedidos | 3 burgers, ticket | burgers compartidas |
| 9 | `en-que-bolsa` | ¿En qué bolsa? (M09) | RECORDÁ! | tap único (memoria) | Se ven las 3 burgers, después las bolsas se cierran (nunca se mezclan) y se pide una: tocar la bolsa correcta. Bonus: velocidad de respuesta. | Primera elección incorrecta o timeout. | Revelado 2 / 1,75 / 1,5 beats (empieza al terminar la consigna) | bolsa Kiddo, 3 burgers | burgers compartidas |
| 10 | `fachero` | Fachero (M12) | PONELE LOS LENTES! | arrastrar y soltar | Soltar los lentes dentro del área de encaje sobre los ojos de Kiddito. Soltar afuera permite reintentar. Bonus: precisión. | Timeout. | Tolerancia 12 / 10 / 8 px; en velocidad 2 Kiddito se balancea suave | Kiddito (cuerpo), lentes | Kiddito |

## Notas de fidelidad a validar con Kiddo (no bloquean)
- Hasta ahí: ¿sirven bebida en vaso desde máquina o solo latas?
- Cortá las papas: ¿cortan las papas en el local?
- Al palito: ¿usan palillo/pincho de comandas?
- Envuelta y lista / ¿En qué bolsa?: color de papel por burger (naranja, rojo o azul a cuadros).

## Fuera de estos 10 (backlog)
Corte Express con tomate, Papita Karateca, Un bocado más, Acá no pasás, Lluvia de nuggets.

## Evaluación de cada microjuego (game feel)
Formato: qué entiende al verlo · qué hace · anticipación · respuesta · satisfacción · progreso · victoria/derrota · aporte de la animación · recursos (diseño) · eventos (sonido). Las fichas de los 5 juegos observados se completan al integrar sus refinamientos.

### Vuelta Justa
- **Entiende:** carne cruda en una plancha y una espátula lista a la derecha; el cartel dice "Dala vuelta!".
- **Hace:** un toque en el momento justo.
- **Anticipación:** el borde se va dorando (3 pasos) y aparecen jugos burbujeando arriba justo en la ventana; la espátula "late" a la derecha en ese momento. El medidor inferior también la marca (a revisar: tu criterio para Freír es no usar indicadores; acá se mantiene hasta que lo pidas).
- **Respuesta:** en el mismo cuadro la espátula entra y la carne salta, gira de canto y cae mostrando la otra cara.
- **Satisfacción:** cara sellada + pared amarilla + "JUSTO!".
- **Progreso:** el color de la carne.
- **Victoria / derrota:** sellada / pálida (temprano) o carbonizada (tarde, con humo).
- **Recursos:** `vuelta-justa/fondo` (3 estados), `carne` (9 cuadros), `espatula`, `guante`.
- **Sonido:** `vuelta-justa.flip` (pendiente de cablear), `vuelta-justa.sizzle` (loop, pendiente), acierto/error compartidos.
