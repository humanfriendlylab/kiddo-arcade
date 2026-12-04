# KIDDO ARCADE — instrucciones permanentes para Claude Code

Juego web mobile vertical de microjuegos estilo WarioWare (GBA) para la hamburguesería Kiddo.
TypeScript + Vite, motor propio (framebuffer RGBA de baja resolución, escala entera). Español rioplatense.

## Equipo y dueños de carpetas
| Rol | Persona | Escribe en |
|---|---|---|
| Programación y gameplay | Nacho + Claude Code | `src/`, `tests/`, `tools/`, `docs/`, manifiestos (`assets/*/manifest.json`) |
| Diseño gráfico | diseñadora | `assets/graphics/**/*.png`, `assets/fonts/`, `production/graphics/` |
| Música y sonido | responsable de audio | `assets/audio/**/*.wav`, `production/audio/` |

**Nunca edites, regeneres ni borres un PNG/WAV/fuente hecho por una persona.** Solo se tocan los
provisorios (marcados `kiddo:placeholder` / `kiddo-synth`) y los borradores IA (`kiddo:ia-borrador`,
hechos con Magnific + `node tools/ia-sprite.mjs` (escenas: `tools/ia-escena.mjs` las reparte en capas con la geometría de la lógica); originales en alta y recetas en `production/graphics/ia/`, fuera de git). El hook `.claude/hooks/protect-assets.sh`
lo bloquea para Edit/Write; con Bash respetá la misma regla. `npm run assets` ya la respeta.

## Decisiones aprobadas (no revertir sin justificación técnica y OK de Nacho)
- Resolución interna **180×320**, escenario de microjuego **160×240**, escala entera en píxeles de dispositivo.
- Formato vertical mobile. Microjuegos estilo WarioWare: **8 beats** a 140/160/192 BPM (3,4/3,0/2,5 s), sube la velocidad cada 3 pedidos, 3 vidas.
- Temporizador: **Kiddito corre hacia la campana** (no bomba).
- Microcopy en tono Kiddo: corto, voseo, sin signo de apertura (`docs/` + guía de tono en `carpetas/`).
- Mecánicas sin observaciones negativas se conservan (ver `docs/FICHAS.md`).
- No hay juegos nuevos hasta que Nacho apruebe la base (Etapa 6).

## Reglas de arquitectura
- **Arte separado de la lógica.** Hitboxes, ventanas de tiempo y condiciones viven en `src/games/<id>/logic.ts` (puro, testeable). El render nunca define jugabilidad y nunca lee el tamaño de una imagen.
- **Gráficos por id:** `gfx.get('<id>')` + `r.img(...)` / `r.imgX(...)`. Cada id está en `assets/graphics/manifest.json` (tamaño de cuadro, cuadros con nombre, pivote, puntos, alfa, estado).
- **Sonidos por evento:** `ctx.sfx('id')` / `ctx.loop('id', on)`. Se resuelven a `<juego>.<id>` → `shared.<id>` en `assets/audio/manifest.json`. Nunca rutas de archivo en el código.
- Recurso nuevo = entrada en el manifiesto + pintor provisorio en `src/games/<id>/placeholders.ts` (o `src/shell/placeholders.ts`) + `npm run assets`.
- Efectos programáticos (partículas, máscaras, líquidos, barras, iris) quedan en código; no convertirlos en PNG estáticos.
- Nunca importar archivos de `assets/` desde el código (se sirven tal cual y se piden por fetch).
- Texto: fuente de titulares (`assets/fonts/`) para consignas, carteles y botones; la pixelada 5×7 solo para números chicos.
- Nada de recursos de Nintendo en la build (las capturas de WarioWare son solo referencia local en `docs/research/frames/`, fuera de git).
- **El repo es público.** No versionar material de Kiddo sin publicar (pitch, guía de tono, fotos: `carpetas/`, `imagenes_kiddo/`, fuera de git) ni capturas de terceros.

## Estructura
```
src/engine/     render (fb.ts), presentación, input, loop, sintetizador provisorio
src/assets/     registro de gráficos (gfx.ts), sonido (sound.ts), recarga en caliente, galería
src/shell/      máquina de estados, pantallas, HUD, provisorios del shell
src/games/<id>/ index.ts (input + render), logic.ts (reglas), placeholders.ts (arte provisorio)
assets/         lo que usa el juego: graphics/, audio/, fonts/ + manifiestos
production/     plantillas, guías, catálogos, documentación del equipo (no se publica)
tools/          assets.mjs (provisorios, plantillas, catálogos, validación), capturas
```

## Comandos
- `npm run dev` — juego con recarga en caliente (http://localhost:5173). `?gallery`, `?sheet`, `?game=<id>&skip`, `?debug`.
- `npm run assets` — provisorios, plantillas, guías, catálogos. `npm run validate` — solo valida.
- `npx tsc --noEmit && npm test && npm run e2e` — antes de cada commit.

## Verificación (no declarar algo hecho sin esto)
Ejecutar el juego, mirar capturas reales, probar ganar/perder/timeout e interacciones rápidas, `npm run validate`.
Distinguir validación técnica de aprobación artística o pruebas con jugadores (eso lo hacen personas).

## Flujo de trabajo y Git
- Repo privado en GitHub. Diseño y sonido usan GitHub Desktop: Pull → reemplazar archivo → Commit → Push.
- Commits con mensaje en español. Antes de push: tests en verde y `npm run validate` sin errores.
- No publicar nada fuera de GitHub (hosting, QR, redes) sin OK explícito de Nacho.
- Sesiones paralelas de Claude Code: solo en worktrees, una por microjuego, sin tocar archivos compartidos.

## Documentos
- Equipo: `production/documentation/{WORKFLOW,DISEÑO,SONIDO}.md`
- Catálogos: `production/graphics/asset-catalog/index.html`, `production/audio/audio-catalog/index.html`
- Diseño de juego: `docs/FICHAS.md`, `docs/BIBLIA.md`, investigación en `docs/research/`
- Pendiente de Kiddo: wordmark original, manual (tipografías y colores), video de referencia de la apertura. El personaje se llama **Kiddito** (antes "Quillito", confirmado por Nacho).
