#!/bin/bash
# Hook PreToolUse (Edit|Write|MultiEdit|NotebookEdit): impide que Claude edite
# archivos de diseño o de sonido hechos por personas. Claude solo puede tocar
# los PNG/WAV PROVISORIOS (marcados 'kiddo:placeholder' / 'kiddo-synth'), los
# borradores IA ('kiddo:ia-borrador', tools/ia-sprite.mjs) y los
# manifiestos. Para regenerar provisorios usar `npm run assets` (que ya respeta
# esta regla). Salida 2 = bloquear con mensaje.
input=$(cat)
file=$(printf '%s' "$input" | /usr/bin/python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("tool_input",{}).get("file_path",""))' 2>/dev/null)
[ -z "$file" ] && exit 0
case "$file" in
  */assets/graphics/*.png|*/assets/audio/*.wav|*/assets/audio/*.mp3|*/assets/fonts/*)
    if [ -f "$file" ] && ! head -c 4096 "$file" | LC_ALL=C grep -aq -e 'kiddo:placeholder' -e 'kiddo:ia-borrador' -e 'kiddo-synth'; then
      echo "Bloqueado: $file es un recurso hecho por una persona del equipo (diseño o sonido). Claude no lo edita: pedile el cambio a quien lo hizo." >&2
      exit 2
    fi
    ;;
  */production/graphics/source/*|*/production/audio/source/*)
    echo "Bloqueado: $file es material fuente del equipo de diseño/sonido." >&2
    exit 2
    ;;
esac
exit 0
