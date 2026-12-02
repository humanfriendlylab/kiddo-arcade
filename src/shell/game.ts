// Shell: maquina de estados de la partida. Todo el tiempo del shell se mide en
// beats al BPM de la velocidad actual (como WarioWare: acelerar = subir el tempo).
//   power -> boot (Kiddtendo) -> loading -> title -> menu -> hub -> play -> result
//   -> (speedup) -> hub ... -> over -> hub
//   pause puede interrumpir hub / play / result / speedup y retoma exacto.
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { GestureRecognizer, offsetFrame, type InputFrame, type RawEvent } from '../engine/input';
import { STEP_MS } from '../engine/loop';
import { Rng } from '../engine/rng';
import type { Microgame, MicrogameCtx, MicrogameModule, Result, Speed } from '../engine/types';
import { GAMES, GAME_IDS } from '../games/registry';
import { T } from '../i18n/es';
import { BIG_FONT } from '../engine/font-big';
import { dim, drawBorder, drawLives, drawTimer } from './hud';
import { screenRect, stageRect, stageSize, type Rect } from './layout';
import { Session, type RoundOutcome } from './session';
import { BOOT, LOADING_MIN_MS, Q, menuRects, renderBoot, renderHowto, renderLoading, renderMenu, renderPower, renderTitle, type MenuItem } from './screens';
import { gfx } from '../assets/gfx';

export type StateName = 'power' | 'boot' | 'loading' | 'title' | 'menu' | 'howto' | 'hub' | 'play' | 'result' | 'speedup' | 'over' | 'pause';
const NO_PAUSE: StateName[] = ['power', 'boot', 'loading', 'title', 'menu', 'howto', 'over', 'pause'];

/**
 * Duraciones en beats. Referencia medida (docs/research/REFERENCIAS_VIDEO.md):
 * la consigna aparece grande al final del intermedio (~1,2 beats antes del juego)
 * y queda 1 beat superpuesta al juego ya activo.
 */
export const BEATS = { hub: 4, hubVerb: 1.25, instr: 1, afterResolve: 2, result: 3, speedup: 4 };

export interface ShellOptions {
  seed: number;
  coreW: number;
  game?: string;
  speed?: Speed;
  force?: Result;
  skipPower?: boolean;
}

class PlayCtx implements MicrogameCtx {
  t = 0;
  result: Result | null = null;
  bonus = 0;
  resolvedAt: number | null = null;
  constructor(
    readonly stage: { w: number; h: number },
    readonly rng: Rng,
    readonly speed: Speed,
    readonly bpm: number,
    readonly beats: number,
    private sfxFn: (id: string) => void,
    private loopFn: (id: string, on: boolean) => void,
  ) {}
  get msPerBeat() { return 60000 / this.bpm; }
  get totalMs() { return this.beats * this.msPerBeat; }
  get beat() { return this.t / this.msPerBeat; }
  resolve(r: Result, bonus01 = 0) {
    if (this.result) return;
    this.result = r;
    this.bonus = bonus01;
    this.resolvedAt = this.t;
  }
  sfx(id: string) { this.sfxFn(id); }
  loop(id: string, on: boolean) { this.loopFn(id, on); }
}

export class Shell {
  state: StateName = 'power';
  stateT = 0;
  session: Session;
  play: { id: string; mod: MicrogameModule; game: Microgame; ctx: PlayCtx } | null = null;
  outcome: (RoundOutcome & { result: Result }) | null = null;
  /** Log de rondas para telemetria de debug (tiempo al primer input, resultado). */
  log: { id: string; speed: Speed; result: Result; firstInputMs: number | null; resolvedAt: number | null; debug?: Record<string, unknown> }[] = [];
  /** Evento sonoro. game = microjuego que lo dispara (undefined = shell). */
  onSfx: (id: string, game?: string) => void = () => {};
  onLoop: (id: string, on: boolean, game?: string) => void = () => {};
  onStopLoops: () => void = () => {};
  onPowerOn: () => void = () => {};
  onSoundToggle: (on: boolean) => void = () => {};
  soundOn = true;
  /** Fade de paleta pedido por el shell (lo aplica main antes de presentar). */
  fade: { level: number; color: number } | null = null;
  /** Posicion musical en beats: avanza solo cuando el juego avanza (sync musica/juego). */
  musicBeat = 0;
  musicOn = false;
  private menuPressed = -1;
  private chimed = false;
  private paused: { state: StateName; t: number } | null = null;
  private rng: Rng;
  private firstInputMs: number | null = null;
  readonly gestures = new GestureRecognizer({ tapSlop: 4, swipeMin: 12, tapMaxMs: 350, swipeMaxMs: 450 });

  constructor(readonly opts: ShellOptions) {
    this.rng = new Rng(opts.seed);
    this.session = this.newSession();
    if (opts.skipPower) this.go('hub');
  }

  get msPerBeat(): number {
    return 60000 / this.session.bpm;
  }

  private newSession(): Session {
    return new Session(this.rng.fork(0xa11), GAME_IDS, { game: this.opts.game, speed: this.opts.speed });
  }

  private go(s: StateName): void {
    this.state = s;
    this.stateT = 0;
  }

  pause(): void {
    if (NO_PAUSE.includes(this.state)) return;
    this.paused = { state: this.state, t: this.stateT };
    this.onStopLoops();
    this.go('pause');
  }

  tick(raws: RawEvent[], stage: Rect, scr: Rect = stage): void {
    const input = this.gestures.process(raws, STEP_MS);
    const pressed = input.events.some((e) => e.type === 'press');
    const tap = input.events.find((e) => e.type === 'tap');
    const mpb = this.msPerBeat;
    this.fade = null;
    const MUSIC: StateName[] = ['title', 'menu', 'howto', 'hub', 'play', 'result', 'speedup'];
    this.musicOn = MUSIC.includes(this.state);
    if (this.musicOn) this.musicBeat += STEP_MS / (['title', 'menu', 'howto'].includes(this.state) ? 60000 / 140 : mpb);
    switch (this.state) {
      case 'power':
        this.stateT += STEP_MS;
        if (pressed) {
          this.onPowerOn();
          this.chimed = false;
          this.go('boot');
        }
        break;
      case 'boot':
        this.stateT += STEP_MS;
        if (!this.chimed && this.stateT >= BOOT.chime) {
          this.chimed = true;
          this.onSfx('chime');
        }
        if (this.stateT > BOOT.hold) this.fade = { level: ((this.stateT - BOOT.hold) / (BOOT.fade - BOOT.hold)) * 16, color: C.CREAM };
        if (this.stateT >= BOOT.fade) this.go('loading');
        break;
      case 'loading':
        this.stateT += STEP_MS;
        if (this.stateT >= LOADING_MIN_MS) this.go('title');
        break;
      case 'title':
        this.stateT += STEP_MS;
        if (tap) { this.onSfx('select'); this.go('menu'); }
        break;
      case 'menu': {
        this.stateT += STEP_MS;
        const hit = (x: number, y: number) => menuRects(scr).findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
        this.menuPressed = input.pointer.down ? hit(input.pointer.downX, input.pointer.downY) : -1;
        if (tap) {
          const i = hit(tap.x, tap.y);
          if (i === 0) { this.onSfx('select'); this.session = this.newSession(); this.go('hub'); }
          else if (i === 1) { this.onSfx('select'); this.go('howto'); }
          else if (i === 2) { this.soundOn = !this.soundOn; this.onSoundToggle(this.soundOn); this.onSfx('select'); }
        }
        break;
      }
      case 'howto':
        this.stateT += STEP_MS;
        if (tap) this.go('menu');
        break;
      case 'pause':
        if (pressed && this.paused) {
          this.state = this.paused.state;
          this.stateT = this.paused.t;
          this.paused = null;
        }
        break;
      case 'hub':
        this.stateT += STEP_MS;
        if (this.stateT >= BEATS.hub * mpb) this.startRound();
        break;
      case 'play':
        this.tickPlay(offsetFrame(input, stage.x, stage.y));
        break;
      case 'result':
        this.stateT += STEP_MS;
        if (this.stateT >= BEATS.result * mpb) {
          if (this.outcome?.gameOver) { this.onSfx('gameover'); this.go('over'); }
          else if (this.outcome?.speedUp) { this.onSfx('speedup'); this.go('speedup'); }
          else this.go('hub');
        }
        break;
      case 'speedup':
        this.stateT += STEP_MS;
        if (this.stateT >= BEATS.speedup * mpb) this.go('hub');
        break;
      case 'over':
        this.stateT += STEP_MS;
        if (pressed && this.stateT > 800) {
          this.session = this.newSession();
          this.go('hub');
        }
        break;
    }
  }

  private startRound(): void {
    const id = this.session.nextGame();
    const mod = GAMES[id];
    if (!mod) throw new Error(`Microjuego desconocido: ${id}`);
    const ctx = new PlayCtx(
      stageSize(this.opts.coreW),
      this.rng.fork(1000 + this.session.round),
      this.session.speed,
      this.session.bpm,
      mod.meta.beats,
      (s) => this.onSfx(s, id),
      (s, on) => this.onLoop(s, on, id),
    );
    this.play?.game.dispose?.();
    this.play = { id, mod, game: mod.create(ctx), ctx };
    this.firstInputMs = null;
    this.go('play');
  }

  private tickPlay(input: InputFrame): void {
    const p = this.play!;
    const { ctx } = p;
    if (this.firstInputMs === null && input.events.some((e) => e.type === 'press')) this.firstInputMs = ctx.t;
    if (!ctx.result) p.game.update(input);
    // cuenta regresiva audible en los ultimos 3 beats (con pista visual 3-2-1 en el HUD)
    const left = (ctx.totalMs - ctx.t) / ctx.msPerBeat, leftNext = (ctx.totalMs - ctx.t - STEP_MS) / ctx.msPerBeat;
    if (!ctx.result && left <= 3 && Math.ceil(leftNext) < Math.ceil(left) && leftNext > 0) this.onSfx('tick');
    if (this.opts.force && !ctx.result && ctx.t >= ctx.msPerBeat) ctx.resolve(this.opts.force, 0.5);
    if (!ctx.result && ctx.t >= ctx.totalMs) ctx.resolve(p.mod.meta.timeoutResult, 0);
    if (ctx.result && ctx.resolvedAt !== null && ctx.t >= ctx.resolvedAt + BEATS.afterResolve * ctx.msPerBeat) {
      this.endRound();
      return;
    }
    ctx.t += STEP_MS;
    this.stateT = ctx.t;
  }

  private endRound(): void {
    const { ctx, id, game } = this.play!;
    const result = ctx.result!;
    const speed = this.session.speed;
    const o = this.session.record(result, ctx.bonus);
    this.outcome = { ...o, result };
    this.log.push({ id, speed, result, firstInputMs: this.firstInputMs, resolvedAt: ctx.resolvedAt, debug: game.debug?.() });
    this.onStopLoops();
    this.onSfx(result === 'win' ? 'round-win' : 'round-lose');
    this.go('result');
  }

  // ------------------------------------------------------------------ render
  render(r: Renderer): void {
    const fbW = r.fb.w, fbH = r.fb.h;
    const scr = screenRect(fbW, fbH, this.opts.coreW);
    const stg = stageRect(scr, this.opts.coreW);
    const mpb = this.msPerBeat;
    r.resetView();
    drawBorder(r, fbW, fbH, 0);
    r.rect(scr.x, scr.y, scr.w, scr.h, C.INK);

    const view = this.state === 'pause' ? this.paused!.state : this.state;
    switch (view) {
      case 'power':
        renderPower(r, scr, this.stateT, false);
        break;
      case 'boot':
        if (this.stateT < 150) renderPower(r, scr, this.stateT, true);
        else renderBoot(r, scr, this.stateT - 150);
        break;
      case 'loading':
        renderLoading(r, scr, this.stateT);
        break;
      case 'title':
        renderTitle(r, scr, this.stateT, 60000 / 140, true);
        break;
      case 'menu':
        renderMenu(r, scr, this.stateT, this.menuItems(), this.menuPressed);
        break;
      case 'howto':
        renderHowto(r, scr);
        break;
      case 'hub':
      case 'speedup':
        this.renderHub(r, scr, view === 'speedup', mpb);
        break;
      case 'play':
      case 'result':
        this.renderPlay(r, scr, stg, mpb, view === 'result');
        break;
      case 'over':
        this.renderOver(r, scr);
        break;
    }
    if (this.state === 'pause') {
      r.resetView();
      dim(r, scr, 10);
      const cy = scr.y + Math.floor(scr.h / 2);
      r.text(T.pause, scr.x + scr.w / 2, cy - 16, C.WHITE, { align: 'center', outline: C.INK });
      r.text(T.pauseSub, scr.x + scr.w / 2, cy - 4, C.CREAM, { align: 'center', outline: C.INK });
      r.text(T.resume, scr.x + scr.w / 2, cy + 16, C.YELLOW, { align: 'center', outline: C.INK });
    }
  }

  private menuItems(): MenuItem[] {
    return [
      { id: 'play', label: 'JUGAR' },
      { id: 'howto', label: 'CÓMO SE JUEGA' },
      { id: 'sound', label: `SONIDO: ${this.soundOn ? 'SÍ' : 'NO'}` },
    ];
  }

  private renderHub(r: Renderer, scr: Rect, speedup: boolean, mpb: number): void {
    const cx = scr.x + scr.w / 2;
    const beat = this.stateT / mpb;
    const bounce = beat % 1 < 0.2 ? -2 : 0;
    r.rect(scr.x, scr.y, scr.w, scr.h, C.BLUE);
    r.dither(scr.x, scr.y, scr.w, scr.h, C.BLUE_MID, 4);
    r.text(T.order, cx, scr.y + 60, C.CREAM, { align: 'center', outline: C.INK });
    r.text(`#${String(this.session.round + 1).padStart(2, '0')}`, cx, scr.y + 74 + bounce, C.YELLOW, { align: 'center', outline: C.INK });
    drawLives(r, cx - 9 - 3 + 3, scr.y + 110, this.session.lives);
    r.text(`${this.session.score} ${T.points}`, cx, scr.y + 130, C.WHITE, { align: 'center', outline: C.INK });
    // Kiddito reacciona al ultimo pedido y marca el pulso
    const last = this.session.round === 0 ? null : this.outcome?.result;
    const alt = Math.floor(beat * 2) % 2;
    const pose = speedup ? (alt ? Q.festeja2 : Q.festeja1) : last === 'win' ? (alt ? Q.festeja2 : Q.festeja1) : last === 'lose' ? (alt ? Q.triste2 : Q.triste1) : alt ? Q.quieto2 : Q.quieto1;
    r.ellipse(cx - 18, scr.y + 212, 36, 7, C.INK);
    r.img(gfx.get('characters/quillito'), cx, scr.y + 214 + bounce, { frame: pose });
    // Consigna grande en el ultimo tramo del intermedio
    if (!speedup && this.stateT >= (BEATS.hub - BEATS.hubVerb) * mpb) {
      const verb = GAMES[this.session.peekNext()]?.meta.verb ?? '';
      drawVerb(r, cx, scr.y + 150, verb, scr.w - 8);
      return;
    }
    if (speedup) {
      if (Math.floor(beat * 2) % 2 === 0) r.text(T.speedup, cx, scr.y + 236, C.YELLOW, { align: 'center', outline: C.RED, font: BIG_FONT });
    } else {
      r.text(this.session.round === 0 ? T.start : T.ready, cx, scr.y + 236, C.CREAM, { align: 'center', outline: C.INK });
    }
  }

  private renderPlay(r: Renderer, scr: Rect, stg: Rect, mpb: number, showResult: boolean): void {
    const p = this.play;
    if (!p) return;
    // HUD superior
    r.resetView();
    drawLives(r, scr.x + 8, scr.y + 14, this.session.lives + (showResult && this.outcome?.result === 'lose' ? 1 : 0));
    r.text(`${T.order} #${String(this.session.round + (showResult ? 0 : 1)).padStart(2, '0')}`, scr.x + scr.w - 8, scr.y + 11, C.CREAM, { align: 'right' });
    // Escenario del microjuego
    r.setView(stg.x, stg.y, stg.w, stg.h);
    p.game.render(r);
    r.resetView();
    r.frame(stg.x - 1, stg.y - 1, stg.w + 2, stg.h + 2, C.CREAM);
    // Consigna superpuesta los primeros beats (al estilo WarioWare)
    if (!showResult && p.ctx.t < BEATS.instr * p.ctx.msPerBeat) drawVerb(r, stg.x + stg.w / 2, stg.y + 30, p.mod.meta.verb, stg.w - 4);
    // Temporizador inferior
    const bottom: Rect = { x: scr.x, y: stg.y + stg.h, w: scr.w, h: scr.y + scr.h - (stg.y + stg.h) };
    drawTimer(r, bottom, Math.min(p.ctx.t, p.ctx.totalMs), p.ctx.totalMs, p.ctx.msPerBeat, p.ctx.t >= p.ctx.totalMs);
    if (showResult && this.outcome?.result === 'win') {
      // El resultado ya se ve en el juego (fondo y sello); aca solo los puntos.
      r.text(`+${this.outcome.points}`, stg.x + stg.w - 4, stg.y + 4, C.YELLOW, { align: 'right', outline: C.INK });
    }
    void mpb;
  }

  private renderOver(r: Renderer, scr: Rect): void {
    const cx = scr.x + scr.w / 2, cy = scr.y + scr.h / 2;
    r.text(T.over, cx, cy - 30, C.WHITE, { align: 'center', outline: C.RED });
    r.text(`${this.session.score} ${T.points}`, cx, cy - 10, C.YELLOW, { align: 'center', outline: C.INK });
    if (this.stateT > 800) r.text(T.retry, cx, cy + 20, C.CREAM, { align: 'center', outline: C.INK });
  }
}

/** Consigna en la fuente grande con contorno (blanca sobre tinta, como WarioWare). Parte en 2 lineas si no entra. */
function drawVerb(r: Renderer, cx: number, y: number, verb: string, maxW: number): void {
  const opts = { align: 'center' as const, outline: C.INK, font: BIG_FONT };
  if (r.measure(verb, BIG_FONT) <= maxW) {
    r.text(verb, cx, y, C.WHITE, { ...opts, shadow: C.INK });
    return;
  }
  const words = verb.split(' ');
  let best = 1;
  for (let i = 1; i < words.length; i++) if (r.measure(words.slice(0, i).join(' '), BIG_FONT) <= maxW) best = i;
  r.text(words.slice(0, best).join(' '), cx, y - 8, C.WHITE, opts);
  r.text(words.slice(best).join(' '), cx, y + 8, C.WHITE, opts);
}
