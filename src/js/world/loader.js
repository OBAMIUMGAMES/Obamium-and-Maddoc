/**
 * Loading an open world at run time (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Streaming"): its data script is
 * added to the page the first time it is wanted (src/js/world/data/), its images are decoded off the main
 * thread, and the result is kept: entering the world again costs nothing.
 */
import * as THREE from 'three';

const scripts = new Map();

/**
 * The data of world `id` (what its data script registers), loading the script if it is not on the page yet.
 * @returns {Promise<{meta:object, files:object, surfacePng:Uint8Array, groundSheet:Uint8Array|null}>}
 */
export function loadWorldScript(id, doc = document) {
  if (scripts.has(id)) return scripts.get(id);
  const have = () => (window.__worldData ? window.__worldData[id] : null);
  const p = new Promise((resolve, reject) => {
    const give = () => { try { resolve(have()()); } catch (e) { reject(e); } };
    if (have()) { give(); return; }
    const s = doc.createElement('script');
    s.src = `world/${id}.js`;
    s.async = true;
    s.onload = () => { if (have()) give(); else reject(new Error(`world ${id}: its data script ran but registered nothing`)); };
    s.onerror = () => reject(new Error(`world ${id}: its data script did not load`));
    doc.head.appendChild(s);
  });
  scripts.set(id, p);
  p.catch(() => scripts.delete(id));   // a failed load may be tried again
  return p;
}

/** Decode image bytes without colour management or alpha premultiplication (they hold data, not pictures). */
function bitmapOf(bytes, type) {
  return createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** The island's tint (rgb, neutral at half) and baked sun visibility (a), one pixel per height sample; row 0 is the north. */
export async function surfaceTexture(bytes) {
  const t = new THREE.Texture(await bitmapOf(bytes, 'image/png'));
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/**
 * The ground materials' layers from their sheet (tools/matanui/05_textures.py): `cols` cells of `size` px per
 * row; the first rows hold the colours of materials 0..count-1, the rows after them their heights (grey).
 * @returns {Promise<{data:Uint8Array, size:number, count:number}>} RGBA per layer: colour, height in alpha
 */
export async function groundLayers(bytes, { size = 512, cols = 8, count = 16 } = {}) {
  const bmp = await bitmapOf(bytes, 'image/webp');
  const rows = Math.ceil(count / cols);
  if (bmp.width < cols * size || bmp.height < rows * 2 * size) throw new Error(`ground sheet is ${bmp.width} x ${bmp.height}, expected ${cols * size} x ${rows * 2 * size}`);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width; canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const data = new Uint8Array(size * size * 4 * count);
  for (let l = 0; l < count; l++) {
    const cx = (l % cols) * size, cy = Math.floor(l / cols) * size;
    const colour = ctx.getImageData(cx, cy, size, size).data, heightPx = ctx.getImageData(cx, cy + rows * size, size, size).data;
    const o = l * size * size * 4;
    for (let p = 0; p < size * size * 4; p += 4) { data[o + p] = colour[p]; data[o + p + 1] = colour[p + 1]; data[o + p + 2] = colour[p + 2]; data[o + p + 3] = heightPx[p]; }
  }
  canvas.width = canvas.height = 0;
  return { data, size, count };
}
