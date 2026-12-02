# Guía para implementar o refinar un microjuego

Referencia viva: `src/games/vuelta-justa/` (lógica en `_shared/cook.ts`, gráficos por id, provisorios en `placeholders.ts`). Leé antes `CLAUDE.md`.

## Archivos de un microjuego (solo tocás estos)
```
src/games/<id>/index.ts         meta + create(ctx): input, render, debug()
src/games/<id>/logic.ts         reglas puras (ventanas, hitboxes, condiciones): sin render, testeable
src/games/<id>/placeholders.ts  pintores provisorios por id de recurso (registerPlaceholder)
assets/graphics/games/<id>/manifest.json   recursos gráficos del juego (rutas 'file' relativas a assets/graphics/)
assets/audio/games/<id>/manifest.json      eventos sonoros del juego (ids '<id>.<evento>', rutas relativas a assets/audio/)
tests/unit/games/<id>.test.ts   reglas puras
tests/e2e/games/<id>.spec.ts    ganar / cada forma de perder / timeout / interacciones rápidas
```
No edites el shell, el engine, `src/assets/`, los manifiestos principales ni otros juegos. Si te falta algo del motor, resolvelo en tu juego y anotalo en tu reporte.

## Contrato (`src/engine/types.ts`)
- `meta`: `id`, `title`, `verb` (consigna, mayúsculas sin signo de apertura: `'CORTALAS!'`), `gesture`, `beats: 8`, `timeoutResult`.
- `create(ctx)` → `{ update(input), render(r), debug() }`. `update` corre a 60 Hz mientras no hay resultado; `ctx.t` (ms), `ctx.beat`, `ctx.totalMs`, `ctx.speed` (0/1/2), `ctx.rng` (único azar permitido).
- `ctx.resolve('win'|'lose', bonus01)` una sola vez. Si se evalúa al final, resolvé en `update` cuando `ctx.t >= ctx.totalMs`.
- Sonido: `ctx.sfx('id')` (un disparo) y `ctx.loop('id', on)` (continuo; el shell lo corta al terminar). Nunca rutas.

## Gráficos (pipeline reemplazable por la diseñadora)
- `import { gfx } from '../../assets/gfx'` y `r.img(gfx.get('<id>/recurso'), x, y, { frame })`. Escala/rotación (pseudo-3D): `r.imgX(g, x, y, { sx, sy, rot })` (vecino más cercano, escala en pasos de 1/16).
- Máscaras: `r.pushMask({ poly } | { rect } | { image, x, y })` … `r.popMask()` (líquido dentro de un vaso, papel recortado). Polígonos: `r.fillPoly(pts, color)`.
- Cada recurso en el manifiesto del juego: `id` (`<juego>/<nombre>`), `file` (`games/<juego>/<nombre>.png`), `size` del cuadro, `frames` + `frameNames`, `anchor` (pivote), `points` con nombre si la lógica necesita un punto, `alpha` (`binary` por defecto; `soft` para vidrio/líquido/humo; `opaque` fondos), `role` claro para la diseñadora, `status`.
- Por cada recurso, un pintor en `placeholders.ts` que dibuja un provisorio legible (formas y colores de marca; no tiene que ser arte final). `npm run assets` lo exporta a PNG marcado; la diseñadora lo reemplaza.
- **La lógica nunca lee el tamaño de la imagen.** Hitboxes, tolerancias y puntos de encaje viven en `logic.ts` o en `points` del manifiesto.
- Efectos dinámicos (partículas, burbujas, chorro, barras, brillo) quedan en código.
- Escenario 160×240. El primer beat la consigna tapa la franja y≈10–70: no pongas ahí lo único tocable. Objetivos táctiles ≥ 20×20 px.

## Texto
Casi nada de texto dentro del escenario: el estado se tiene que leer por imagen. Si hace falta, fuente de titulares (`display.at(16..24)` de `../../assets/fonts`) con contorno `C.INK`; la 5×7 solo para números chicos. Microcopy corto en tono Kiddo.

## Game feel
Respuesta en el mismo tick del input; anticipación antes del momento clave; impacto (1–2 px de sacudida, cuadro de golpe) en el acierto; feedback de resultado inmediato e inequívoco (el fondo o el objeto cambian, como en WarioWare). Nada decorativo que tape la lectura.

## Verificación
`npx tsc --noEmit && npx vitest run && PORT=<puerto propio> npx playwright test tests/e2e/games/<id>.spec.ts` + `npm run assets -- --check`. Mirá capturas reales (`node tools/shot.mjs "game=<id>&skip" out/<id>.png 360 640 2 <ticks>`) y corregí lo que no se lea. Commit en tu rama con mensaje en español.
