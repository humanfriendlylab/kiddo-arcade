// Pipeline D: reduccion de un original de marca de colores planos (no IA) a pixel art.
// Recorta al contenido (alfa), divide en celdas y asigna a cada celda el color de
// paleta MAS FRECUENTE (moda, no promedio: no inventa colores intermedios).
// Las celdas con poca cobertura quedan transparentes. Salida: .spr.txt + preview x6.
// Uso: node tools/reduce.mjs <png> <alto> <banco> <id> <salida.spr.txt> [cobertura=0.45] [flipX]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';

const [src, hStr, bankStr, id, out, covStr = '0.45', flip] = process.argv.slice(2);
const pal = JSON.parse(readFileSync('assets/src/palette.json', 'utf8'));
const bank = Number(bankStr);
const q = (v) => { const c = Math.round((v * 31) / 255); return (c << 3) | (c >> 2); };
const colors = pal.banks[bank].colors.map((c, i) => { const n = parseInt(c.hex.slice(1), 16); return { i, r: q(n >> 16 & 255), g: q(n >> 8 & 255), b: q(n & 255) }; }).filter((c) => c.i > 0);
const nearest = (r, g, b) => { let best = 0, bd = 1e9; for (const c of colors) { const d = 2 * (r - c.r) ** 2 + 4 * (g - c.g) ** 2 + 3 * (b - c.b) ** 2; if (d < bd) { bd = d; best = c.i; } } return best; };

const img = PNG.sync.read(readFileSync(src));
let x0 = img.width, y0 = img.height, x1 = 0, y1 = 0;
for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (img.data[(y * img.width + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const H = Number(hStr), cell = (y1 - y0 + 1) / H, W = Math.ceil((x1 - x0 + 1) / cell);
const cov = Number(covStr);
const rows = [];
for (let j = 0; j < H; j++) {
  let row = '';
  for (let i = 0; i < W; i++) {
    const counts = new Map(); let opaque = 0, total = 0;
    for (let y = Math.floor(y0 + j * cell); y < Math.floor(y0 + (j + 1) * cell); y++)
      for (let x = Math.floor(x0 + i * cell); x < Math.min(img.width, Math.floor(x0 + (i + 1) * cell)); x++) {
        const p = (y * img.width + x) * 4; total++;
        if (img.data[p + 3] < 128) continue;
        opaque++;
        const k = nearest(img.data[p], img.data[p + 1], img.data[p + 2]);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    if (!total || opaque / total < cov) { row += '.'; continue; }
    let best = 0, bn = -1; for (const [k, n] of counts) if (n > bn) { bn = n; best = k; }
    row += best.toString(16);
  }
  rows.push(flip ? [...row].reverse().join('') : row);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `# Reducido de ${src} (pipeline D) - revisar y limpiar a mano\n@id ${id}\n@bank ${bank}\n@anchor ${Math.floor(W / 2)} ${H - 1}\n${rows.join('\n')}\n`);
console.log(`${id}: ${W}x${H}, celda ${cell.toFixed(1)} px`);
console.log(rows.join('\n'));
