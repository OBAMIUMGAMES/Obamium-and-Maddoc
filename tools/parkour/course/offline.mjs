/**
 * The course as a folder that runs from file:// - for the offline app (apk.sh): one classic script, and the models as scripts
 * too (a page opened from a file may not fetch). node tools/parkour/course/offline.mjs <out> [tonua.glb dir]
 */
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { namesQuoted, pruneKit } from '../../kitprune.mjs';
const out = process.argv[2], own = process.argv[3], here = new URL('.', import.meta.url).pathname, root = new URL('../../../', import.meta.url).pathname;
if (!out) throw new Error('where to?');
mkdirSync(`${out}/data`, { recursive: true });
await build({ entryPoints: [`${here}page.js`], bundle: true, minify: true, format: 'iife', outfile: `${out}/page.js`, target: ['chrome80'], loader: { '.glb': 'binary', '.jpg': 'binary' }, absWorkingDir: root, legalComments: 'none' });
const name = (u) => u.replace(/[^\w]+/g, '_'), put = (u, b) => { writeFileSync(`${out}/data/${name(u)}.js`, `__got(${JSON.stringify(u)},"${Buffer.from(b).toString('base64')}")`); console.log(`${u}: ${(b.length / 1024).toFixed(0)} KB`); };
// of the kits only the models the course names
const used = namesQuoted(readFileSync(`${here}course.js`, 'utf8'));
for (const k of ['flora', 'scan_rocks', 'cliffs']) put(`kits/${k}.glb`, pruneKit(new Uint8Array(readFileSync(`${root}assets/world/kits/${k}.glb`)), used, k).bytes);
for (const f of ['toaku', 'tahu', 'dreadnought']) for (const p of ['', 'traversal/']) put(`models/${p}${f}.glb`, readFileSync(`${root}assets/models/${p}${f}.glb`));
if (own) for (const p of ['tonua.glb', 'traversal/tonua.glb']) { if (!existsSync(`${own}/${p}`)) throw new Error(`no ${own}/${p}`); put(`models/${p}`, readFileSync(`${own}/${p}`)); }
const files = `(() => { const wait = {};
window.__got = (u, s) => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); wait[u](b); delete wait[u]; };
window.__file = (u) => new Promise((ok, no) => { wait[u] = ok; const s = document.createElement('script'); s.src = 'data/' + u.replace(/[^\\w]+/g, '_') + '.js'; s.onload = () => s.remove(); s.onerror = () => no(new Error(u)); document.head.append(s); }); })();`;
writeFileSync(`${out}/index.html`, readFileSync(`${here}index.html`, 'utf8').replace('<script type="module" src="page.js"></script>', `<script>${files}</script><script src="page.js"></script>`));
