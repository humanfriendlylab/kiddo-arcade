// Carga de recursos al arrancar + recarga en caliente durante el desarrollo.
import { gfx, type GfxSpec } from './gfx';
import { display } from './fonts';
import { showProblems } from './overlay';
import { PAINTERS, paint } from './placeholders';
import '../shell/placeholders';

// cada microjuego puede registrar sus provisorios en src/games/<id>/placeholders.ts
import.meta.glob('../games/*/placeholders.ts', { eager: true });

function registerFallbacks(): void {
  for (const [id, p] of PAINTERS) {
    const spec = gfx.specs.get(id);
    if (spec) gfx.setFallback(id, () => paint(spec, p));
  }
}

export interface AssetEvent {
  file: string;
  exists: boolean;
  v: number;
}

/** Listeners extra (audio, fuentes) para archivos que no son graficos. */
const listeners: ((e: AssetEvent) => Promise<void> | void)[] = [];
export function onAssetChange(fn: (e: AssetEvent) => Promise<void> | void): void {
  listeners.push(fn);
}

export async function loadGraphics(onProgress?: (done: number, total: number) => void): Promise<void> {
  await gfx.loadManifest();
  registerFallbacks();
  await Promise.all([gfx.loadAll(onProgress), display.load()]);
  showProblems(gfx.problems);
  gfx.onChange = () => showProblems(gfx.problems);
}

/** Despues de recargar algo: redibujar (el juego puede estar pausado o en modo test). */
let redraw: () => void = () => {};
export function setRedraw(fn: () => void): void {
  redraw = fn;
}

if (import.meta.hot) {
  import.meta.hot.on('kiddo:asset', async (e: AssetEvent) => {
    if (e.file.startsWith('graphics/')) {
      await gfx.reload(e.file);
      if (e.file === 'graphics/manifest.json') registerFallbacks();
    }
    if (e.file.startsWith('fonts/display')) await display.load();
    for (const fn of listeners) await fn(e);
    redraw();
  });
}

/** Modo ?render=placeholders: devuelve los provisorios pintados por codigo como PNG (lo usa npm run assets). */
export function renderPlaceholders(): { id: string; file: string; dataURL: string }[] {
  const out: { id: string; file: string; dataURL: string }[] = [];
  for (const [id, p] of PAINTERS) {
    const spec: GfxSpec | undefined = gfx.specs.get(id);
    if (!spec) continue;
    const img = paint(spec, p);
    const c = document.createElement('canvas');
    c.width = img.w;
    c.height = img.h;
    const ctx = c.getContext('2d')!;
    const data = ctx.createImageData(img.w, img.h);
    new Uint32Array(data.data.buffer).set(img.px);
    ctx.putImageData(data, 0, 0);
    out.push({ id, file: spec.file, dataURL: c.toDataURL('image/png') });
  }
  return out;
}
