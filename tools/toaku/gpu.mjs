#!/usr/bin/env node
/**
 * TOAKU'S GPU TEXTURES, stage 3 of the character build (after tools/toaku/rig.mjs and tools/toaku/build.mjs).
 *
 *   node tools/toaku/gpu.mjs [--rig build/toaku/toaku-rig.glb] [--color 2048] [--normal 1024]
 *     [--color-block 8x8] [--normal-block 6x6] [--out assets/models/toaku-gpu] [--quality thorough]
 *
 * His colour and normal maps, taken from the rig's 4K originals (not from the runtime model's WebP copies: one lossy
 * step only), scaled to --color / --normal px and compressed for the GPU: ASTC blocks in KTX 2.0 containers, every mip
 * level made here (a compressed texture's levels cannot be made on the GPU) - the island's format and reader
 * (src/js/world/gpuTextures.js, tools/matanui/10_compress.mjs). A phone's GPU samples them as they are: colour 2048 px
 * at 8x8 blocks is 1.4 MB with its levels against 22.4 MB as RGBA8, the normal map 1024 px at 6x6 0.6 MB against 5.6.
 * Where the GPU has no ASTC the game keeps the runtime model's own WebP maps (src/js/main.js): the pack is an
 * alternative, never a requirement.
 *
 * Writes color.ktx2, normal.ktx2 and gpu.json (sizes, blocks, PSNR of level 0 against the scaled picture, the source's
 * hash). Needs astcenc (Arm's ASTC encoder, Apache 2.0; Ubuntu: apt-get install astcenc) and sharp.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { astcBytes, mipChain, readGpuTexture, writeGpuTexture } from '../../src/js/world/gpuTextures.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const RIG = arg('rig', 'build/toaku/toaku-rig.glb');
const OUT = arg('out', 'assets/models/toaku-gpu');
const QUALITY = arg('quality', 'thorough');
const block = (s) => s.split('x').map(Number);
const SPECS = [
  { name: 'color', slot: 'baseColorTexture', px: +arg('color', 2048), block: block(arg('color-block', '8x8')), srgb: true },
  { name: 'normal', slot: 'normalTexture', px: +arg('normal', 1024), block: block(arg('normal-block', '6x6')), srgb: false },
];

// sRGB <-> linear: colour levels are averaged in linear light (what WebGL's generateMipmap does for an sRGB texture)
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb8 = (v) => Math.max(0, Math.min(255, Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)));

/** A picture's full mip chain as RGBA8 levels (2 x 2 box filter), the largest first. */
function levelsOf(px, w, h, srgb) {
  const chain = mipChain(w, h), out = [px];
  let f = Float32Array.from(px, (v, i) => (srgb && (i & 3) !== 3 ? TO_LIN[v] : v / 255));
  for (let l = 1; l < chain.length; l++) {
    const [pw, ph] = chain[l - 1], [w2, h2] = chain[l], g = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) {
      const ys = ph > 1 ? [2 * y, 2 * y + 1] : [0], xs = pw > 1 ? [2 * x, 2 * x + 1] : [0];
      let s = 0;
      for (const yy of ys) for (const xx of xs) s += f[(yy * pw + xx) * 4 + c];
      g[(y * w2 + x) * 4 + c] = s / (ys.length * xs.length);
    }
    f = g;
    out.push(Uint8Array.from(f, (v, i) => (srgb && (i & 3) !== 3 ? toSrgb8(v) : Math.max(0, Math.min(255, Math.round(v * 255))))));
  }
  return out;
}

let tmp = null, seq = 0;
/** One RGBA8 image through astcenc: its blocks, and the .astc file (for the decode check). */
async function astc(px, w, h, [bx, by], srgb) {
  const png = join(tmp, `${seq}.png`), out = join(tmp, `${seq++}.astc`);
  await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 0 }).toFile(png);
  execFileSync('astcenc', [srgb ? '-cs' : '-cl', png, out, `${bx}x${by}`, `-${QUALITY}`, '-silent', '-j', String(cpus().length)], { stdio: ['ignore', 'ignore', 'inherit'] });
  const blocks = new Uint8Array(readFileSync(out).subarray(16));
  if (blocks.byteLength !== astcBytes(w, h, bx, by)) throw new Error(`${out}: ${blocks.byteLength} bytes of blocks`);
  return { blocks, file: out };
}
/** PSNR (dB) of the colour channels of `b` against `a`, RGBA8. */
function psnr(a, b) {
  let se = 0, n = 0;
  for (let i = 0; i < a.length; i++) { if ((i & 3) === 3) continue; const d = a[i] - b[i]; se += d * d; n++; }
  return se === 0 ? 99 : 10 * Math.log10((255 * 255) / (se / n));
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(RIG);
const mat = doc.getRoot().listMaterials()[0];
mkdirSync(OUT, { recursive: true });
tmp = mkdtempSync(join(tmpdir(), 'toaku-astc-'));
const list = { note: 'made by tools/toaku/gpu.mjs from the rig\'s textures: do not edit; run it again when the model is rebuilt', encoder: `astcenc -${QUALITY}`, textures: {} };
try {
  for (const s of SPECS) {
    const tex = s.slot === 'baseColorTexture' ? mat.getBaseColorTexture() : mat.getNormalTexture();
    if (!tex) throw new Error(`${RIG}: no ${s.slot}`);
    const src = Buffer.from(tex.getImage());
    const { data } = await sharp(src).resize(s.px, s.px, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const mips = levelsOf(px, s.px, s.px, s.srgb), levels = [];
    let p0 = 0;
    for (let i = 0; i < mips.length; i++) {
      const [lw, lh] = mipChain(s.px, s.px)[i];
      const { blocks, file } = await astc(mips[i], lw, lh, s.block, s.srgb);
      levels.push(blocks);
      if (i === 0) {
        const dec = `${file}.png`;
        execFileSync('astcenc', [s.srgb ? '-ds' : '-dl', file, dec, '-silent'], { stdio: ['ignore', 'ignore', 'inherit'] });
        const d = await sharp(dec).ensureAlpha().raw().toBuffer();
        p0 = psnr(px, new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
      }
    }
    const bytes = writeGpuTexture(levels, { width: s.px, height: s.px, block: s.block, srgb: s.srgb });
    writeFileSync(join(OUT, `${s.name}.ktx2`), bytes);
    const back = readGpuTexture(bytes);
    list.textures[s.name] = { file: `${s.name}.ktx2`, source: `${RIG} ${s.slot}`, sha256: createHash('sha256').update(src).digest('hex'), px: s.px, block: s.block, srgb: s.srgb, levels: back.mipmaps.length, gpuBytes: back.bytes, fileBytes: bytes.byteLength, rgba8Bytes: Math.round(s.px * s.px * 4 * 4 / 3), psnr: +p0.toFixed(2) };
    console.log(`${s.name}: ${s.px} px ASTC ${s.block.join('x')} ${s.srgb ? 'sRGB' : 'linear'}, ${back.mipmaps.length} levels, ${(back.bytes / 1048576).toFixed(2)} MB on the GPU, PSNR ${p0.toFixed(2)} dB`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
writeFileSync(join(OUT, 'gpu.json'), `${JSON.stringify(list, null, 1)}\n`);
console.log(`-> ${OUT}`);
