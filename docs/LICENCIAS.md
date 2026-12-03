# LICENCIAS — Recursos de KIDDO ARCADE

> Consultado 2026-12-01. Los términos cambian: revisar antes de cada release.
> **[V]** = verificado en la fuente · **[I]** = inferencia nuestra. Esto **no** es asesoramiento legal.

## Tabla

| Recurso | Licencia | Uso comercial | Obligaciones | Fuente |
|---|---|---|---|---|
| Pixelify Sans | SIL OFL 1.1 [V]. "Copyright 2021 The Pixelify Sans Project Authors". Sin Reserved Font Name [V] | Sí, empaquetada en software; no vender la fuente sola [V] | Incluir aviso de copyright + texto OFL con cada copia [V]. Ver detalle de rasterizado abajo | https://raw.githubusercontent.com/google/fonts/main/ofl/pixelifysans/OFL.txt |
| Barlow | SIL OFL 1.1 [V]. "Copyright 2017 The Barlow Project Authors". Sin RFN [V] | Sí (mismas reglas) [V] | Igual que Pixelify Sans | https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt |
| sfxr (DrPetter) | MIT [V] | Sí [V] | Si copiamos código: conservar copyright y aviso MIT [I por texto estándar MIT] | https://www.drpetter.se/project_sfxr.html |
| jsfxr | Unlicense (archivo UNLICENSE) [V] | Sí [I: dominio público dedicado] | Ninguna formal | https://github.com/chr15m/jsfxr |
| bfxr (original, AS3) | Apache 2.0 (README) [V] | Sí | Si copiamos código: incluir licencia, NOTICE si existe, marcar cambios [I por texto Apache 2.0] | https://github.com/increpare/bfxr |
| bfxr2 | MIT [V] | Sí | Aviso MIT si copiamos código | https://github.com/increpare/bfxr2 |
| Suno (música IA) | ToS rev. 10-ago-2026, vigente 3-sep-2026 [V] | Gratis: **NO** (sólo personal, no comercial). Pro/Premier: sí, sólo sobre canciones **descargadas** como suscriptor pago [V] | No quitar watermark/metadata de Suno; Suno puede informar públicamente que el output fue generado con Suno; remixes nunca comerciales [V] | https://suno.com/terms · https://help.suno.com/en/articles/13614785 |
| Magnific (ex-Freepik) — imágenes IA | Términos Nov-2026 + docs de uso [V] | Gratis: sólo personal + atribución. Planes pagos: licencia comercial [V] | Free: crédito "Designed by Magnific" con link. No garantizan copyright del output; IA excluida de la indemnidad [V]. **Uso actual (3/12/2026):** borradores de sprites generados con plan pago (Plus), marcados `kiddo:ia-borrador`, como base para que diseño los retoque [I] | https://www.magnific.com/legal/terms-of-use · https://www.magnific.com/ai/docs/ai-content-and-copyright |
| Magnific — stock (ex-Freepik) | Términos Nov-2026, sección 8.1 [V] | Gratis: personal + atribución; Premium/Plus/Pro sin atribución [V] | No revender/sublicenciar; no incluir en otras colecciones; **prohibido en "apps, NFTs, videogames" cuando el contenido es el elemento principal** [V] | https://www.magnific.com/legal/terms-of-use |
| Vite | MIT [V] | Sí | Herramienta de build; inyecta poco o nada de runtime en el bundle [I]. Si queda código suyo: aviso MIT | https://github.com/vitejs/vite/blob/main/LICENSE |
| TypeScript | Apache 2.0 [V] | Sí | El compilador no se distribuye; si se usan helpers (`tslib`) revisar su licencia [I] | https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt |
| pngjs | MIT [V] | Sí | Si sólo corre en el pipeline de assets (Node), no viaja en la build [I] | https://github.com/pngjs/pngjs/blob/main/LICENSE |
| Playwright | Apache 2.0 [V] | Sí | Sólo tests; no se distribuye [I] | https://github.com/microsoft/playwright/blob/main/LICENSE |
| Vitest | MIT [V] | Sí | Sólo tests; no se distribuye [I] | https://github.com/vitest-dev/vitest/blob/main/LICENSE |

## Detalles

### Fuentes OFL y glifos rasterizados
- La OFL define "Modified Version" como derivado "by changing formats or by porting the Font Software to a new environment" [V].
- Por eso [I, lectura conservadora]: un **atlas bitmap de glifos usado como fuente** (para renderizar texto arbitrario en el juego) probablemente es una Modified Version → debe distribuirse bajo OFL, con el copyright y el texto de la licencia, y no puede venderse por separado. El juego en sí **no** queda bajo OFL (FAQ 1.3/1.4) [V].
- Textos/gráficos **fijos** (logo, títulos pre-renderizados) son "documentos/gráficos" creados con la fuente: no heredan la OFL y la atribución no es obligatoria (cond. 5; FAQ 1.1, 1.1.1, 1.13) [V].
- Para apps móviles, el mínimo es incluir copyright + aviso + texto de licencia; un link en "Acerca de/Créditos" es buena práctica (FAQ 1.20) [V]. Acción: pantalla o archivo `LICENSES` en la build con OFL de Pixelify Sans y Barlow.
- Al no haber RFN, se puede mantener el nombre aun modificando [V], pero conviene nombrar distinto el atlas derivado (p. ej. "Kiddo Pixel") [I].
- FAQ OFL: https://openfontlicense.org/ofl-faq/

### sfxr / jsfxr / bfxr y sonidos generados
- Ninguna de las tres fuentes dice nada sobre licencia de los **sonidos generados** [V: ausencia en las páginas consultadas].
- [I] Las licencias cubren el código del generador, no los WAV que produce; reimplementar el algoritmo (osciladores, envolventes, filtros) con código propio no arrastra obligaciones. Copiar código o tablas de presets textuales sí: aplicar MIT/Apache según el origen. jsfxr (Unlicense) es la opción sin fricción si se reutiliza código.
- Recomendación [I]: guardar los parámetros de cada SFX en el repo como asset propio (prueba de autoría).

### Suno: titularidad y dudas
- Pagos: "Suno hereby assigns to you all of its right, title and interest" sobre el output, **pero** "makes no representation or warranty… that any copyright will vest" [V]. Outputs similares generados para otros usuarios no son tuyos [V].
- Cancelar la suscripción no revoca derechos sobre descargas ya hechas [V].
- Límites: Free hasta 7 descargas de prueba de por vida, sin uso comercial; Pro 20/mes, Premier 60/mes con derechos comerciales [V].
- **No confirmado**: si una canción creada en plan gratuito y descargada después de pasar a pago queda habilitada comercialmente. La ayuda sólo dice "any song that you download… as a paying subscriber" [V]. Regla práctica [I]: generar y descargar todo estando suscripto.
- [I] Si convertimos la música a chiptune/secuenciador propio, revisar si eso choca con "no remover watermark/metadata" y si la transcripción es obra derivada del output.

### Magnific (ex-Freepik)
- Freepik se renombró Magnific; licencias ya descargadas siguen vigentes según Magnific [V, vía búsqueda; varias páginas de docs dieron 403 al fetch directo].
- **Riesgo clave** [V/I]: la sección 8.1 restringe stock en videojuegos cuando es "el elemento principal". Nuestro arte es pixel art propio: usar stock/IA sólo como referencia o elemento secundario, nunca como sprite/fondo principal sin revisar el plan.
- La guía "AI Products Terms" a la que remiten los términos no pudo leerse completa [V: 403].

## Material de Nintendo (WarioWare)
- Las guías de Nintendo permiten capturas/videos con aporte creativo, **sólo para particulares**, sin venderlos; otros usos quedan "subject to the relevant laws" [V] (https://www.nintendo.co.jp/networkservice_guideline/en/index.html, actualizadas 2-sep-2024 según búsqueda).
- Política nuestra [I]: capturas y videos sólo para análisis interno, fuera del repo público y de la build; no copiar sprites, sonidos, música ni textos; documentar inspiración en mecánicas (no protegidas en general), no en arte.

## Riesgo de marca: logo "Kiddtendo" en píldora
- **Señal de riesgo**, no conclusión: el nombre comparte la terminación "-tendo" y la forma de píldora remite al logo de Nintendo, en la **misma clase de productos** (videojuegos).
- Factores que usa la USPTO para confusión: similitud en apariencia, sonido, connotación e impresión comercial, relación de productos y canales [V] (https://www.uspto.gov/trademarks/search/likelihood-confusion · TMEP 1207.01: https://www.bitlaw.com/source/tmep/1207_01.html, edición 2017).
- Qué debería evaluar un abogado: (1) registros de Nintendo (palabra y logotipo/óvalo) en cada país de distribución; (2) riesgo de confusión y de dilución de marca notoria; (3) si "Kiddtendo" puede leerse como parodia o como aprovechamiento; (4) búsqueda de anterioridad para "KIDDO ARCADE" y alternativas; (5) exposición en tiendas (rechazos/takedown vía DMCA, que Nintendo aplica según su política: https://en-americas-support.nintendo.com/app/answers/detail/a_id/50035/~/intellectual-property-policy).
- Mitigación sin costo [I]: no usar "Kiddtendo" ni la píldora en assets finales hasta tener opinión legal.
