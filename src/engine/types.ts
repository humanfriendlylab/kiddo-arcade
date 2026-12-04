// Contrato de microjuego. Un microjuego NO conoce el shell: recibe un contexto,
// procesa input en coordenadas del escenario, dibuja dentro del escenario y
// reporta un unico resultado con ctx.resolve().
import type { Renderer } from './fb';
import type { InputFrame } from './input';
import type { Rng } from './rng';

export type Result = 'win' | 'lose';
export type Speed = 0 | 1 | 2;
export type GestureFamily = 'tap' | 'tap-repeat' | 'hold-release' | 'swipe' | 'drag-drop' | 'drag-x';

export interface MicrogameMeta {
  id: string;
  title: string; // nombre interno (p. ej. "Vuelta Justa")
  verb: string; // consigna visible (p. ej. "¡Dala vuelta!")
  gesture: GestureFamily;
  beats: number; // duracion de la accion en beats (8 = ritmo WarioWare)
  timeoutResult: Result; // que pasa si el reloj termina sin resolver
  assets?: string[];
}

export interface MicrogameCtx {
  readonly stage: { w: number; h: number };
  readonly rng: Rng;
  readonly speed: Speed;
  readonly bpm: number;
  readonly msPerBeat: number;
  readonly totalMs: number;
  /** ms transcurridos desde el inicio del microjuego (avanza solo en ticks). */
  readonly t: number;
  /** beat actual (float). */
  readonly beat: number;
  readonly result: Result | null;
  /**
   * Reporta el resultado. Solo la primera llamada cuenta. bonus01 en [0,1].
   * extraPoints: puntos que se suman a los del triunfo (p. ej. aros de mas en Al palito).
   */
  resolve(r: Result, bonus01?: number, extraPoints?: number): void;
  /** Dispara un evento sonoro. Se resuelve a '<juego>.<id>' o 'shared.<id>' (assets/audio/manifest.json). */
  sfx(id: string): void;
  /** Sonido continuo (fritura, chorro): on=true lo inicia, on=false lo corta. El shell lo corta al terminar la ronda. */
  loop(id: string, on: boolean): void;
}

export interface Microgame {
  update(input: InputFrame): void;
  render(r: Renderer): void;
  dispose?(): void;
  /** Datos de depuracion/telemetria (ventanas, estados) para tests y overlay. */
  debug?(): Record<string, unknown>;
}

export interface MicrogameModule {
  meta: MicrogameMeta;
  create(ctx: MicrogameCtx): Microgame;
}
