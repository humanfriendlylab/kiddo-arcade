// Aviso de recursos con problemas (solo en desarrollo). Es HTML encima del juego,
// no forma parte del render: la diseñadora ve QUE archivo falla y POR QUE.
import type { Problem } from './gfx';

let box: HTMLDivElement | null = null;

export function showProblems(problems: Problem[]): void {
  if (!import.meta.env.DEV) return;
  if (!box) {
    box = document.createElement('div');
    box.id = 'kiddo-problems';
    box.style.cssText =
      'position:fixed;left:8px;right:8px;bottom:8px;z-index:10;max-height:40vh;overflow:auto;' +
      'background:#101D35ee;color:#F2EFE4;font:12px/1.4 system-ui,sans-serif;border:2px solid #FF7A0D;' +
      'border-radius:8px;padding:8px 10px;pointer-events:auto';
    box.addEventListener('click', () => box && (box.style.display = 'none'));
    document.body.appendChild(box);
  }
  if (problems.length === 0) {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'block';
  box.innerHTML =
    `<b style="color:#FFCD53">${problems.length} recurso(s) con problemas</b> — se muestra un reemplazo provisorio. <i>(tocá para ocultar)</i><br>` +
    problems.map((p) => `• <b>${p.id}</b>: ${p.msg}`).join('<br>');
}
