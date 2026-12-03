# Guía para diseño gráfico — KIDDO ARCADE

**En una línea:** abrís la plantilla, dibujás encima, exportás un PNG con el **mismo nombre y las mismas medidas** en la misma carpeta, y el juego se actualiza solo.

## Lo que necesitás
- **GitHub Desktop** (para bajar y subir cambios) y una cuenta invitada al repo `kiddo-arcade`.
- **Node.js LTS** (https://nodejs.org) para ver el juego en tu compu. Una sola instalación.
- Photoshop (o Aseprite, si preferís pixel art).

## Paso a paso
1. **GitHub Desktop → Fetch / Pull**: bajá lo último.
2. Doble clic en **`Abrir juego.command`** (Mac) o **`Abrir juego.bat`** (Windows). Se abren el juego y la **galería** (`?gallery`).
3. Abrí el **catálogo**: `production/graphics/asset-catalog/index.html`. Cada recurso dice qué es, medidas, cuadros, pivote y estado.
4. Abrí la **plantilla** del recurso en Photoshop: `production/graphics/templates/<misma ruta>.png` (tiene las medidas exactas). Para ver pivote y cuadros, mirá la **guía a 4×** en `production/graphics/guides/` (cruz roja = pivote, verde = puntos con nombre, azul = 9-slice). La guía no se exporta.
5. Diseñá. Guardá tu archivo de trabajo (PSD) en `production/graphics/source/` (no se sube a GitHub; hacé tu propio backup).
6. **Exportá** PNG en `assets/graphics/<ruta del catálogo>` reemplazando el archivo. Con el juego abierto, el cambio aparece en 1 segundo, sin reiniciar.
7. Si algo está mal (medidas, archivo roto), el juego muestra un **aviso abajo** con el problema y usa el provisorio.
8. **GitHub Desktop → Commit** (escribí qué cambiaste) → **Push**.

## Reglas de exportación
- **PNG-24 con transparencia**, sin perfil de color (Photoshop: *Exportar como* → PNG, desmarcá "Convertir a sRGB" / "Incrustar perfil").
- **Medidas exactas** del catálogo. Si un recurso tiene varios cuadros (animación o estados), van **en una tira horizontal**, uno al lado del otro, **sin márgenes**, en el orden que indica el catálogo.
- **Pixel art**: 1 píxel del archivo = 1 píxel del juego. Nada de suavizado ni antialiasing en los bordes (*Interpolación: por aproximación*). Salvo que el catálogo diga "alfa suave" (vidrio, líquido, humo), cada píxel es 100 % opaco o 100 % transparente.
- El **pivote** (cruz roja de la guía) es el punto que el juego usa para ubicar el dibujo: por ejemplo, los pies de Quillito. Respetalo para que no "salte".
- **No cambies medidas ni orden de cuadros** sin hablarlo con programación: cambian cómo se ubica el recurso.
- Paleta: hay una guía de colores de marca (`production/graphics/kiddo-paleta.ase`). Podés salir de ella; el juego solo avisa.

## Qué no hace falta dibujar
Partículas, chispas, humo animado, líquido que sube, barras, transiciones e iris se hacen por código. Si el catálogo no lo lista, no es un archivo.

## Estados en el catálogo
`provisional` (dibujo de programación, hay que reemplazarlo) · `pendiente` (todavía no hay nada bueno) · `integrado` (ya es tuyo) · `aprobado`.

**Borrador IA**: algunos recursos ya vienen de Magnific (estilo de las referencias IA), reducidos a la medida exacta. Son una base para retocar: abrí el PNG del juego o el original en alta de cada cuadro (`production/graphics/ia/<juego>/<recurso>/`, solo en la compu de quien lo generó), retocá, y exportá con el mismo nombre. Al exportar desde Photoshop pasa a ser tuyo y nadie más lo regenera. En la galería (`?gallery`) figuran como **borrador IA** hasta que los exportes vos (después dicen **diseño**).
