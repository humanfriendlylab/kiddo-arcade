// Input agnostico del dispositivo.
// 1) PointerSource convierte pointer events del DOM a eventos crudos en
//    coordenadas del framebuffer (un solo dedo: se ignoran punteros extra).
// 2) GestureRecognizer (puro, testeable) deriva gestos: press, release, tap,
//    swipe, move. La accion de timing se registra en PRESS (minima latencia).
// Otras fuentes (joystick arcade, script de tests) solo tienen que producir RawEvent.

export type RawPhase = 'down' | 'move' | 'up' | 'cancel';
export interface RawEvent {
  phase: RawPhase;
  x: number;
  y: number;
}

export type Dir = 'up' | 'down' | 'left' | 'right';
export type GestureEvent =
  | { type: 'press'; x: number; y: number }
  | { type: 'release'; x: number; y: number; heldMs: number; dx: number; dy: number }
  | { type: 'tap'; x: number; y: number }
  | { type: 'swipe'; dir: Dir; x: number; y: number; dx: number; dy: number }
  | { type: 'move'; x: number; y: number; dx: number; dy: number };

export interface PointerState {
  down: boolean;
  x: number;
  y: number;
  downX: number;
  downY: number;
  heldMs: number;
}

export interface InputFrame {
  events: GestureEvent[];
  pointer: PointerState;
}

export interface GestureThresholds {
  tapSlop: number; // px de framebuffer
  swipeMin: number; // px de framebuffer
  tapMaxMs: number;
  swipeMaxMs: number;
}

export function emptyFrame(): InputFrame {
  return { events: [], pointer: { down: false, x: 0, y: 0, downX: 0, downY: 0, heldMs: 0 } };
}

/** Desplaza un frame de input a coordenadas locales (p. ej. del escenario). */
export function offsetFrame(f: InputFrame, ox: number, oy: number): InputFrame {
  return {
    events: f.events.map((e) => ({ ...e, x: e.x - ox, y: e.y - oy })),
    pointer: { ...f.pointer, x: f.pointer.x - ox, y: f.pointer.y - oy, downX: f.pointer.downX - ox, downY: f.pointer.downY - oy },
  };
}

export class GestureRecognizer {
  private p: PointerState = emptyFrame().pointer;
  private swiped = false;
  private maxDist = 0;

  constructor(public th: GestureThresholds) {}

  /** Procesa los eventos crudos acumulados desde el tick anterior. */
  process(raws: RawEvent[], dtMs: number): InputFrame {
    const events: GestureEvent[] = [];
    if (this.p.down) this.p.heldMs += dtMs;
    for (const r of raws) {
      if (r.phase === 'down') {
        this.p = { down: true, x: r.x, y: r.y, downX: r.x, downY: r.y, heldMs: 0 };
        this.swiped = false;
        this.maxDist = 0;
        events.push({ type: 'press', x: r.x, y: r.y });
      } else if (!this.p.down) {
        continue;
      } else if (r.phase === 'move') {
        const dx = r.x - this.p.downX, dy = r.y - this.p.downY;
        this.p.x = r.x;
        this.p.y = r.y;
        this.maxDist = Math.max(this.maxDist, Math.hypot(dx, dy));
        events.push({ type: 'move', x: r.x, y: r.y, dx, dy });
        this.maybeSwipe(events, dx, dy);
      } else {
        const dx = r.x - this.p.downX, dy = r.y - this.p.downY;
        this.p.x = r.x;
        this.p.y = r.y;
        this.maxDist = Math.max(this.maxDist, Math.hypot(dx, dy));
        if (r.phase === 'up') this.maybeSwipe(events, dx, dy);
        events.push({ type: 'release', x: r.x, y: r.y, heldMs: this.p.heldMs, dx, dy });
        if (r.phase === 'up' && this.maxDist <= this.th.tapSlop && this.p.heldMs <= this.th.tapMaxMs) {
          events.push({ type: 'tap', x: this.p.downX, y: this.p.downY });
        }
        this.p = { ...this.p, down: false };
      }
    }
    return { events, pointer: { ...this.p } };
  }

  private maybeSwipe(events: GestureEvent[], dx: number, dy: number): void {
    if (this.swiped || this.p.heldMs > this.th.swipeMaxMs) return;
    if (Math.hypot(dx, dy) < this.th.swipeMin) return;
    this.swiped = true;
    const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    events.push({ type: 'swipe', dir, x: this.p.downX, y: this.p.downY, dx, dy });
  }
}

/** Fuente de punteros del DOM. toFb convierte coordenadas de cliente a framebuffer. */
export class PointerSource {
  private queue: RawEvent[] = [];
  private active: number | null = null;

  constructor(el: HTMLElement, private toFb: (cx: number, cy: number) => [number, number]) {
    const push = (phase: RawPhase, e: PointerEvent) => {
      const [x, y] = this.toFb(e.clientX, e.clientY);
      this.queue.push({ phase, x, y });
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.active !== null) return;
      this.active = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignorar */ }
      push('down', e);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.active) return;
      push('move', e);
    });
    const end = (phase: RawPhase) => (e: PointerEvent) => {
      if (e.pointerId !== this.active) return;
      this.active = null;
      push(phase, e);
    };
    el.addEventListener('pointerup', end('up'));
    el.addEventListener('pointercancel', end('cancel'));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Inyeccion directa (tests / fuentes virtuales). */
  inject(e: RawEvent): void {
    this.queue.push(e);
  }

  drain(): RawEvent[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }

  /** Suelta el puntero activo (p. ej. al pausar) para no quedar "apretado". */
  reset(): void {
    this.active = null;
    this.queue = [];
  }
}
