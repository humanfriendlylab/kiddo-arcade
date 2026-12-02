// Pipeline C (procedural): dibuja con el Renderer en un framebuffer temporal y
// lo convierte en Sprite de un banco. Valida que no se usen colores de otro banco.
import { Framebuffer, Renderer, type Sprite } from './fb';
import { IDENTITY_LUT } from './palette';

export function bake(id: string, w: number, h: number, bank: number, frames: number, draw: (r: Renderer, frame: number) => void, ax = 0, ay = 0): Sprite {
  const data = new Uint8Array(frames * w * h);
  const fb = new Framebuffer();
  fb.resize(w, h);
  const r = new Renderer(fb, IDENTITY_LUT); // el pixel guarda el indice global
  for (let f = 0; f < frames; f++) {
    fb.pix.fill(0);
    r.resetView();
    draw(r, f);
    for (let i = 0; i < w * h; i++) {
      const raw = fb.pix[i];
      if (raw >>> 24 === 0) continue; // nunca se dibujo: transparente
      const v = raw & 0xff;
      if (v === 0) continue;
      if (v >> 4 !== bank) throw new Error(`${id}: color global ${v} fuera del banco ${bank}`);
      data[f * w * h + i] = v & 15;
    }
  }
  return { id, w, h, frames, ax, ay, bank, data };
}

/** Ruido determinista 0..1 por coordenada entera (hash). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido de valor suave (interpolado) con celdas de `cell` px: produce manchas agrupadas, no ruido pixel a pixel. */
export function vnoise(x: number, y: number, cell: number, seed = 0): number {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = (x - gx * cell) / cell, fy = (y - gy * cell) / cell;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(gx, gy, seed), b = hash2(gx + 1, gy, seed), c = hash2(gx, gy + 1, seed), d = hash2(gx + 1, gy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
