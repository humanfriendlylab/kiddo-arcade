// Kit compartido de las 3 burgers fijas de Kiddo (vista de costado).
// Graficos por id en assets/graphics/manifest.json (shared/burger-*); el arte
// provisorio esta en ./placeholders.ts. Lo usan sale-esa y en-que-bolsa.
// Cuadro de 46x41 con el ancla en la fila de abajo del pan, al centro: se
// dibuja con r.img(gfx.get(BURGER_GFX[b]), cx, base) donde base es esa fila.
export type BurgerName = 'CHEESE' | 'MELVIN' | 'PARK';

export const BURGER_GFX: Readonly<Record<BurgerName, string>> = {
  CHEESE: 'shared/burger-cheese',
  MELVIN: 'shared/burger-melvin',
  PARK: 'shared/burger-park',
};
