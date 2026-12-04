// Tutorial ("Cómo jugar"): Kiddito explica cada microjuego con globos de texto y el
// jugador lo prueba sin reloj, las veces que quiera. Se puede pasar al siguiente en
// cualquier momento, pedir ayuda (vuelve a explicar) y pausar / volver al menu como en
// la partida (eso lo maneja el shell). No suma puntos ni toca vidas ni ranking.
//
//   talk (globos de la leccion) -> play (practica) -> react (Kiddito comenta) -> play | talk siguiente
//   ... ultima leccion -> outro (cierre) -> Jugar | Menu
import type { Renderer } from '../engine/fb';
import { C } from '../engine/palette';
import { STEP_MS } from '../engine/loop';
import { emptyFrame, offsetFrame, type GestureEvent, type InputFrame } from '../engine/input';
import type { Microgame, MicrogameModule, Result } from '../engine/types';
import { display } from '../assets/fonts';
import { gfx } from '../assets/gfx';
import { button, cartel, checkerBg, inRect, stageFrame, sunburst } from './ui';
import { dim } from './hud';
import { panel, Q } from './screens';
import type { Rect } from './layout';

export interface Lesson {
  id: string;
  /** globos de Kiddito antes de probar (cada uno es una "pagina") */
  lines: string[];
  /** consejo cuando sale mal */
  tip: string;
  /** el tiempo es parte de la mecanica (se juzga al terminar): se juega con su duracion normal */
  timed?: boolean;
}

export const INTRO = ['Hola! Soy Kiddito.', 'Te muestro cómo se juega cada pedido.', 'Acá no corre el reloj: probá tranqui, las veces que quieras.'];

export const LESSONS: Lesson[] = [
  { id: 'al-palito', lines: ['El aro de cebolla va y viene de un lado al otro.', 'Tocá cuando quede justo frente al palito.', 'Tenés 3 aros. Cada uno que embocás de más suma puntos.'], tip: 'Esperá a que apunte al palito y recién ahí tocá.' },
  { id: 'sale-esa', lines: ['Leé el ticket.', 'Tocá la burger que pide. Si son varios pedidos, hacelos todos.'], tip: 'Mirá bien el nombre del ticket.' },
  { id: 'fachero', lines: ['Arrastrá los lentes con el dedo.', 'Soltalos justo sobre mis ojos. Fachero!'], tip: 'Soltalos en el círculo punteado.' },
  { id: 'envuelta', lines: ['Doblá el papel deslizando el dedo.', 'Primero la solapa que brilla: deslizá hacia donde se cierra.'], tip: 'Seguí las flechitas de la solapa que brilla.' },
  { id: 'hasta-ahi', lines: ['Mantené apretado para llenar el vaso.', 'Soltá cuando llegue a la franja. Si rebalsa, se pierde.'], tip: 'Soltá un poquito antes: la bebida sigue cayendo.' },
  { id: 'en-que-bolsa', lines: ['Mirá bien qué burger va en cada bolsa.', 'Después se cierran: tocá la bolsa que te piden.'], tip: 'Acordate del lugar de cada burger.' },
  { id: 'en-su-punto', lines: ['Deslizá hacia abajo para meter la canasta.', 'Cuando las papas estén doradas, deslizá hacia arriba.'], tip: 'Mirá el color de las papas, no las saques crudas.' },
  { id: 'corta-papas', lines: ['Tocá rápido para cortar la papa.', 'Cada 4 cortes sale una papa lista.', 'Esta sí tiene tiempo: cortá todas las que pide la comanda.'], tip: 'Tocá más rápido, sin parar.', timed: true },
  { id: 'vuelta-justa', lines: ['Esperá que la carne se dore.', 'Tocá cuando la barra esté en la zona dorada.', 'Esta sí tiene tiempo: si esperás de más, se quema.'], tip: 'Ni muy temprano ni muy tarde: en la zona dorada.', timed: true },
  { id: 'dale-sabor', lines: ['Mové el salero de un lado al otro.', 'Las tres papas tienen que tener sal, sin pasarte.', 'Esta sí tiene tiempo: se mira cómo quedó al final.'], tip: 'Repartí la sal parejo entre las tres.', timed: true },
];

export const OUTRO = [
  'Listo! Ya sabés jugar.',
  'En el juego de verdad, hacé lo que dice el cartel antes de que llegue a la campana.',
  'Cada error se come una burger. Tenés 3.',
  'Cada 3 pedidos viene la hora pico: todo más rápido. A jugar!',
];

const WIN_LINES = ['Bien ahí!', 'Eso! Así se hace.', 'Crack!'];

/** Beats de practica "libre": tanto tiempo que no cuenta (unos 4 minutos a 140 BPM). */
export const FREE_BEATS = 600;
/** ms por letra del globo (efecto maquina de escribir). */
export const TYPE_MS = 28;
/** beats entre que se resuelve el microjuego y el comentario de Kiddito (se ve la palabra del resultado). */
const REACT_BEATS = 1.5;

export type TutPhase = 'talk' | 'play' | 'react' | 'outro';

/** Lo minimo del contexto de juego que usa el tutorial (lo arma el shell). */
export interface TutCtx {
  t: number;
  readonly msPerBeat: number;
  readonly totalMs: number;
  readonly result: Result | null;
  readonly resolvedAt: number | null;
  resolve(r: Result, bonus01?: number): void;
}
export interface TutRound { mod: MicrogameModule; game: Microgame; ctx: TutCtx }

export type TutAction = 'menu' | 'play' | null;

/** Lugar de cada cosa en la pantalla del tutorial. */
export function tutLayout(scr: Rect, stg: Rect) {
  const bottom = scr.y + scr.h;
  const barY = Math.min(stg.y + stg.h + 7, bottom - 31);
  const cx = scr.x + 72, cw = scr.w - 80;
  return {
    /** pies de Kiddito (abajo a la izquierda, delante del escenario) */
    kid: { x: scr.x + 34, y: bottom - 3 },
    /** globo a todo el ancho, arriba de Kiddito (la colita baja hasta su cabeza) */
    bubble: { x: scr.x + 10, w: scr.w - 20, bottom: bottom - 72 },
    /** practica: Ayuda (izquierda) y Siguiente (derecha) */
    help: { x: scr.x + 8, y: barY, w: 66, h: 26 },
    skip: { x: scr.x + scr.w - 104, y: barY, w: 96, h: 26 },
    /** comentario y cierre: dos botones apilados al lado de Kiddito */
    choices: [{ x: cx, y: bottom - 64, w: cw, h: 26 }, { x: cx, y: bottom - 33, w: cw, h: 26 }],
  };
}

export class Tutorial {
  lesson = 0;
  phase: TutPhase = 'talk';
  /** pagina del globo */
  page = 0;
  /** ms desde que empezo la pagina actual (o la practica) */
  phaseT = 0;
  round: TutRound | null = null;
  attempts = 0;
  wins = 0;
  /** boton hundido (para dibujar) */
  pressed = -1;
  /** el gesto empezo fuera del escenario: es de la interfaz, no del microjuego */
  private uiGesture = false;

  constructor(
    private newRound: (id: string, beats: number | null) => TutRound,
    private sfx: (id: string) => void,
    private stopLoops: () => void,
  ) {
    this.load(0);
  }

  get current(): Lesson | null {
    return LESSONS[this.lesson] ?? null;
  }

  /** Paginas del globo en la fase actual. */
  pages(): string[] {
    const l = this.current;
    if (this.phase === 'outro' || !l) return OUTRO;
    if (this.phase === 'react') {
      const r = this.round?.ctx.result;
      return [r === 'win' ? WIN_LINES[this.wins % WIN_LINES.length] : `Casi. ${l.tip}`];
    }
    return this.lesson === 0 ? [...INTRO, ...l.lines] : l.lines;
  }

  /** Letras visibles de la pagina actual. */
  typed(): number {
    return Math.floor(this.phaseT / TYPE_MS);
  }

  pageDone(): boolean {
    return this.typed() >= (this.pages()[this.page] ?? '').length;
  }

  /** En el comentario y el cierre, los botones aparecen con la ultima pagina escrita. */
  choicesOn(): boolean {
    return (this.phase === 'react' || this.phase === 'outro') && this.page === this.pages().length - 1 && this.pageDone();
  }

  dispose(): void {
    this.stopLoops();
    this.round?.game.dispose?.();
    this.round = null;
  }

  private load(i: number): void {
    this.dispose();
    this.lesson = i;
    const l = this.current;
    if (!l) { this.phase = 'outro'; this.page = 0; this.phaseT = 0; return; }
    this.round = this.newRound(l.id, l.timed ? null : FREE_BEATS);
    this.phase = 'talk';
    this.page = 0;
    this.phaseT = 0;
  }

  private restart(): void {
    const l = this.current!;
    this.dispose();
    this.round = this.newRound(l.id, l.timed ? null : FREE_BEATS);
    this.phase = 'play';
    this.phaseT = 0;
  }

  /** Un paso de 1/60 s. Devuelve lo que el shell tiene que hacer (volver al menu, jugar). */
  tick(input: InputFrame, scr: Rect, stg: Rect): TutAction {
    const press = input.events.find((e) => e.type === 'press');
    const tap = input.events.find((e) => e.type === 'tap');
    const L = tutLayout(scr, stg);
    const hit = (rects: Rect[], e: GestureEvent | undefined) => (e ? rects.findIndex((b) => inRect(b, e.x, e.y)) : -1);
    this.phaseT += STEP_MS;

    if (this.phase === 'play') {
      const rects = [L.help, L.skip];
      this.pressed = input.pointer.down ? rects.findIndex((b) => inRect(b, input.pointer.downX, input.pointer.downY)) : -1;
      if (press && !inRect(stg, press.x, press.y)) this.uiGesture = true;
      const b = hit(rects, tap);
      if (b >= 0 && this.uiGesture) {
        this.sfx('select');
        this.uiGesture = false;
        if (b === 0) { this.dispose(); this.round = this.newRound(this.current!.id, this.current!.timed ? null : FREE_BEATS); this.phase = 'talk'; this.page = 0; this.phaseT = 0; }
        else this.load(this.lesson + 1);
        return null;
      }
      const p = this.round!;
      const gi = this.uiGesture ? emptyFrame() : offsetFrame(input, stg.x, stg.y);
      if (!input.pointer.down && !press) this.uiGesture = false;
      if (!p.ctx.result) p.game.update(gi);
      if (!p.ctx.result && p.ctx.t >= p.ctx.totalMs) p.ctx.resolve(p.mod.meta.timeoutResult, 0);
      if (p.ctx.result && p.ctx.resolvedAt !== null && p.ctx.t >= p.ctx.resolvedAt + REACT_BEATS * p.ctx.msPerBeat) {
        this.stopLoops();
        this.attempts++;
        if (p.ctx.result === 'win') this.wins++;
        this.sfx(p.ctx.result === 'win' ? 'round-win' : 'round-lose');
        this.phase = 'react';
        this.page = 0;
        this.phaseT = 0;
        return null;
      }
      p.ctx.t += STEP_MS;
      return null;
    }

    // globos: tocar completa la pagina o pasa a la siguiente
    const choices = this.choicesOn() ? L.choices : [];
    this.pressed = input.pointer.down ? choices.findIndex((b) => inRect(b, input.pointer.downX, input.pointer.downY)) : -1;
    const c = hit(choices, tap);
    if (c >= 0) {
      this.sfx('select');
      if (this.phase === 'react') {
        if (c === 0) this.restart();
        else this.load(this.lesson + 1);
        return null;
      }
      return c === 0 ? 'play' : 'menu';
    }
    if (!tap) return null;
    if (!this.pageDone()) { this.phaseT = 1e6; return null; }
    if (this.page < this.pages().length - 1) { this.page++; this.phaseT = 0; return null; }
    if (this.phase === 'talk') { this.phase = 'play'; this.phaseT = 0; this.uiGesture = true; }
    return null;
  }

  // ------------------------------------------------------------------ render
  render(r: Renderer, scr: Rect, stg: Rect, clock: number): void {
    const L = tutLayout(scr, stg);
    r.resetView();
    checkerBg(r, scr.x, scr.y, scr.w, scr.h);
    // barra de arriba: titulo, avance y pausa
    const f16 = display.at(16);
    r.text('Tutorial', scr.x + 8, scr.y + 8, C.WHITE, { font: f16, outline: C.INK, maxW: 68 });
    const n = Math.min(this.lesson + 1, LESSONS.length);
    r.text(`${n}/${LESSONS.length}`, scr.x + scr.w - 30, scr.y + 8, C.YELLOW, { align: 'right', font: f16, outline: C.INK, maxW: 44 });
    r.img(gfx.get('ui/pausa'), scr.x + scr.w - 16, scr.y + 14);
    // escenario con el microjuego (quieto mientras Kiddito habla)
    const p = this.round;
    if (p) {
      r.setView(stg.x, stg.y, stg.w, stg.h);
      p.game.render(r);
      r.resetView();
    } else {
      // entre lecciones (saludo y cierre): rayos como en el menu
      sunburst(r, stg, stg.x + stg.w / 2, stg.y + stg.h / 2, clock, C.SKY, C.SKY_LIGHT);
    }
    stageFrame(r, stg);
    if (this.phase === 'play' && p) {
      if (p.ctx.t < p.ctx.msPerBeat) cartel(r, stg.x + stg.w / 2, stg.y + 40, p.mod.meta.verb, 1000 + p.ctx.t, p.ctx.msPerBeat);
      button(r, L.help, 'Ayuda', this.pressed === 0 ? 'presionado' : 'normal');
      const last = this.lesson === LESSONS.length - 1;
      button(r, L.skip, last ? 'Terminar' : 'Siguiente', this.pressed === 1 ? 'presionado' : 'normal', true);
      return;
    }
    dim(r, stg, 120);
    this.renderKiddito(r, L, clock);
  }

  private renderKiddito(r: Renderer, L: ReturnType<typeof tutLayout>, clock: number): void {
    const pages = this.pages();
    const text = pages[this.page] ?? '';
    const shown = text.slice(0, this.typed());
    const talking = shown.length < text.length;
    const won = this.phase === 'react' && this.round?.ctx.result === 'win';
    const lost = this.phase === 'react' && !won;
    // pose: explica señalando el escenario, festeja o se pone triste; "habla" moviendose al escribir
    const alt = Math.floor(clock / 140) % 2;
    const frame = won || this.phase === 'outro' ? (alt ? Q.festeja2 : Q.festeja1) : lost ? (alt ? Q.triste2 : Q.triste1) : this.lesson === 0 && this.page < INTRO.length ? (talking && alt ? Q.quieto2 : Q.quieto1) : Q.senala;
    const bob = talking && alt ? -1 : 0;
    r.ellipse(L.kid.x - 20, L.kid.y - 3, 40, 6, C.ORANGE_DARK);
    r.img(gfx.get('characters/kiddito'), L.kid.x, L.kid.y + bob, { frame });
    // globo: panel crema con colita hacia Kiddito
    const f = display.at(16);
    const rows = wrap(r, text, f, L.bubble.w - 14);
    const lh = f.bodyHeight + 5;
    const h = rows.length * lh + 14;
    const bottom = L.bubble.bottom;
    const y = bottom - h;
    // colita hacia la cabeza de Kiddito (abajo a la izquierda)
    const tx = L.kid.x + 4, ty = bottom - 3;
    r.fillPoly([tx - 6, ty, tx + 6, ty, tx - 4, ty + 12], C.INK);
    panel(r, L.bubble.x, y, L.bubble.w, h);
    r.fillPoly([tx - 4, ty - 1, tx + 4, ty - 1, tx - 3, ty + 8], C.CREAM);
    // texto escrito letra por letra (se arma con las mismas filas que el texto completo)
    let left = shown.length;
    rows.forEach((row, i) => {
      const part = row.slice(0, Math.max(0, left));
      left -= row.length + 1;
      if (part) r.text(part, L.bubble.x + 8, y + 7 + i * lh, C.INK, { font: f });
    });
    // seguir: flechita que titila cuando la pagina esta completa
    if (!talking && !this.choicesOn() && Math.floor(clock / 300) % 2 === 0) {
      const ax = L.bubble.x + L.bubble.w - 12, ay = y + h - 9;
      r.fillPoly([ax - 4, ay - 2, ax + 4, ay - 2, ax, ay + 3], C.ORANGE);
    }
    if (this.choicesOn()) {
      const labels = this.phase === 'react' ? ['Otra vez', this.lesson === LESSONS.length - 1 ? 'Terminar' : 'Siguiente'] : ['Jugar', 'Menú'];
      L.choices.forEach((b, i) => button(r, b, labels[i], this.pressed === i ? 'presionado' : 'normal', i === (this.phase === 'react' ? 1 : 0)));
    }
  }
}

/** Corta un texto en renglones que entran en `maxW` (por palabras). */
export function wrap(r: { measure(s: string, f: ReturnType<typeof display.at>): number }, text: string, f: ReturnType<typeof display.at>, maxW: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && r.measure(next, f) > maxW) { out.push(cur); cur = w; }
    else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
