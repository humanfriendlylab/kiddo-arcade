// Provisorios dibujados por codigo. Cada id del manifiesto puede registrar un
// "pintor" que dibuja un cuadro. Se usa para:
//  1) generar los PNG provisorios (npm run assets), marcados como provisorios;
//  2) dibujar algo funcional si el archivo falta.
// Cuando la diseñadora entrega el PNG final, el pintor deja de usarse.
import { Framebuffer, Renderer, type Image32 } from '../engine/fb';
import type { GfxSpec } from './gfx';

export type Painter = (r: Renderer, frame: number) => void;
export const PAINTERS = new Map<string, Painter>();

export function registerPlaceholder(id: string, paint: Painter): void {
  PAINTERS.set(id, paint);
}

/** Pinta todos los cuadros de un recurso en una imagen con fondo transparente. */
export function paint(spec: GfxSpec, p: Painter): Image32 {
  const [fw, fh] = spec.size;
  const n = Math.max(1, spec.frames ?? 1);
  const fb = new Framebuffer();
  fb.resize(fw * n, fh);
  const r = new Renderer(fb);
  for (let f = 0; f < n; f++) {
    r.setView(f * fw, 0, fw, fh);
    p(r, f);
  }
  return { w: fb.w, h: fb.h, px: fb.pix };
}
