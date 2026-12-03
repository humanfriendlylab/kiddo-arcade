// Provisorios compartidos entre microjuegos: el arte por codigo del greybox,
// exportado a PNG (npm run assets) hasta que la diseñadora entregue los
// definitivos. Lo carga el glob de src/assets/boot.ts.
//
// Kit de burgers (shared/burger-cheese, -melvin, -park): vista de costado,
// 44 px de pan, centradas en el cuadro de 46x41 y apoyadas en su borde de abajo.
import { registerPlaceholder } from '../../assets/placeholders';
import { ellipseSpans, type Renderer } from '../../engine/fb';
import { HUD_FONT } from '../../engine/font';
import { C } from '../../engine/palette';
import { BURGER_GFX, type BurgerName } from './burgers';

const B1 = 16; // banco carne-pan
const P = {
  rawShadow: B1 + 6, goldLight: B1 + 7, meat: B1 + 8,
  bunLight: B1 + 12, bun: B1 + 13, bunShadow: B1 + 14, cheese: B1 + 15,
};

/** Cuadro del kit: ancho, alto y centro (el ancla es [BURGER_CX, BURGER_H - 1]). */
const BURGER_H = 41, BURGER_CX = 23;

for (const b of Object.keys(BURGER_GFX) as BurgerName[]) {
  registerPlaceholder(BURGER_GFX[b], (r) => drawBurgerSide(r, BURGER_CX, BURGER_H, b));
}

function pill(r: Renderer, x: number, y: number, w: number, h: number, fill: number, ol: number = C.INK): void {
  r.rect(x + 1, y, w - 2, h, fill);
  r.rect(x, y + 1, w, h - 2, fill);
  r.rect(x + 1, y, w - 2, 1, ol);
  r.rect(x + 1, y + h - 1, w - 2, 1, ol);
  r.rect(x, y + 1, 1, h - 2, ol);
  r.rect(x + w - 1, y + 1, 1, h - 2, ol);
}

function dome(r: Renderer, x: number, y: number, w: number, h: number): void {
  const s = ellipseSpans(w, h * 2);
  for (let j = 0; j < h; j++) {
    const a = s[j * 2], b = s[j * 2 + 1];
    r.rect(x + a, y + j, b - a, 1, P.bun);
    const pa = j > 0 ? s[(j - 1) * 2] : b;
    const ea = Math.max(a + 1, Math.min(pa, b));
    r.rect(x + a, y + j, ea - a, 1, C.INK);
    r.rect(x + w - ea, y + j, ea - a, 1, C.INK);
  }
  r.rect(x, y + h - 1, w, 1, C.INK);
  r.dither(x + 6, y + 2, w * 0.45, 4, P.bunLight, 8, x, y);
  for (const [sx, sy] of [[10, 4], [18, 2], [26, 4], [32, 7], [14, 8], [22, 6]]) r.rect(x + sx, y + sy, 2, 1, C.CREAM);
}

/** Burger de costado, centrada en cx, apoyada en bottom (la ultima fila del pan es bottom - 1). */
function drawBurgerSide(r: Renderer, cx: number, bottom: number, b: BurgerName): void {
  const L = cx - 22, W = 44;
  let y = bottom;
  // pan inferior
  y -= 8; pill(r, L + 1, y, W - 2, 8, P.bun); r.rect(L + 2, y + 5, W - 4, 2, P.bunShadow);
  // carne
  y -= 6; pill(r, L, y, W, 7, P.meat); r.dither(L + 3, y + 1, W - 6, 2, P.goldLight, 6, L, y);
  if (b === 'CHEESE') {
    // queso amarillo con chorreadas
    y -= 4;
    r.rect(L - 1, y, W + 2, 4, P.cheese);
    r.rect(L - 1, y, W + 2, 1, C.INK);
    for (const dx of [5, 16, 29, 38]) { r.rect(L + dx, y + 4, 3, 3, P.cheese); r.pset(L + dx + 1, y + 7, P.cheese); }
    r.rect(L - 1, y + 1, 1, 3, C.INK); r.rect(L + W, y + 1, 1, 3, C.INK);
  } else if (b === 'MELVIN') {
    // panceta ahumada (ondas rojo-marron) + cebolla crispy dorada
    y -= 5;
    for (let i = 0; i < W; i++) {
      const o = Math.round(Math.sin(i / 3) * 1);
      r.rect(L + i, y + o + 1, 1, 4, (i >> 2) % 2 ? C.RED : P.rawShadow);
    }
    r.rect(L, y + 1, 1, 4, C.INK); r.rect(L + W - 1, y + 1, 1, 4, C.INK);
    y -= 5;
    for (let i = 0; i < W - 2; i++) {
      const top = (i * 7) % 3;
      r.rect(L + 1 + i, y + top, 1, 5 - top, i % 3 === 0 ? P.goldLight : i % 3 === 1 ? C.YELLOW : P.bunShadow);
    }
  } else {
    // PARK: Kiddo Sauce, tomate, cebolla y lechuga
    y -= 2; r.rect(L + 1, y, W - 2, 2, C.ORANGE);
    for (const dx of [8, 24, 34]) r.rect(L + dx, y + 2, 2, 2, C.ORANGE);
    y -= 5; pill(r, L + 2, y, W - 4, 5, C.RED); r.rect(L + 6, y + 1, 3, 1, C.CREAM); r.rect(L + 26, y + 1, 3, 1, C.CREAM);
    y -= 2; r.rect(L + 3, y, W - 6, 2, C.CREAM); r.rect(L + 3, y + 1, W - 6, 1, C.GRAY);
    y -= 4;
    for (let i = -1; i < W + 1; i++) {
      const o = (i >> 1) % 2;
      r.rect(L + i, y + o, 1, 4 - o, C.GREEN);
      r.pset(L + i, y + 4, o ? C.GREEN : P.rawShadow);
    }
    r.rect(L - 1, y, W + 2, 1, C.INK);
  }
  // pan superior
  dome(r, L + 1, y - 14, W - 2, 14);
}

/** Texto bitmap 5x7 escalado (para provisorios de tickets; el Renderer solo dibuja la fuente a 1x). */
export function bigText(r: Renderer, str: string, cx: number, y: number, c: number, s: number): void {
  const f = HUD_FONT;
  let w = 0;
  for (const ch of str) w += ((ch === ' ' ? f.spaceWidth : f.glyph(ch)?.w ?? f.spaceWidth) + f.spacing) * s;
  w -= f.spacing * s;
  let x = Math.round(cx - w / 2);
  for (const ch of str) {
    const g = f.glyph(ch);
    if (ch === ' ' || !g) { x += (f.spaceWidth + f.spacing) * s; continue; }
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.bits[j * g.w + i]) r.rect(x + i * s, y + j * s, s, s, c);
    x += (g.w + f.spacing) * s;
  }
}
