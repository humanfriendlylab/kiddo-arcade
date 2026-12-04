// Reglas de la partida (puras, testeables): vidas, puntaje, ronda, velocidad
// y eleccion del siguiente microjuego sin repetir inmediatamente.
import type { Rng } from '../engine/rng';
import type { Result, Speed } from '../engine/types';

/** Microjuego de 8 beats (ritmo WarioWare, decision 1/12) = 3,43 / 3,0 / 2,5 s. */
export const SPEED_BPM: Record<Speed, number> = { 0: 140, 1: 160, 2: 192 };
export const START_LIVES = 3;
/** Cada cuantas rondas sube la velocidad (medido en WarioWare GBA: cada 3 microjuegos). */
export const SPEEDUP_EVERY = 3;
export const WIN_POINTS = 100;
export const BONUS_POINTS = 50;

export interface RoundOutcome {
  points: number;
  speedUp: boolean;
  gameOver: boolean;
}

export class Session {
  lives = START_LIVES;
  score = 0;
  round = 0; // rondas jugadas
  speed: Speed;
  last: string | null = null;
  private bag: string[] = [];

  constructor(private rng: Rng, private ids: string[], private opts: { game?: string; speed?: Speed } = {}) {
    this.speed = opts.speed ?? 0;
  }

  get bpm(): number {
    return SPEED_BPM[this.speed];
  }

  private peeked: string | null = null;

  /** Proximo microjuego sin consumirlo (para mostrar la consigna en el intermedio). */
  peekNext(): string {
    if (this.peeked === null) this.peeked = this.draw();
    return this.peeked;
  }

  nextGame(): string {
    const g = this.peekNext();
    this.peeked = null;
    return g;
  }

  private draw(): string {
    if (this.opts.game) return this.opts.game;
    if (this.bag.length === 0) {
      this.bag = [...this.ids];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng.next() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      // Sin repeticion inmediata entre bolsas
      if (this.bag.length > 1 && this.bag[this.bag.length - 1] === this.last) {
        [this.bag[0], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[0]];
      }
    }
    this.last = this.bag.pop()!;
    return this.last;
  }

  record(result: Result, bonus01 = 0, extraPoints = 0): RoundOutcome {
    this.round++;
    let points = 0;
    if (result === 'win') {
      points = WIN_POINTS + Math.round(BONUS_POINTS * Math.max(0, Math.min(1, bonus01))) + Math.max(0, Math.round(extraPoints));
      this.score += points;
    } else {
      this.lives = Math.max(0, this.lives - 1);
    }
    const gameOver = this.lives === 0;
    let speedUp = false;
    if (!gameOver && this.opts.speed === undefined && this.round % SPEEDUP_EVERY === 0 && this.speed < 2) {
      this.speed = (this.speed + 1) as Speed;
      speedUp = true;
    }
    return { points, speedUp, gameOver };
  }
}
