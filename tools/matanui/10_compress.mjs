#!/usr/bin/env node
/**
 * THE GPU TEXTURE PACK (performance overhaul phase 7; production/perf-overhaul/audit/05-assets-textures-cpu.md §7.1).
 *
 * The island's largest pictures, compressed for the GPU: ASTC blocks in KTX 2.0 containers, every mip level made here
 * (a compressed texture's levels cannot be made on the GPU), written to assets/world/matanui/gpu/ with gpu.json, which
 * lists them with the hash of the picture each was made from. The game samples them as they are on a GPU with ASTC
 * (src/js/world/gpuTextures.js) and reads the WebP/JPEG originals elsewhere (src/js/world/loader.js).
 *
 *   ground   the ground materials' sheet (tools/matanui/05_textures.py) sliced into its array of layers exactly as
 *            loader.js groundLayers slices it (colour from a material's slot, its height into alpha from the next
 *            slots), plus the layers' mean colours, which the game otherwise measures on the decoded pixels
 *   foliage  the flora kit's atlas (tools/envassets/flora_kit.py)             cover  the ground cover's atlas (cover_kit.py)
 *   barkC/N  the bark sheet's colour and relief                              rockC/N  the scanned rocks' colour and relief
 *   koroTa   Ta-Koro's own materials (tools/matanui/kits/tex_koro_ta.py): a strip of square pictures side by side, one
 *            layer each, listed (names, metres, mean colours) from the strip's own koro_ta_tex.json
 *
 * Mip levels: each half the one before, a 2 x 2 box filter; colour averaged in linear light (what WebGL's
 * generateMipmap does for an sRGB texture, and what terrainMaterial.js layerMeans assumes), alpha and the data
 * sheets (relief: normal x y, occlusion) as they are.
 *
 * Run it again whenever one of the pictures is made again: tests/unit/world/gpu-textures.test.mjs fails while a
 * picture's hash differs from the one in gpu.json.
 *
 *   node tools/matanui/10_compress.mjs [--only=ground,foliage] [--quality=thorough]
 *
 * Needs astcenc (Arm's ASTC encoder, Apache 2.0; Ubuntu: apt-get install astcenc).
 */
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../../src/js/config.js';
import { layerMeans } from '../../src/js/world/terrainMaterial.js';
import { astcBytes, mipChain, readGpuTexture, writeGpuTexture } from '../../src/js/world/gpuTextures.js';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const OUT = join(ROOT, 'assets/world/matanui/gpu');

/**
 * What is packed. `block`: ASTC block size (6x6: 3.56 bits a texel; the relief sheets carry three independent data
 * channels, so they are not given astcenc's two-channel normal mode). `srgb`: colour (decoded to linear light by the
 * GPU); otherwise data.
 */
const SPECS = [
  { name: 'ground', src: 'assets/world/matanui/ground.webp', srgb: true, block: [6, 6], sheet: true },
  { name: 'foliage', src: 'assets/world/kits/foliage.webp', srgb: true, block: [6, 6] },
  { name: 'cover', src: 'assets/world/kits/cover.webp', srgb: true, block: [6, 6] },
  { name: 'barkC', src: 'assets/world/kits/barkdetail-c.jpg', srgb: true, block: [6, 6] },
  { name: 'barkN', src: 'assets/world/kits/barkdetail-n.jpg', srgb: false, block: [6, 6] },
  { name: 'rockC', src: 'assets/world/kits/rockdetail-c.jpg', srgb: true, block: [6, 6] },
  { name: 'rockN', src: 'assets/world/kits/rockdetail-n.jpg', srgb: false, block: [6, 6] },
  { name: 'koroTa', src: 'assets/world/kits/koro_ta_tex.webp', srgb: true, block: [6, 6], strip: 'assets/world/kits/koro_ta_tex.json' },
];

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const only = args.only ? new Set(args.only.split(',')) : null;
const quality = args.quality || 'thorough';
const threads = String(Math.max(1, cpus().length));

// --- sRGB <-> linear ---
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb8 = (v) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
};

/** RGBA8 to floats: colour in linear light when `srgb`, everything else (alpha, data) as value / 255. */
function toFloat(px, srgb) {
  const f = new Float32Array(px.length);
  for (let i = 0; i < px.length; i++) f[i] = srgb && (i & 3) !== 3 ? TO_LIN[px[i]] : px[i] / 255;
  return f;
}
/** Floats back to RGBA8 (toFloat's inverse, rounded). */
function toBytes(f, srgb) {
  const px = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) px[i] = srgb && (i & 3) !== 3 ? toSrgb8(f[i]) : Math.max(0, Math.min(255, Math.round(f[i] * 255)));
  return px;
}
/** The next mip level down: each texel the mean of the (up to) 2 x 2 texels it covers. */
function half(f, w, h) {
  const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), out = new Float32Array(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    const ys = h > 1 ? [2 * y, 2 * y + 1] : [0], xs = w > 1 ? [2 * x, 2 * x + 1] : [0];
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (const yy of ys) for (const xx of xs) s += f[(yy * w + xx) * 4 + c];
      out[(y * w2 + x) * 4 + c] = s / (ys.length * xs.length);
    }
  }
  return out;
}
/** A picture's full mip chain as RGBA8 levels, the largest (the picture itself) first. */
function levelsOf(px, w, h, srgb) {
  const chain = mipChain(w, h), out = [px];
  let f = toFloat(px, srgb);
  for (let i = 1; i < chain.length; i++) {
    f = half(f, chain[i - 1][0], chain[i - 1][1]);
    out.push(toBytes(f, srgb));
  }
  return out;
}

let tmp = null;
let seq = 0;
/** One RGBA8 image compressed by astcenc: its blocks (the .astc file's, without its 16-byte header). */
async function astc(px, w, h, [bx, by], srgb) {
  const png = join(tmp, `${seq}.png`), out = join(tmp, `${seq++}.astc`);
  await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 0 }).toFile(png);
  execFileSync('astcenc', [srgb ? '-cs' : '-cl', png, out, `${bx}x${by}`, `-${quality}`, '-silent', '-j', threads], { stdio: ['ignore', 'ignore', 'inherit'] });
  const file = readFileSync(out);
  if (file.readUInt32LE(0) !== 0x5ca1ab13) throw new Error(`${out}: not an .astc file`);
  const fw = file[7] | (file[8] << 8) | (file[9] << 16), fh = file[10] | (file[11] << 8) | (file[12] << 16);
  if (file[4] !== bx || file[5] !== by || fw !== w || fh !== h) throw new Error(`${out}: ${file[4]}x${file[5]} blocks, ${fw} x ${fh}`);
  const blocks = new Uint8Array(file.subarray(16));
  if (blocks.byteLength !== astcBytes(w, h, bx, by)) throw new Error(`${out}: ${blocks.byteLength} bytes of blocks`);
  return { blocks, file: out };
}
/** PSNR (dB) of `b` against `a`, RGBA8, over the channels that vary in `a` (a constant alpha is left out). */
function psnr(a, b) {
  let alpha = false;
  for (let i = 3; i < a.length; i += 4) if (a[i] !== a[3]) { alpha = true; break; }
  let se = 0, n = 0;
  for (let i = 0; i < a.length; i++) {
    if (!alpha && (i & 3) === 3) continue;
    const d = a[i] - b[i]; se += d * d; n++;
  }
  return se === 0 ? 99 : 10 * Math.log10((255 * 255) / (se / n));
}
/** The level-0 image astcenc's own decoder makes of `file` (for the PSNR the pack reports). */
async function decoded(file, srgb) {
  const png = `${file}.dec.png`;
  execFileSync('astcenc', [srgb ? '-ds' : '-dl', file, png, '-silent'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
}

/** A picture's RGBA8 pixels. */
async function pixels(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), w: info.width, h: info.height };
}

/**
 * The ground sheet's layers, as loader.js groundLayers makes them: slot k's inner `size` px (slots of size + 2 gutter
 * px, `cols` to a row); layer l < count is slot l's colour with slot count + l's grey as alpha; with `medium` 2, one
 * more layer of slot 2 count's colour with slot 2 count + 1's grey.
 */
function groundLayers({ px, w, h }, { size, cols, count, gutter, medium }) {
  const pitch = size + 2 * gutter, rows = Math.ceil((count * 2 + medium) / cols);
  if (w < cols * pitch || h < rows * pitch) throw new Error(`ground sheet is ${w} x ${h}, expected ${cols * pitch} x ${rows * pitch}`);
  const cell = (k, out, alphaOnly) => {
    const x0 = (k % cols) * pitch + gutter, y0 = Math.floor(k / cols) * pitch + gutter;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = ((y0 + y) * w + x0 + x) * 4, d = (y * size + x) * 4;
      if (alphaOnly) out[d + 3] = px[s];
      else { out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2]; out[d + 3] = px[s + 3]; }
    }
  };
  const extra = medium >= 2 ? 1 : 0, layers = [];
  for (let l = 0; l < count + extra; l++) {
    const out = new Uint8Array(size * size * 4);
    cell(l < count ? l : 2 * count, out, false);
    cell(l < count ? count + l : 2 * count + 1, out, true);
    layers.push(out);
  }
  return { layers, size, count, medium: extra ? count : -1 };
}

async function main() {
  try { execFileSync('astcenc', ['-version'], { stdio: 'ignore' }); } catch (e) { throw new Error('astcenc is not installed (Ubuntu: apt-get install astcenc)'); }
  mkdirSync(OUT, { recursive: true });
  tmp = mkdtempSync(join(tmpdir(), 'mn-astc-'));
  const listPath = join(OUT, 'gpu.json');
  const list = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : {};
  list.note = 'made by tools/matanui/10_compress.mjs from the pictures named here: do not edit; run it again when one of them changes';
  list.encoder = `astcenc ${execFileSync('astcenc', ['-version']).toString().match(/v([\d.]+)/)[1]} -${quality}`;
  list.textures = list.textures || {};
  try {
    for (const s of SPECS) {
      if (only && !only.has(s.name)) continue;
      const t0 = Date.now(), src = join(ROOT, s.src);
      const bytes = readFileSync(src);
      const pic = await pixels(src);
      // the images to pack: the ground's layers, or the one picture
      let images, w, h, ground = null;
      if (s.sheet) {
        const sheet = CONFIG.matanui.terrain.sheet;
        ground = groundLayers(pic, sheet);
        images = ground.layers; w = h = ground.size;
        const all = new Uint8Array(w * h * 4 * ground.count);
        for (let l = 0; l < ground.count; l++) all.set(ground.layers[l], l * w * h * 4);
        list.ground = { sheet: { ...sheet }, size: ground.size, count: ground.count, medium: ground.medium, means: layerMeans(all, w, ground.count).map((c) => c.map((v) => Number(v.toFixed(6)))) };
      } else if (s.strip) {
        // a strip: square pictures side by side, the strip's height each, as its listing names them
        const info = JSON.parse(readFileSync(join(ROOT, s.strip), 'utf8'));
        w = h = pic.h;
        if (pic.w !== w * info.layers.length || info.size !== w) throw new Error(`${s.src} is ${pic.w} x ${pic.h}, its listing says ${info.layers.length} of ${info.size}`);
        images = info.layers.map((_, l) => {
          const out = new Uint8Array(w * h * 4);
          for (let y = 0; y < h; y++) out.set(pic.px.subarray((y * pic.w + l * w) * 4, (y * pic.w + l * w + w) * 4), y * w * 4);
          return out;
        });
        list[s.name] = { size: w, names: info.layers.map((m) => m.name), metres: info.layers.map((m) => m.metres), means: info.layers.map((m) => m.mean), listing: s.strip };
      } else { images = [pic.px]; w = pic.w; h = pic.h; }
      const chain = mipChain(w, h);
      const levels = chain.map(([lw, lh]) => new Uint8Array(astcBytes(lw, lh, s.block[0], s.block[1]) * images.length));
      let worst = 99, sum = 0;
      for (let k = 0; k < images.length; k++) {
        const mips = levelsOf(images[k], w, h, s.srgb);
        for (let i = 0; i < chain.length; i++) {
          const { blocks, file } = await astc(mips[i], chain[i][0], chain[i][1], s.block, s.srgb);
          levels[i].set(blocks, k * blocks.byteLength);
          if (i === 0) { const p = psnr(images[k], await decoded(file, s.srgb)); worst = Math.min(worst, p); sum += p; }
        }
      }
      const file = writeGpuTexture(levels, { width: w, height: h, layers: s.sheet || s.strip ? images.length : 0, block: s.block, srgb: s.srgb });
      writeFileSync(join(OUT, `${s.name}.ktx2`), file);
      const back = readGpuTexture(file);   // (read back as the game reads it)
      list.textures[s.name] = {
        file: `${s.name}.ktx2`, source: s.src, sha256: createHash('sha256').update(bytes).digest('hex'),
        block: s.block, srgb: s.srgb, width: w, height: h, layers: back.layers, levels: back.mipmaps.length,
        gpuBytes: back.bytes, rgba8Bytes: Math.round(chain.reduce((a, [lw, lh]) => a + lw * lh * 4, 0) * images.length),
        psnr: { mean: Number((sum / images.length).toFixed(2)), worst: Number(worst.toFixed(2)) },
      };
      const e = list.textures[s.name];
      console.log(`${s.name}: ${w} x ${h}${e.layers ? ` x ${e.layers}` : ''}, ${e.levels} levels, ASTC ${s.block.join('x')} ${s.srgb ? 'sRGB' : 'linear'}: ` +
        `${(e.gpuBytes / 1048576).toFixed(2)} MB (RGBA8 ${(e.rgba8Bytes / 1048576).toFixed(2)} MB), PSNR mean ${e.psnr.mean} worst ${e.psnr.worst} dB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  writeFileSync(listPath, `${JSON.stringify(list, null, 1)}\n`);
  console.log(`-> ${OUT}`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
