# Referencias de video: WarioWare, Inc. (GBA), timing y transiciones

Análisis cuadro a cuadro de dos videos de gameplay para decidir timing, transiciones y lenguaje visual de KIDDO ARCADE.

| Código | Archivo | Qué muestra |
|---|---|---|
| **V1** | `gameplay_warioware/warioware_gameplay.mp4` (124,9 s, 640×360, 29,97 fps) | Selección en la grilla (0–5 s) y después **un solo microjuego, "Mug Shot" (consigna *Grab!*), repetido 26 veces** hasta perder las 4 vidas. Por la pantalla de grilla parece modo práctica; es una inferencia. |
| **V2** | `gameplay_warioware/warioware_gameplay2.mp4` (163,7 s, 854×480, 29,97 fps) | Modo historia, primera etapa: intro (0–46 s), 9 microjuegos distintos, 2 aceleraciones, jefe *Spar!* y outro. |

**Convenciones.** "Medido" es un valor sacado de frames o píxeles. "Inferido" es una interpretación mía y está marcado con *(inferido)*. Los timestamps están en segundos del video. **Tiempo (t)** es un pulso del juego: el intervalo entre dos saltos de la mecha.

---

## 1. Método y margen de error

- **Área GBA dentro del video** (medida con `cropdetect` y verificada con el borde rosa): V1 = 540×360 px desde x=50 (escala ×2,25). V2 = 720×480 px desde x=67 (escala ×3,0). Los dos tienen franjas negras a los costados. Todas las medidas en px están reescaladas a 240×160 (GBA nativo), con un error de ±1–2 px.
- **Clasificación de cada frame** con un script en Python sin dependencias, sobre todos los frames a 29,97 fps. Usé 4 señales:
  - fracción de borde rosa a cuadros: indica microjuego en pantalla;
  - fracción de negro: indica intermedio, porque el boombox va sobre fondo negro;
  - posición en x de la chispa de la mecha;
  - color medio de la ventana de juego.
  Con esas señales salieron los estados intermedio, transición, juego y explosión.
- **Consigna:** conteo de píxeles blancos en la zona central del intermedio, para detectar cuándo aparece el texto grande. La consigna desaparece del juego en el primer salto de la mecha.
- **Reacción, contador y vidas:** diferencias entre frames en la zona de la cara del televisor y en los 4 medidores.
- **Verificación visual:** hojas de contacto a 1 fps (todo el video) y a 10 fps (tramos clave), guardadas en `frames_raw/`.
- **Error temporal:** ±1 frame por borde, o sea ±0,033 s por evento y **±0,07 s por duración**. El GBA corre a ~59,7 Hz y el video a 29,97, así que se pierde la mitad de la resolución temporal.
- **BPM:** ver §4.

---

## 2. Tabla de microjuegos observados

Definición de cada columna:
- **Inicio:** el primer frame con el microjuego completo en pantalla, al terminar el zoom de entrada.
- **Intermedio previo:** el tiempo de boombox quieto, desde que termina el zoom de salida del juego anterior hasta que empieza el zoom de entrada.
- **Consigna:** desde que aparece el texto grande en el intermedio hasta que se va del juego.
- **Juego:** desde el inicio hasta la explosión de la bomba.
- **Nivel:** escalón de velocidad, entre paréntesis en BPM (ver §4).

| Video | Inicio (s) | Consigna | Intermedio previo (s) | Consigna (s) | Juego (s) | Resultado | Nivel (BPM) |
|---|---|---|---|---|---|---|---|
| V1 | 7,47 | Grab! | 1,47 (viene del menú) | 1,00 | 3,07 | Acierto | N1 (138) |
| V1 | 14,41 | Grab! | 3,24 | 1,00 | 3,07 | Acierto | N1 (138) |
| V1 | 21,35 | Grab! | 3,24 | 1,03 | 3,04 | Acierto | N1 (138) |
| V1 | 28,03 | Grab! | 2,97 | 0,87 | 2,60 | Acierto | N2 (162) |
| V1 | 33,93 | Grab! | 2,74 | 0,87 | 2,60 | Acierto | N2 (162) |
| V1 | 39,84 | Grab! | 2,74 | 0,87 | 2,60 | **Fallo** | N2 (162) |
| V1 | 45,55 | Grab! | 2,60 | 0,73 | 2,27 | Acierto | N3 (188) |
| V1 | 50,65 | Grab! | 2,37 | 0,77 | 2,27 | Acierto | N3 (188) |
| V1 | 55,76 | Grab! | 2,40 | 0,77 | 2,27 | Acierto | N3 (188) |
| V1 | 60,73 | Grab! | 2,24 | 0,67 | 2,00 | Acierto | N4 (212) |
| V1 | 65,23 | Grab! | 2,10 | 0,67 | 2,07 | Acierto | N4 (212) |
| V1 | 69,80 | Grab! | 2,10 | 0,67 | 2,00 | Acierto | N4 (212) |
| V1 | 74,21 | Grab! | 2,04 | 0,57 | 1,77 | Acierto | N5 (238) |
| V1 | 78,24 | Grab! | 1,90 | 0,57 | 1,77 | Acierto | N5 (238) |
| V1 | 82,28 | Grab! | 1,90 | 0,57 | 1,77 | Acierto | N5 (238) |
| V1 | 86,22 | Grab! | 1,80 | 0,53 | 1,60 | **Fallo** | N6 (263) |
| V1 | 89,86 | Grab! | 1,70 | 0,53 | 1,63 | Acierto | N6 (263) |
| V1 | 93,53 | Grab! | 1,70 | 0,53 | 1,60 | Acierto | N6 (263) |
| V1 | 97,10 | Grab! | 1,67 | 0,47 | 1,47 | Acierto | N7 (288) |
| V1 | 100,43 | Grab! | 1,57 | 0,47 | 1,47 | Acierto | N7 (288) |
| V1 | 103,77 | Grab! | 1,57 | 0,47 | 1,47 | **Fallo** | N7 (288) |
| V1 | 107,04 | Grab! | 1,50 | 0,47 | 1,37 | Acierto | N8 (311) |
| V1 | 110,11 | Grab! | 1,43 | 0,47 | 1,37 | Acierto | N8 (311) |
| V1 | 113,21 | Grab! | 1,47 | 0,43 | 1,37 | Acierto | N8 (311) |
| V1 | 116,22 | Grab! | 1,37 | 0,43 | 1,27 | Acierto | N9 (~334) |
| V1 | 119,09 | Grab! | 1,33 | 0,40 | 1,27 | **Fallo → game over** | N9 (~334) |
| V2 | 52,19 | Catch! | 5,77 (primer intermedio de la etapa) | 1,00 | 3,07 | Acierto | N1 (138) |
| V2 | 59,13 | Dodge! | 3,24 | 1,00 | 3,07 | Acierto | N1 (138) |
| V2 | 66,07 | Stop me! | 3,24 | 1,00 | 3,10 | Acierto | N1 (138) |
| V2 | 75,88 | Attack! | **6,04 (SPEED UP)** | 0,87 | 2,67 | Acierto | N2 (158) |
| V2 | 81,95 | Dodge! (autos) | 2,80 | 0,90 | 2,67 | Acierto | N2 (158) |
| V2 | 87,99 | Aim! | 2,84 | ~0,85 (a ojo, 10 fps) | 2,70 | Acierto | N2 (158) |
| V2 | 96,83 | Stomp! | **5,64 (SPEED UP)** | 0,87 | 2,50 | Acierto | N3 (168) |
| V2 | 102,57 | Collect! | 2,67 | 0,87 | 2,50 | Acierto | N3 (168) |
| V2 | 108,24 | Spotlight! | 2,67 | 0,80 | 2,57 | Acierto | N3 (168) |
| V2 | 117,65 | **Spar!** (jefe) | **6,37 (BOSS STAGE)** | ~1,0 (a ojo, 4 fps) | 12,8 de juego + 1,9 de victoria | Acierto | sin mecha |

- **Resultado en V1:** el fondo de la ventana se vuelve amarillo si acertás y negro si fallás. Además, en cada fallo se apaga un medidor de vida.
- **Resultado en V2** *(inferido)*: todos aciertos. La cara del televisor sonríe después de cada juego y los 4 medidores siguen encendidos hasta el final.

---

## 3. Estructura de un ciclo: 16 tiempos, constante en todos los niveles

Medido en los 35 microjuegos. Los ejemplos con tiempos absolutos son de V1, juego 1, a 138 BPM (t = 0,434 s):

| Fase | Tiempos | Segundos a N1 | Segundos a N9 | Qué se ve |
|---|---|---|---|---|
| Consigna sobre el intermedio | ~0,7 t | 0,30 | 0,10 | Texto grande blanco con contorno sobre el centro del boombox. |
| Zoom de entrada | ~0,55 t | 0,23 | 0,10 | Zoom al televisor del boombox. La boca de la cara se abre como iris y deja ver el juego. |
| Juego: tiempo 1 | 1 t | 0,47 | 0,20 | La consigna (chica) sigue sobre el juego. La mecha ya está encendida. Se va en el primer salto. |
| Juego: tiempos 2 a 4 | 3 t | 1,30 | 0,54 | La mecha se acorta un escalón por tiempo. |
| Juego: tiempos 5, 6 y 7 | 3 t | 1,30 | 0,54 | Aparecen los números **3, 2 y 1** sobre la bomba, uno por tiempo. |
| Explosión y zoom de salida | ~1 t | 0,40 | 0,17 | La bomba explota en el pulso fuerte del tiempo 8 (0,13 s). Después, iris y zoom inverso al boombox. |
| Intermedio | **7,5 t** | 3,24 | 1,33 | Reacción de ~4 t. El contador sube al final de la reacción. Después ~3 t neutros. |
| **Total** | **16 t** | **6,94** | **2,87** | |

- **Juego = 7 tiempos fijos**, más la explosión en el tiempo 8. Ganar antes no corta el juego: en *Mug Shot*, Wario agarra el vaso en el tiempo ~5, el fondo queda amarillo y la mecha sigue hasta explotar (V1 9,68–10,54 s).
- **Mecha:** 6 escalones visibles de ~32 px GBA cada uno, más 1 tiempo sin mecha. El primer escalón dura 14 frames de video y los demás 13 (V1 7,47–10,54 s).
- **Fuera del juego** (de la explosión al siguiente inicio) pasan 9 tiempos: 3,87 s a N1 y 1,60 s a N9.

---

## 4. BPM

| Nivel | V1 (práctica) | V2 (historia) | Método |
|---|---|---|---|
| N1 | **138,3 ± 0,3** | **138,3 ± 0,3** | 416 frames en 32 tiempos (2 ciclos) en ambos videos. Confirmado por el audio de V2 (pico en 138,5 y armónico en 276). |
| N2 | 162,5 ± 0,4 | 158,5 ± 0,4 | V1: 354 frames en 32 t. V2: 363 frames en 32 t. Audio de V2: picos en 157 y 315,5 (el doble). |
| N3 | 188,1 ± 0,5 | 168,3 ± 0,5 | V1: 306 frames en 32 t. V2: 342 frames en 32 t. Audio de V2: pico en 338 (el doble de 169). |
| N4–N8 | 211,6 / 237,8 / 262,7 / 287,7 / 311,0 (±0,5–1) | sin datos | Ciclos de V1 (§2). |
| N9 | ~334,5 ± 4 | sin datos | Un solo ciclo. |

- **Método principal (visual, cuadro exacto):** el pulso es el salto de la mecha, y cada ciclo de 16 tiempos se mide entre inicios consecutivos. El margen de error es ±1 frame dividido por la cantidad de tiempos medidos.
- **Pulso visual sincronizado:** los parlantes del boombox "laten" una vez por tiempo, y las agujas de los medidores oscilan como un vúmetro. Picos de parlante en V2 a 48,78 / 49,25 / 49,65 / 50,08 s: intervalos de 0,40–0,47 s, coherentes con 0,434 s.
- **Audio (corroboración):** extraje el audio de forma temporal, solo para analizarlo (no queda en el proyecto). Calculé la envolvente de *onsets* y su espectro de Fourier por tramo. En V2 coincide con lo visual en los 3 niveles (±2 BPM). **En V1 el audio dio picos ambiguos** (120 / 138 / 156 en N1) y no lo uso.
- *(inferido)* El tempo del intermedio y el del juego coinciden, porque el ciclo entero dura exactamente 16 pulsos de mecha.

---

## 5. Aceleración

- **Cada 3 microjuegos**, en los dos modos. Medido en V1 (9 niveles) y en V2 (aceleraciones después de los juegos 3 y 6).
- **V1 (práctica):** sube +24 a +26 BPM por nivel, de forma casi lineal: 138 → 162 → 188 → 212 → 238 → 263 → 288 → 311 → ~334. El ciclo se acorta −15 %, −13 %, −11 %, −10 %, −10 %, −8 %, −8 % y −7 %. De N1 a N9 todo dura **×0,41** (de 6,94 a 2,87 s). No hay cartel ni pausa extra: el intermedio de cambio de nivel dura lo normal (2,97 s, unos 7 t).
- **V2 (historia):** 138 → 158 → 168 BPM, o sea +14 % y después +6 %. El intermedio de aceleración se alarga a **6,04 s y 5,64 s** (+2,8 y +2,4 s sobre lo normal). Pasa esto:
  - el contador sube;
  - la cara del televisor cambia de color: celeste → amarillo → rojo (V2 71,4–71,7 s);
  - **"SPEED UP!"** parpadea en el televisor durante ~2,1 s (V2 72,1–74,2 s).
- **Jefe (V2):**
  - Intermedio de 6,37 s con **"BOSS STAGE"** parpadeando ~2,3 s (113,5–115,8 s).
  - Consigna *Spar!* (117,18 s). El jefe va **en pantalla completa, sin marco ni mecha**, y dura 12,8 s (117,65–130,43 s).
  - Pantalla de victoria con fondo naranja radial: 1,9 s (130,43–132,33 s).
  - Intermedio final de 6,14 s. Después, negro y outro.

---

## 6. Intermedio (hub): estructura y lenguaje

- **Composición, medida en px GBA:** el boombox ocupa toda la pantalla (240×160) sobre negro. Tiene:
  - 2 parlantes grandes, que laten en cada tiempo;
  - un televisor central (~64×45 px) con la cara de Wario: la expresión muestra el resultado y el color muestra el nivel;
  - un contador de 3 dígitos;
  - un cassette;
  - **4 medidores de aguja (~33×13 px cada uno, 2 a cada lado) que son las vidas.**
- **Reacción:** dura ~4 t desde que el juego vuelve al boombox. A N1 son 1,67 s (V1 10,94–12,71 s); a N9, ~0,55 s.
  - Si acertás, la cara sonríe y se ríe, con animación cada 3 frames de video (V2 56,2–57,4 s).
  - Si fallás, la cara se frunce, y la vida perdida **parpadea mientras dura la reacción** (~1,5 s) y queda apagada (V1 42,8–44,3 s).
- **Contador:** sube **al final de la reacción, ganes o pierdas**. Cuenta juegos jugados: en V1 terminó en 025 con 26 juegos y el último fue el game over.
- **Game over (V1):**
  - Después del 4.º fallo, intermedio de 3,94 s con los 4 medidores apagados.
  - El televisor se pone gris (~123 s) y el video termina en negro.
- **Primer intermedio de la etapa (V2):** 5,77 s antes del primer juego (46,18–51,95 s).

---

## 7. Consigna

- **Texto:** un verbo en imperativo y "!". Ejemplos: *Grab!, Catch!, Dodge!, Stop me!, Attack!, Aim!, Stomp!, Collect!, Spotlight!, Spar!*
- **Estilo:** blanco con contorno oscuro de 1 px, sin caja ni fondo.
- **Tamaño sobre el intermedio**, en el frame de aparición: ~100×26 px GBA, o sea **42 % del ancho y 16 % del alto de pantalla**, centrado sobre el boombox (y ≈ 51–77) (V2 58,62 s). Se achica junto con el zoom.
- **Tamaño sobre el juego:** ~54×13 px (*Catch!*), o sea **8 % del alto**. Va centrado en x, en el tercio superior (y ≈ 57–70) (V2 52,35 s).
- **Duración total:** ~2,2–2,3 t en todos los niveles (1,00 s a N1, 0,40 s a N9).
  - Aparece ~1,2 t antes de que el juego quede visible.
  - Sigue **superpuesta al juego ya activo durante 1 t**, con la mecha corriendo.
  - Desaparece justo en el primer salto de la mecha.
  - No tiene animación de salida: es un corte.
- *(inferido)* No pude confirmar si el juego acepta input durante ese primer tiempo. Lo que sí se ve: en los juegos observados, la amenaza u objeto principal entra después de que se va la consigna. Ejemplos: la salchicha de *Dodge!* (V2 ~60,0 s), la mano de *Mug Shot* (V1 8,5 s) y la regla de *Catch!* (V2 ~52,9 s).

---

## 8. Lenguaje visual del microjuego

- **Marco:** borde rosa/magenta a cuadros (~20 px a los costados, ~12 arriba y abajo) y contorno blanco de 2 px.
  - La ventana estándar mide **~198×132 px (82 % × 83 % de la pantalla, relación ~1,5:1)**.
  - Hay ventanas más angostas según el juego: *Aim!* mide **~150×134 (~1,12:1)** (V2 89,0 s).
  - El jefe ocupa toda la pantalla, sin marco.
- **Temporizador:** bomba (~16×16 px) abajo a la izquierda, dentro del borde. La mecha recorre todo el borde inferior y la chispa salta hacia la izquierda en cada tiempo. Los números 3, 2 y 1 (~8–10 px de alto) aparecen sobre la bomba en los últimos 3 tiempos. La explosión (~25 px) sale desde la esquina.
- **Transiciones:** sin fundidos ni barridos. Todo es corte y zoom:
  - de entrada: zoom al televisor, después cara a pantalla llena, después iris con forma de boca y por último el juego;
  - de salida: el mismo camino al revés.
  - Duran ~0,23 s (entrada) y ~0,27 s (salida) a N1, unos ~0,5 t.
- **Acierto o fallo sin leer** (V1):
  - el **fondo completo de la ventana cambia de color al instante**: amarillo plano si acertás (9,68 s), negro si fallás (42,3 s);
  - Wario cambia de pose: toma del vaso si acierta, cara de llanto o sudor si falla;
  - después viene la cara del televisor en el intermedio.
- **Densidad:** muy baja. Un protagonista y 1 o 2 objetos sobre un fondo plano o simple. Ejemplos: *Catch!* tiene 2 manos y una regla sobre negro; *Dodge!* tiene a Wario, una salchicha y un piso de ladrillos.
- **Tamaño de sprites (px GBA):**

  | Sprite | Tamaño | % del alto de la ventana |
  |---|---|---|
  | Wario en *Mug Shot* | ~70 de ancho × ≥78 de alto visibles | ~59 % |
  | Wario en *Dodge!* | ~24×36 | ~27 % |
  | Puño de *Catch!* | ~25×15 | — |

---

## 9. Hallazgos y aplicación sugerida para KIDDO

| # | Fuente | Hallazgo (medido salvo aclaración) | Aplicación sugerida para KIDDO |
|---|---|---|---|
| 1 | V1 7,47–21,35; V2 52,19–66,07 | Ciclo de **16 tiempos** a 138,3 BPM (6,94 s): ~0,5 t de zoom de entrada, 7 t de juego, ~1 t de explosión y salida, 7,5 t de intermedio. | Programar todo en un reloj de pulsos: ciclo de 4 compases de 4/4 (2 de juego, 2 de intermedio y transiciones). |
| 2 | V1 7,47–10,54 | El juego dura **7 t fijos** y la explosión cae en el tiempo 8. Ganar antes no corta el juego. | Duración fija de 7 t por microjuego. Si gana antes, mostrar el estado de victoria hasta el final, sin cortar. |
| 3 | V1 7,47–10,54 | La mecha baja en **escalones por tiempo** (6 visibles). Los números **3, 2 y 1** aparecen en los tiempos 5, 6 y 7. | Timer discreto que salta en cada tiempo, con 3-2-1 grande en los últimos 3 tiempos y explosión en el pulso fuerte. |
| 4 | V1 6,94–7,94; V2 58,59–59,59 | La consigna aparece ~1,2 t antes del juego, en grande sobre el intermedio. Después queda **1 t superpuesta al juego activo** y se va en el primer salto del timer. | Consigna visible ~2 tiempos: 1 sobre la pantalla de transición y 1 superpuesta al juego ya corriendo. Sacarla con un corte en el primer salto del timer. |
| 5 | V2 52,35 y 58,62 | La consigna es una palabra con "!": 16 % del alto de pantalla en el intermedio y 8 % en el juego, centrada, blanca con contorno. | Una palabra en imperativo (por ejemplo "¡AGARRÁ!"), escalando de ~16 % a ~8 % del alto. En vertical conviene más grande (inferido): ~10–12 % del ancho como mínimo. |
| 6 | V1 9,68 y 42,3 | Resultado inmediato: **cambia el color del fondo completo** (amarillo si acertás, negro si fallás). | Al acertar o fallar, cambiar el fondo entero a un color de éxito o de error en el mismo frame, sin texto. |
| 7 | V1 10,94–12,71; V2 56,2–57,4 | Reacción en el intermedio de **~4 t** (cara sonriente o fruncida). Después sube el contador y quedan ~3 t neutros. | Intermedio de 7,5 t: 4 t de reacción del personaje Kiddo, contador al final de la reacción, 3 t de respiro. |
| 8 | V1 42,8–44,3; 44,6 | 4 vidas como medidores. La perdida **parpadea durante la reacción** y queda apagada. Game over al 4.º fallo. | 4 vidas dentro del intermedio (por ejemplo, 4 hamburguesas). La perdida parpadea ~4 t y se apaga. |
| 9 | V1 (9 niveles) | **Acelera cada 3 juegos.** Práctica: +~25 BPM por nivel, hasta ~334. Todo escala con el tempo: de N1 a N9 queda ×0,41. | Subir el tempo cada 3 microjuegos y derivar todas las duraciones del BPM, sin ajustar a mano. |
| 10 | V2 66,07–96,83 | Historia: aceleración más suave (+14 % y después +6 %) con un intermedio largo (+2,4–2,8 s) y "SPEED UP!" ~2,1 s. | Modo principal con 2 escalones suaves. En cada uno, intermedio largo con cartel "¡MÁS RÁPIDO!" ~5 t y cambio de color de la interfaz. |
| 11 | V2 111,1–132,3 | Jefe tras 9 juegos: cartel ~2,3 s, pantalla completa sin timer, ~13 s de juego y 1,9 s de victoria. | Jefe de cierre a los 9 juegos: pantalla completa, sin mecha, ~12–15 s de juego. |
| 12 | V1/V2 | Transición con zoom e iris desde la cara del televisor: ~0,5 t de entrada y ~0,5 t de salida, sin fundidos. | Transición con zoom hacia un objeto del intermedio (por ejemplo, la boca del personaje o una pantalla del local) en ~0,5 t, siempre en tiempo. |
| 13 | V1 7,6; V2 89,0 | La ventana de juego ocupa ~82 % × 83 % con un marco decorativo. Algunas ventanas son casi cuadradas (~1,12:1). | En vertical, ventana de juego de ~80–85 % del ancho dentro de un marco de la marca. Se puede variar la proporción según el juego (inferido). |
| 14 | V2 48,78–50,08 | Los parlantes laten en cada tiempo y las agujas oscilan: el ritmo se ve sin sonido. | Elementos del intermedio que pulsan en cada tiempo, para que el ritmo se lea sin audio. |
| 15 | V2 60,3; V1 7,6 | Pocos elementos. El protagonista ocupa entre 27 % y 59 % del alto de la ventana. | Máximo 1 protagonista y 2 objetos interactivos. Protagonista de ≥25 % del alto del área de juego. |

---

## 10. Frames de respaldo (`docs/research/frames/`)

| Archivo | Muestra |
|---|---|
| `ww2_t0058.6_hub_consigna_grande.png` | Consigna grande sobre el boombox, ~0,3 s antes del zoom. |
| `ww2_t0059.0_zoom_cara_transicion.png` | Iris con forma de boca que revela el juego. |
| `ww2_t0059.3_consigna_sobre_juego_activo.png` | Consigna chica sobre el juego con la mecha completa. |
| `ww1_t0009.3_cuenta_3_mecha_corta.png` | "3" sobre la bomba (tiempo 5). |
| `ww1_t0009.8_acierto_fondo_amarillo.png` | Acierto: fondo amarillo y "2". |
| `ww1_t0010.6_explosion_fin.png` | Explosión de la bomba (tiempo 8). |
| `ww1_t0042.3_fallo_fondo_negro.png` | Fallo: fondo negro, Wario con gota de sudor y vaso señuelo. |
| `ww1_t0043.5_hub_fallo_cara_triste_vida_parpadea.png` | Intermedio después de un fallo: cara fruncida. |
| `ww2_t0056.6_hub_reaccion_victoria.png` | Intermedio después de un acierto: cara sonriente. |
| `ww2_t0072.5_hub_speed_up.png` | "SPEED UP!" en el televisor, con la cara en amarillo. |
| `ww2_t0114.0_hub_boss_stage.png` | Cartel "BOSS STAGE". |
| `ww2_t0119.3_jefe_pantalla_completa.png` | Jefe *Spar!* en pantalla completa, sin marco ni mecha. |

Las hojas de contacto y los volcados de trabajo están en `docs/research/frames_raw/` (no se versionan).

---

## 11. No pude medir / dudas

- **Input durante la consigna:** no se puede saber desde el video si el juego ya acepta toques en el primer tiempo. Solo se ve que la mecha corre y que los objetos principales entran después.
- **Jingles de victoria y derrota en audio:** no separé el audio por fases. Las duraciones de "pantallas de resultado" de este documento son visuales: la reacción de la cara (~4 t) y el fondo del juego, que dura desde el momento del resultado hasta la explosión.
- **BPM en V1 por audio:** el espectro sale ambiguo. Puede ser por la mezcla del video o porque la música del intermedio tiene otro patrón rítmico. Los BPM de V1 son solo visuales (mecha y ciclos), así que dependen de que el salto de la mecha sea el pulso musical. Eso está confirmado por audio solo en V2.
- **Por qué difieren las rampas:** V1 (práctica, +~25 BPM por nivel) y V2 (historia, +20 y +10). Sospecho que depende del modo o de la etapa, pero con dos videos no lo puedo generalizar.
- **Nivel N9 de V1:** un solo ciclo completo medido, así que el error es mayor (±4 BPM). No sé si la rampa sigue después.
- **Dificultad de contenido:** en V1 aparecen variantes, como un vaso señuelo en 41,6 s, y textos superpuestos en italiano e inglés ("Lo sporco trucco / This is a dirty trick!", 42,0 s; "Il santo bevitore…", ~75 s). No sé si son del juego (¿versión traducida o hackeada?) o agregados por quien subió el video. No los tomé como dato de diseño.
- **Duración de "SPEED UP" en tiempos:** el intermedio de aceleración (6,04 s) no da un número entero claro de tiempos ni al tempo viejo (13,9 t) ni al nuevo (15,9 t). Reporto solo los segundos.
- **Tamaños en px:** tienen ±1–2 px, sobre todo en V1, donde la escala ×2,25 no es entera. El alto de Wario en *Mug Shot* es un mínimo, porque el mostrador lo tapa.
- **Resultados de V2:** los deduje de la cara sonriente y de que no se perdió ninguna vida. No revisé cada acción cuadro a cuadro.
