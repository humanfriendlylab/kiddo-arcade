// Shell: maquina de estados de la partida. Todo el tiempo del shell se mide en
// beats al BPM de la velocidad actual (como WarioWare: acelerar = subir el tempo).
//   power -> hub -> play -> result -> (speedup) -> hub ... -> over -> hub
//   pause puede interrumpir hub / play / result / speedup y retoma exacto.
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { GestureRecognizer, offsetFrame, type InputFrame, type RawEvent } from '../engine/input';
import { STEP_MS } from '../engine/loop';
import { Rng } from '../engine/rng';
import type { Microgame, MicrogameCtx, MicrogameModule, Result, Speed } from '../engine/types';
import { GAMES, GAME_IDS } from '../games/registry';
import { T } from '../i18n/es';
import { dim, drawBorder, drawLives, drawTimer } from './hud';
import { screenRect, stageRect, stageSize, type Rect } from './layout';
import { Session, type RoundOutcome } from './session';

export type StateName = 'power' | 'hub' | 'play' | 'result' | 'speedup' | 'over' | 'pause';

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
  sprite() { return undefined; }
}

export class Shell {
  state: StateName = 'power';
  stateT = 0;
  session: Session;
  play: { id: string; mod: MicrogameModule; game: Microgame; ctx: PlayCtx } | null = null;
  outcome: (RoundOutcome & { result: Result }) | null = null;
  /** Log de rondas para telemetria de debug (tiempo al primer input, resultado). */
  log: { id: string; speed: Speed; result: Result; firstInputMs: number | null; resolvedAt: number | null; debug?: Record<string, unknown> }[] = [];
  onSfx: (id: string) => void = () => {};
  onPowerOn: () => void = () => {};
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
    if (this.state === 'power' || this.state === 'over' || this.state === 'pause') return;
    this.paused = { state: this.state, t: this.stateT };
    this.go('pause');
  }

  tick(raws: RawEvent[], stage: Rect): void {
    const input = this.gestures.process(raws, STEP_MS);
    const pressed = input.events.some((e) => e.type === 'press');
    const mpb = this.msPerBeat;
    switch (this.state) {
      case 'power':
        this.stateT += STEP_MS;
        if (pressed) {
          this.onPowerOn();
          this.go('hub');
        }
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
          if (this.outcome?.gameOver) this.go('over');
          else if (this.outcome?.speedUp) this.go('speedup');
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
      (s) => this.onSfx(s),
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
        this.renderPower(r, scr);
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

  private renderPower(r: Renderer, scr: Rect): void {
    const cx = scr.x + scr.w / 2, cy = scr.y + scr.h / 2;
    // Interruptor ON/OFF (guino al poster KIDDOFF)
    r.rect(cx - 18, cy - 40, 36, 52, C.CREAM);
    r.frame(cx - 18, cy - 40, 36, 52, C.BLUE);
    r.text('ON', cx, cy - 34, C.BLUE, { align: 'center' });
    r.rect(cx - 8, cy - 22, 16, 22, C.SKY);
    r.frame(cx - 8, cy - 22, 16, 22, C.INK);
    r.rect(cx - 8, cy - 12, 16, 10, C.BLUE_MID);
    r.text('OFF', cx, cy + 3, C.BLUE, { align: 'center' });
    if (Math.floor(this.stateT / 500) % 2 === 0) r.text(T.power, cx, cy + 40, C.YELLOW, { align: 'center', outline: C.INK });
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
    // placeholder de Kiddito marcando el pulso
    r.ellipse(cx - 12, scr.y + 170 + bounce, 24, 24, C.ORANGE, C.BLUE);
    r.rect(cx - 6, scr.y + 178 + bounce, 4, 4, C.BLUE);
    r.rect(cx + 2, scr.y + 178 + bounce, 4, 4, C.BLUE);
    // Consigna grande en el ultimo tramo del intermedio
    if (!speedup && this.stateT >= (BEATS.hub - BEATS.hubVerb) * mpb) {
      const verb = GAMES[this.session.peekNext()]?.meta.verb ?? '';
      r.rect(scr.x, scr.y + 140, scr.w, 26, C.YELLOW);
      r.frame(scr.x, scr.y + 140, scr.w, 26, C.INK);
      r.text(verb, cx, scr.y + 150, C.INK, { align: 'center' });
      return;
    }
    if (speedup) {
      if (Math.floor(beat * 2) % 2 === 0) r.text(T.speedup, cx, scr.y + 230, C.YELLOW, { align: 'center', outline: C.RED });
    } else {
      r.text(this.session.round === 0 ? T.start : T.ready, cx, scr.y + 230, C.CREAM, { align: 'center', outline: C.INK });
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
    if (!showResult && p.ctx.t < BEATS.instr * p.ctx.msPerBeat) {
      r.rect(stg.x, stg.y + 28, stg.w, 21, C.YELLOW);
      r.frame(stg.x, stg.y + 28, stg.w, 21, C.INK);
      r.text(p.mod.meta.verb, stg.x + stg.w / 2, stg.y + 35, C.INK, { align: 'center' });
    }
    // Temporizador inferior
    const bottom: Rect = { x: scr.x, y: stg.y + stg.h, w: scr.w, h: scr.y + scr.h - (stg.y + stg.h) };
    drawTimer(r, bottom, Math.min(p.ctx.t, p.ctx.totalMs), p.ctx.totalMs, p.ctx.msPerBeat, p.ctx.t >= p.ctx.totalMs);
    if (showResult && this.outcome) {
      const win = this.outcome.result === 'win';
      const cy = stg.y + stg.h / 2;
      r.rect(stg.x, cy - 14, stg.w, 28, win ? C.GREEN : C.RED);
      r.frame(stg.x, cy - 14, stg.w, 28, C.INK);
      r.text(win ? T.win : T.lose, stg.x + stg.w / 2, cy - 9, C.WHITE, { align: 'center', outline: C.INK });
      if (win) r.text(`+${this.outcome.points}`, stg.x + stg.w / 2, cy + 2, C.INK, { align: 'center' });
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
