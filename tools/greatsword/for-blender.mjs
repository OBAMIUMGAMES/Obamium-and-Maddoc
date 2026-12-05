#!/usr/bin/env node
/**
 * A copy of a game GLB that Blender 4.0's glTF importer can open: meshopt decoded, the quantised attributes and
 * animation outputs back to floats, WebP textures re-encoded as PNG. Nothing else changes (same skeleton, same
 * clips), so Blender renders and inspects exactly what the game plays.
 *
 *   node tools/greatsword/for-blender.mjs <in.glb> <out.glb>
 */
import { EXTTextureWebP, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import sharp from 'sharp';
import { gltfIO } from './rig.mjs';

const [src, out] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/greatsword/for-blender.mjs <in.glb> <out.glb>'); process.exit(1); }
const io = await gltfIO();
const doc = await io.read(src);
await doc.transform(dequantize());
// animation outputs stored as normalised integers (meshopt filters) -> plain floats
for (const a of doc.getRoot().listAnimations()) {
  for (const s of a.listSamplers()) {
    for (const acc of [s.getInput(), s.getOutput()]) {
      if (!acc.getNormalized() && acc.getArray() instanceof Float32Array) continue;
      const n = acc.getCount(), size = acc.getElementSize(), v = [], f = new Float32Array(n * size);
      for (let i = 0; i < n; i++) { acc.getElement(i, v); for (let k = 0; k < size; k++) f[i * size + k] = v[k]; }
      acc.setArray(f).setNormalized(false);
    }
  }
}
for (const t of doc.getRoot().listTextures()) {
  if (t.getMimeType() !== 'image/webp') continue;
  t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).png().toBuffer())).setMimeType('image/png');
  if (t.getURI()) t.setURI(t.getURI().replace(/\.webp$/i, '.png'));
}
for (const e of doc.getRoot().listExtensionsUsed()) {
  if (e instanceof EXTTextureWebP || e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization) e.dispose();
}
await io.write(out, doc);
console.log(`wrote ${out} (${doc.getRoot().listAnimations().length} clips, extensions: ${doc.getRoot().listExtensionsUsed().map((e) => e.extensionName).join(', ') || 'none'})`);
