# Biblia visual y técnica — KIDDO ARCADE (v0.3)

Desde el 2/12 el arte final lo produce la diseñadora. Este documento fija lo que **el juego necesita** (pantalla, piso de legibilidad, especificación de recursos). El **estilo** lo define ella y lo aprueba Nacho.

## Aprobado
- Resolución interna **180×320**, escenario **160×240**, escala entera en píxeles de dispositivo (sin suavizado). Filas o columnas extra en teléfonos más largos: fondo a cuadros de marca.
- Formato vertical. Temporizador: **Kiddito corre hacia la campana**.

## Piso de legibilidad (a aprobar) — ver `production/graphics/references/estandar-visual.html`
1. Protagonista grande: 40–60 % del ancho del escenario.
2. Contorno de 1 px (azul de marca en personajes y packaging; tinta en comida y utensilios).
3. Luz desde arriba a la izquierda, 2–4 tonos por material.
4. Estados legibles por imagen, sin depender de texto ni medidores.
5. 2–4 cuadros por acción: anticipación, acción, impacto.

## Recursos (cómo se especifican)
- Todo gráfico tiene un id estable y una entrada en su manifiesto (`assets/graphics/manifest.json` y `assets/graphics/games/<id>/manifest.json`): tamaño de cuadro exacto, cuadros con nombre en tira horizontal, pivote, puntos con nombre, alfa (`binary` por defecto, `soft` para vidrio/líquido/humo, `opaque` para fondos), función y estado.
- Plantilla del tamaño exacto + guía a 4× (pivote, cuadros, 9-slice, puntos) + catálogo: `npm run assets`.
- La lógica nunca depende del tamaño de una imagen: hitboxes y tolerancias en `logic.ts`; puntos de encaje en el manifiesto (`points`).
- Paleta de marca como guía (`production/graphics/kiddo-paleta.ase`): naranja `#FF7A0D`, azul `#045699`, crema `#F2EFE4`, celeste `#50B0E0`, tinta `#101D35`. Los colores fuera de paleta solo generan un aviso.

## Tipografía
- **Titulares** (consignas, carteles, botones, títulos): fuente reemplazable `assets/fonts/display.ttf` (provisoria: Paytone One, OFL; antes Lilita One, que se empastaba), rasterizada a la resolución del juego. Tamaño mínimo 16 px; consignas 20–24 px; contorno tinta de 1 px **solo por fuera** de la letra (los huecos de la e, a, o quedan del color del fondo) sobre fondos activos. Todo texto lleva ancho máximo (`maxW`): si no entra, achica de a 2 px antes de pasarse del cartel o botón.
- **Pixelada 5×7**: solo números chicos e indicadores (pedido, puntaje).
- Pendiente de Kiddo: tipografías del manual y wordmark "Kiddo" original. El logo usado es el **sello oficial**.

## Interfaz (kit `src/shell/ui.ts`)
- Fondo a cuadros de marca que se desplaza en diagonal; marco blanco redondeado del escenario (9-slice); botones 9-slice (normal / presionado / apagado); barra superior con sello, vidas y pedido.
- **Cartel de consigna**: estallido + texto de titulares, entra con sobrepaso de escala (~140 ms), late al beat, sigue sobre el juego el primer beat y se va de golpe.
- Transición intermedio → juego: **iris** desde el centro (~0,25 s, medido en WarioWare).
- Resultado: el fondo del juego cambia al instante (amarillo = bien, oscuro = mal) + palabra corta; en el intermedio Kiddito festeja o se pone triste.
- Apertura: logo Kiddtendo con degradado arcoíris en movimiento y barrido a blanco, destello y campana. (Riesgo de marca del logo: ver `docs/LICENCIAS.md`.)
- Después: **"Human Friendly presenta"** sobre blanco (~2,8 s, se saltea con un toque): el logo animado de la agencia se arma desde bloques grandes de mosaico, saltan chispas rojas y amarillas, "presenta" se escribe letra por letra con cursor, y sale con mosaico + iris al título. Sonido `shell.presenta`. En el menú, placa blanca chica con el logo debajo de los botones. Tiras de cuadros generadas desde el GIF con `node tools/logo-hf.mjs` (provisorio hasta tener versión en pixel art de la agencia).
- **Cómo jugar = tutorial jugable** (`src/shell/tutorial.ts`): Kiddito habla en un globo (texto letra por letra, toque = completar / seguir) y explica cada microjuego; después se practica **sin reloj** (las 7 de reflejo, sin límite) o con el reloj real en las 3 que se juzgan al final (corta papas, vuelta justa, dale sabor). Botones Ayuda / Siguiente en la práctica; Otra vez / Siguiente al terminar; pausa con Seguir / Menú; al final Jugar o Menú.
- Carga: solo si realmente se está cargando; Kiddito arma una burger con el progreso real.

## Animación y feedback
- Todo al beat (140/160/192 BPM; microjuego = 8 beats).
- Respuesta al input en el mismo cuadro; impacto con 1–2 px de sacudida; sin partículas o textos decorativos que tapen la lectura.
- Escala por profundidad (pseudo-3D) con `imgX` en pasos de 1/16; oclusión dibujando mitades por separado.
