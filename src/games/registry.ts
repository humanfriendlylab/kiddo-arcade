// Registro automatico: cada carpeta src/games/<id>/index.ts que exporte un
// MicrogameModule por defecto queda disponible. Agregar un juego no toca este archivo.
import type { MicrogameModule } from '../engine/types';

const modules = import.meta.glob<{ default: MicrogameModule }>('./*/index.ts', { eager: true });

export const GAMES: Record<string, MicrogameModule> = {};
for (const m of Object.values(modules)) GAMES[m.default.meta.id] = m.default;
export const GAME_IDS = Object.keys(GAMES).sort();
