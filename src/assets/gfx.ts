// Registro central de graficos.
// - assets/graphics/manifest.json describe cada recurso con un id estable.
// - El juego pide recursos por id (gfx.get('quillito/run')), nunca por archivo.
// - Si un archivo falta o no cumple la especificacion, se usa un reemplazo
//   provisorio funcional y se informa el problema (aviso en pantalla en desarrollo).
// - La logica de juego NUNCA lee el tamaño de una imagen: hitboxes y puntos de
//   encaje viven en el codigo o en el manifiesto (points).
import type { AlphaMode, Drawable, Image32 } from '../engine/fb';
import { packABGR } from '../engine/palette';

export type AssetStatus = 'provisional' | 'pendiente' | 'integrado' | 'aprobado';

export interface GfxSpec {
  id: string;
  file: string; // relativo a assets/graphics/
  /** tamaño de UN cuadro */
  size: [number, number];
  frames?: number; // tira horizontal sin margenes (default 1)
  frameNames?: string[];
  anchor?: [number, number]; // pivote dentro del cuadro (default: centro abajo)
  points?: Record<string, [number, number]>; // puntos con nombre (ojos, mano...), relativos al cuadro
  alpha?: AlphaMode; // default 'binary'
  nineSlice?: [number, number, number, number]; // bordes fijos top,right,bottom,left (botones, marcos)
  game: string; // 'shell' | 'shared' | id del microjuego
  role: string; // para que sirve (texto para la diseñadora)
  status: AssetStatus;
  notes?: string;
}

export interface GfxManifest {
  version: number;
  /** manifiestos por microjuego (relativos a assets/graphics/) */
  include?: string[];
  assets: GfxSpec[];
}

export interface Gfx extends Drawable {
  spec: GfxSpec;
  version: number;
  source: 'file' | 'fallback';
  /** el archivo actual es un provisorio generado por codigo */
  placeholder: boolean;
  /** el archivo actual es un borrador IA (Magnific) para retocar: tampoco es diseño final */
  iaDraft: boolean;
  error?: string;
}

export interface Problem {
  id: string;
  kind: 'missing' | 'invalid' | 'spec';
  msg: string;
}

const BASE = `${import.meta.env.BASE_URL}`;

function frameCount(s: GfxSpec): number {
  return Math.max(1, s.frames ?? 1);
}

/** Textura de "falta" del tamaño esperado: damero magenta/negro con borde. */
function missingImage(s: GfxSpec): Image32 {
  const [fw, fh] = s.size;
  const n = frameCount(s);
  const w = fw * n, h = fh;
  const px = new Uint32Array(w * h);
  const M = packABGR(255, 0, 200), K = packABGR(20, 0, 30);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = x % fw;
      const edge = fx === 0 || y === 0 || fx === fw - 1 || y === h - 1;
      px[y * w + x] = edge ? M : ((fx >> 2) + (y >> 2)) & 1 ? M : K;
    }
  return { w, h, px };
}

/** Lee un PNG a pixeles exactos (sin gestion de color ni premultiplicado). */
export async function decodePng(blob: Blob): Promise<Image32> {
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch {
    const url = URL.createObjectURL(blob);
    const im = new Image();
    im.src = url;
    await im.decode();
    URL.revokeObjectURL(url);
    bmp = im;
  }
  const w = bmp.width, h = bmp.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' } as CanvasRenderingContext2DSettings)!;
  ctx.drawImage(bmp, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  return { w, h, px: new Uint32Array(data.buffer.slice(0)) };
}

type Mark = 'placeholder' | 'ia' | null;
/**
 * Marca (chunk tEXt) del PNG: 'kiddo:placeholder' = provisorio generado por codigo,
 * 'kiddo:ia-borrador' = borrador IA para retocar. Sin marca = diseño de una persona.
 */
async function readMark(blob: Blob): Promise<Mark> {
  const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 4096)).arrayBuffer());
  const has = (text: string) => {
    const needle = new TextEncoder().encode(text);
    outer: for (let i = 0; i + needle.length <= head.length; i++) {
      for (let j = 0; j < needle.length; j++) if (head[i + j] !== needle[j]) continue outer;
      return true;
    }
    return false;
  };
  return has('kiddo:placeholder') ? 'placeholder' : has('kiddo:ia-borrador') ? 'ia' : null;
}

export class GraphicStore {
  specs = new Map<string, GfxSpec>();
  private entries = new Map<string, Gfx>();
  private fallbacks = new Map<string, () => Image32>();
  problems: Problem[] = [];
  onChange: () => void = () => {};

  async loadManifest(): Promise<void> {
    try {
      const res = await fetch(`${BASE}graphics/manifest.json?v=${Date.now()}`);
      const m = (await res.json()) as GfxManifest;
      const all = [...m.assets];
      for (const inc of m.include ?? []) {
        try {
          const r2 = await fetch(`${BASE}graphics/${inc}?v=${Date.now()}`);
          if (r2.ok && !(r2.headers.get('content-type') ?? '').includes('text/html')) all.push(...((await r2.json()) as GfxManifest).assets);
        } catch (e) {
          this.problem({ id: inc, kind: 'spec', msg: `manifiesto con error: graphics/${inc} (${(e as Error).message})` });
        }
      }
      this.specs.clear();
      for (const s of all) {
        if (this.specs.has(s.id)) this.problem({ id: s.id, kind: 'spec', msg: `id repetido en el manifiesto` });
        this.specs.set(s.id, s);
      }
    } catch (e) {
      this.problem({ id: 'manifest', kind: 'spec', msg: `no se pudo leer graphics/manifest.json (${(e as Error).message})` });
    }
  }

  /** Carga todo el manifiesto. onProgress(cargados, total). Nunca rechaza. */
  async loadAll(onProgress?: (done: number, total: number) => void): Promise<void> {
    await this.loadManifest();
    const ids = [...this.specs.keys()];
    let done = 0;
    await Promise.all(
      ids.map(async (id) => {
        await this.loadOne(id);
        onProgress?.(++done, ids.length);
      }),
    );
  }

  /** Arte por codigo que se usa si el archivo falta (ademas del damero). */
  setFallback(id: string, make: () => Image32): void {
    this.fallbacks.set(id, make);
  }

  get(id: string): Gfx {
    let g = this.entries.get(id);
    if (g) return g;
    const spec = this.specs.get(id) ?? { id, file: '?', size: [8, 8] as [number, number], game: '?', role: '?', status: 'pendiente' as AssetStatus };
    if (!this.specs.has(id)) this.problem({ id, kind: 'spec', msg: 'el codigo pide un recurso que no esta en el manifiesto' });
    g = this.makeEntry(spec, this.fallbackImage(spec), 'fallback', null);
    this.entries.set(id, g);
    return g;
  }

  frame(id: string, f: number | string): number {
    if (typeof f === 'number') return f;
    const i = this.specs.get(id)?.frameNames?.indexOf(f) ?? -1;
    return Math.max(0, i);
  }

  /** Punto con nombre relativo al ANCLA (por ejemplo, donde van los ojos). */
  point(id: string, name: string): [number, number] {
    const s = this.specs.get(id);
    const p = s?.points?.[name];
    if (!s || !p) return [0, 0];
    const [ax, ay] = this.anchorOf(s);
    return [p[0] - ax, p[1] - ay];
  }

  /** Recarga un archivo cambiado (relativo a assets/). Devuelve los ids afectados. */
  async reload(file: string): Promise<string[]> {
    if (file.endsWith('manifest.json')) {
      await this.loadManifest();
      const ids = [...this.specs.keys()];
      await Promise.all(ids.map((id) => this.loadOne(id)));
      this.onChange();
      return ids;
    }
    const rel = file.replace(/^graphics\//, '');
    const ids = [...this.specs.values()].filter((s) => s.file === rel).map((s) => s.id);
    await Promise.all(ids.map((id) => this.loadOne(id)));
    this.onChange();
    return ids;
  }

  private anchorOf(s: GfxSpec): [number, number] {
    return s.anchor ?? [Math.floor(s.size[0] / 2), s.size[1] - 1];
  }

  private fallbackImage(s: GfxSpec): Image32 {
    const f = this.fallbacks.get(s.id);
    if (f) {
      try {
        return f();
      } catch {
        /* damero */
      }
    }
    return missingImage(s);
  }

  private makeEntry(spec: GfxSpec, img: Image32, source: Gfx['source'], mark: Mark, error?: string): Gfx {
    const [ax, ay] = this.anchorOf(spec);
    const frames = frameCount(spec);
    // el reemplazo provisorio puede no tener el tamaño exacto: se ajusta el cuadro
    const frameW = source === 'file' ? spec.size[0] : Math.floor(img.w / frames) || spec.size[0];
    const frameH = source === 'file' ? spec.size[1] : img.h || spec.size[1];
    const prev = this.entries.get(spec.id);
    return { spec, img, frameW, frameH, frames, ax, ay, alpha: spec.alpha ?? 'binary', version: (prev?.version ?? 0) + 1, source, placeholder: mark === 'placeholder', iaDraft: mark === 'ia', error };
  }

  private async loadOne(id: string): Promise<void> {
    const spec = this.specs.get(id)!;
    const url = `${BASE}graphics/${spec.file}?v=${Date.now()}`;
    let entry: Gfx;
    try {
      const res = await fetch(url);
      // el servidor de desarrollo responde index.html (200) para archivos que no existen
      if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html'))
        throw Object.assign(new Error(`falta el archivo graphics/${spec.file}`), { kind: 'missing' });
      const blob = await res.blob();
      const img = await decodePng(blob);
      const ew = spec.size[0] * frameCount(spec), eh = spec.size[1];
      if (img.w !== ew || img.h !== eh)
        throw Object.assign(new Error(`graphics/${spec.file} mide ${img.w}x${img.h}; tiene que medir ${ew}x${eh}${frameCount(spec) > 1 ? ` (${frameCount(spec)} cuadros de ${spec.size[0]}x${spec.size[1]})` : ''}`), { kind: 'invalid' });
      entry = this.makeEntry(spec, img, 'file', await readMark(blob));
      this.problems = this.problems.filter((p) => p.id !== id);
    } catch (e) {
      const err = e as Error & { kind?: Problem['kind'] };
      const kind = err.kind ?? 'invalid';
      const msg = kind === 'invalid' && !err.message.includes('mide') ? `graphics/${spec.file} no es un PNG valido (${err.message})` : err.message;
      this.problems = this.problems.filter((p) => p.id !== id);
      this.problem({ id, kind, msg });
      // si ya habia una version buena del archivo, se conserva
      const prev = this.entries.get(id);
      entry = prev && prev.source === 'file' && kind === 'invalid' ? { ...prev, error: msg } : this.makeEntry(spec, this.fallbackImage(spec), 'fallback', null, msg);
    }
    // se reemplaza el contenido del mismo objeto: quien lo tenga guardado ve el cambio
    const cur = this.entries.get(id);
    if (cur) Object.assign(cur, entry);
    else this.entries.set(id, entry);
  }

  private problem(p: Problem): void {
    this.problems.push(p);
    if (import.meta.env.DEV) console.warn(`[graficos] ${p.id}: ${p.msg}`);
  }
}

export const gfx = new GraphicStore();
