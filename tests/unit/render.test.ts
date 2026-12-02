import { describe, expect, it } from 'vitest';
import { Framebuffer, Renderer, type Drawable } from '../../src/engine/fb';
import { packABGR } from '../../src/engine/palette';

const RED = packABGR(255, 0, 0), BLUE = packABGR(0, 0, 255), CLEAR = 0;
function mk(w = 16, h = 16) {
  const fb = new Framebuffer();
  fb.resize(w, h);
  fb.pix.fill(packABGR(0, 0, 0));
  return { fb, r: new Renderer(fb) };
}
/** Imagen 4x2 con 2 cuadros de 2x2: cuadro 0 rojo, cuadro 1 azul con un pixel transparente. */
const sheet: Drawable = {
  img: { w: 4, h: 2, px: Uint32Array.from([RED, RED, BLUE, CLEAR, RED, RED, BLUE, BLUE]) },
  frameW: 2, frameH: 2, frames: 2, ax: 0, ay: 0, alpha: 'binary',
};
const at = (fb: Framebuffer, x: number, y: number) => fb.pix[y * fb.w + x];

describe('renderer RGBA', () => {
  it('img dibuja el cuadro pedido respetando la transparencia', () => {
    const { fb, r } = mk();
    r.img(sheet, 3, 3, { frame: 1 });
    expect(at(fb, 3, 3)).toBe(BLUE);
    expect(at(fb, 4, 3)).toBe(packABGR(0, 0, 0)); // transparente
    expect(at(fb, 4, 4)).toBe(BLUE);
  });
  it('alfa binario: debajo de 50 % no dibuja, desde 50 % dibuja opaco', () => {
    const { fb, r } = mk();
    const half: Drawable = { ...sheet, img: { w: 2, h: 1, px: Uint32Array.from([packABGR(255, 0, 0, 127), packABGR(255, 0, 0, 128)]) }, frameW: 2, frameH: 1, frames: 1 };
    r.img(half, 0, 0);
    expect(at(fb, 0, 0)).toBe(packABGR(0, 0, 0));
    expect(at(fb, 1, 0)).toBe(RED);
  });
  it('alfa suave mezcla y deja el cuadro opaco', () => {
    const { fb, r } = mk();
    const soft: Drawable = { ...sheet, img: { w: 1, h: 1, px: Uint32Array.from([packABGR(255, 255, 255, 128)]) }, frameW: 1, frameH: 1, frames: 1, alpha: 'soft' };
    r.img(soft, 0, 0);
    const v = at(fb, 0, 0);
    expect(v >>> 24).toBe(255);
    expect(v & 255).toBe(128);
  });
  it('imgX escala por vecino mas cercano (x2 duplica cada pixel)', () => {
    const { fb, r } = mk();
    r.imgX(sheet, 0, 0, { frame: 0, sx: 2 });
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) expect(at(fb, x, y)).toBe(RED);
    expect(at(fb, 4, 0)).toBe(packABGR(0, 0, 0));
  });
  it('fillPoly rellena un triangulo sobre centros de pixel', () => {
    const { fb, r } = mk();
    r.fillPoly([0, 0, 8, 0, 0, 8], 12);
    expect(at(fb, 0, 0)).not.toBe(packABGR(0, 0, 0));
    expect(at(fb, 7, 7)).toBe(packABGR(0, 0, 0));
  });
  it('las mascaras recortan y se anidan', () => {
    const { fb, r } = mk();
    r.pushMask({ rect: [2, 2, 6, 6] });
    r.pushMask({ rect: [4, 0, 10, 10] });
    r.rect(0, 0, 16, 16, 12);
    r.popMask();
    r.popMask();
    expect(at(fb, 3, 3)).toBe(packABGR(0, 0, 0)); // fuera de la segunda
    expect(at(fb, 5, 5)).not.toBe(packABGR(0, 0, 0)); // en ambas
    expect(at(fb, 9, 5)).toBe(packABGR(0, 0, 0)); // fuera de la primera
    r.rect(0, 0, 1, 1, 12);
    expect(at(fb, 0, 0)).not.toBe(packABGR(0, 0, 0)); // sin mascara despues de pop
  });
});
