# Guía para música y sonido — KIDDO ARCADE

**En una línea:** el juego dispara **eventos** ("corte", "acierto", "música del juego"); cada evento es un archivo. Reemplazás el WAV con **el mismo nombre** y el juego lo usa al instante.

## Lo que necesitás
GitHub Desktop (cuenta invitada al repo), Node.js LTS para ver el juego, y tu DAW.

## Paso a paso
1. **GitHub Desktop → Pull**.
2. Doble clic en **`Abrir juego.command`** (Mac) o **`Abrir juego.bat`** (Windows). Tocá la pantalla de encendido: ahí se habilita el audio (requisito de iPhone).
3. Abrí el **catálogo de sonidos**: `production/audio/audio-catalog/index.html`. Para cada evento: cuándo suena, duración orientativa, si es loop y el archivo a reemplazar (podés escuchar el provisorio).
4. Exportá a `assets/audio/<ruta del catálogo>` con el mismo nombre. Con el juego abierto se recarga solo.
5. Guardá tus proyectos en `production/audio/source/` (no se suben a GitHub). Referencias en `production/audio/references/`.
6. **Commit → Push**.

## Formatos
- **WAV PCM 16 bits, 44.1 kHz**, mono para efectos (estéreo permitido en música).
- **Sin silencio al principio**: el sonido tiene que arrancar en el mismo instante del evento.
- Nivel: picos cerca de −3 dBFS, efectos parejos entre sí. El catálogo indica un volumen relativo por evento que aplica el juego.
- **Efectos cortos**: acierto/error 0,15–0,25 s y **opuestos entre sí** (sube / baja). Fin de partida 1,2–1,8 s.
- **Loops** (fritura, chorro, plancha): que empalmen sin clic; 1 s alcanza.

## Música
- Tema del juego y del título a **140 BPM**, loops de **16 beats exactos = 6,857 s** (sin cola ni intro larga). La validación avisa si el largo no da justo.
- El juego **acelera** a 160 y 192 BPM. Opción A: no hacés nada y se acelera el mismo archivo (sube el tono). Opción B: entregás `juego@160.wav` y `juego@192.wav` con el mismo largo en beats y el juego cambia de archivo en la barra.
- La música sigue al reloj del juego: si el juego se pausa, la música se corta y vuelve en el compás exacto.
- Estilo (PDF): chiptune con cadera, funk electrónico instrumental, bajo sincopado, batería seca, chips cortos. Sonidos originales: nada de Nintendo ni samples sin licencia.

## Ojo en celulares
El interruptor de silencio del iPhone apaga el audio web. Todo evento tiene también una señal visual.
