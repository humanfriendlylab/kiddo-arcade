// En su punto (M08) - logica pura. Reutiliza el modulo de coccion compartido
// con Vuelta Justa: claras (antes de la ventana) -> doradas -> quemadas.
import type { Dir } from '../../engine/input';
import type { Doneness } from '../_shared/cook';

export * from '../_shared/cook';

/** Solo el swipe hacia arriba saca la canasta; cualquier otra direccion se ignora. */
export function liftsBasket(dir: Dir): boolean {
  return dir === 'up';
}

/** Microcopy del resultado (tono Kiddo). */
export function resultLabel(d: Doneness): string {
  return d === 'golden' ? 'EN SU PUNTO!' : d === 'raw' ? 'CRUDAS' : 'QUEMADAS';
}
