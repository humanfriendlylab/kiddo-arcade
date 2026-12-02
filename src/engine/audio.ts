// Audio original estilo GBA con WebAudio: 2 pulsos (duty 12,5/25/50 %), 1 onda
// (triangular de 4 bits) y 1 ruido (LFSR), como los canales DMG de la consola.
// La musica la conduce el RELOJ DEL JUEGO (beats), no el del navegador: en cada
// tick se programan las notas de los proximos ~120 ms. Asi musica y gameplay no
// se desfasan, y la pausa congela ambas cosas a la vez.
export type Voice = 'p12' | 'p25' | 'p50' | 'wave' | 'noise';

interface Note { step: number; midi: number; len: number; vol: number; voice: Voice }
export interface Song { steps: number; notes: Note[] }

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

function pulseWave(ctx: AudioContext, duty: number): PeriodicWave {
  const n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return ctx.createPeriodicWave(re, im);
}

function fourBitTriangle(ctx: AudioContext): PeriodicWave {
  // 32 muestras de 4 bits (como la RAM de onda del canal 3), a Fourier
  const N = 32, samples = Array.from({ length: N }, (_, i) => Math.round(15 * (1 - Math.abs((i / N) * 2 - 1))) / 7.5 - 1);
  const H = 16, re = new Float32Array(H), im = new Float32Array(H);
  for (let k = 1; k < H; k++) for (let i = 0; i < N; i++) { const a = (2 * Math.PI * k * i) / N; re[k] += (samples[i] * Math.cos(a)) / N; im[k] += (samples[i] * Math.sin(a)) / N; }
  return ctx.createPeriodicWave(re, im);
}

function lfsrNoise(ctx: AudioContext, short: boolean): AudioBuffer {
  const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let reg = 0x7fff, acc = 0, out = 1;
  const rate = 16000 / ctx.sampleRate;
  for (let i = 0; i < len; i++) {
    acc += rate;
    while (acc >= 1) {
      acc -= 1;
      const bit = (reg ^ (reg >> 1)) & 1;
      reg = (reg >> 1) | (bit << 14);
      if (short) reg = (reg & ~0x40) | (bit << 6);
      out = reg & 1 ? -1 : 1;
    }
    d[i] = out;
  }
  return buf;
}

// ---------------------------------------------------------------- musica
// Tema principal: funk chiptune a 140 BPM (PDF: bajo sincopado, bateria seca,
// chips cortos). 4 compases de 16 semicorcheas. Composicion original.
function buildTheme(): Song {
  const notes: Note[] = [];
  const bass = (bar: number, seq: [number, number][]) => seq.forEach(([s, m]) => notes.push({ step: bar * 16 + s, midi: m, len: 1.5, vol: 0.5, voice: 'wave' }));
  const A: [number, number][] = [[0, 38], [3, 38], [6, 41], [8, 43], [10, 45], [12, 48], [14, 45]];
  const B: [number, number][] = [[0, 43], [3, 43], [6, 46], [8, 48], [10, 50], [12, 48], [14, 46]];
  const D: [number, number][] = [[0, 45], [3, 45], [6, 48], [8, 52], [10, 49], [12, 45], [14, 40]];
  bass(0, A); bass(1, B); bass(2, A); bass(3, D);
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 16;
    // bateria: bombo (ruido largo grave), redoblante (ruido corto), hi-hat
    for (const s of [0, 6, 8]) notes.push({ step: b + s, midi: 30, len: 1, vol: 0.45, voice: 'noise' });
    for (const s of [4, 12]) notes.push({ step: b + s, midi: 60, len: 1, vol: 0.35, voice: 'noise' });
    for (let s = 2; s < 16; s += 4) notes.push({ step: b + s, midi: 96, len: 0.3, vol: 0.12, voice: 'noise' });
    // acordes cortos (stabs) en contratiempo
    const chord = bar === 1 ? [67, 70, 74] : bar === 3 ? [69, 73, 76] : [62, 65, 69];
    for (const s of [2, 7, 10]) chord.forEach((m, i) => notes.push({ step: b + s, midi: m, len: 0.6, vol: 0.07, voice: i ? 'p25' : 'p12' }));
  }
  // gancho de melodia en el compas 4
  [[64, 0], [66, 2], [67, 3], [69, 6], [72, 8], [69, 11]].forEach(([m, s]) => notes.push({ step: 48 + s, midi: m + 12, len: 1, vol: 0.09, voice: 'p50' }));
  return { steps: 64, notes };
}

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private waves!: Record<'p12' | 'p25' | 'p50' | 'wave', PeriodicWave>;
  private noiseLong!: AudioBuffer;
  private noiseShort!: AudioBuffer;
  private theme = buildTheme();
  private scheduledStep = -1;
  enabled = true;

  /** Llamar dentro de un gesto del usuario (iOS solo habilita audio asi). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
      this.waves = { p12: pulseWave(this.ctx, 0.125), p25: pulseWave(this.ctx, 0.25), p50: pulseWave(this.ctx, 0.5), wave: fourBitTriangle(this.ctx) };
      this.noiseLong = lfsrNoise(this.ctx, false);
      this.noiseShort = lfsrNoise(this.ctx, true);
    }
    void this.ctx.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.02);
  }

  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }

  /** Reinicia la musica (al entrar a una seccion nueva). */
  resetMusic(beat: number): void {
    this.scheduledStep = Math.floor(beat * 4) - 1;
  }

  /**
   * Programa las semicorcheas que caen entre el beat actual y +120 ms.
   * beat: posicion musical del juego (avanza solo cuando el juego avanza).
   */
  update(beat: number, bpm: number, playing: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !playing) return;
    const spb = 60 / bpm;
    const nowStep = beat * 4;
    const horizon = nowStep + (0.12 / spb) * 4;
    if (this.scheduledStep < Math.floor(nowStep) - 1) this.scheduledStep = Math.floor(nowStep) - 1;
    while (this.scheduledStep + 1 <= horizon) {
      const step = ++this.scheduledStep;
      const when = ctx.currentTime + Math.max(0, ((step - nowStep) / 4) * spb);
      const local = ((step % this.theme.steps) + this.theme.steps) % this.theme.steps;
      for (const n of this.theme.notes) if (n.step === local) this.play(n.voice, n.midi, (n.len / 4) * spb, n.vol, when);
    }
  }

  private play(voice: Voice, midi: number, dur: number, vol: number, when: number, slideTo?: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.setValueAtTime(vol, when + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, when + dur);
    g.connect(this.master);
    if (voice === 'noise') {
      const src = ctx.createBufferSource();
      src.buffer = midi > 80 ? this.noiseShort : this.noiseLong;
      src.playbackRate.value = Math.max(0.05, mtof(midi) / 1000);
      src.connect(g);
      src.start(when, Math.random() * 0.5, dur + 0.02);
      return;
    }
    const o = ctx.createOscillator();
    o.setPeriodicWave(this.waves[voice]);
    o.frequency.setValueAtTime(mtof(midi), when);
    if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(mtof(slideTo), when + dur);
    o.connect(g);
    o.start(when);
    o.stop(when + dur + 0.02);
  }

  /** Efectos: cortos (180-250 ms para acierto/error, PDF) y con firmas opuestas. */
  sfx(id: string): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    const seq = (voice: Voice, notes: number[], stepS: number, vol: number, len = stepS) => notes.forEach((m, i) => this.play(voice, m, len, vol, t + i * stepS));
    switch (id) {
      case 'win': case 'ok': seq('p25', [79, 84], 0.06, 0.18); break;
      case 'lose': case 'miss': case 'wrong': this.play('p50', 55, 0.22, 0.16, t, 43); break;
      case 'round-win': seq('p25', [72, 76, 79, 84], 0.07, 0.16, 0.09); seq('wave', [48, 55], 0.14, 0.4); break;
      case 'round-lose': seq('p50', [67, 63, 60], 0.11, 0.15, 0.12); this.play('wave', 43, 0.4, 0.4, t + 0.22, 36); break;
      case 'chime': seq('p12', [88, 93], 0.11, 0.14, 0.5); seq('wave', [76, 81], 0.11, 0.25, 0.6); break;
      case 'select': case 'press': seq('p12', [84], 0.05, 0.12); break;
      case 'chop': case 'drop': case 'fold': this.play('noise', 70, 0.06, 0.3, t); break;
      case 'grab': seq('p25', [76], 0.04, 0.1); break;
      case 'tick': seq('p12', [96], 0.03, 0.1); break;
      default: seq('p12', [80], 0.04, 0.08);
    }
  }
}
