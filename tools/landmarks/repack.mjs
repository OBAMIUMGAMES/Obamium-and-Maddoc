/**
 * The landmarks' and the underworld's GPU textures encoded again from the pictures kept beside them, without the
 * candidates they were baked from: assets/world/{landmarks,onu}/tex/<x>.jpg -> gpu/<x>.ktx2, ASTC 8x8 with every mip
 * level (2 bits a texel; a 6x6 file of the same picture is 1.8 times the size, on disk and in the phone's memory, for
 * some 3 dB). game_export.mjs and tools/onu/textures.mjs write the same for what they export anew.
 *
 *   node tools/landmarks/repack.mjs [--force]      (a file already in 8x8 blocks, and as large as its picture, is left as it is)
 */
import { readdirSync, readFileSync, writeFileSync, renameSync, mkdtempSync, unlinkSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { mipChain, astcBytes, writeGpuTexture, readGpuTexture } from '../../src/js/world/gpuTextures.js';

const run = promisify(execFile), tmp = mkdtempSync(join(tmpdir(), 'repack-')), force = process.argv.includes('--force');
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const byte = (v, srgb) => Math.max(0, Math.min(255, Math.round((srgb ? (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) : v) * 255)));

/** Every mip level, RGB8, each the box mean of the one above (in linear light for a colour). */
function levels(px, w, h, srgb) {
  const out = [px];
  let f = Float32Array.from(px, (v) => (srgb ? LIN[v] : v / 255));
  const chain = mipChain(w, h);
  for (let l = 1; l < chain.length; l++) {
    const [pw, ph] = chain[l - 1], [nw, nh] = chain[l], g = new Float32Array(nw * nh * 3);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 3; c++) {
      const x1 = Math.min(pw - 1, 2 * x + 1), y1 = Math.min(ph - 1, 2 * y + 1);
      g[(y * nw + x) * 3 + c] = (f[(2 * y * pw + 2 * x) * 3 + c] + f[(2 * y * pw + x1) * 3 + c] + f[(y1 * pw + 2 * x) * 3 + c] + f[(y1 * pw + x1) * 3 + c]) / 4;
    }
    f = g;
    out.push(Uint8Array.from(f, (v) => byte(v, srgb)));
  }
  return out;
}

const jobs = [];
for (const dir of ['assets/world/landmarks', 'assets/world/onu']) {
  for (const f of readdirSync(`${dir}/tex`)) {
    const id = f.replace(/\.jpg$/, ''), to = `${dir}/gpu/${id}.ktx2`;
    if (!existsSync(to)) continue;
    const was = readGpuTexture(new Uint8Array(readFileSync(to)));
    if (!force && was.block[0] === 8 && was.width === (await sharp(`${dir}/tex/${f}`).metadata()).width) continue;
    jobs.push([`${dir}/tex/${f}`, to, id.endsWith('_c')]);
  }
}
let n = 0;
async function lane(k) {
  while (jobs.length) {
    const [from, to, srgb] = jobs.shift();
    const { data, info } = await sharp(from).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const chain = mipChain(info.width, info.height), blocks = [], lv = levels(new Uint8Array(data), info.width, info.height, srgb);
    for (let l = 0; l < lv.length; l++) {
      const [w, h] = chain[l], png = join(tmp, `${k}.png`), out = join(tmp, `${k}.astc`);
      await sharp(Buffer.from(lv[l]), { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 0 }).toFile(png);
      await run('astcenc', [srgb ? '-cs' : '-cl', png, out, '8x8', '-thorough', '-silent', '-j', '1']);
      const b = new Uint8Array(readFileSync(out).subarray(16));
      if (b.byteLength !== astcBytes(w, h, 8, 8)) throw new Error(`${from}: ${b.byteLength} bytes for ${w} x ${h}`);
      blocks.push(b);
      unlinkSync(png); unlinkSync(out);
    }
    writeFileSync(`${to}.new`, writeGpuTexture(blocks, { width: info.width, height: info.height, block: [8, 8], srgb }));
    renameSync(`${to}.new`, to);
    if (++n % 20 === 0) console.log(n, 'done,', jobs.length, 'left');
  }
}
await Promise.all([0, 1, 2].map(lane));
console.log('REPACKED', n);
