// Bundles src/ into dist/ as a classic (non-module) script so it runs from file:// in an Android WebView.
//  - fonts (assets/fonts, SIL OFL) are inlined into style.css as data URIs: a WebView page loaded
//    from file:// may not fetch font files cross-origin, inline fonts always load
//  - the main-menu key art (assets/branding/key-art.jpg) is written to dist/ui/ as WebP plus a small
//    pre-blurred backdrop, so the menu never runs a live blur filter
import { build } from 'esbuild';
import sharp from 'sharp';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';

// OUT=<dir> builds elsewhere (a second build while checks run from dist/); dist/ by default
const OUT = process.env.OUT || 'dist';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/ui`, { recursive: true });
await build({
  entryPoints: ['src/js/main.js'],
  bundle: true, minify: true, format: 'iife', target: ['chrome80'],
  outfile: `${OUT}/game.js`, legalComments: 'none',
  loader: { '.glb': 'binary', '.jpg': 'binary' }, // models and cinematic textures embedded: the game also runs from file:// and in the APK WebView
  // the build's version (package.json), for what the game reports of itself (the benchmark's header); BUILD_TAG=<tag>
  // reports it as <version>+<tag> (0.31.1+diag.1). DIAG=1: the Stage 0 diagnostic build (__DIAG__: src/js/perf/diagHost.js
  // and its hooks in main.js); without it __DIAG__ is false and esbuild drops all of that code.
  define: {
    __BUILD__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version + (process.env.BUILD_TAG ? `+${process.env.BUILD_TAG}` : '')),
    __DIAG__: process.env.DIAG === '1' ? 'true' : 'false',
  },
});
cpSync('src/index.html', `${OUT}/index.html`);

// The open worlds' data: one script per world (dist/world/<id>.js), added to the page when the world is first
// entered (src/js/world/loader.js). The pipeline's raw .bin files and the kits' models are deflated here
// (src/js/world/data/ inflates them); an `optional:` import of a file that is not there yet is an empty array.
const worldData = {
  name: 'world-data',
  setup(b) {
    b.onResolve({ filter: /^optional:/ }, (a) => ({ path: resolve(a.resolveDir, a.path.slice('optional:'.length)), namespace: 'optional' }));
    // deflated: the kits (flat-shaded geometry: a fifth of their size) and the fighters' traversal clips (two fifths)
    // (and the ground cover's masks, an optional .bin: island data made before the geology overhaul has none)
    // (and the GPU texture pack's KTX 2.0 containers: ASTC blocks of pictures with clear areas, about half their size)
    // (and the imported villages' models and collision: tools/villages/import.mjs)
    const deflated = /[\\/]assets[\\/](world[\\/]kits|models[\\/]traversal)[\\/][^\\/]+\.glb$|[\\/]assets[\\/]world[\\/]matanui[\\/]cover\.bin$|\.ktx2$|[\\/]assets[\\/]world[\\/]villages[\\/][^\\/]+[\\/](village\.glb|collision\.bin)$/;
    b.onLoad({ filter: /.*/, namespace: 'optional' }, (a) => {
      const bytes = existsSync(a.path) ? readFileSync(a.path) : new Uint8Array(0);
      return { contents: bytes.length && deflated.test(a.path) ? deflateSync(bytes, { level: 9 }) : bytes, loader: 'binary', watchFiles: [a.path], resolveDir: dirname(a.path) };
    });
    b.onLoad({ filter: /[\\/]assets[\\/]world[\\/].*\.bin$/ }, (a) => ({ contents: deflateSync(readFileSync(a.path), { level: 9 }), loader: 'binary' }));
  },
};
// (the island's pictures are two more scripts, of which the game adds one: the GPU texture pack where the GPU samples
// ASTC, the WebP/JPEG originals elsewhere; src/js/world/data/matanuiGpuData.js, matanuiTexData.js)
for (const [id, entry] of [['matanui', 'matanuiData'], ['matanui-tex', 'matanuiTexData'], ['matanui-gpu', 'matanuiGpuData']]) {
  await build({
    entryPoints: [`src/js/world/data/${entry}.js`],
    bundle: true, minify: true, format: 'iife', target: ['chrome80'],
    outfile: `${OUT}/world/${id}.js`, legalComments: 'none',
    loader: { '.png': 'binary', '.webp': 'binary', '.glb': 'binary', '.jpg': 'binary', '.ktx2': 'binary' }, plugins: [worldData],
  });
  console.log(`world data -> ${OUT}/world/${id}.js (${(statSync(`${OUT}/world/${id}.js`).size / 1048576).toFixed(2)} MB)`);
}

const css = readFileSync('src/style.css', 'utf8').replace(/url\('fonts\/([\w.-]+\.woff2)'\)/g, (_, f) =>
  `url(data:font/woff2;base64,${readFileSync(`assets/fonts/${f}`).toString('base64')})`);
writeFileSync(`${OUT}/style.css`, css);

const art = 'assets/branding/key-art.jpg';
await sharp(art).webp({ quality: 86, effort: 5 }).toFile(`${OUT}/ui/key-art.webp`);
await sharp(art).resize(240, 360).blur(10).modulate({ brightness: 0.8 }).jpeg({ quality: 70 }).toFile(`${OUT}/ui/key-art-blur.jpg`);
console.log(`web build -> ${OUT}/`);
