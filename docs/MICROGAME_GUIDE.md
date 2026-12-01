# Guía para implementar un microjuego

Leé esto antes de crear un juego. La referencia viva es `src/games/vuelta-justa/`.

## Contrato (`src/engine/types.ts`)
- Carpeta `src/games/<id>/` con `index.ts` que exporta por defecto un `MicrogameModule`: `{ meta, create(ctx) }`. El registro es automático (`import.meta.glob`): **no edites `registry.ts` ni archivos del shell o del engine**.
- `meta`: `id` (kebab-case, igual a la carpeta), `title`, `verb` (consigna, MAYÚSCULAS, sin signo de apertura, p. ej. `'SACALAS!'`), `gesture`, `beats: 8`, `timeoutResult`.
- `create(ctx)` devuelve `{ update(input), render(r), debug() }`.
  - `update` se llama una vez por tick (60 Hz) **solo mientras no hubo resultado**. `ctx.t` = ms desde el inicio, `ctx.beat` = beat actual, `ctx.totalMs` = duración.
  - Llamá `ctx.resolve('win' | 'lose', bonus01)` **una vez** cuando el resultado esté decidido (ganar antes es válido; el shell sigue mostrando el juego 2 beats).
  - Si el juego se evalúa al final, resolvé en `update` cuando `ctx.t >= ctx.totalMs` (el shell aplica `timeoutResult` justo después en el mismo tick).
  - `render` se sigue llamando después de resolver: dibujá el feedback del resultado.
  - `debug()` devuelve el estado que necesitan los tests (contadores, ventanas, posiciones, outcome).
- Todo lo aleatorio sale de `ctx.rng` (determinista). Nada de `Math.random`, `Date`, `performance.now` ni timers del DOM.
- Lógica pura en `logic.ts` (sin render, testeable con vitest); `index.ts` = input + render.

## Coordenadas y escenario
- El escenario mide `ctx.stage` = **160×240** px lógicos. El input llega ya en coordenadas del escenario. El origen (0,0) es arriba a la izquierda.
- Los primeros ~1 beat la consigna queda superpuesta arriba (y 28 a 49): no pongas ahí lo único que hay que tocar.
- Zona táctil mínima: 44 px CSS ≈ **14 px lógicos** con escala ×6. Usá objetivos de al menos 20×20.

## Input (`src/engine/input.ts`)
`input.events`: `press` (al apoyar: usalo para timing), `release` (con `heldMs`, `dx`, `dy`), `tap`, `swipe` (`dir`: up/down/left/right, una vez por trazo), `move` (con `dx`, `dy` desde el press). `input.pointer`: `{ down, x, y, downX, downY, heldMs }`. Un solo dedo.

## Render (`src/engine/fb.ts`)
`Renderer`: `rect`, `frame`, `line`, `ellipse(x,y,w,h,fill,outline?)`, `dither(x,y,w,h,c,level0a16)`, `pset`, `spr`, `text(str,x,y,c,{align,outline})`. Los colores son **índices globales de paleta** (`assets/src/palette.json`): banco 0 = marca (`C.*` en `src/engine/palette.ts`), banco 1 (16+i) = carne/pan, banco 2 (32+i) = cocina. No hay transparencias ni escalado.
- Fase greybox: formas procedurales con la paleta real, legibles, sin arte final. Priorizá que el estado se lea sin texto (colores y formas claras).
- Feedback inmediato al input (algo cambia en el mismo tick) y feedback claro de ganar/perder.

## Textos
Fuente HUD 5×7 en mayúsculas: A–Z, 0–9, `! ¡ ? ¿ . , : - + / % # ' " ( ) × =`, `Á É Í Ó Ú Ü Ñ`. Microcopy corto, voseo, tono Kiddo (ver `docs/FICHAS.md`).

## Tests obligatorios
- `tests/unit/games/<id>.test.ts`: reglas puras (ganar, cada forma de perder, parámetros por velocidad).
- `tests/e2e/games/<id>.spec.ts` usando `tests/e2e/helpers.ts` (`k.open(page, 'seed=1&game=<id>&skip&speed=0')`, `k.until`, `k.press/k.release`, y `__kiddo.move(x,y)` para arrastres). Cubrí: **ganar**, **perder** (cada causa) y **timeout**, en las 3 velocidades donde cambie algo.
- Correr: `npx tsc --noEmit && npx vitest run && PORT=<tu puerto> npx playwright test tests/e2e/games/<id>.spec.ts`.
