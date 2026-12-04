// Arranque del juego (lo carga main.ts despues de los recursos). Params de URL (debug / tests):
//   ?test        avance manual por window.__kiddo.step() (determinista)
//   ?seed=N      semilla        ?game=id   fija el microjuego   ?speed=0|1|2
//   ?force=win|lose  resuelve cada ronda en el beat 1 (tests del shell)
//   ?skip        saltea la pantalla de encendido     ?debug  overlay de rendimiento
//   ?res=144|180|216|270   prueba comparativa de resolucion
//   ?sheet       hoja de contactos de todos los graficos del manifiesto
//   ?gallery     galeria de recursos para la diseñadora (HTML)
import { Framebuffer, Renderer } from './engine/fb';
import { PointerSource } from './engine/input';
import { Loop, STEP_MS } from './engine/loop';
import { C, fadeFrame } from './engine/palette';
import { Presenter } from './engine/present';
import type { Result, Speed } from './engine/types';
import { Shell } from './shell/game';
import { sound } from './assets/sound';
import { onAssetChange } from './assets/boot';
import { minHeight, screenRect, stageRect } from './shell/layout';
import { renderResDemo } from './shell/resdemo';
import { renderSheet } from './shell/sheet';
import { renderFontSheet } from './shell/fontsheet';
import { renderPlaceholders, setRedraw } from './assets/boot';
import { renderSoundPlaceholders } from './assets/sound-placeholders';
import { gfx } from './assets/gfx';

const q = new URLSearchParams(location.search);
const test = q.has('test');
const debug = q.has('debug');
const res = Number(q.get('res')) || 0;
const coreW = res || 180;
const minH = res ? Math.round(((coreW * 16) / 9) * 0.85) : minHeight(coreW);

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const presenter = new Presenter(canvas, coreW, minH);
const fb = new Framebuffer();
const r = new Renderer(fb);
const pointer = new PointerSource(canvas, (x, y) => presenter.toFb(x, y));

const shell = res
  ? null
  : new Shell({
      seed: Number(q.get('seed') ?? Date.now() % 100000),
      coreW,
      game: q.get('game') ?? undefined,
      speed: q.has('speed') ? (Number(q.get('speed')) as Speed) : undefined,
      force: (q.get('force') as Result) ?? undefined,
      skipPower: q.has('skip'),
    });

let demoT = 0;
let ticks = 0;
const sfxLog: string[] = [];
if (shell) {
  shell.onSfx = (id, game) => { sfxLog.push(id); sound.sfx(id, game); };
  shell.onLoop = (id, on, game) => sound.loop(id, on, game);
  shell.onStopLoops = () => sound.stopLoops();
  shell.onPowerOn = () => void sound.unlock((done, total) => (shell.loadProgress = done / total)).then(() => (shell.loadProgress = 1));
  shell.onSoundToggle = (on) => sound.setEnabled(on);
}
void sound.loadManifest();
onAssetChange((e) => (e.file.startsWith('audio/') ? sound.reload(e.file) : undefined));

/** Que musica corresponde a cada estado del shell. */
function musicFor(state: string): string | null {
  if (state === 'title' || state === 'menu' || state === 'tutorial' || state === 'ranking' || state === 'iniciales') return 'music.titulo';
  if (state === 'hub' || state === 'play' || state === 'result' || state === 'speedup') return 'music.juego';
  return null;
}

const rects = () => {
  const l = presenter.layout;
  const scr = screenRect(l.fbW, l.fbH, coreW);
  return { scr, stg: stageRect(scr, coreW) };
};

function tick(): void {
  ticks++;
  const l = presenter.layout;
  fb.resize(l.fbW, l.fbH);
  const raws = pointer.drain();
  if (shell) {
    const { stg, scr } = rects();
    shell.tick(raws, stg, scr);
    const id = musicFor(shell.state);
    sound.updateMusic(id, shell.musicBeat, id === 'music.juego' ? shell.session.bpm : 140, shell.musicOn);
  }
  else demoT += STEP_MS;
  if (q.has('sheet')) demoT += STEP_MS;
}

function render(): void {
  const l = presenter.layout;
  fb.resize(l.fbW, l.fbH);
  r.resetView();
  if (q.has('fonts')) renderFontSheet(r);
  else if (q.has('sheet')) renderSheet(r, demoT);
  else if (shell) shell.render(r);
  else renderResDemo(r, coreW, demoT);
  if (debug) {
    r.resetView();
    r.rect(0, 0, 64, 9, C.INK);
    r.text(`${loop.frameCpuMs.toFixed(1)}MS ${l.fbW}X${l.fbH} S${l.s}`, 1, 1, C.GREEN);
  }
  if (shell?.fade) fadeFrame(fb.pix, shell.fade.level, shell.fade.color);
  presenter.present(fb);
}

const loop = new Loop(tick, render);
presenter.onResize(() => render());
setRedraw(() => render());
if (test) loop.step(1);
else loop.start();

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    shell?.pause();
    pointer.reset();
    sound.suspend();
  } else sound.resume();
});

// API de pruebas (Playwright). Coordenadas en pixeles del escenario del microjuego.
const api = {
  step: (n = 1) => loop.step(n),
  press: (x: number, y: number) => { const { stg } = rects(); pointer.inject({ phase: 'down', x: stg.x + x, y: stg.y + y }); },
  move: (x: number, y: number) => { const { stg } = rects(); pointer.inject({ phase: 'move', x: stg.x + x, y: stg.y + y }); },
  release: (x: number, y: number) => { const { stg } = rects(); pointer.inject({ phase: 'up', x: stg.x + x, y: stg.y + y }); },
  pause: () => shell?.pause(),
  layout: () => ({ ...presenter.layout, ...rects() }),
  state: () =>
    shell && {
      state: shell.state,
      stateT: shell.stateT,
      lives: shell.session.lives,
      score: shell.session.score,
      round: shell.session.round,
      speed: shell.session.speed,
      bpm: shell.session.bpm,
      game: shell.play?.id ?? null,
      t: shell.play?.ctx.t ?? 0,
      totalMs: shell.play?.ctx.totalMs ?? 0,
      result: shell.play?.ctx.result ?? null,
      debug: shell.play?.game.debug?.() ?? null,
      tutorial: shell.tutorialInfo(),
      log: shell.log,
      ticks,
    },
  sfx: () => [...sfxLog],
  audio: () => ({ state: sound.ctx?.state ?? 'none', step: sound.scheduledStep }),
  sound: (id: string) => sound.info(id),
  playSfx: (id: string, game?: string) => sound.sfx(id, game),
  soundLog: () => [...sound.log],
  soundProblems: () => sound.problems.map((p) => ({ ...p })),
  soundPlaceholders: (ids?: string[]) => renderSoundPlaceholders(ids),
  fbHash: () => {
    let h = 0x811c9dc5;
    for (let i = 0; i < fb.pix.length; i++) h = Math.imul(h ^ fb.pix[i], 0x01000193);
    return (h >>> 0).toString(16);
  },
  native: () => presenter.nativeDataURL(),
  /** El cuadro final tiene que ser opaco (detecta errores de mezcla de alfa). */
  fbOpaque: () => fb.pix.every((v) => v >>> 24 === 255),
  /** Redibuja sin avanzar el tiempo (para ver un recurso recargado en caliente). */
  render: () => render(),
  /** ms de CPU del ultimo cuadro (tick + render) */
  frameMs: () => loop.frameCpuMs,
  gfx: (id: string) => { const g = gfx.get(id); return { version: g.version, source: g.source, placeholder: g.placeholder, iaDraft: g.iaDraft, error: g.error ?? null, w: g.img.w, h: g.img.h }; },
  problems: () => gfx.problems.map((p) => ({ ...p })),
  placeholders: () => renderPlaceholders(),
};
(window as unknown as { __kiddo: typeof api }).__kiddo = api;
