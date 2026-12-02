// Punto de entrada: carga los recursos y despues arranca el juego o la galeria.
import { loadGraphics } from './assets/boot';

const q = new URLSearchParams(location.search);
await loadGraphics();
if (q.has('gallery')) {
  const { startGallery } = await import('./assets/gallery');
  startGallery(q.get('gallery') || null);
} else {
  await import('./app');
}
