// Rasteriza un SVG (logo Kiddtendo) al ancho exacto en pixeles logicos con
// Chromium, umbraliza el alfa (sin antialiasing) y escribe un .spr.txt de 1 color.
// Uso: node tools/logo.mjs <svg> <ancho> <id> <salida.spr.txt> [indice=3] [banco=0]
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';
const [svg, wStr, id, out, idx = '3', bank = '0'] = process.argv.slice(2);
const src = readFileSync(svg, 'utf8');
const vb = src.match(/viewBox="([\d.\s]+)"/)[1].split(/\s+/).map(Number);
const W = Number(wStr), H = Math.round((W * vb[3]) / vb[2]);
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
await p.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block;width:${W}px;height:${H}px" src="data:image/svg+xml;base64,${Buffer.from(src).toString('base64')}"></body></html>`);
const png = PNG.sync.read(await p.screenshot({ omitBackground: true }));
await b.close();
const rows = [];
for (let y = 0; y < H; y++) { let row = ''; for (let x = 0; x < W; x++) row += png.data[(y * W + x) * 4 + 3] >= 128 ? idx : '.'; rows.push(row); }
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `# Rasterizado de ${svg} a ${W}x${H} (umbral de alfa 50%)\n@id ${id}\n@bank ${bank}\n@anchor ${Math.floor(W / 2)} ${Math.floor(H / 2)}\n${rows.join('\n')}\n`);
console.log(rows.join('\n'));
