import { describe, expect, it } from 'vitest';
import mainJson from '../../../assets/graphics/manifest.json';
import { paint, PAINTERS } from '../../../src/assets/placeholders';
import type { GfxManifest } from '../../../src/assets/gfx';
import { BURGER_GFX } from '../../../src/games/_shared/burgers';
import '../../../src/games/_shared/placeholders';
import { BURGERS as SALE_BURGERS } from '../../../src/games/sale-esa/logic';
import { BURGERS as BAG_BURGERS } from '../../../src/games/en-que-bolsa/logic';

const main = mainJson as unknown as GfxManifest;

describe('kit compartido de burgers', () => {
  it('las 3 burgers de los dos juegos estan en el kit', () => {
    expect(Object.keys(BURGER_GFX).sort()).toEqual([...SALE_BURGERS].sort());
    expect(Object.keys(BURGER_GFX).sort()).toEqual([...BAG_BURGERS].sort());
  });

  for (const [name, id] of Object.entries(BURGER_GFX)) {
    it(`${id}: en el manifiesto principal, con pintor provisorio apoyado en el ancla`, () => {
      const spec = main.assets.find((a) => a.id === id)!;
      expect(spec).toBeDefined();
      expect(spec.game).toBe('shared');
      expect(spec.file).toBe(`${id}.png`);
      expect(spec.size).toEqual([46, 41]);
      expect(spec.anchor).toEqual([23, 40]); // base del pan, al centro
      expect(spec.role).toContain(name);
      const img = paint(spec, PAINTERS.get(id)!);
      const opaque = (x: number, y: number) => img.px[y * img.w + x] >>> 24 === 255;
      // la base del pan toca el borde de abajo del cuadro y el pan es simetrico al ancla
      expect(opaque(23, 40)).toBe(true);
      expect(opaque(23 - 20, 40) && opaque(23 + 19, 40)).toBe(true);
    });
  }
});
