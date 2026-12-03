// Renderiza los sonidos provisorios del sintetizador a WAV (npm run assets).
// Cada WAV lleva 'kiddo-synth' en sus metadatos (LIST/INFO/ISFT): la herramienta
// solo reescribe archivos con esa marca, nunca uno del responsable de audio.
import { ChipSynth, THEME } from '../engine/synth';
import { sound, type SoundSpec } from './sound';

const RATE = 44100;

/** Sube si cambia el sintetizador: fuerza regenerar todos los provisorios. */
const SYNTH_VERSION = 1;

/** Firma de la especificacion de la que sale el provisorio (si no cambia, no se regenera). */
export function placeholderKey(spec: SoundSpec): string {
  return `kiddo-synth:v${SYNTH_VERSION}|${spec.id}|${spec.category}|${spec.bpm ?? ''}|${spec.beats ?? ''}`;
}

function encodeWav(buf: AudioBuffer, key: string): Uint8Array {
  const data = buf.getChannelData(0);
  const raw = new TextEncoder().encode(key + '\0');
  const tag = raw.length % 2 ? new Uint8Array([...raw, 0]) : raw;
  const info = 8 + tag.length; // subchunk ISFT (id + tamaño + texto)
  const listSize = 4 + info;
  const dataSize = data.length * 2;
  const total = 12 + 24 + (8 + listSize) + (8 + dataSize);
  const out = new DataView(new ArrayBuffer(total));
  let o = 0;
  const str = (s: string) => { for (const ch of s) out.setUint8(o++, ch.charCodeAt(0)); };
  const u32 = (v: number) => { out.setUint32(o, v, true); o += 4; };
  const u16 = (v: number) => { out.setUint16(o, v, true); o += 2; };
  str('RIFF'); u32(total - 8); str('WAVE');
  str('fmt '); u32(16); u16(1); u16(1); u32(RATE); u32(RATE * 2); u16(2); u16(16);
  str('LIST'); u32(listSize); str('INFO'); str('ISFT'); u32(tag.length);
  for (const b of tag) out.setUint8(o++, b);
  str('data'); u32(dataSize);
  for (let i = 0; i < data.length; i++) { out.setInt16(o, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true); o += 2; }
  return new Uint8Array(out.buffer);
}

async function render(spec: SoundSpec): Promise<AudioBuffer> {
  const base = spec.id.split('.').pop()!;
  if (spec.category === 'music') {
    const bpm = spec.bpm ?? 140, spb = 60 / bpm, beats = spec.beats ?? THEME.steps / 4;
    const loopS = beats * spb;
    const ctx = new OfflineAudioContext(1, Math.ceil(loopS * 2 * RATE), RATE);
    const g = ctx.createGain();
    g.gain.value = 0.6;
    g.connect(ctx.destination);
    new ChipSynth(ctx, g).themeSteps(0, beats * 8, 0, spb);
    const two = await ctx.startRendering();
    // se queda con la segunda vuelta: las colas de la primera entran al comienzo => loop sin cortes
    const out = new AudioBuffer({ length: Math.round(loopS * RATE), sampleRate: RATE, numberOfChannels: 1 });
    out.copyToChannel(two.getChannelData(0).subarray(Math.round(loopS * RATE), Math.round(loopS * 2 * RATE)), 0);
    return out;
  }
  const len = spec.category === 'loop' ? 1 : 2;
  const ctx = new OfflineAudioContext(1, Math.ceil(len * RATE), RATE);
  const g = ctx.createGain();
  g.gain.value = 0.6;
  g.connect(ctx.destination);
  const s = new ChipSynth(ctx, g);
  if (spec.category === 'loop') {
    for (let t = 0; t < 1; t += 0.25) s.sfx(base, t);
    return ctx.startRendering();
  }
  const dur = s.sfx(base, 0);
  const full = await ctx.startRendering();
  const n = Math.min(full.length, Math.ceil((dur + 0.05) * RATE));
  const out = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 });
  out.copyToChannel(full.getChannelData(0).subarray(0, n), 0);
  return out;
}

export async function renderSoundPlaceholders(ids?: string[]): Promise<{ id: string; file: string; key: string; b64: string }[]> {
  if (sound.specs.size === 0) await sound.loadManifest();
  const out: { id: string; file: string; key: string; b64: string }[] = [];
  for (const spec of sound.specs.values()) {
    if (ids && !ids.includes(spec.id)) continue;
    const key = placeholderKey(spec);
    const wav = encodeWav(await render(spec), key);
    let bin = '';
    for (let i = 0; i < wav.length; i += 0x8000) bin += String.fromCharCode(...wav.subarray(i, i + 0x8000));
    out.push({ id: spec.id, file: spec.file, key, b64: btoa(bin) });
  }
  return out;
}
