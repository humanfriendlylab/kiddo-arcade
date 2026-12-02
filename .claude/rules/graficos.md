---
paths:
  - "src/games/**"
  - "src/shell/**"
  - "assets/graphics/**"
---
# Gráficos
- Pedí recursos por id (`gfx.get`), nunca por archivo. Si necesitás uno nuevo, agregalo al manifiesto con `role` claro para la diseñadora, `size`, `frames`/`frameNames`, `anchor`, `points` si la lógica necesita un punto (ojos, mano), y un pintor provisorio.
- Cambiar `size` o `anchor` de un recurso ya entregado rompe el trabajo de la diseñadora: avisá a Nacho antes.
- Alfa: `binary` por defecto (pixel art), `soft` solo para vidrio, líquido, humo; `opaque` para fondos.
- Después de tocar el manifiesto: `npm run assets` y revisar el catálogo.
