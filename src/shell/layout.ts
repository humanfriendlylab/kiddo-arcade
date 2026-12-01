// Geometria de pantalla. El "core" es la columna de ancho fijo (coreW); la
// pantalla de juego es 9:16 dentro del core, y el escenario del microjuego es
// una ventana fija (160x240 con coreW=180: la pantalla GBA girada a vertical).
// Filas/columnas extra del framebuffer se llenan con el borde de marca.
export interface Rect { x: number; y: number; w: number; h: number }

export function screenRect(fbW: number, fbH: number, coreW: number): Rect {
  const sh = Math.round((coreW * 16) / 9);
  const h = Math.min(sh, fbH);
  return { x: Math.floor((fbW - coreW) / 2), y: Math.floor((fbH - h) / 2), w: coreW, h };
}

export function stageSize(coreW: number): { w: number; h: number } {
  const w = coreW - 20;
  return { w, h: Math.round(w * 1.5) };
}

export function stageRect(screen: Rect, coreW: number): Rect {
  const { w, h } = stageSize(coreW);
  return { x: screen.x + Math.floor((screen.w - w) / 2), y: screen.y + Math.floor((screen.h - h) / 2), w, h };
}

/** Alto minimo que tiene que entrar a escala entera: escenario + HUD compacto. */
export const minHeight = (coreW: number) => stageSize(coreW).h + 32;
