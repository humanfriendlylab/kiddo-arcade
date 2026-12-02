// Sonido por EVENTOS. La logica del juego dispara ids (ctx.sfx('chop')), nunca
// archivos. assets/audio/manifest.json asocia cada evento a un archivo.
//
// Resolucion de un id dentro de un microjuego:  '<juego>.<id>'  ->  'shared.<id>'
// Resolucion de un id del shell:                'shell.<id>'    ->  'shared.<id>'
// Si no hay archivo cargado, suena el sintetizador provisorio (y se avisa en desarrollo).
//
// Musica: un archivo en loop, sincronizado con el reloj del juego (beats). Al
// pausar se detiene; al volver se retoma en el beat exacto. A otra velocidad se
// usa el archivo de ese tempo si existe (tiers) o se acelera el mismo archivo.
import { ChipSynth } from '../engine/synth';

export type SoundCategory = 'sfx' | 'ui' | 'jingle' | 'loop' | 'music';

export interface SoundSpec {
  id: string;
  file: string; // relativo a assets/audio/
  category: SoundCategory;
  game: string; // 'shell' | 'shared' | id del microjuego
  when: string; // cuando suena (texto para el responsable de audio)
  volume?: number; // 0..1 (default 1)
  pitchVar?: number; // variacion aleatoria de tono en semitonos (+-)
  loop?: boolean;
  bpm?: number; // musica: tempo del archivo
  beats?: number; // musica: largo del loop en beats
  tiers?: Partial<Record<'160' | '192', string>>; // musica: archivos por velocidad
  duration?: string; // orientativa
  status: 'provisional' | 'pendiente' | 'integrado' | 'aprobado';
}

interface Loaded {
  spec: SoundSpec;
  buffer: AudioBuffer;
  tiers: Partial<Record<'160' | '192', AudioBuffer>>;
  placeholder: boolean;
  version: number;
}

const BASE = `${import.meta.env.BASE_URL}`;

/** WAV provisorio (renderizado del sintetizador): lleva 'kiddo-synth' en sus metadatos. */
function isPlaceholderWav(buf: ArrayBuffer): boolean {
  const b = new Uint8Array(buf.slice(0, Math.min(buf.byteLength, 512)));
  return new TextDecoder('latin1').decode(b).includes('kiddo-synth');
}

export class SoundOut {
  ctx: AudioContext | null = null;
  specs = new Map<string, SoundSpec>();
  private loaded = new Map<string, Loaded>();
  private master!: GainNode;
  private synth!: ChipSynth;
  problems: { id: string; msg: string }[] = [];
  enabled = true;
  /** compatibilidad con tests: ultima semicorchea programada de la musica */
  scheduledStep = -1;
  private loops = new Map<string, { src: AudioBufferSourceNode | null; gain: GainNode; synthUntil: number }>();
  private music: { id: string; src: AudioBufferSourceNode; startCtx: number; startBeat: number; rate: number; beats: number; bpmFile: number; buffer: AudioBuffer } | null = null;
  /** registro de eventos disparados (tests y depuracion) */
  log: string[] = [];

  async loadManifest(): Promise<void> {
    try {
      const res = await fetch(`${BASE}audio/manifest.json?v=${Date.now()}`);
      const m = (await res.json()) as { events: SoundSpec[]; include?: string[] };
      const all = [...m.events];
      for (const inc of m.include ?? []) {
        try {
          const r2 = await fetch(`${BASE}audio/${inc}?v=${Date.now()}`);
          if (r2.ok && !(r2.headers.get('content-type') ?? '').includes('text/html')) all.push(...((await r2.json()) as { events: SoundSpec[] }).events);
        } catch (e) {
          this.problems.push({ id: inc, msg: `manifiesto con error: audio/${inc} (${(e as Error).message})` });
        }
      }
      this.specs = new Map(all.map((e) => [e.id, e]));
    } catch (e) {
      this.problems.push({ id: 'manifest', msg: `no se pudo leer audio/manifest.json (${(e as Error).message})` });
    }
  }

  /** Llamar dentro de un gesto del usuario (iOS solo habilita audio asi). Carga los archivos. */
  async unlock(onProgress?: (done: number, total: number) => void): Promise<void> {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.6 : 0;
      this.master.connect(this.ctx.destination);
      this.synth = new ChipSynth(this.ctx, this.master);
      void this.ctx.resume();
      if (this.specs.size === 0) await this.loadManifest();
      const ids = [...this.specs.keys()];
      let done = 0;
      await Promise.all(ids.map(async (id) => { await this.loadOne(id); onProgress?.(++done, ids.length); }));
    } else void this.ctx.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.02);
  }

  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  /** Recarga un archivo cambiado (relativo a assets/). */
  async reload(file: string): Promise<void> {
    if (!this.ctx) return;
    if (file.endsWith('manifest.json')) {
      await this.loadManifest();
      await Promise.all([...this.specs.keys()].map((id) => this.loadOne(id)));
      return;
    }
    const rel = file.replace(/^audio\//, '');
    const ids = [...this.specs.values()].filter((s) => s.file === rel || Object.values(s.tiers ?? {}).includes(rel)).map((s) => s.id);
    await Promise.all(ids.map((id) => this.loadOne(id)));
    if (this.music && ids.includes(this.music.id)) this.stopMusic(); // se retoma en el proximo tick con el archivo nuevo
  }

  info(id: string): { loaded: boolean; placeholder: boolean; version: number; duration: number } {
    const l = this.loaded.get(id);
    return { loaded: !!l, placeholder: l?.placeholder ?? false, version: l?.version ?? 0, duration: l?.buffer.duration ?? 0 };
  }

  private async fetchBuffer(file: string): Promise<{ buffer: AudioBuffer; placeholder: boolean }> {
    const res = await fetch(`${BASE}audio/${file}?v=${Date.now()}`);
    if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`falta el archivo audio/${file}`);
    const data = await res.arrayBuffer();
    const placeholder = isPlaceholderWav(data);
    try {
      return { buffer: await this.ctx!.decodeAudioData(data), placeholder };
    } catch {
      throw new Error(`audio/${file} no se puede decodificar (usá WAV PCM 16 bits)`);
    }
  }

  private async loadOne(id: string): Promise<void> {
    const spec = this.specs.get(id);
    if (!spec || !this.ctx) return;
    this.problems = this.problems.filter((p) => p.id !== id);
    try {
      const { buffer, placeholder } = await this.fetchBuffer(spec.file);
      const tiers: Loaded['tiers'] = {};
      for (const [k, f] of Object.entries(spec.tiers ?? {})) {
        try { tiers[k as '160' | '192'] = (await this.fetchBuffer(f!)).buffer; } catch { /* opcional */ }
      }
      this.loaded.set(id, { spec, buffer, tiers, placeholder, version: (this.loaded.get(id)?.version ?? 0) + 1 });
    } catch (e) {
      this.loaded.delete(id);
      this.problems.push({ id, msg: (e as Error).message });
      if (import.meta.env.DEV) console.warn(`[sonido] ${id}: ${(e as Error).message}`);
    }
  }

  private resolve(id: string, game?: string): string[] {
    return game ? [`${game}.${id}`, `shared.${id}`] : [`shell.${id}`, `shared.${id}`];
  }

  /** Dispara un efecto. game = microjuego que lo pide (o nada para el shell). */
  sfx(id: string, game?: string): void {
    const ctx = this.ctx;
    const key = this.resolve(id, game).find((k) => this.loaded.has(k));
    this.log.push(key ?? `synth:${id}`);
    if (!ctx || ctx.state !== 'running') return;
    if (!key) {
      this.synth.sfx(id, ctx.currentTime + 0.005);
      return;
    }
    const l = this.loaded.get(key)!;
    const src = ctx.createBufferSource();
    src.buffer = l.buffer;
    if (l.spec.pitchVar) src.playbackRate.value = 2 ** (((Math.random() * 2 - 1) * l.spec.pitchVar) / 12);
    const g = ctx.createGain();
    g.gain.value = l.spec.volume ?? 1;
    src.connect(g).connect(this.master);
    src.start();
  }

  /** Sonido continuo (fritura, chorro). on=false lo corta. */
  loop(id: string, on: boolean, game?: string): void {
    const ctx = this.ctx;
    const name = `${game ?? 'shell'}:${id}`;
    const cur = this.loops.get(name);
    if (!on) {
      if (cur) { cur.src?.stop(); cur.gain.disconnect(); this.loops.delete(name); }
      return;
    }
    if (cur || !ctx || ctx.state !== 'running') return;
    const key = this.resolve(id, game).find((k) => this.loaded.has(k));
    const gain = ctx.createGain();
    gain.connect(this.master);
    if (!key) {
      this.loops.set(name, { src: null, gain, synthUntil: 0 });
      return;
    }
    const l = this.loaded.get(key)!;
    gain.gain.value = l.spec.volume ?? 1;
    const src = ctx.createBufferSource();
    src.buffer = l.buffer;
    src.loop = true;
    src.connect(gain);
    src.start();
    this.loops.set(name, { src, gain, synthUntil: 0 });
  }

  stopLoops(): void {
    for (const [name] of this.loops) {
      const [game, id] = name.split(':');
      this.loop(id, false, game === 'shell' ? undefined : game);
    }
  }

  private stopMusic(): void {
    if (!this.music) return;
    try { this.music.src.stop(); } catch { /* ya detenido */ }
    this.music = null;
  }

  /**
   * Llamar en cada tick. id: evento de musica (o null = silencio), beat: posicion
   * musical del juego, bpm: tempo actual, on: si el estado del juego lleva musica.
   */
  updateMusic(id: string | null, beat: number, bpm: number, on: boolean): void {
    const ctx = this.ctx;
    const spb = 60 / bpm;
    const nowStep = beat * 4;
    if (!ctx || ctx.state !== 'running' || !on || !id) {
      this.stopMusic();
      return;
    }
    // provisorios del sintetizador (respaldo) si no hay archivo
    const l = this.loaded.get(id);
    // lleva el conteo de semicorcheas (tambien con archivo)
    const horizon = nowStep + (0.12 / spb) * 4;
    if (this.scheduledStep < Math.floor(nowStep) - 1) this.scheduledStep = Math.floor(nowStep) - 1;
    if (!l) {
      this.stopMusic();
      const from = this.scheduledStep + 1, to = Math.floor(horizon) + 1;
      if (to > from) this.synth.themeSteps(from, to, ctx.currentTime + Math.max(0, ((from - nowStep) / 4) * spb), spb);
      this.scheduledStep = Math.max(this.scheduledStep, to - 1);
      return;
    }
    this.scheduledStep = Math.max(this.scheduledStep, Math.floor(horizon));
    const tierKey = bpm >= 190 ? '192' : bpm >= 158 ? '160' : null;
    const buffer = (tierKey && l.tiers[tierKey]) || l.buffer;
    const bpmFile = buffer === l.buffer ? l.spec.bpm ?? 140 : bpm;
    const rate = bpm / bpmFile;
    const beats = l.spec.beats ?? Math.round((buffer.duration * bpmFile) / 60);
    const m = this.music;
    if (m && m.id === id && m.buffer === buffer && Math.abs(m.rate - rate) < 1e-6) {
      // control de deriva: el reloj de audio contra el del juego
      const audioBeat = m.startBeat + ((ctx.currentTime - m.startCtx) * bpm) / 60;
      if (Math.abs(audioBeat - beat) * spb < 0.03) return;
    }
    this.stopMusic();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = (beats * 60) / bpmFile;
    src.playbackRate.value = rate;
    src.connect(this.master);
    const offset = (((beat % beats) + beats) % beats) * (60 / bpmFile);
    src.start(ctx.currentTime + 0.005, offset);
    this.music = { id, src, startCtx: ctx.currentTime + 0.005, startBeat: beat, rate, beats, bpmFile, buffer };
  }
}

export const sound = new SoundOut();
