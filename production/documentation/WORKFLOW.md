# Cómo trabajamos — KIDDO ARCADE

## Quién toca qué
| Rol | Carpetas | Herramienta |
|---|---|---|
| Programación (Nacho + Claude Code) | `src/`, `tests/`, `tools/`, `docs/`, manifiestos | Claude Code (app de escritorio) |
| Diseño gráfico | `assets/graphics/`, `assets/fonts/`, `production/graphics/` | Photoshop + GitHub Desktop |
| Sonido | `assets/audio/`, `production/audio/` | DAW + GitHub Desktop |

Cada uno escribe solo en sus carpetas: así no hay conflictos entre archivos binarios. Si diseño o sonido necesitan un recurso o un evento nuevo, se lo piden a programación (se agrega al manifiesto y aparece un provisorio en el catálogo).

## Sincronización
- **GitHub (repo privado)** es la única fuente de verdad. Remote Control de Claude Code no sincroniza archivos entre computadoras: solo deja manejar la sesión de Nacho desde otro dispositivo.
- Ciclo diario: **Pull** al empezar → trabajar → **Commit** con un mensaje claro → **Push**.
- Los PSD y proyectos de audio quedan en `production/*/source/` (ignorados por Git): cada uno hace su backup.

## Ver el juego
`Abrir juego.command` / `Abrir juego.bat`: instala lo necesario la primera vez y abre el juego con recarga en caliente.
- `?gallery` todos los gráficos tal como los carga el juego · `?gallery=vuelta-justa` uno solo
- `?game=<id>&skip` directo a un microjuego · `?debug` rendimiento
- Desde el celular (misma Wi-Fi): la dirección que muestra la ventana del lanzador (`Network: http://...`).

## Programación con Claude Code
- Instrucciones permanentes en `CLAUDE.md` (sobreviven a cambios de sesión y compactación) y reglas por área en `.claude/rules/`.
- Un hook impide que Claude edite PNG/WAV hechos por personas.
- Trabajo en paralelo: sesiones independientes visibles en la barra lateral de la app, cada una en su worktree y con un microjuego. No usamos Agent Teams (experimental) ni "agentes" para roles humanos.
- Antes de cada commit: `npx tsc --noEmit && npm test && npm run e2e && npm run validate`.

## Aprobaciones
Técnico ≠ artístico. Que algo compile y pase tests no lo aprueba: la calidad artística la revisa Nacho, y la comprensión y diversión se prueban con personas en el local.
