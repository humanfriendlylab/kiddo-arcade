import { defineConfig } from 'vite';
import { kiddoAssets } from './tools/vite-assets';

// assets/ se sirve y se copia tal cual (graficos, audio, fuentes): la diseñadora y
// el responsable de sonido reemplazan archivos ahi sin tocar codigo.
// Nunca importar nada de assets/ desde el codigo: se piden por fetch con su id.
export default defineConfig({
  base: './',
  publicDir: 'assets',
  plugins: [kiddoAssets()],
  build: { target: 'es2022', assetsInlineLimit: 0, reportCompressedSize: true },
  server: { host: true, port: 5173, watch: { ignored: ['**/production/**', '**/out/**', '**/docs/**'] } },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as any);
