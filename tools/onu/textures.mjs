#!/usr/bin/env node
/**
 * THE UNDERWORLD'S PICTURES (design/mata-nui/ONU_KORO_UNDERWORLD.md, "Engine"): per game material of the geometry
 * (tools/onu/export.py MATERIALS) its colour (sRGB, the ORM map's occlusion folded in) and its normal map, from the
 * Onu-Koro hero pack's shared CC0 textures (its SOURCES.md), as the game samples them:
 *
 *   <out>/tex/<m>_c.jpg, <m>_n.jpg     where the GPU has no ASTC (world/onu-tex.js)
 *   <out>/gpu/<m>_c.ktx2, <m>_n.ktx2   ASTC 8x8 in KTX 2.0, every mip level (world/onu-gpu.js; gpuTextures.js)
 *   <out>/tex.json                     the materials and their sizes
 *
 *     node tools/onu/textures.mjs --shared=<Onu-Koro-Hero/shared> [--out=assets/world/onu] [--size=1024] [--only=<m,...>]
 *
 * The Suva's three materials take their own baked maps from its landmark candidate (no --shared needed for them).
 *
 * Needs astcenc and sharp.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, cpus } from 'node:os';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { mipChain, astcBytes, writeGpuTexture } from '../../src/js/world/gpuTextures.js';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const SHARED = args.shared;
const OUT = args.out || 'assets/world/onu';
const SIZE_ALL = Number(args.size || 1024);
const AO = 0.7;
const SUVA = 'production/landmarks/candidates/suva_onu/textures';
const ONLY = args.only ? args.only.split(',') : null;                // how much of the ORM map's occlusion darkens the colour
// game material -> its pictures in the pack's shared/ (normal: whose relief it borrows; none: flat)
const MATERIALS = {
  karst: { c: 'karst_color', n: 'karst_normal', orm: 'karst_orm' },
  damp: { c: 'damp_color', n: 'karst_normal', orm: 'karst_orm' },
  excavated: { c: 'excavated_color', n: 'karst_normal', orm: 'karst_orm' },
  dwelling: { c: 'dwelling_color', n: 'dwelling_normal', orm: 'dwelling_orm' },
  tiles: { c: 'tiles_color', n: 'tiles_normal', orm: 'tiles_orm' },
  foundation: { c: 'foundation_color', n: 'foundation_normal', orm: 'foundation_orm' },
  room: { c: 'room_color', n: 'room_normal', orm: 'room_orm' },
  basalt: { c: 'basalt_color', n: 'basalt_normal', orm: 'basalt_orm' },
  bedrock: { c: 'bedrock_color', n: 'bedrock_normal', orm: 'bedrock_orm' },
  lightstone: { c: 'lightstone_emission', n: null, orm: null },
  // the Suva on the plaza (tools/onu/buildings.py owner_suva): its own baked maps, from its landmark candidate, toned to
  // the cavern (gain, sat)
  suva_stone: { dir: SUVA, c: 'suva_onu_stone_basecolor', n: 'suva_onu_stone_normal', orm: 'suva_onu_stone_orm', size: 1024, gain: 0.55 },
  suva_masks: { dir: SUVA, c: 'suva_onu_masks_basecolor', n: 'suva_onu_masks_normal', orm: 'suva_onu_masks_orm', size: 512, gain: 0.55 },
  suva_gold: { dir: SUVA, c: 'suva_onu_gold_basecolor', n: 'suva_onu_gold_normal', orm: null, size: 1024, gain: 0.62, sat: 1.25 },
};

const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb8 = (v) => Math.max(0, Math.min(255, Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)));

async function rgba(file, size) {
  const { data } = await sharp(readFileSync(file)).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}
/** The full mip chain, RGBA8, each level the box mean of the one above (colour in linear light when `srgb`). */
function levels(px, w, h, srgb) {
  const chain = mipChain(w, h), out = [px];
  let f = Float32Array.from(px, (v, i) => (srgb && (i & 3) !== 3 ? TO_LIN[v] : v / 255));
  for (let l = 1; l < chain.length; l++) {
    const [pw, ph] = chain[l - 1], [nw, nh] = chain[l], g = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
      let s = 0, n = 0;
      for (const yy of ph > 1 ? [2 * y, 2 * y + 1] : [0]) for (const xx of pw > 1 ? [2 * x, 2 * x + 1] : [0]) { s += f[(yy * pw + xx) * 4 + c]; n++; }
      g[(y * nw + x) * 4 + c] = s / n;
    }
    f = g;
    out.push(Uint8Array.from(f, (v, i) => (srgb && (i & 3) !== 3 ? toSrgb8(v) : Math.max(0, Math.min(255, Math.round(v * 255))))));
  }
  return out;
}
let tmp = null, seq = 0;
async function astc(px, w, h, srgb) {
  const png = join(tmp, `${seq}.png`), out = join(tmp, `${seq++}.astc`);
  await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 0 }).toFile(png);
  execFileSync('astcenc', [srgb ? '-cs' : '-cl', png, out, '8x8', '-thorough', '-silent', '-j', String(Math.max(1, cpus().length - 1))], { stdio: ['ignore', 'ignore', 'inherit'] });
  const f = readFileSync(out);
  unlinkSync(png); unlinkSync(out);
  const blocks = new Uint8Array(f.subarray(16));
  if (blocks.byteLength !== astcBytes(w, h, 8, 8)) throw new Error(`astcenc: ${blocks.byteLength} bytes for ${w} x ${h}`);
  return blocks;
}
async function gpuFile(px, w, h, srgb) {
  const lv = levels(px, w, h, srgb), chain = mipChain(w, h), blocks = [];
  for (let l = 0; l < lv.length; l++) blocks.push(await astc(lv[l], chain[l][0], chain[l][1], srgb));
  return { bytes: writeGpuTexture(blocks, { width: w, height: h, block: [8, 8], srgb }), gpu: blocks.reduce((s, b) => s + b.byteLength, 0) };
}

async function main() {
  const todo = Object.entries(MATERIALS).filter(([m]) => !ONLY || ONLY.includes(m));
  if (todo.some(([, s]) => !s.dir) && (!SHARED || !existsSync(SHARED))) throw new Error('--shared=<the Onu-Koro hero pack\'s shared/ folder> is needed');
  tmp = mkdtempSync(join(tmpdir(), 'onutex-'));
  mkdirSync(join(OUT, 'tex'), { recursive: true });
  mkdirSync(join(OUT, 'gpu'), { recursive: true });
  // (a run of --only keeps the other materials' entries)
  const prev = ONLY && existsSync(join(OUT, 'tex.json')) ? JSON.parse(readFileSync(join(OUT, 'tex.json'), 'utf8')) : { materials: {}, gpuBytes: 0 };
  const list = prev.materials;
  let gpuBytes = ONLY ? prev.gpuBytes - todo.reduce((s, [m]) => s + (list[m]?.gpu || 0), 0) : 0;
  for (const [m, src] of todo) {
    const SIZE = src.size || SIZE_ALL, dir = src.dir || SHARED;
    const c = await rgba(join(dir, `${src.c}.jpg`), SIZE);
    const orm = src.orm ? await rgba(join(dir, `${src.orm}.jpg`), SIZE) : null;
    const n = src.n ? await rgba(join(dir, `${src.n}.jpg`), SIZE) : new Uint8Array(SIZE * SIZE * 4).fill(255).map((v, i) => [128, 128, 255, 255][i & 3]);
    for (let i = 0; i < c.length; i += 4) {
      const occ = orm ? 1 - AO * (1 - orm[i] / 255) : 1;
      // gain: the surface Suva's maps (graded for daylight) brought down to the cavern's lamplit stone; sat: more colour
      const g = occ * (src.gain || 1), lin = [0, 1, 2].map((k) => TO_LIN[c[i + k]] * g), y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
      for (let k = 0; k < 3; k++) c[i + k] = toSrgb8(Math.max(0, y + (lin[k] - y) * (src.sat || 1)));
      c[i + 3] = 255;
    }
    await sharp(Buffer.from(c.buffer), { raw: { width: SIZE, height: SIZE, channels: 4 } }).removeAlpha().jpeg({ quality: 88, mozjpeg: true }).toFile(join(OUT, 'tex', `${m}_c.jpg`));
    await sharp(Buffer.from(n.buffer), { raw: { width: SIZE, height: SIZE, channels: 4 } }).removeAlpha().jpeg({ quality: 92, mozjpeg: true }).toFile(join(OUT, 'tex', `${m}_n.jpg`));
    const gc = await gpuFile(c, SIZE, SIZE, true), gn = await gpuFile(n, SIZE, SIZE, false);
    writeFileSync(join(OUT, 'gpu', `${m}_c.ktx2`), gc.bytes);
    writeFileSync(join(OUT, 'gpu', `${m}_n.ktx2`), gn.bytes);
    gpuBytes += gc.gpu + gn.gpu;
    list[m] = { size: SIZE, flat: !src.n, emissive: m === 'lightstone', metal: m === 'suva_gold', gpu: gc.gpu + gn.gpu };
    console.log('onu texture', m);
  }
  writeFileSync(join(OUT, 'tex.json'), JSON.stringify({ materials: list, gpuBytes }, null, 1));
  console.log(`onu textures -> ${OUT} (${(gpuBytes / 1048576).toFixed(1)} MB of GPU memory as ASTC)`);
}
main();
