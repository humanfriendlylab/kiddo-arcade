// Shell: maquina de estados de la partida. Todo el tiempo del shell se mide en
// beats al BPM de la velocidad actual (como WarioWare: acelerar = subir el tempo).
//   power -> boot (Kiddtendo) -> loading -> title -> menu -> hub -> play -> result
//   -> (speedup) -> hub ... -> (iniciales -> ranking | over) -> hub | menu
//   pause puede interrumpir hub / play / result / speedup y retoma exacto (o vuelve al menu).
// Transiciones: el intermedio muestra el proximo microjuego en una ventanilla que hace
// zoom hasta ser el escenario; al terminar, el escenario se achica girando (zoom out).
import type { Drawable, Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { GestureRecognizer, offsetFrame, type InputFrame, type RawEvent } from '../engine/input';
import { STEP_MS } from '../engine/loop';
import { Rng } from '../engine/rng';
import type { Microgame, MicrogameCtx, MicrogameModule, Result, Speed } from '../engine/types';
import { GAMES, GAME_IDS } from '../games/registry';
import { dim, drawTimer } from './hud';
import { display } from '../assets/fonts';
import { bake, capture, cartel, checkerBg, drawLives, inRect, irisOut, pauseRect, stageFrame, topBar, uiClock } from './ui';
import { screenRect, stageRect, stageSize, type Rect } from './layout';
import { Session, SPEED_BPM, type RoundOutcome } from './session';
import { Tutorial } from './tutorial';
import {
  BOOT, HF, LOGO_Y, Q, renderPresenta, menuRects, nameRects, overRects, pauseRects, rankingRects, renderBoot, renderLoading, renderMenu,
  renderNameEntry, renderOver, renderPause, renderPower, renderRanking, renderTitle, panel, type MenuItem,
} from './screens';
import { cycleChar, insertRank, loadRank, rankPosition, saveRank, type RankEntry } from './ranking';
import { gfx } from '../assets/gfx';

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
  extra = 0;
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
  resolve(r: Result, bonus01 = 0, extraPoints = 0) {
    if (this.result) return;
    this.result = r;
    this.bonus = bonus01;
    this.extra = Math.max(0, Math.round(extraPoints));
    this.resolvedAt = this.t;
  }
  sfx(id: string) { this.sfxFn(id); }
  loop(id: string, on: boolean) { this.loopFn(id, on); }
}

export type StateName =
  | 'power' | 'boot' | 'hf' | 'loading' | 'title' | 'menu' | 'tutorial' | 'ranking' | 'iniciales'
  | 'hub' | 'play' | 'result' | 'speedup' | 'over' | 'pause';
const NO_PAUSE: StateName[] = ['power', 'boot', 'hf', 'loading', 'title', 'menu', 'ranking', 'iniciales', 'over', 'pause'];

/**
 * Duraciones en beats. Referencia medida (docs/research/REFERENCIAS_VIDEO.md):
 * la consigna aparece grande al final del intermedio (~1,2 beats antes del juego)
 * y queda 1 beat superpuesta al juego ya activo.
 */
export const BEATS = { hub: 4, hubVerb: 1.25, zoom: 0.6, instr: 1, afterResolve: 2, result: 3, speedup: 4 };
/** ms de las transiciones del shell: pantalla que se va girando y escenario que se achica. */
const SCREEN_TRANS_MS = 300, ZOOM_OUT_MS = 320;
/** Apertura: el titulo se abre en un iris desde el logo. */
const IRIS_MS = 560;
/** Ventanilla del intermedio: escala y centro (relativo a la pantalla) del proximo microjuego. */
const PREVIEW = { scale: 0.45, dx: -22, y: 190 };

const easeOutBack = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));

type Round = { id: string; mod: MicrogameModule; game: Microgame; ctx: PlayCtx };

export class Shell {
  state: StateName = 'power';
  stateT = 0;
  session: Session;
  play: Round | null = null;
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
  /** ranking local (top 10) */
  rank: RankEntry[] = loadRank();
  private rankPos: number | null = null;
  private rankFromGame = false;
  private name = ['A', 'A', 'A'];
  private pressedBtn = -1;
  private pressedName: string | null = null;
  private chimed = false;
  private paused: { state: StateName; t: number } | null = null;
  private rng: Rng;
  private firstInputMs: number | null = null;
  /** proximo microjuego ya creado (para la ventanilla del intermedio) y su vista previa */
  private next: (Round & { preview: Drawable | null }) | null = null;
  /** ultimo cuadro del escenario (se achica al salir del resultado) */
  private stageShot: Drawable | null = null;
  private zoomOut: Drawable | null = null;
  /** transicion de pantalla: se captura el cuadro anterior en el proximo render */
  private trans: { img: Drawable | null; t: number; iris: boolean } | null = null;
  /** Ya sono el "ding" de la presentacion de Human Friendly. */
  private hfDing = false;
  /** El menu viene del titulo: arranca con el salto de Kiddito (sin transicion de pantalla). */
  private menuFromTitle = false;
  /** tutorial en curso ("Como jugar") */
  private tut: Tutorial | null = null;
  private tutRounds = 0;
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

  /**
   * Cambia de estado. `screenTrans`: la pantalla anterior se va girando y achicandose;
   * 'iris': la nueva se abre en un circulo desde el logo del titulo (apertura del juego).
   */
  private go(s: StateName, screenTrans: boolean | 'iris' = false): void {
    // del titulo al menu no hay transicion de pantalla: Kiddito salta a su lugar (renderMenu)
    this.menuFromTitle = this.state === 'title' && s === 'menu';
    this.zoomOut = this.state === 'result' && this.stageShot ? this.stageShot : null;
    if (this.state !== 'result') this.stageShot = null;
    this.state = s;
    this.stateT = 0;
    this.pressedBtn = -1;
    this.pressedName = null;
    if (screenTrans) this.trans = { img: null, t: 0, iris: screenTrans === 'iris' };
  }

  /** Corta la partida en curso (volver al menu). */
  private abandon(): void {
    this.onStopLoops();
    this.play?.game.dispose?.();
    this.next?.game.dispose?.();
    this.play = null;
    this.next = null;
    this.paused = null;
    this.stageShot = null;
    this.tut?.dispose();
    this.tut = null;
  }

  /** Estado del tutorial para tests y depuracion. */
  tutorialInfo(): { lesson: number; phase: string; page: number; pages: number; game: string | null; result: Result | null; choices: boolean } | null {
    const u = this.tut;
    return u && { lesson: u.lesson, phase: u.phase, page: u.page, pages: u.pages().length, game: u.current?.id ?? null, result: u.round?.ctx.result ?? null, choices: u.choicesOn() };
  }

  /** "Como jugar": Kiddito explica y se prueba cada microjuego sin reloj. */
  private startTutorial(): void {
    this.abandon();
    this.tut = new Tutorial(
      (id, beats) => this.makeRound(id, 0, beats, this.rng.fork(0x7e7 + (this.tutRounds++))),
      (s) => this.onSfx(s),
      () => this.onStopLoops(),
    );
    this.go('tutorial', true);
  }

  /** Microjuego listo para correr (sin el shell de la partida). `beats` null = su duracion normal. */
  private makeRound(id: string, speed: Speed, beats: number | null, rng: Rng): Round {
    const mod = GAMES[id];
    if (!mod) throw new Error(`Microjuego desconocido: ${id}`);
    const ctx = new PlayCtx(stageSize(this.opts.coreW), rng, speed, SPEED_BPM[speed], beats ?? mod.meta.beats, (s) => this.onSfx(s, id), (s, on) => this.onLoop(s, on, id));
    return { id, mod, game: mod.create(ctx), ctx };
  }

  private startGame(): void {
    this.abandon();
    this.session = this.newSession();
    this.outcome = null;
    this.go('hub', true);
  }

  pause(): void {
    if (NO_PAUSE.includes(this.state)) return;
    this.paused = { state: this.state, t: this.stateT };
    this.onStopLoops();
    this.state = 'pause';
    this.pressedBtn = -1;
  }

  tick(raws: RawEvent[], stage: Rect, scr: Rect = stage): void {
    const input = this.gestures.process(raws, STEP_MS);
    const press = input.events.find((e) => e.type === 'press');
    const pressed = !!press;
    const tap = input.events.find((e) => e.type === 'tap');
    const mpb = this.msPerBeat;
    this.fade = null;
    if (this.state !== 'pause') this.clock += STEP_MS;
    if (this.trans) { this.trans.t += STEP_MS; if (this.trans.t >= (this.trans.iris ? IRIS_MS : SCREEN_TRANS_MS)) this.trans = null; }
    const MUSIC: StateName[] = ['title', 'menu', 'tutorial', 'ranking', 'iniciales', 'hub', 'play', 'result', 'speedup'];
    this.musicOn = MUSIC.includes(this.state);
    if (this.musicOn) this.musicBeat += STEP_MS / (['title', 'menu', 'tutorial', 'ranking', 'iniciales'].includes(this.state) ? 60000 / 140 : mpb);
    /** boton presionado (para dibujarlo hundido) y boton tocado en este cuadro */
    const buttons = (rects: Rect[], onTap: (i: number) => void, onPress = false) => {
      const hit = (x: number, y: number) => rects.findIndex((b) => inRect(b, x, y));
      this.pressedBtn = input.pointer.down ? hit(input.pointer.downX, input.pointer.downY) : -1;
      const ev = onPress ? press : tap;
      if (ev) { const i = hit(ev.x, ev.y); if (i >= 0) { this.onSfx('select'); onTap(i); } }
    };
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
        // corte seco (destello blanco) a la presentacion de Human Friendly
        if (this.stateT >= BOOT.fade) { this.hfDing = false; this.go('hf'); }
        break;
      case 'hf':
        this.stateT += STEP_MS;
        if (!this.hfDing && this.stateT >= HF.built) {
          this.hfDing = true;
          this.onSfx('presenta');
        }
        // se puede saltear con un toque; sin fundido plano: el titulo se abre en un iris
        if (this.stateT >= HF.end || (tap && this.stateT > 300)) this.go(this.loadProgress >= 1 ? 'title' : 'loading', 'iris');
        break;
      case 'loading':
        this.stateT += STEP_MS;
        if (this.loadProgress >= 1) this.go('title', 'iris');
        break;
      case 'title':
        this.stateT += STEP_MS;
        if (tap) { this.onSfx('select'); this.go('menu'); }
        break;
      case 'menu':
        this.stateT += STEP_MS;
        buttons(menuRects(scr), (i) => {
          const id = this.menuItems()[i].id;
          if (id === 'play') this.startGame();
          else if (id === 'ranking') { this.rankPos = null; this.rankFromGame = false; this.go('ranking', true); }
          else if (id === 'howto') this.startTutorial();
          else { this.soundOn = !this.soundOn; this.onSoundToggle(this.soundOn); }
        });
        break;
      case 'tutorial': {
        this.stateT += STEP_MS;
        if (press && inRect(pauseRect(scr), press.x, press.y)) { this.pause(); break; }
        const act = this.tut ? this.tut.tick(input, scr, stage) : 'menu';
        if (act === 'play') this.startGame();
        else if (act === 'menu') { this.abandon(); this.go('menu', true); }
        break;
      }
      case 'ranking':
        this.stateT += STEP_MS;
        buttons(rankingRects(scr, this.rankFromGame), (i) => {
          if (this.rankFromGame && i === 0) this.startGame();
          else { this.abandon(); this.go('menu', true); }
        });
        break;
      case 'iniciales': {
        this.stateT += STEP_MS;
        const R = nameRects(scr);
        const which = (x: number, y: number): string | null => {
          for (let i = 0; i < 3; i++) { if (inRect(R.up[i], x, y)) return `u${i}`; if (inRect(R.down[i], x, y)) return `d${i}`; }
          return inRect(R.ok, x, y) ? 'ok' : null;
        };
        this.pressedName = input.pointer.down ? which(input.pointer.downX, input.pointer.downY) : null;
        // las flechas responden al apoyar el dedo (rapido para pasar letras); Listo al soltar
        if (press) { const w = which(press.x, press.y); if (w && w !== 'ok') { const i = Number(w[1]); this.name[i] = cycleChar(this.name[i], w[0] === 'u' ? 1 : -1); this.onSfx('tick'); } }
        if (tap && which(tap.x, tap.y) === 'ok') {
          this.onSfx('select');
          const name = this.name.join('');
          const res = insertRank(this.rank, { name, score: this.session.score, orders: this.session.round, at: Date.now() });
          this.rank = res.list;
          this.rankPos = res.pos;
          saveRank(this.rank);
          this.rankFromGame = true;
          this.go('ranking', true);
        }
        break;
      }
      case 'pause':
        if (!this.paused) break;
        buttons(pauseRects(scr), (i) => {
          if (i === 0) { this.state = this.paused!.state; this.stateT = this.paused!.t; this.paused = null; this.pressedBtn = -1; }
          else { this.abandon(); this.go('menu', true); }
        }, true);
        break;
      case 'hub': {
        this.stateT += STEP_MS;
        // la ventanilla necesita el proximo microjuego ya creado
        if (!this.next && this.stateT >= (BEATS.hub - BEATS.hubVerb) * mpb) this.prepareRound();
        if (this.stateT >= BEATS.hub * mpb) this.startRound();
        break;
      }
      case 'play':
        if (press && inRect(pauseRect(scr), press.x, press.y)) { this.pause(); break; }
        this.tickPlay(offsetFrame(input, stage.x, stage.y));
        break;
      case 'result':
        if (press && inRect(pauseRect(scr), press.x, press.y)) { this.pause(); break; }
        this.stateT += STEP_MS;
        if (this.stateT >= BEATS.result * mpb) {
          if (this.outcome?.gameOver) {
            this.onSfx('gameover');
            this.rankPos = rankPosition(this.rank, this.session.score);
            if (this.rankPos !== null) { this.name = ['A', 'A', 'A']; this.go('iniciales'); }
            else this.go('over');
          } else if (this.outcome?.speedUp) { this.onSfx('speedup'); this.go('speedup'); }
          else this.go('hub');
        }
        break;
      case 'speedup':
        this.stateT += STEP_MS;
        if (this.stateT >= BEATS.speedup * mpb) this.go('hub');
        break;
      case 'over':
        this.stateT += STEP_MS;
        if (this.stateT > 500) buttons(overRects(scr), (i) => {
          if (i === 0) this.startGame();
          else if (i === 1) { this.rankPos = null; this.rankFromGame = true; this.go('ranking', true); }
          else { this.abandon(); this.go('menu', true); }
        }, true);
        break;
    }
  }

  /** Crea el proximo microjuego (sin correrlo) para mostrarlo en la ventanilla del intermedio. */
  private prepareRound(): void {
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
    this.next = { id, mod, game: mod.create(ctx), ctx, preview: null };
  }

  private startRound(): void {
    if (!this.next) this.prepareRound();
    const { id, mod, game, ctx } = this.next!;
    this.next = null;
    this.play?.game.dispose?.();
    this.play = { id, mod, game, ctx };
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
    const o = this.session.record(result, ctx.bonus, ctx.extra);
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
    // el framebuffer todavia tiene el cuadro anterior: es la pantalla que se va
    if (this.trans && !this.trans.img) this.trans.img = this.trans.iris ? capture(r, 0, 0, fbW, fbH) : capture(r, scr.x, scr.y, scr.w, scr.h);
    // fuera de la pantalla 9:16 (telefonos mas largos o anchos): el mismo fondo de marca
    uiClock.t = this.clock;
    checkerBg(r, 0, 0, fbW, fbH);
    r.rect(scr.x, scr.y, scr.w, scr.h, C.INK);

    const view = this.state === 'pause' ? this.paused!.state : this.state;
    const t = this.state === 'pause' ? this.paused!.t : this.stateT;
    switch (view) {
      case 'power':
        renderPower(r, scr, t, false);
        break;
      case 'boot':
        if (t < 150) renderPower(r, scr, t, true);
        else renderBoot(r, scr, t - 150);
        break;
      case 'hf':
        renderPresenta(r, scr, t);
        break;
      case 'loading':
        renderLoading(r, scr, t, this.loadProgress);
        break;
      case 'title':
        renderTitle(r, scr, t, 60000 / 140, true);
        break;
      case 'menu':
        renderMenu(r, scr, t, this.menuItems(), this.pressedBtn, this.menuFromTitle);
        break;
      case 'tutorial':
        this.tut?.render(r, scr, stg, this.clock);
        break;
      case 'ranking':
        renderRanking(r, scr, t, this.rank, this.rankPos, this.rankFromGame, this.pressedBtn);
        break;
      case 'iniciales':
        renderNameEntry(r, scr, t, this.name.join(''), this.session.score, this.rankPos ?? 0, this.pressedName);
        break;
      case 'hub':
      case 'speedup':
        this.renderHub(r, scr, stg, view === 'speedup', mpb, t);
        break;
      case 'play':
      case 'result':
        this.renderPlay(r, scr, stg, view === 'result');
        break;
      case 'over':
        renderOver(r, scr, t, this.session.score, this.session.round, this.pressedBtn);
        break;
    }
    // el ultimo cuadro del microjuego se achica girando hacia el intermedio / fin
    if (this.zoomOut && t < ZOOM_OUT_MS && ['hub', 'speedup', 'over', 'iniciales'].includes(view)) {
      const k = easeInOut(t / ZOOM_OUT_MS);
      r.resetView();
      r.imgX(this.zoomOut, stg.x + stg.w / 2, stg.y + stg.h / 2 + Math.round(k * 30), { sx: 1 - k * 0.98, sy: 1 - k * 0.98, rot: k * 1.4 });
    }
    if (this.state === 'pause') {
      r.resetView();
      dim(r, { x: 0, y: 0, w: fbW, h: fbH });
      renderPause(r, scr, this.pressedBtn);
    }
    // transicion de pantalla: la anterior se achica girando sobre la nueva
    if (this.trans?.img && this.trans.iris) {
      // iris: la pantalla anterior queda afuera de un circulo que crece desde el logo
      const k = clamp01(this.trans.t / IRIS_MS), cx = scr.x + scr.w / 2, cy = scr.y + LOGO_Y;
      const far = Math.hypot(Math.max(cx, fbW - cx), Math.max(cy, fbH - cy)) + 4;
      r.resetView();
      irisOut(r, this.trans.img, cx, cy, far * k ** 1.7);
    } else if (this.trans?.img) {
      const k = easeInOut(clamp01(this.trans.t / SCREEN_TRANS_MS));
      r.resetView();
      r.imgX(this.trans.img, scr.x + scr.w / 2, scr.y + scr.h / 2, { sx: 1 - k, sy: 1 - k, rot: -k * 1.2 });
    }
  }

  private menuItems(): MenuItem[] {
    return [
      { id: 'play', label: 'Jugar' },
      { id: 'ranking', label: '    Ranking' },
      { id: 'howto', label: 'Cómo jugar' },
      { id: 'sound', label: `Sonido: ${this.soundOn ? 'sí' : 'no'}` },
    ];
  }

  private renderHub(r: Renderer, scr: Rect, stg: Rect, speedup: boolean, mpb: number, t: number): void {
    const cx = scr.x + scr.w / 2;
    const beat = t / mpb;
    const bounce = beat % 1 < 0.2 ? -2 : 0;
    checkerBg(r, scr.x, scr.y, scr.w, scr.h);
    // tarjeta del pedido: cae al empezar el intermedio
    const drop = Math.round((1 - easeOutBack(clamp01(t / 300))) * -70);
    panel(r, scr.x + 16, scr.y + 10 + drop, scr.w - 32, 60);
    r.text(`Pedido ${this.session.round + 1}`, cx, scr.y + 18 + drop + bounce, C.ORANGE, { align: 'center', font: display.at(24), outline: C.INK, maxW: scr.w - 24 });
    const lostNow = this.outcome?.result === 'lose' && this.session.round > 0 && !speedup ? t : null;
    drawLives(r, scr.x + 30, scr.y + 60 + drop, this.session.lives, lostNow);
    r.text(String(this.session.score), scr.x + scr.w - 26, scr.y + 50 + drop, C.INK, { align: 'right', font: display.at(16) });
    const verbAt = (BEATS.hub - BEATS.hubVerb) * mpb;
    const zoomAt = (BEATS.hub - BEATS.zoom) * mpb;
    const showNext = !speedup && t >= verbAt && this.next;
    // Kiddito reacciona al ultimo pedido; cuando aparece la ventanilla se corre y la señala
    const last = this.session.round === 0 ? null : this.outcome?.result;
    const alt = Math.floor(beat * 2) % 2;
    let pose: number = speedup ? (alt ? Q.festeja2 : Q.festeja1) : last === 'win' ? (alt ? Q.festeja2 : Q.festeja1) : last === 'lose' ? (alt ? Q.triste2 : Q.triste1) : alt ? Q.quieto2 : Q.quieto1;
    let qx = cx;
    if (showNext) {
      const k = easeOutBack(clamp01((t - verbAt) / 180));
      qx = Math.round(cx + k * 52);
      pose = Q.senala;
    }
    r.ellipse(qx - 24, scr.y + 262, 48, 9, C.ORANGE_DARK);
    r.img(gfx.get('characters/kiddito'), qx, scr.y + 265 + bounce, { frame: pose, flipX: showNext ? true : false });
    if (showNext && this.next) {
      // ventanilla con el primer cuadro del proximo microjuego
      if (!this.next.preview) this.next.preview = bake(stg.w, stg.h, stg.w >> 1, stg.h >> 1, (rr) => this.next!.game.render(rr));
      const pop = easeOutBack(clamp01((t - verbAt) / 200));
      const z = easeInOut(clamp01((t - zoomAt) / (BEATS.zoom * mpb)));
      const s0 = PREVIEW.scale * pop;
      const s = s0 + (1 - s0) * z;
      const px = cx + PREVIEW.dx + (stg.x + stg.w / 2 - (cx + PREVIEW.dx)) * z;
      const py = scr.y + PREVIEW.y + (stg.y + stg.h / 2 - (scr.y + PREVIEW.y)) * z;
      if (s > 0.05) {
        const w = Math.round(stg.w * s), h = Math.round(stg.h * s);
        const fx = Math.round(px - w / 2), fy = Math.round(py - h / 2);
        // marco blanco que termina siendo el marco del escenario
        r.rect(fx - 6, fy - 6, w + 12, h + 12, C.INK);
        r.rect(fx - 5, fy - 5, w + 10, h + 10, C.WHITE);
        r.imgX(this.next.preview, px, py, { sx: s, sy: s });
      }
      // la consigna acompaña a la ventanilla y termina donde sigue durante el juego
      const cy = scr.y + 116 + (stg.y + 40 - (scr.y + 116)) * z;
      cartel(r, cx, Math.round(cy), this.next.mod.meta.verb, t - verbAt, mpb);
      return;
    }
    if (speedup) cartel(r, cx, scr.y + 128, 'Hora pico!', t, mpb);
    else r.text(this.session.round === 0 ? 'Arrancamos.' : 'Otro pedido.', cx, scr.y + 112, C.WHITE, { align: 'center', font: display.at(20), outline: C.INK, maxW: scr.w - 10 });
  }

  private renderPlay(r: Renderer, scr: Rect, stg: Rect, showResult: boolean): void {
    const p = this.play;
    if (!p) return;
    const lostAge = showResult && this.outcome?.result === 'lose' ? this.stateT : null;
    r.resetView();
    checkerBg(r, scr.x, scr.y, scr.w, scr.h);
    topBar(r, scr, this.session.lives, this.session.round + (showResult ? 0 : 1), lostAge);
    // Escenario del microjuego (entra con el zoom de la ventanilla del intermedio)
    r.setView(stg.x, stg.y, stg.w, stg.h);
    p.game.render(r);
    r.resetView();
    stageFrame(r, stg);
    if (showResult) this.stageShot = capture(r, stg.x - 6, stg.y - 6, stg.w + 12, stg.h + 12);
    // Consigna: sigue el cartel del intermedio durante el primer beat y se va de golpe
    if (!showResult && p.ctx.t < BEATS.instr * p.ctx.msPerBeat) cartel(r, stg.x + stg.w / 2, stg.y + 40, p.mod.meta.verb, 1000 + p.ctx.t, p.ctx.msPerBeat);
    // Temporizador inferior
    const bottom: Rect = { x: scr.x, y: stg.y + stg.h + 5, w: scr.w, h: scr.y + scr.h - (stg.y + stg.h + 5) };
    drawTimer(r, bottom, Math.min(p.ctx.t, p.ctx.totalMs), p.ctx.totalMs, p.ctx.msPerBeat, p.ctx.t >= p.ctx.totalMs);
    if (showResult && this.outcome?.result === 'win') {
      const k = clamp01(this.stateT / 250);
      r.text(`+${this.outcome.points}`, stg.x + stg.w - 6, stg.y + 6 - Math.round(easeOutBack(k) * 4), C.YELLOW, { align: 'right', font: display.at(20), outline: C.INK });
    }
  }
}
