// Captura una URL del juego a resolucion nativa del framebuffer escalada xN (nearest).
// Uso: node tools/shot.mjs "<query>" <salida.png> [ancho=320] [alto=400] [escala=3] [ticks=1]
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const [query, out, w = '320', h = '400', sc = '3', ticks = '1'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: Number(sc) })).newPage();
await p.goto(`http://localhost:${process.env.PORT ?? 5173}/?test&${query}`);
await p.waitForFunction(() => window.__kiddo);
await p.evaluate((n) => window.__kiddo.step(n), Number(ticks));
writeFileSync(out, await p.screenshot({ scale: 'device' }));
await b.close();
