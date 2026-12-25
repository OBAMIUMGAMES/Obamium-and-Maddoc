// Bundles src/ into dist/ as a classic (non-module) script so it runs from file:// in an Android WebView.
//  - fonts (assets/fonts, SIL OFL) are inlined into style.css as data URIs: a WebView page loaded
//    from file:// may not fetch font files cross-origin, inline fonts always load
//  - the main-menu key art (assets/branding/key-art.jpg) is written to dist/ui/ as WebP plus a small
//    pre-blurred backdrop, so the menu never runs a live blur filter
import { build } from 'esbuild';
import sharp from 'sharp';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { packGlb } from './meshpack.mjs';
import { packLandmark, packUnderworld } from './dracopack.mjs';
import { longPack, gridPack } from './repack.mjs';
import { namesIn, namesQuoted, pruneKit } from './kitprune.mjs';
import { readGpuTexture, writeGpuTexture } from '../src/js/world/gpuTextures.js';

// OUT=<dir> builds elsewhere (a second build while checks run from dist/); dist/ by default
const OUT = process.env.OUT || 'dist';
// APK=1: the build for the Android package (tools/build-apk.sh): see `halved` below
const APK = process.env.APK === '1';
// ONLY=onu,... (development): build the game's code and these worlds' scripts again in an OUT that is already whole
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
if (!ONLY) rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/ui`, { recursive: true });
await build({
  entryPoints: ['src/js/main.js'],
  bundle: true, minify: !process.env.READABLE, format: 'iife', target: ['chrome80'],
  outfile: `${OUT}/game.js`, legalComments: 'none',
  loader: { '.glb': 'binary', '.jpg': 'binary' }, // models and cinematic textures embedded: the game also runs from file:// and in the APK WebView
  // the build's version (package.json), for what the game reports of itself (the benchmark's header)
  define: { __BUILD__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
});
cpSync('src/index.html', `${OUT}/index.html`);

// The open worlds' data: one script per world (dist/world/<id>.js), added to the page when the world is first
// entered (src/js/world/loader.js). The pipeline's raw .bin files and the kits' models are deflated here
// (src/js/world/data/ inflates them); an `optional:` import of a file that is not there yet is an empty array.
// The landmarks' pictures are streamed (src/js/world/textureStream.js): their levels of TAIL texels and under stay in the
// texture pack, the larger ones go to a script each (dist/world/lm/<hash>.js; pictures that are the same share one)
const TAIL = 128, heads = new Map();
function cutPicture(bytes) {
  const t = readGpuTexture(new Uint8Array(bytes));
  const k = t.mipmaps.findIndex((m) => Math.max(m.width, m.height) <= TAIL);
  if (k < 1 || t.layers) return bytes;
  const whole = Buffer.concat(t.mipmaps.slice(0, k).map((m) => Buffer.from(m.data)));
  const head = createHash('sha256').update(whole).update(`${t.width}x${t.height} ${t.format}`).digest('hex').slice(0, 12);
  if (!heads.has(head)) heads.set(head, deflateSync(whole, { level: 9 }).toString('base64'));
  return Buffer.from(writeGpuTexture(t.mipmaps.slice(k).map((m) => m.data.slice()), { width: t.mipmaps[k].width, height: t.mipmaps[k].height, block: t.block, srgb: t.srgb, head }));
}
// The kits' models that neither the island's data nor the game's code names stay out of the game (tools/kitprune.mjs)
const named = namesIn(JSON.parse(readFileSync('assets/world/matanui/island.json', 'utf8')));
for (const f of readdirSync('src/js', { recursive: true })) if (String(f).endsWith('.js')) namesQuoted(readFileSync(`src/js/${f}`, 'utf8'), named);
function pruned(path, bytes) {
  const id = path.split(/[\\/]/).pop().replace('.glb', ''), r = pruneKit(new Uint8Array(bytes), named, id);
  if (r.dropped.length) console.log(`left out of ${id} (placed nowhere): ${r.dropped.join(', ')}`);
  return r.bytes;
}
const landmarkList = new Map(JSON.parse(readFileSync('assets/world/landmarks/landmarks.json', 'utf8')).landmarks.map((l) => [l.id, l.materials]));
const landmarkMaterials = (id) => landmarkList.get(id) || {};
const worldData = {
  name: 'world-data',
  setup(b) {
    b.onResolve({ filter: /^text:/ }, (a) => ({ path: resolve(a.resolveDir, a.path.slice(5)), namespace: 'text' }));
    b.onLoad({ filter: /.*/, namespace: 'text' }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text', watchFiles: [a.path] }));
    b.onResolve({ filter: /^optional:/ }, (a) => ({ path: resolve(a.resolveDir, a.path.slice('optional:'.length)), namespace: 'optional' }));
    // deflated: the kits (flat-shaded geometry: a fifth of their size) and the fighters' traversal clips (two fifths)
    // (and the ground cover's masks, an optional .bin: island data made before the geology overhaul has none)
    // (and the GPU texture pack's KTX 2.0 containers: ASTC blocks of pictures with clear areas, about half their size)
    const deflated = /[\\/]assets[\\/](world[\\/]kits|models[\\/]traversal)[\\/][^\\/]+\.glb$|[\\/]assets[\\/]world[\\/]matanui[\\/](cover|currents)\.bin$|\.ktx2$/;
    const halved = /[\\/]assets[\\/]world[\\/](landmarks|onu)[\\/]tex[\\/][^\\/]+\.jpg$/;
    // (the world's models are packed first (tools/meshpack.mjs: meshopt, floats to 18 bits), unpacked by the data scripts)
    // (the landmarks and the underworld: with Draco, exactly - tools/dracopack.mjs; unpacked on workers, src/js/world/meshDecoder.js)
    const packed = /[\\/]assets[\\/]world[\\/]kits[\\/][^\\/]+\.glb$/, landmark = /[\\/]assets[\\/]world[\\/]landmarks[\\/]([^\\/]+)\.glb$/;
    b.onLoad({ filter: /.*/, namespace: 'optional' }, async (a) => {
      let bytes = existsSync(a.path) ? readFileSync(a.path) : new Uint8Array(0);
      if (bytes.length && /[\\/]assets[\\/]world[\\/]landmarks[\\/]gpu[\\/][^\\/]+\.ktx2$/.test(a.path)) bytes = cutPicture(bytes);
      if (bytes.length && /[\\/]assets[\\/]world[\\/]kits[\\/][^\\/]+\.glb$/.test(a.path)) bytes = pruned(a.path, bytes);
      if (bytes.length && landmark.test(a.path)) return { contents: await packLandmark(new Uint8Array(bytes), landmarkMaterials(landmark.exec(a.path)[1])), loader: 'binary', watchFiles: [a.path], resolveDir: dirname(a.path) };
      if (bytes.length && packed.test(a.path)) {
        bytes = (await packGlb(new Uint8Array(bytes))).bytes;
        const long = longPack(bytes, 16);
        if (deflateSync(long, { level: 9 }).length < deflateSync(bytes, { level: 9 }).length) bytes = long;
      }
      // the APK (APK=1, tools/build-apk.sh): the fallback pack's per-material pictures (landmarks, the underworld) at a quarter
      // of their size. Android phones whose GPU samples ASTC (nearly all) never read them - they use the GPU pack at full size -
      // and the few that do not are old phones that could not hold them full size uncompressed (four bytes a texel).
      if (bytes.length && APK && halved.test(a.path)) bytes = await sharp(bytes).resize({ width: Math.max(256, (await sharp(bytes).metadata()).width >> 2) }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      return { contents: bytes.length && deflated.test(a.path) ? deflateSync(bytes, { level: 9 }) : bytes, loader: 'binary', watchFiles: [a.path], resolveDir: dirname(a.path) };
    });
    b.onLoad({ filter: /[\\/]assets[\\/]world[\\/].*\.bin$/ }, async (a) => {
      let bytes = readFileSync(a.path);
      if (/[\\/]onu[\\/]geo\.bin$/.test(a.path)) return { contents: await packUnderworld(new Uint8Array(bytes), JSON.parse(readFileSync(resolve(dirname(a.path), 'onu.json'), 'utf8')).underground.geo), loader: 'binary' };
      if (/[\\/]matanui[\\/]sky\.bin$/.test(a.path)) { const { nx, nz } = JSON.parse(readFileSync(resolve(dirname(a.path), 'island.json'), 'utf8')).sky; bytes = gridPack(bytes, nx, nz); }
      return { contents: deflateSync(bytes, { level: 9 }), loader: 'binary' };
    });
  },
};
// (the island's pictures are two more scripts, of which the game adds one: the GPU texture pack where the GPU samples
// ASTC, the WebP/JPEG originals elsewhere; src/js/world/data/matanuiGpuData.js, matanuiTexData.js)
for (const [id, entry] of [['meshdec', 'meshDecoderData'], ['matanui', 'matanuiData'], ['matanui-tex', 'matanuiTexData'], ['matanui-gpu', 'matanuiGpuData'], ['onu', 'onuData'], ['onu-tex', 'onuTexData'], ['onu-gpu', 'onuGpuData']]) {
  if (ONLY && !ONLY.includes(id)) continue;
  await build({
    entryPoints: [`src/js/world/data/${entry}.js`],
    bundle: true, minify: !process.env.READABLE, format: 'iife', target: ['chrome80'],
    outfile: `${OUT}/world/${id}.js`, legalComments: 'none',
    loader: { '.png': 'binary', '.webp': 'binary', '.glb': 'binary', '.jpg': 'binary', '.ktx2': 'binary', '.wasm': 'binary' }, plugins: [worldData],
  });
  console.log(`world data -> ${OUT}/world/${id}.js (${(statSync(`${OUT}/world/${id}.js`).size / 1048576).toFixed(2)} MB)`);
}

if (ONLY) process.exit(0);
mkdirSync(`${OUT}/world/lm`, { recursive: true });
let headBytes = 0;
for (const [id, text] of heads) { headBytes += text.length; writeFileSync(`${OUT}/world/lm/${id}.js`, `(window.__worldData||(window.__worldData={}))["lm/${id}"]=()=>"${text}";`); }
console.log(`streamed pictures -> ${OUT}/world/lm/ (${heads.size} files, ${(headBytes / 1048576).toFixed(2)} MB)`);

const css = readFileSync('src/style.css', 'utf8').replace(/url\('fonts\/([\w.-]+\.woff2)'\)/g, (_, f) =>
  `url(data:font/woff2;base64,${readFileSync(`assets/fonts/${f}`).toString('base64')})`);
writeFileSync(`${OUT}/style.css`, css);

const art = 'assets/branding/key-art.jpg';
await sharp(art).webp({ quality: 86, effort: 5 }).toFile(`${OUT}/ui/key-art.webp`);
await sharp(art).resize(240, 360).blur(10).modulate({ brightness: 0.8 }).jpeg({ quality: 70 }).toFile(`${OUT}/ui/key-art-blur.jpg`);
console.log(`web build -> ${OUT}/`);
