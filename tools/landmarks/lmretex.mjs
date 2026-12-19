#!/usr/bin/env node
/**
 * Re-embed a landmark GLB's pictures from a folder (after lmgrade.py and lmtexjpg.py): every image whose name matches
 * <dir>/<name>.jpg is replaced by it (as JPEG), at most `--size` px a side (a coarser level of detail needs no 2048 px
 * maps). The geometry and everything else is kept as it is.
 *
 *     node tools/landmarks/lmretex.mjs <in.glb> <textures dir> <out.glb> [--size=1024]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [inPath, dir, outPath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const size = Number((process.argv.find((a) => a.startsWith('--size=')) || '=0').split('=')[1]) || 0;
const b = readFileSync(inPath);
const jl = b.readUInt32LE(12);
const doc = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
const bin = b.subarray(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
const replace = new Map();
for (const im of doc.images || []) {
  const f = join(dir, `${im.name}.jpg`);
  if (!existsSync(f)) continue;
  let img = sharp(readFileSync(f));
  if (size) img = img.resize(size, size, { fit: 'inside', withoutEnlargement: true });
  replace.set(im.bufferView, await img.jpeg({ quality: 90, mozjpeg: true }).toBuffer());
  im.mimeType = 'image/jpeg';
}
const parts = [];
let off = 0;
doc.bufferViews.forEach((v, i) => {
  const data = replace.get(i) || bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  const pad = (4 - (data.length % 4)) % 4;
  v.byteOffset = off; v.byteLength = data.length;
  parts.push(data, Buffer.alloc(pad));
  off += data.length + pad;
});
doc.buffers = [{ byteLength: off }];
let json = Buffer.from(JSON.stringify(doc), 'utf8');
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const body = Buffer.concat(parts);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + body.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(body.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(outPath, Buffer.concat([head, jh, json, bh, body]));
console.log(`${outPath}: ${replace.size} pictures re-embedded${size ? ` at most ${size} px` : ''}, ${(off / 1048576).toFixed(2)} MB`);
