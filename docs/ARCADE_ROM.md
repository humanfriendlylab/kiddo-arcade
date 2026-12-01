# ARCADE_ROM — Port futuro a GBA / mueble arcade

> Documentación de futuro. **No** declara compatibilidad actual. Consultado 2026-12-01.
> Etiquetas: **[V]** = verificado en la fuente citada · **[I]** = inferencia nuestra (a validar con prototipo).

## 1. Hardware GBA relevante (fuente primaria: GBATEK)

| Área | Dato | |
|---|---|---|
| Pantalla | 240×160 px, TFT 2,9" | [V] |
| CPU | ARM7TDMI 16,78 MHz (modos ARM 32 bit / THUMB 16 bit) | [V] |
| RAM | 32 KB on-chip (rápida) + 256 KB on-board (2 wait states) | [V] |
| VRAM | 96 KB. Modos 0–2: 64 KB fondos + 32 KB tiles OBJ. Modos 3–5: OBJ sólo 16 KB | [V] |
| Modos de video | 0: 4 BG texto · 1: 2 texto + 1 afín · 2: 2 afines · 3: bitmap 240×160 15 bit · 4: bitmap 240×160 8bpp indexado, 2 frames · 5: bitmap 160×128 15 bit, 2 frames | [V] |
| Fondos | Tiles 8×8. BG texto: 4bpp (16 bancos de 16) u 8bpp (256). BG afín: sólo 8bpp. Mapas texto 256×256 a 512×512; hasta 1024 tiles por mapa | [V] |
| Sprites (OBJ) | 128 entradas OAM + 32 grupos de parámetros afines. 12 tamaños: cuadrados 8,16,32,64; horizontales 16×8,32×8,32×16,64×32; verticales 8×16,8×32,16×32,32×64 | [V] |
| Límite por scanline | Presupuesto de ciclos, no cantidad fija: 1210 ciclos/línea (954 con "H-Blank Interval Free"). OBJ normal: n ciclos (n = ancho); OBJ afín: 10+2n | [V] |
| Tiles OBJ | 256–1024 tiles 8×8 según modo y profundidad; mapeo 1D o 2D (matriz 32×32 tiles) | [V] |
| Paletas | 1 KB: BG 256 colores + OBJ 256 colores, cada una como 16×16 o 1×256. Color 0 de cada paleta = transparente; BG pal 0 color 0 = backdrop | [V] |
| Formato color | 16 bit, 5 bits por canal (R bits 0–4, G 5–9, B 10–14), bit 15 sin uso | [V] |
| Sonido | 4 canales PSG: 1 Tono+Sweep, 2 Tono, 3 Onda, 4 Ruido + 2 canales DMA (A/B) PCM 8 bit con signo, FIFO de 32 bytes | [V] |
| Detalle PSG | Duty pulsos: 12,5/25/50/75 %. Onda: bancos de 32 muestras de 4 bit (64 con 2 bancos). Ruido: contador 15 o 7 bit | [V] |
| Input | 10 teclas: A, B, Select, Start, Derecha, Izquierda, Arriba, Abajo, R, L (KEYINPUT, 0 = presionado) | [V] |

Cálculos derivados [I]: con 1210 ciclos/línea caben ~18 OBJ normales de 64 px de ancho en la misma línea, o ~8 afines de 64 px. Un framebuffer modo 4 (240×160×1 byte) ocupa 38.400 bytes por frame.

## 2. Herramientas

**devkitPro / devkitARM** — toolchain GCC para ARM, se instala con `dkp-pacman` y el grupo `gba-dev`; variables `DEVKITPRO`/`DEVKITARM` [V, wiki devkitPro vía búsqueda; la wiki devolvió 403 al fetch directo]. Incluye libgba, libtonc y grit (conversor de imágenes a datos GBA) [V, fuentes secundarias]. Licencias: devkitARM figura como GPL (paquete AUR, secundaria); grit tiene GPL-2.0 + MIT y otras en su repo [V]. Que los binarios compilados no queden sujetos a GPL depende de las excepciones de runtime de GCC/newlib [I — verificar antes de vender una ROM].

**Butano** — "motor high level moderno en C++ para GBA" [V]. Licencia **zlib** (permisiva); librerías de terceros con licencias propias en la carpeta `licenses` [V]. Corre sobre devkitARM o Wonderful Toolchain; Windows, macOS, Unix [V]. Mantenimiento: activo — releases 21.9.0 (24 sep), 21.10.0 (7 nov), 21.10.1 (14 nov), changelog con 21.10.2 en curso [V]; año 2026 inferido porque GitHub omite el año en curso [I].
Flujo de assets Butano [V]:
- Imágenes: BMP sin compresión, paleta de **16 o 256 colores**, primer color = transparente, + `.json` con `type` (`sprite`, `regular_bg`, `affine_bg`, `palette_bitmap`…), `bpp_mode`, etc. Conversión vía grit; recomiendan Usenti.
- Sprite: cada frame debe ser uno de los tamaños de `bn::sprite_shape_size`; sheets con `width`/`height`.
- Música Direct Sound: módulos `.mod/.xm/.s3m/.it` (Maxmod). Música DMG: `.mod/.s3m/.vgm` (GBT Player/advgm; sugieren Furnace o hUGETracker).
- SFX: `.wav` sin compresión, recomendado 8 bit 22050 Hz, probablemente sólo mono.
- Texto: `bn::sprite_font` 4bpp, ancho fijo o variable, **soporta caracteres UTF-8** ubicados después del ASCII en el tileset.

## 3. Implicancias para KIDDO ARCADE

### Decisiones actuales que facilitan un port [I]
- **Paleta 16 bancos × 16, RGB555**: coincide 1:1 con el formato GBA. GBA tiene además 2 paletas separadas (BG y OBJ), o sea más margen. Requisito: reservar el **índice 0 de cada banco como transparente** en todos los assets (en GBA es obligatorio).
- **Sprites ≤ 64 px y múltiplos de 8**: válido sólo si cada sprite usa una de las 12 formas. Ej.: 24×24 o 48×48 no existen → se arman con varios OBJ o se rellenan a 32/64 (gasta VRAM). Recomendación: auditar el set contra la tabla de formas.
- **Assets 4bpp (≤16 colores por sprite)**: duplica los tiles OBJ disponibles frente a 8bpp.
- **Tiempo en beats**: independiente de fps; en GBA el loop va a 60 Hz de VBlank.
- **Input abstracto (acciones, no eventos)**: permite mapear a KEYINPUT sin tocar la lógica.
- **Secuenciador 2 pulsos + onda + ruido**: espejo de los canales DMG 1–4. Para que suene igual: limitar duty a 12,5/25/50/75 %, ondas a 32 muestras de 4 bit, ruido a LFSR 15/7 bit; el sweep sólo existe en el canal 1.
- **SFX estilo sfxr**: no son reproducibles por PSG en general (filtros, phaser) → pre-renderizar a WAV 8 bit mono y reproducir por DMA A/B.

### Decisiones que lo dificultan
- **Vertical 160×240 vs pantalla 240×160 apaisada.** Opciones [I]:
  1. **Tate (consola girada 90°)**: el escenario 160×240 entra exacto. Arte pre-rotado en build (no usar OBJ afines: cuestan 10+2n ciclos y hay sólo 32 matrices); remapear D-pad al giro; L/R quedan en posiciones incómodas. El HUD de 180 px de ancho **no entra**: márgenes de 10 px se pierden o el HUD pasa dentro de los 160.
  2. **Rediseñar layout apaisado 240×160** por microjuego: más trabajo de arte, mejor ergonomía.
  3. Modo 4 bitmap con rotación por software: costo de CPU alto a 16,78 MHz; descartar salvo pruebas.
- **Gestos táctiles (drag, swipe, tap en posición)**: sin táctil. Mapeos posibles: swipe → dirección del D-pad + A; drag → cursor virtual movido con D-pad (B = acelerar / soltar); tap en objeto → selección cíclica con L/R + A. Riesgo: microjuegos de 3–5 s con cursor lento se vuelven injustos → ajustar duración/hitbox por plataforma.
- **Texto en español con acentos**: no hay fuente del sistema. Hace falta fuente bitmap propia con á é í ó ú ñ ü ¿ ¡ (Butano lo soporta vía UTF-8). Si la fuente deriva de Pixelify Sans, aplica OFL (ver LICENCIAS.md).
- **Resolución lógica 180 de ancho** (hipótesis actual) no coincide con 160 ni 240 → definir el escenario jugable estrictamente en 160×240 y tratar el resto como "marco" descartable.

## 4. Dos caminos distintos (no confundir)

| | (a) Kiosco: build web en PC dentro de mueble | (b) ROM nativa GBA en emulador/hardware |
|---|---|---|
| Qué es | La misma build Vite/TS corriendo en Chromium a pantalla completa | Reescritura en C++ (Butano) o C (libtonc) |
| Requiere | PC/mini-PC, monitor vertical (encaja con 9:16), encoder de joystick/botones (HID teclado o gamepad), modo kiosco, arranque automático | Port del motor, conversión de assets (BMP indexado + json), música a .mod/.vgm, SFX a WAV, nueva fuente, layout tate/apaisado, tests en emulador y flashcart |
| Input | Teclado vía encoder o Gamepad API (`navigator.getGamepads()`) [V MDN]; requiere mapeo acción→tecla | KEYINPUT, 10 teclas |
| Audio | Chrome inicia `AudioContext` suspendido sin gesto; en kiosco se resuelve con políticas enterprise o flag `--autoplay-policy=no-user-gesture-required` [V Chrome] | DMG + DMA, sin políticas de navegador |
| Riesgos | Gestos táctiles sin equivalente; quemado de pantalla; actualizaciones del navegador; robustez ante cortes de luz | Costo de reescritura alto; límites de VRAM/scanline; ROM fuera de canales oficiales (sin licencia Nintendo); tate incómodo |
| Esfuerzo relativo [I] | Bajo–medio | Alto |

Recomendación [I]: (a) es casi gratis si el input abstracto ya existe; (b) conviene sólo si se valida antes con un prototipo de 1–2 microjuegos.

## Fuentes
- GBATEK (primaria): https://problemkaputt.de/gbatek.htm
- Butano repo: https://github.com/GValiente/butano · releases: https://github.com/GValiente/butano/releases
- Butano import guide: https://gvaliente.github.io/butano/import.html · changelog: https://gvaliente.github.io/butano/changelog.html
- Butano sprite_font (UTF-8): https://gvaliente.github.io/butano/classbn_1_1sprite__font.html
- devkitPro Getting Started: https://devkitpro.org/wiki/Getting_Started · pacman: https://devkitpro.org/wiki/devkitPro_pacman
- grit: https://github.com/devkitPro/grit · devkitARM AUR (secundaria): https://aur.archlinux.org/pkgbase/devkitarm
- libtonc template (secundaria): https://github.com/gbadev-org/libtonc-template
- MDN Gamepad API: https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API
- Chrome autoplay policy: https://developer.chrome.com/blog/autoplay
