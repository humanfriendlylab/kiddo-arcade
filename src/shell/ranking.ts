// Ranking local (top 10) guardado en el dispositivo. Logica pura + almacenamiento
// tolerante: si localStorage no existe, esta lleno o tiene basura, el juego sigue.

export interface RankEntry {
  /** iniciales estilo arcade (3 caracteres A-Z / 0-9) */
  name: string;
  score: number;
  /** pedidos jugados en la partida */
  orders: number;
  /** fecha (ms epoch) */
  at: number;
}

export const RANK_SIZE = 10;
export const RANK_KEY = 'kiddo.ranking.v1';
const LAST_NAME_KEY = 'kiddo.ranking.iniciales';
export const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const valid = (e: unknown): e is RankEntry => {
  const o = e as RankEntry;
  return !!o && typeof o.name === 'string' && /^[A-Z0-9]{3}$/.test(o.name) && Number.isFinite(o.score) && o.score >= 0 && Number.isFinite(o.orders) && Number.isFinite(o.at);
};

/** Orden: mas puntos primero; a igual puntaje, el que lo hizo antes queda arriba. */
export function sortRank(list: RankEntry[]): RankEntry[] {
  return list.slice().sort((a, b) => b.score - a.score || a.at - b.at);
}

/** Posicion (0..9) que ocuparia un puntaje, o null si no entra. Puntaje 0 nunca entra. */
export function rankPosition(list: RankEntry[], score: number): number | null {
  if (score <= 0) return null;
  const i = sortRank(list).findIndex((e) => score > e.score);
  const pos = i < 0 ? list.length : i;
  return pos < RANK_SIZE ? pos : null;
}

/** Inserta y recorta a 10. Devuelve la lista nueva y la posicion de la entrada (o null). */
export function insertRank(list: RankEntry[], e: RankEntry): { list: RankEntry[]; pos: number | null } {
  const sorted = sortRank([...list, e]).slice(0, RANK_SIZE);
  const pos = sorted.indexOf(e);
  return { list: sorted, pos: pos < 0 ? null : pos };
}

export function parseRank(raw: string | null): RankEntry[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? sortRank(data.filter(valid)).slice(0, RANK_SIZE) : [];
  } catch {
    return [];
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadRank(): RankEntry[] {
  try {
    return parseRank(storage()?.getItem(RANK_KEY) ?? null);
  } catch {
    return [];
  }
}

export function saveRank(list: RankEntry[]): void {
  try {
    storage()?.setItem(RANK_KEY, JSON.stringify(list));
  } catch {
    /* sin lugar o bloqueado: el ranking queda solo en memoria */
  }
}

/** Ultimas iniciales usadas (para no tipearlas de nuevo). */
export function loadLastName(): string {
  try {
    const v = storage()?.getItem(LAST_NAME_KEY) ?? '';
    return /^[A-Z0-9]{3}$/.test(v) ? v : 'AAA';
  } catch {
    return 'AAA';
  }
}

export function saveLastName(name: string): void {
  try {
    storage()?.setItem(LAST_NAME_KEY, name);
  } catch {
    /* ignorado */
  }
}

/** Letra siguiente/anterior en la rueda de iniciales. */
export function cycleChar(ch: string, dir: 1 | -1): string {
  const i = NAME_CHARS.indexOf(ch);
  return NAME_CHARS[(i < 0 ? 0 : i + dir + NAME_CHARS.length) % NAME_CHARS.length];
}
