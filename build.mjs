// Baut die App nach ./docs (für GitHub Pages) – ohne externe Abhängigkeiten zur Laufzeit.
import * as esbuild from 'esbuild';
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync } from 'fs';
const out = 'docs';
const keepCfg = existsSync(out + '/config.js') ? readFileSync(out + '/config.js', 'utf8') : null;
rmSync(out, { recursive: true, force: true });
cpSync('public', out, { recursive: true });
if (keepCfg) writeFileSync(out + '/config.js', keepCfg); // eigene Zugangsdaten nicht überschreiben
const id = Date.now().toString(36);
await esbuild.build({ entryPoints: { app: 'src/app.js' }, bundle: true, splitting: true, format: 'esm', outdir: out, minify: true, target: ['es2022'], chunkNames: 'chunk-[hash]', legalComments: 'none', alias: { stream: 'stream-browserify' }, inject: ['tools/shims.js'], define: { global: 'globalThis', __BUILD__: JSON.stringify(id) } });
cpSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', out + '/pdf.worker.min.mjs');
writeFileSync(out + '/sw.js', readFileSync(out + '/sw.js', 'utf8').replace('__BUILD__', id));
writeFileSync(out + '/.nojekyll', '');
console.log('Build ok →', out, id);
