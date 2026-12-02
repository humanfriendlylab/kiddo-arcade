// Plugin de Vite: recarga en caliente de graficos, sonidos y fuentes.
// Vigila assets/** (publicDir). Cuando la diseñadora o el responsable de audio
// guardan un archivo, espera a que termine de escribirse (Photoshop guarda en un
// temporal y renombra), valida lo basico y avisa al juego con un evento propio.
// El juego vuelve a pedir SOLO ese archivo: no se recarga la pagina ni se pierde
// la partida. Nunca devuelve modulos: impide recargas completas por estos archivos.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';

export interface AssetEvent {
  file: string; // relativo a assets/, con '/'
  exists: boolean;
  v: number;
}

function complete(path: string): boolean {
  try {
    const b = readFileSync(path);
    if (path.endsWith('.png')) return b.length > 20 && b.subarray(b.length - 12).includes(Buffer.from('IEND'));
    if (path.endsWith('.wav')) return b.length > 12 && b.readUInt32LE(4) + 8 <= b.length;
    return statSync(path).size > 0;
  } catch {
    return false;
  }
}

export function kiddoAssets(): Plugin {
  let server: ViteDevServer;
  let root = '';
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const notify = (abs: string, tries = 0) => {
    const exists = existsSync(abs);
    if (exists && !complete(abs) && tries < 20) {
      timers.set(abs, setTimeout(() => notify(abs, tries + 1), 100));
      return;
    }
    const file = relative(root, abs).split(sep).join('/');
    const data: AssetEvent = { file, exists, v: Date.now() };
    server.ws.send({ type: 'custom', event: 'kiddo:asset', data });
    server.config.logger.info(`[kiddo] ${exists ? 'actualizado' : 'borrado'}: ${file}`, { timestamp: true });
  };

  return {
    name: 'kiddo-assets',
    apply: 'serve',
    configureServer(s) {
      server = s;
      root = resolve(s.config.publicDir);
    },
    hotUpdate: {
      order: 'pre',
      handler(opts) {
        if (this.environment.name !== 'client') return;
        const abs = resolve(opts.file);
        if (!abs.startsWith(root + sep)) return;
        clearTimeout(timers.get(abs));
        timers.set(abs, setTimeout(() => notify(abs), 150));
        return [];
      },
    },
  };
}
