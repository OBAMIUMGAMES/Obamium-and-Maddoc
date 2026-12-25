/** The traversal course as a folder that is served or opened: node tools/parkour/course/build.mjs <out> [tonua.glb dir] */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const out = process.argv[2], own = process.argv[3], here = new URL('.', import.meta.url).pathname, root = new URL('../../../', import.meta.url).pathname;
if (!out) throw new Error('where to?');
mkdirSync(`${out}/kits`, { recursive: true }); mkdirSync(`${out}/models/traversal`, { recursive: true });
await build({ entryPoints: [`${here}page.js`], bundle: true, minify: true, format: 'esm', splitting: true, outdir: out, target: ['chrome90'], loader: { '.glb': 'binary', '.jpg': 'binary' }, absWorkingDir: root });
for (const k of ['flora', 'scan_rocks', 'cliffs']) cpSync(`${root}assets/world/kits/${k}.glb`, `${out}/kits/${k}.glb`);
for (const f of ['toaku', 'tahu', 'dreadnought']) { cpSync(`${root}assets/models/${f}.glb`, `${out}/models/${f}.glb`); cpSync(`${root}assets/models/traversal/${f}.glb`, `${out}/models/traversal/${f}.glb`); }
if (own) for (const p of ['tonua.glb', 'traversal/tonua.glb']) if (existsSync(`${own}/${p}`)) cpSync(`${own}/${p}`, `${out}/models/${p}`);
cpSync(`${here}index.html`, `${out}/index.html`);
