// Bucle de paso fijo a 60 Hz. La simulacion es determinista: cada tick avanza
// exactamente STEP_MS. Se dibuja solo despues de simular (sin interpolacion,
// que combinada con el redondeo a la grilla produciria temblor).
export const TICK_HZ = 60;
export const STEP_MS = 1000 / TICK_HZ;

export class Loop {
  private acc = 0;
  private last = 0;
  private raf = 0;
  running = false;
  /** Tiempo de frame medido (ms) para el overlay de rendimiento. */
  frameCpuMs = 0;

  constructor(private tick: () => void, private render: () => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      this.acc += Math.min(250, now - this.last);
      this.last = now;
      let steps = 0;
      const t0 = performance.now();
      while (this.acc >= STEP_MS && steps < 5) {
        this.tick();
        this.acc -= STEP_MS;
        steps++;
      }
      if (steps === 5) this.acc = 0;
      if (steps > 0) this.render();
      this.frameCpuMs = performance.now() - t0;
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Avance manual (modo test): n ticks y un render. */
  step(n = 1): void {
    for (let i = 0; i < n; i++) this.tick();
    this.render();
  }
}

export const msPerBeat = (bpm: number) => 60000 / bpm;
