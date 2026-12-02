# Biblia visual y técnica — KIDDO ARCADE (v0.2, operativa)

Estado: **propuesta en aprobación (Fase 2)**. Lo marcado ⚑ requiere tu OK antes de producir los otros 9 juegos con arte final.

## Pantalla
- ⚑ **Resolución interna 180×320** (comparativa: `docs/research/resolucion/`). Escenario del microjuego **160×240** = pantalla GBA girada. Escala entera en píxeles del dispositivo; el borde a cuadros llena el sobrante.
- Unidad: 1 píxel lógico. Nada se dibuja fuera de la grilla: framebuffer indexado, sin blending, sin rotación libre (espejados; giros de 90°).
- Zonas: HUD superior 0–40 (vidas izq., pedido der.), escenario 40–280, temporizador 280–320. La consigna ocupa y 28–49 del escenario el primer beat: ahí no va lo único tocable.

## Paleta (`assets/src/palette.json`, RGB555)
- Banco 0 **marca** (shell/HUD): tinta `#101D35`, crema `#F2EFE4`, azul `#045699`, celeste `#50B0E0`, naranja `#FF7A0D`, amarillo `#FFCD53`, rojo, verde, pizarra, gris. Muestreados de archivos oficiales.
- Banco 1 **carne/pan**, banco 2 **cocina**. Índices 1/2/3 = tinta/crema/blanco en todos los bancos. Máx. 15 colores por sprite.
- Juegos nuevos pueden sumar 1 banco propio (rampas de 3–4 tonos).

## Dibujo
- Contorno 1 px: **azul de marca** para personajes y objetos de marca (Kiddito, packaging); **tinta** para comida y utensilios.
- Luz arriba-izquierda. Sombreado por **manchas agrupadas** (ruido suave), nunca ruido píxel a píxel; dither Bayer solo en superficies grandes (plancha, sombras).
- Perspectiva **3/4 alta** en todas las mesadas; objeto protagonista del 40 al 60 % del ancho del escenario.
- Comida fiel al proceso real: la smash burger se dora **por el borde** primero, aparecen jugos arriba = momento de dar vuelta, después el borde se quema y sale humo.
- Las manos del jugador son los **guantes blancos de Kiddito** (rubber hose).

## Tipografía (bitmap, dentro del framebuffer)
- HUD 5×7 (mayúsculas, acentos, ñ, ¡¿). Consignas: fuente propia de 11 px, trazo de 2 px, contorno tinta.
- Barlow / Baloo quedan para documentos (no son dibujables a esta escala).

## Animación y feedback
- 2–4 frames por acción, con anticipación (la espátula espera a la derecha y "late" en la ventana) e impacto (salto, canto, caída).
- ⚑ **Acierto/fallo sin texto**, como WarioWare: la pared del escenario cambia al instante (amarillo = bien, oscuro = mal) + palabra corta (JUSTO! / CRUDA / QUEMADA).
- Todo se sincroniza al beat (140/160/192 BPM). Microjuego = 8 beats.

## HUD y temporizador
- ⚑ **Temporizador "Kiddito corre a la campana"** (reemplaza la bomba): avanza por la pista inferior; 3-2-1 en los últimos beats con tic audible; "DING!" al timeout.
- Vidas: 3 corazones (⚑ alternativa propuesta: 3 burgers).

## Pipelines de assets (medido sobre Vuelta Justa y Kiddito)
| Pipeline | Uso | Resultado |
|---|---|---|
| A — grilla a mano (`*.spr.txt`) | íconos chicos (corazones) | preciso, lento para > 16 px |
| B — IA + normalización | **descartado por ahora** | no se generó: con 180 px de ancho, reducir una ilustración IA da los mismos problemas que las referencias (píxeles mixtos); se reservan los créditos de Magnific |
| C — procedural horneado a sprite (`src/engine/bake.ts`) | comida, utensilios, Kiddito, fondos | **elegido**: variantes y estados gratis (9 frames de carne del mismo código), paleta garantizada |
| D — reducción de originales de marca (`tools/reduce.mjs`, `tools/logo.mjs`) | logos y referencias de proporción | logo Kiddtendo limpio a 140×31; Kiddito reducido sirve de guía, no de asset |

## Validación automática
- Tests: framebuffer solo con índices definidos; grilla s×s de un color en 6 DPR; cada juego gana/pierde/timeout.
- Hoja de contactos a 1× (`?sheet`) para silueta y lectura.
