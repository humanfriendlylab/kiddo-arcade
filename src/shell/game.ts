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
import { dim, drawTimer } from './hud';
import { display } from '../assets/fonts';
import { cartel, checkerBg, circlePoly, stageFrame, topBar } from './ui';
import { screenRect, stageRect, stageSize, type Rect } from './layout';
import { Session, type RoundOutcome } from './session';
import { BOOT, Q, menuRects, renderBoot, renderHowto, renderLoading, renderMenu, renderPower, renderTitle, type MenuItem } from './screens';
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
  /** progreso de carga de recursos (0..1); la pantalla de carga espera esto, no un tiempo fijo */
  loadProgress = 0;
  /** reloj de animacion del shell (no avanza en pausa) */
  clock = 0;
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
    if (this.state !== 'pause') this.clock += STEP_MS;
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
        if (this.stateT >= BOOT.fade) this.go(this.loadProgress >= 1 ? 'title' : 'loading');
        break;
      case 'loading':
        this.stateT += STEP_MS;
        if (this.loadProgress >= 1) this.go('title');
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
    // fuera de la pantalla 9:16 (telefonos mas largos o anchos): el mismo fondo de marca
    checkerBg(r, 0, 0, fbW, fbH, this.clock);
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
        renderLoading(r, scr, this.stateT, this.loadProgress);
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
        this.renderPlay(r, scr, stg, view === 'result');
        break;
      case 'over':
        this.renderOver(r, scr);
        break;
    }
    if (this.state === 'pause') {
      r.resetView();
      dim(r, scr, 10);
      const cx = scr.x + scr.w / 2, cy = scr.y + Math.floor(scr.h / 2);
      r.text('Pausa.', cx, cy - 34, C.WHITE, { align: 'center', font: display.at(24), outline: C.INK });
      r.text('La fila te espera.', cx, cy - 4, C.CREAM, { align: 'center', font: display.at(16), outline: C.INK });
      r.text('Tocá para seguir', cx, cy + 26, C.YELLOW, { align: 'center', font: display.at(16), outline: C.INK });
    }
  }

  private menuItems(): MenuItem[] {
    return [
      { id: 'play', label: 'Jugar' },
      { id: 'howto', label: 'Cómo se juega' },
      { id: 'sound', label: `Sonido: ${this.soundOn ? 'sí' : 'no'}` },
    ];
  }

  private renderHub(r: Renderer, scr: Rect, speedup: boolean, mpb: number): void {
    const cx = scr.x + scr.w / 2;
    const beat = this.stateT / mpb;
    const bounce = beat % 1 < 0.2 ? -2 : 0;
    checkerBg(r, scr.x, scr.y, scr.w, scr.h, this.clock);
    // tarjeta del pedido
    r.rect(scr.x + 16, scr.y + 22, scr.w - 32, 56, C.CREAM);
    r.frame(scr.x + 16, scr.y + 22, scr.w - 32, 56, C.INK);
    r.text(`Pedido ${this.session.round + 1}`, cx, scr.y + 30 + bounce, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK });
    const h = gfx.get('ui/corazon');
    for (let i = 0; i < 3; i++) r.img(h, cx - 10 + i * 10, scr.y + 64, { frame: i < this.session.lives ? 0 : 1 });
    r.text(String(this.session.score), scr.x + scr.w - 22, scr.y + 61, C.INK, { align: 'right' });
    // Quillito reacciona al ultimo pedido y marca el pulso
    const last = this.session.round === 0 ? null : this.outcome?.result;
    const alt = Math.floor(beat * 2) % 2;
    const pose = speedup ? (alt ? Q.festeja2 : Q.festeja1) : last === 'win' ? (alt ? Q.festeja2 : Q.festeja1) : last === 'lose' ? (alt ? Q.triste2 : Q.triste1) : alt ? Q.quieto2 : Q.quieto1;
    r.ellipse(cx - 24, scr.y + 262, 48, 9, C.ORANGE_DARK);
    r.img(gfx.get('characters/quillito'), cx, scr.y + 265 + bounce, { frame: pose });
    // Consigna grande en el ultimo tramo del intermedio
    const verbAt = (BEATS.hub - BEATS.hubVerb) * mpb;
    if (!speedup && this.stateT >= verbAt) {
      const verb = GAMES[this.session.peekNext()]?.meta.verb ?? '';
      cartel(r, cx, scr.y + 128, verb, this.stateT - verbAt, mpb);
      return;
    }
    if (speedup) cartel(r, cx, scr.y + 128, 'Hora pico!', this.stateT, mpb);
    else r.text(this.session.round === 0 ? 'Dale, arrancamos.' : 'Atento...', cx, scr.y + 120, C.WHITE, { align: 'center', font: display.at(20), outline: C.INK });
  }

  private renderPlay(r: Renderer, scr: Rect, stg: Rect, showResult: boolean): void {
    const p = this.play;
    if (!p) return;
    const lost = showResult && this.outcome?.result === 'lose';
    r.resetView();
    checkerBg(r, scr.x, scr.y, scr.w, scr.h, this.clock);
    topBar(r, scr, this.session.lives, this.session.round + (showResult ? 0 : 1), lost, this.clock);
    // Escenario del microjuego; entra con un iris desde el centro (~0,25 s, medido en WarioWare)
    const IRIS = 250;
    const iris = !showResult && p.ctx.t < IRIS;
    r.setView(stg.x, stg.y, stg.w, stg.h);
    if (iris) r.pushMask({ poly: circlePoly(stg.w / 2, stg.h / 2, 8 + (Math.hypot(stg.w, stg.h) / 2) * (p.ctx.t / IRIS)) });
    p.game.render(r);
    if (iris) r.popMask();
    r.resetView();
    stageFrame(r, stg);
    // Consigna: sigue el cartel del intermedio durante el primer beat y se va de golpe
    if (!showResult && p.ctx.t < BEATS.instr * p.ctx.msPerBeat) cartel(r, stg.x + stg.w / 2, stg.y + 40, p.mod.meta.verb, 1000 + p.ctx.t, p.ctx.msPerBeat);
    // Temporizador inferior
    const bottom: Rect = { x: scr.x, y: stg.y + stg.h + 5, w: scr.w, h: scr.y + scr.h - (stg.y + stg.h + 5) };
    drawTimer(r, bottom, Math.min(p.ctx.t, p.ctx.totalMs), p.ctx.totalMs, p.ctx.msPerBeat, p.ctx.t >= p.ctx.totalMs);
    if (showResult && this.outcome?.result === 'win') {
      r.text(`+${this.outcome.points}`, stg.x + stg.w - 6, stg.y + 6, C.YELLOW, { align: 'right', font: display.at(16), outline: C.INK });
    }
  }

  private renderOver(r: Renderer, scr: Rect): void {
    const cx = scr.x + scr.w / 2;
    checkerBg(r, scr.x, scr.y, scr.w, scr.h, this.clock);
    r.rect(scr.x + 16, scr.y + 40, scr.w - 32, 96, C.CREAM);
    r.frame(scr.x + 16, scr.y + 40, scr.w - 32, 96, C.INK);
    r.text('Uh. Otra vuelta?', cx, scr.y + 52, C.ORANGE, { align: 'center', font: display.at(20), outline: C.INK });
    r.text(`${this.session.score} puntos`, cx, scr.y + 84, C.INK, { align: 'center', font: display.at(20) });
    r.text('SOLO EN KIDDO.', cx, scr.y + 116, C.BLUE, { align: 'center' });
    r.img(gfx.get('characters/quillito'), cx, scr.y + 265, { frame: Math.floor(this.stateT / 428) % 2 ? Q.triste2 : Q.triste1 });
    if (this.stateT > 800 && Math.floor(this.stateT / 450) % 2 === 0) r.text('Tocá para reintentar', cx, scr.y + 280, C.WHITE, { align: 'center', font: display.at(16), outline: C.INK });
  }
}
