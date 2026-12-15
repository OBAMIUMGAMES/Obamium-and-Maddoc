#!/usr/bin/env node
/**
 * A VILLAGE'S TEXTURE LAYERS (tools/villages/README.md, "Textures"): the pictures its surfaces are drawn with, one
 * layer per surface family (the configuration's `layerNames`), stacked top to bottom in two sheets:
 *   <out>/colour.webp   size x (size x layers), sRGB: the colour with the scan's occlusion laid in
 *   <out>/normal.webp   normalSize x (normalSize x layers): the relief, OpenGL convention (+y up the picture)
 * tools/matanui/10_compress.mjs packs both for the GPU (ASTC arrays); the game reads them as texture arrays
 * (src/js/world/village.js). A layer is a Poly Haven scan from tools/envassets/cache/polyhaven (fetch.py; licences in
 * tools/envassets/manifest.json), or a picture of the source GLB's own (`glb:<image name>`), regraded (the `textures`
 * block of the configuration says how and why).
 *
 *   node tools/villages/textures.mjs tools/villages/<id>.json [--src=<file.glb>] [--out=<dir>]
 */
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource } from './lib/source.mjs';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const cfgPath = resolve(process.argv[2] || join(ROOT, 'tools/villages/ta_koro.json'));
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
const T = cfg.textures;
const OUT = resolve(ROOT, args.out || cfg.out);
const PH = join(ROOT, 'tools/envassets/cache/polyhaven');

const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb8 = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055))));

let glbImages = null;
async function bytesOf(ref) {
  if (ref.startsWith('glb:')) {
    if (!glbImages) glbImages = (await readSource(resolve(ROOT, args.src || cfg.source))).images;
    const im = glbImages.find((m) => m.name === ref.slice(4));
    if (!im) throw new Error(`the source has no picture ${ref}`);
    return Buffer.from(im.bytes);
  }
  throw new Error(`unknown picture source ${ref}: glb:<image> (the source's own) or polyhaven:<set> (phMap)`);
}
/** A Poly Haven set's map (diff, nor_gl, ao) as cached by fetch.py. */
function phMap(name, map) {
  const f = join(PH, name, `${name}_${map}_1k.jpg`);
  if (!existsSync(f)) throw new Error(`${f} is not cached: python3 -I tools/envassets/fetch.py --only ${name}`);
  return readFileSync(f);
}
/** A picture as RGB floats at `size` x `size` (linear light when `lin`). */
async function load(buf, size, lin) {
  const { data } = await sharp(buf).removeAlpha().resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const f = new Float32Array(size * size * 3);
  for (let i = 0; i < f.length; i++) f[i] = lin ? TO_LIN[data[i]] : data[i] / 255;
  return f;
}
/** A grey picture's broad shape: blurred over a quarter of it, wrapped (the layer repeats). */
async function broad(lum, size) {
  // (tiled 3 x 3 so the blur wraps; the middle tile kept)
  const big = Buffer.alloc(size * 3 * size * 3);
  for (let ty = 0; ty < 3; ty++) for (let y = 0; y < size; y++) for (let tx = 0; tx < 3; tx++) for (let x = 0; x < size; x++) {
    big[(ty * size + y) * size * 3 + tx * size + x] = Math.max(0, Math.min(255, Math.round(lum[y * size + x] * 255)));
  }
  const { data } = await sharp(big, { raw: { width: size * 3, height: size * 3, channels: 1 } }).blur(size / 8).raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = Math.max(1, data[(size + y) * size * 3 + size + x]) / 255;
  return out;
}

async function colourLayer(name, L) {
  const S = T.size;
  const ph = L.src.startsWith('polyhaven:') ? L.src.slice(10) : null;
  const c = await load(ph ? phMap(ph, 'diff') : await bytesOf(L.src), S, true);
  // occlusion: the scan's ao map, or the R of the GLB's occlusion/roughness/metal picture
  if (L.ao) {
    const aoBuf = ph ? phMap(ph, 'ao') : L.orm ? await bytesOf(L.orm) : null;
    if (aoBuf) {
      const a = await load(aoBuf, S, false);
      for (let p = 0; p < S * S; p++) { const k = 1 - L.ao * (1 - a[p * 3]); c[p * 3] *= k; c[p * 3 + 1] *= k; c[p * 3 + 2] *= k; }
    }
  }
  const lum = new Float32Array(S * S);
  for (let p = 0; p < S * S; p++) lum[p] = 0.2126 * c[p * 3] + 0.7152 * c[p * 3 + 1] + 0.0722 * c[p * 3 + 2];
  if (L.even) {
    // take out the broad light and shade (in sRGB-ish lightness, then back)
    const l8 = lum.map((v) => v ** (1 / 2.2));
    const b = await broad(l8, S);
    let m = 0; for (let p = 0; p < S * S; p++) m += b[p]; m /= S * S;
    for (let p = 0; p < S * S; p++) {
      const k = (1 + L.even * (m / b[p] - 1)) ** 2.2;
      c[p * 3] *= k; c[p * 3 + 1] *= k; c[p * 3 + 2] *= k; lum[p] *= k;
    }
  }
  if (L.chroma !== undefined) for (let p = 0; p < S * S; p++) for (let k = 0; k < 3; k++) c[p * 3 + k] = lum[p] + (c[p * 3 + k] - lum[p]) * L.chroma;
  if (L.mean) {
    const m = [0, 0, 0];
    for (let p = 0; p < S * S; p++) for (let k = 0; k < 3; k++) m[k] += c[p * 3 + k];
    for (let k = 0; k < 3; k++) m[k] /= S * S;
    for (let p = 0; p < S * S; p++) for (let k = 0; k < 3; k++) c[p * 3 + k] *= L.mean[k] / Math.max(1e-6, m[k]);
  }
  const out = Buffer.alloc(S * S * 3);
  for (let i = 0; i < out.length; i++) out[i] = toSrgb8(c[i]);
  const m8 = [0, 0, 0];
  for (let p = 0; p < S * S; p++) for (let k = 0; k < 3; k++) m8[k] += out[p * 3 + k];
  console.log(`${name}: ${L.src}, mean sRGB ${m8.map((v) => Math.round(v / (S * S))).join(', ')}`);
  return out;
}

async function normalLayer(L) {
  const N = T.normalSize;
  const ph = L.src.startsWith('polyhaven:') ? L.src.slice(10) : null;
  const buf = ph ? phMap(ph, 'nor_gl') : L.normal ? await bytesOf(L.normal) : null;
  if (!buf) return Buffer.alloc(N * N * 3, Buffer.from([128, 128, 255]));
  const { data } = await sharp(buf).removeAlpha().resize(N, N, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return data;
}

mkdirSync(OUT, { recursive: true });
const names = cfg.layerNames;
const S = T.size, N = T.normalSize;
const colour = Buffer.alloc(S * S * 3 * names.length), normal = Buffer.alloc(N * N * 3 * names.length);
for (let l = 0; l < names.length; l++) {
  const L = T.layers[names[l]];
  if (!L) throw new Error(`no texture for layer ${names[l]}`);
  (await colourLayer(names[l], L)).copy(colour, l * S * S * 3);
  (await normalLayer(L)).copy(normal, l * N * N * 3);
}
await sharp(colour, { raw: { width: S, height: S * names.length, channels: 3 } }).webp({ quality: 90, effort: 6 }).toFile(join(OUT, 'colour.webp'));
await sharp(normal, { raw: { width: N, height: N * names.length, channels: 3 } }).webp({ quality: 92, effort: 6 }).toFile(join(OUT, 'normal.webp'));
console.log(`-> ${join(OUT, 'colour.webp')} (${S} x ${S * names.length}), ${join(OUT, 'normal.webp')} (${N} x ${N * names.length})`);
