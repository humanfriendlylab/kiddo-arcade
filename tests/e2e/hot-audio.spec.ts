// Prueba de aceptacion del pipeline de sonido: con el juego en marcha se reemplaza
// un WAV real (como lo haria el responsable de audio). El evento tiene que sonar
// con el archivo nuevo sin tocar codigo ni recargar la pagina.
import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'assets/audio/games/corta-papas/corte.wav';
const ID = 'corta-papas.chop';

function sineWav(seconds: number): Buffer {
  const rate = 44100, n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 12000), 44 + i * 2);
  return b;
}

test.describe.configure({ mode: 'serial' });

test('reemplazar un WAV con el juego en marcha lo actualiza en caliente', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'escribe archivos del proyecto: una sola vez');
  const original = readFileSync(FILE);
  const snd = () => page.evaluate((id) => (window as any).__kiddo.sound(id), ID);
  try {
    await page.goto('/?test&seed=2&game=corta-papas');
    await page.waitForFunction(() => (window as any).__kiddo);
    await page.locator('#screen').tap(); // encendido: habilita el audio y carga los sonidos
    await page.evaluate(() => (window as any).__kiddo.step(2));
    await page.waitForFunction((id) => (window as any).__kiddo.sound(id).loaded, ID, { timeout: 15000 });
    const s0 = await snd();
    expect(s0.placeholder).toBe(true);
    await page.evaluate(() => ((window as any).__marca = 'sigo-aca'));

    writeFileSync(FILE, sineWav(0.3));
    await page.waitForFunction(([id, v]) => (window as any).__kiddo.sound(id).version > v, [ID, s0.version] as const, { timeout: 10000 });
    const s1 = await snd();
    expect(s1.placeholder).toBe(false);
    expect(s1.duration).toBeCloseTo(0.3, 2);
    expect(s1.duration).not.toBeCloseTo(s0.duration, 2);
    // el evento del microjuego ahora usa el archivo nuevo
    await page.evaluate(() => (window as any).__kiddo.playSfx('chop', 'corta-papas'));
    expect((await page.evaluate(() => (window as any).__kiddo.soundLog())).pop()).toBe(ID);
    expect(await page.evaluate(() => (window as any).__marca)).toBe('sigo-aca');
  } finally {
    writeFileSync(FILE, original);
  }
  await page.waitForFunction((id) => (window as any).__kiddo.sound(id).placeholder, ID, { timeout: 10000 });
});
