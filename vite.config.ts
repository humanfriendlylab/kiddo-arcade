import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0, reportCompressedSize: true },
  server: { host: true, port: 5173 },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as any);
