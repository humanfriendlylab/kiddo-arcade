---
paths:
  - "src/games/**"
  - "src/shell/**"
  - "src/assets/sound*.ts"
  - "assets/audio/**"
---
# Sonido
- Disparar eventos (`ctx.sfx`, `ctx.loop`), nunca archivos. Evento nuevo = entrada en `assets/audio/manifest.json` con `when` (cuándo suena, en criollo), `duration` orientativa y categoría; después `npm run assets`.
- Música: loops de beats enteros a 140 BPM (16 beats = 6,857 s). El juego manda: la música sigue al reloj del juego.
- Todo evento sonoro tiene también una señal visual (en el local muchos juegan sin sonido; el silencio del iPhone apaga el audio web).
