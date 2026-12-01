// Formato de sprite en texto (pipeline A: pixel art nativo sobre grilla).
//   @id food/patty      @bank 1      @anchor 8 4      (opcional: @frames N)
//   filas de caracteres: '.' = transparente, '0'-'9' 'a'-'f' = indice dentro del banco
//   frames separados por una linea '---'
// El mismo parser lo usa el validador (tools/validate.mjs) en Node.
import type { Sprite } from './fb';

export function parseSpr(text: string, fallbackId = 'unnamed'): Sprite {
  const meta: Record<string, string> = {};
  const frames: string[][] = [[]];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [k, ...v] = line.slice(1).split(/\s+/);
      meta[k] = v.join(' ');
    } else if (line === '---') frames.push([]);
    else frames[frames.length - 1].push(line);
  }
  return spriteFromFrames(meta.id ?? fallbackId, Number(meta.bank ?? 0), frames, meta.anchor);
}

export function spriteFromFrames(id: string, bank: number, frames: string[][], anchor?: string): Sprite {
  const h = frames[0].length;
  const w = frames[0][0]?.length ?? 0;
  const data = new Uint8Array(frames.length * w * h);
  frames.forEach((rows, f) => {
    if (rows.length !== h) throw new Error(`${id}: frame ${f} tiene ${rows.length} filas, se esperaban ${h}`);
    rows.forEach((row, y) => {
      if (row.length !== w) throw new Error(`${id}: frame ${f} fila ${y} mide ${row.length}, se esperaba ${w}`);
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        const v = ch === '.' ? 0 : parseInt(ch, 16);
        if (Number.isNaN(v)) throw new Error(`${id}: caracter invalido '${ch}' en frame ${f} (${x},${y})`);
        data[(f * h + y) * w + x] = v;
      }
    });
  });
  const [ax, ay] = (anchor ?? '0 0').split(/\s+/).map(Number);
  return { id, w, h, frames: frames.length, ax: ax || 0, ay: ay || 0, bank, data };
}

/** Atajo para sprites chicos definidos en codigo (greybox / HUD). */
export function sprite(id: string, bank: number, rows: string[], ax = 0, ay = 0): Sprite {
  return spriteFromFrames(id, bank, [rows], `${ax} ${ay}`);
}
