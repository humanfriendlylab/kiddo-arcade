// Galeria en vivo (?gallery): cada grafico del manifiesto tal como lo carga el
// juego, a 4x, animando sus cuadros, con pivote y puntos. Se actualiza sola cuando
// se guarda un PNG. Filtrar por juego: ?gallery=vuelta-justa
import { gfx } from './gfx';

export function startGallery(filter: string | null): void {
  document.documentElement.style.cssText = 'height:auto;overflow:auto';
  document.body.style.cssText = 'margin:0;height:auto;background:#F2EFE4;color:#101D35;font:13px/1.4 system-ui,sans-serif;overflow:auto';
  (document.getElementById('screen') as HTMLElement).style.display = 'none';
  const root = document.createElement('div');
  root.style.cssText = 'padding:12px 16px';
  document.body.appendChild(root);
  const S = 4;
  const build = () => {
    root.innerHTML = `<h2 style="margin:4px 0 12px">Galería de gráficos · ${gfx.specs.size} recursos <small style="font-weight:400">(se actualiza al guardar un PNG · puntos rojos = pivote, verdes = puntos con nombre)</small></h2>`;
    for (const s of gfx.specs.values()) {
      if (filter && s.game !== filter) continue;
      const g = gfx.get(s.id);
      const card = document.createElement('div');
      card.style.cssText = 'display:inline-block;vertical-align:top;margin:0 12px 12px 0;padding:8px;background:#fff;border:2px solid #101D35;border-radius:8px;max-width:520px';
      const status = g.source === 'fallback' ? '<b style="color:#c00">FALTA / ERROR</b>' : g.placeholder ? '<b style="color:#b45309">provisorio</b>' : g.iaDraft ? '<b style="color:#7c3aed">borrador IA</b>' : '<b style="color:#2b8a2b">diseño</b>';
      card.innerHTML = `<div><b>${s.id}</b> · ${status} · ${s.size[0]}x${s.size[1]}${g.frames > 1 ? ` × ${g.frames}` : ''}</div><div style="color:#526076">graphics/${s.file}</div>${g.error ? `<div style="color:#c00">${g.error}</div>` : ''}`;
      const c = document.createElement('canvas');
      c.width = g.frameW * S;
      c.height = g.frameH * S;
      c.style.cssText = 'display:block;margin-top:6px;image-rendering:pixelated;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/16px 16px';
      card.appendChild(c);
      const label = document.createElement('div');
      card.appendChild(label);
      root.appendChild(card);
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      const draw = (f: number) => {
        const tmp = new ImageData(g.frameW, g.frameH);
        const dst = new Uint32Array(tmp.data.buffer);
        for (let y = 0; y < g.frameH; y++) for (let x = 0; x < g.frameW; x++) dst[y * g.frameW + x] = g.img.px[y * g.img.w + f * g.frameW + x];
        const tc = document.createElement('canvas');
        tc.width = g.frameW; tc.height = g.frameH;
        tc.getContext('2d')!.putImageData(tmp, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(tc, 0, 0, c.width, c.height);
        ctx.fillStyle = '#e00';
        ctx.fillRect(g.ax * S - 6, g.ay * S + 1, 15, 2);
        ctx.fillRect(g.ax * S + 1, g.ay * S - 6, 2, 15);
        ctx.fillStyle = '#0a0';
        for (const [px, py] of Object.values(s.points ?? {})) ctx.fillRect(px * S, py * S, S, S);
        label.textContent = g.frames > 1 ? `cuadro ${f}: ${s.frameNames?.[f] ?? ''}` : '';
      };
      let f = 0;
      draw(0);
      if (g.frames > 1) setInterval(() => draw((f = (f + 1) % g.frames)), 300);
    }
  };
  build();
  gfx.onChange = build;
}
