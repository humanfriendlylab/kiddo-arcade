// Prueba de aceptacion del pipeline grafico: con el juego en marcha, se reemplaza
// un PNG real (como lo haria la diseñadora). El juego tiene que mostrar el nuevo
// recurso sin tocar codigo, sin recargar la pagina y sin perder la partida.
// Tambien: archivo con medidas incorrectas -> aviso + se conserva el ultimo bueno;
// archivo borrado -> reemplazo provisorio funcional.
import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { k } from './helpers';

const FILE = 'assets/graphics/games/vuelta-justa/guante.png';
const ID = 'vuelta-justa/guante';

test.describe.configure({ mode: 'serial' });

test('reemplazar un PNG con el juego en marcha lo actualiza en caliente', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'escribe archivos del proyecto: una sola vez');
  const original = readFileSync(FILE);
  const gfxInfo = () => page.evaluate((id) => (window as any).__kiddo.gfx(id), ID);
  const waitVersion = (v: number) => page.waitForFunction(([id, v]) => (window as any).__kiddo.gfx(id).version > v, [ID, v] as const, { timeout: 10000 });
  try {
    await k.open(page, 'seed=1&game=vuelta-justa&skip');
    await k.until(page, (s) => s.state === 'play' && s.t > 400);
    await page.evaluate(() => ((window as any).__marca = 'sigo-aca'));
    const before = await k.state(page);
    const hash0 = await page.evaluate(() => (window as any).__kiddo.fbHash());
    const g0 = await gfxInfo();
    expect(g0.source).toBe('file');

    // 1) la "diseñadora" exporta un guante nuevo (colores invertidos, sin marca de provisorio)
    const png = PNG.sync.read(original);
    for (let i = 0; i < png.data.length; i += 4) if (png.data[i + 3]) { png.data[i] = 255 - png.data[i]; png.data[i + 1] = 255 - png.data[i + 1]; png.data[i + 2] = 255 - png.data[i + 2]; }
    writeFileSync(FILE, PNG.sync.write(png));
    await waitVersion(g0.version);
    const g1 = await gfxInfo();
    expect(g1.source).toBe('file');
    expect(g1.placeholder).toBe(false);
    expect(g1.iaDraft).toBe(false);
    await page.evaluate(() => (window as any).__kiddo.render());
    expect(await page.evaluate(() => (window as any).__kiddo.fbHash())).not.toBe(hash0);
    // la partida sigue exactamente donde estaba: sin recarga de pagina
    expect(await page.evaluate(() => (window as any).__marca)).toBe('sigo-aca');
    const after = await k.state(page);
    expect(after.t).toBe(before.t);
    expect(after.round).toBe(before.round);

    // 2) medidas incorrectas: aviso claro y se conserva la ultima version buena
    writeFileSync(FILE, PNG.sync.write(new PNG({ width: 10, height: 10 })));
    await waitVersion(g1.version - 1).catch(() => undefined);
    await page.waitForFunction((id) => (window as any).__kiddo.problems().some((p: any) => p.id === id && p.kind === 'invalid'), ID, { timeout: 10000 });
    const probs = await page.evaluate(() => (window as any).__kiddo.problems());
    expect(probs.find((p: any) => p.id === ID).msg).toContain('tiene que medir 30x26');
    expect((await gfxInfo()).source).toBe('file');

    // 3) archivo borrado: reemplazo provisorio y el juego sigue funcionando
    rmSync(FILE);
    await page.waitForFunction((id) => (window as any).__kiddo.problems().some((p: any) => p.id === id && p.kind === 'missing'), ID, { timeout: 10000 });
    expect((await gfxInfo()).source).toBe('fallback');
    await k.step(page, 30);
    expect((await k.state(page)).t).toBeGreaterThan(after.t);
  } finally {
    writeFileSync(FILE, original);
  }
  // restaurado: sin problemas
  await page.waitForFunction((id) => !(window as any).__kiddo.problems().some((p: any) => p.id === id), ID, { timeout: 10000 });
  // vuelve a ser lo que era (provisorio o borrador IA, segun la marca del archivo original)
  const restored = await gfxInfo();
  expect(restored.placeholder).toBe(original.includes('kiddo:placeholder'));
  expect(restored.iaDraft).toBe(original.includes('kiddo:ia-borrador'));
});
