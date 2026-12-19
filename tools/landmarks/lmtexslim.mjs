// Shrink a landmark GLB's embedded maps for its LOD: JPEG, longest side capped (LOD0 2048, LOD1 1024, LOD2 512).
// The bake embeds every map as a 2048 px PNG in every LOD (~39 MB a file); this keeps the geometry untouched.
//
//     node tools/landmarks/lmtexslim.mjs <in.glb> <out.glb> <max px> [jpeg quality=88] [--maps=<dir>]
//
// --maps: first replace each embedded map with <dir>/<texture name>.jpg|.png when that file exists (e.g. after
// lmgrade.py regraded the bake's base colours), so the GLB need not be re-exported from Blender.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const maps = (argv.find((a) => a.startsWith('--maps=')) || '').slice(7);
const [src, dst, max, q] = argv.filter((a) => !a.startsWith('--'));
if (!src || !dst || !max) { console.error('usage: lmtexslim.mjs <in.glb> <out.glb> <max px> [quality]'); process.exit(2); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
if (maps) {
  for (const t of doc.getRoot().listTextures()) {
    for (const [ext, mime] of [['.jpg', 'image/jpeg'], ['.png', 'image/png']]) {
      const f = path.join(maps, t.getName() + ext);
      if (t.getName() && fs.existsSync(f)) { t.setImage(new Uint8Array(fs.readFileSync(f))).setMimeType(mime); console.log('MAP', t.getName(), f); break; }
    }
  }
}
const px = Number(max);
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [px, px], quality: Number(q || 88) }));
await io.write(dst, doc);
const tex = doc.getRoot().listTextures().map((t) => `${t.getName() || t.getURI()} ${t.getSize()?.join('x')}`);
console.log('TEXSLIM', dst, px, tex.length, 'textures');
