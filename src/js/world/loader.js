/**
 * Loading an open world at run time (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Streaming"): its data script is
 * added to the page the first time it is wanted (src/js/world/data/), its images are decoded off the main
 * thread, and the result is kept: entering the world again costs nothing.
 */
import * as THREE from 'three';
import { readGpuTexture, gpuTexture } from './gpuTextures.js';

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

/**
 * Let go of world script `id`'s data once what was made of it is all the game keeps (the island's pictures, once they
 * are textures): its registered maker and the loaded result, so their bytes can be collected. Loading it again later
 * runs the script again.
 */
export function forgetWorldScript(id) {
  scripts.delete(id);
  if (window.__worldData) delete window.__worldData[id];
}

/** Decode image bytes without colour management or alpha premultiplication (they hold data, not pictures). */
function bitmapOf(bytes, type) {
  return createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/**
 * The flora kit's pictures (tools/envassets/flora_kit.py; props.js `card`, `scanbark`): the foliage atlas (colour in
 * sRGB, alpha the leaves' cut; its colour was bled into the clear pixels when it was made, so its mip levels do not
 * darken a card's edge), the bark sheet's colour (sRGB) and its relief (normal xy, occlusion: data). Mipmapped.
 * @param {{atlas:Uint8Array, barkC:Uint8Array, barkN:Uint8Array, bark:object}} f the bytes and the sheet's layout
 * @param {number} [maxAnisotropy] the renderer's
 */
export async function floraTextures(f, maxAnisotropy = 1) {
  const tex = async (bytes, type, srgb) => {
    const t = new THREE.Texture(await bitmapOf(bytes, type));
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;            // (a bark cell's repeat is the shader's own)
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.min(4, maxAnisotropy);
    t.needsUpdate = true;
    return t;
  };
  const [atlas, barkC, barkN] = await Promise.all([tex(f.atlas, 'image/webp', true), tex(f.barkC, 'image/jpeg', true), tex(f.barkN, 'image/jpeg', false)]);
  return { atlas, barkC, barkN, bark: f.bark };
}

/**
 * The scanned rocks' sheets (tools/envassets/scan_rocks.py; props.js `scan`): their colour (sRGB) and relief (normal xy,
 * occlusion: data), mipmapped. Halved on a device that cannot hold the full relief sheet comfortably (`small`: a
 * largest texture under 4096 px, or 4 GB of memory or less): about 33 MB of GPU memory full, 8 MB halved.
 * @param {{colour:Uint8Array, relief:Uint8Array, sheet:object}} r the bytes and the sheets' layout
 */
export async function rockTextures(r, maxAnisotropy = 1, small = false) {
  const tex = async (bytes, srgb) => {
    let img = await bitmapOf(bytes, 'image/jpeg');
    if (small && img.width > 1024 && typeof createImageBitmap === 'function') {
      try { img = await createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high' }); } catch (e) { /* (kept full size) */ }
    }
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.min(4, maxAnisotropy);
    t.needsUpdate = true;
    return t;
  };
  const [colour, relief] = await Promise.all([tex(r.colour, true), tex(r.relief, false)]);
  return { colour, relief, sheet: r.sheet };
}

/**
 * The ground cover's atlas (tools/envassets/cover_kit.py; groundCover.js): the grass cards, the ferns' cards and
 * fronds (colour in sRGB, alpha the cut; its colour was bled into the clear texels when it was made). Mipmapped.
 * @param {Uint8Array} bytes cover.webp
 */
export async function coverTexture(bytes, maxAnisotropy = 1) {
  const t = new THREE.Texture(await bitmapOf(bytes, 'image/webp'));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(2, maxAnisotropy);
  t.needsUpdate = true;
  return t;
}

/**
 * The island's pictures from its GPU texture pack (src/js/world/data/matanuiGpuData.js; gpuTextures.js): the same
 * textures, sampled the same way, as groundLayers with layerTexture, floraTextures, rockTextures and coverTexture make
 * of the originals - ASTC instead of RGBA8. Each texture lets go of its bytes once it is on the GPU (the game never
 * uploads them twice). Throws when the pack lacks a texture or was made for another ground sheet than `sheet`: the
 * caller then decodes the originals instead.
 * @param {{list:object, files:Object<string, Uint8Array>}} pack
 * @param {{sheet:object, maxAnisotropy?:number, terrainAnisotropy?:number, small?:boolean}} o `sheet`: the ground sheet's
 *   layout the game reads (CONFIG.matanui.terrain.sheet); `small`: the rock sheets one level down (half size), as
 *   rockTextures halves them
 * @returns {{layers:{texture:THREE.CompressedArrayTexture, means:number[][], size:number, count:number, medium:number},
 *   flora:{atlas:THREE.Texture, barkC:THREE.Texture, barkN:THREE.Texture}, rock:{colour:THREE.Texture, relief:THREE.Texture},
 *   cover:THREE.Texture, kitLayers:{texture:THREE.CompressedArrayTexture, names:string[], metres:number[], means:number[][]}|null,
 *   bytes:number}} `bytes`: the GPU memory the textures take, all levels; `kitLayers`: Ta-Koro's own materials (null in a
 *   pack made before them)
 */
export function packedTextures(pack, { sheet, maxAnisotropy = 1, terrainAnisotropy = 1, small = false }) {
  for (const k of ['ground', 'foliage', 'cover', 'barkC', 'barkN', 'rockC', 'rockN']) if (!pack.files[k]) throw new Error(`the GPU texture pack has no ${k}`);
  const g = pack.list.ground;
  if (!g || ['size', 'cols', 'count', 'gutter', 'medium'].some((k) => g.sheet[k] !== sheet[k])) throw new Error('the GPU texture pack was made for another ground sheet');
  let bytes = 0;
  const make = (name, o) => {
    const t = readGpuTexture(pack.files[name]);
    const tex = gpuTexture(t, o);
    for (const m of tex.mipmaps) bytes += m.data.byteLength;
    tex.onUpdate = () => { for (const m of tex.mipmaps) m.data = null; tex.onUpdate = null; };
    return tex;
  };
  const ground = make('ground', { anisotropy: terrainAnisotropy, repeat: true });
  if (ground.image.depth !== g.count + (g.medium >= 0 ? 1 : 0)) throw new Error(`the GPU texture pack's ground has ${ground.image.depth} layers`);
  const res = {
    layers: { texture: ground, means: g.means, size: g.size, count: g.count, medium: g.medium },
    flora: { atlas: make('foliage', { anisotropy: Math.min(4, maxAnisotropy) }), barkC: make('barkC', { anisotropy: Math.min(4, maxAnisotropy) }), barkN: make('barkN', { anisotropy: Math.min(4, maxAnisotropy) }) },
    rock: { colour: make('rockC', { anisotropy: Math.min(4, maxAnisotropy), skip: small ? 1 : 0 }), relief: make('rockN', { anisotropy: Math.min(4, maxAnisotropy), skip: small ? 1 : 0 }) },
    cover: make('cover', { anisotropy: Math.min(2, maxAnisotropy) }),
    kitLayers: pack.files.koroTa && pack.list.koroTa
      ? { texture: make('koroTa', { anisotropy: Math.min(4, maxAnisotropy), repeat: true }), names: pack.list.koroTa.names, metres: pack.list.koroTa.metres, means: pack.list.koroTa.means }
      : null,
  };
  res.bytes = bytes;
  return res;
}

/**
 * A strip of square pictures side by side (tools/matanui/kits/tex_koro_ta.py: a village's own materials) as an array
 * texture of RGBA8 layers, one a picture, sampled as the ground's layers are (sRGB, repeating, mipmapped): the
 * originals' path where the GPU texture pack is not used. Its listing gives each layer's name, metres and mean colour.
 * @param {Uint8Array} bytes the strip (WebP)
 * @param {{size:number, layers:{name:string, metres:number, mean:number[]}[]}} list its listing (koro_ta_tex.json)
 * @returns {Promise<{texture:THREE.DataArrayTexture, names:string[], metres:number[], means:number[][]}>}
 */
export async function stripLayers(bytes, list, maxAnisotropy = 1) {
  const bmp = await bitmapOf(bytes, 'image/webp');
  const size = list.size, count = list.layers.length;
  if (bmp.width !== size * count || bmp.height !== size) throw new Error(`the strip is ${bmp.width} x ${bmp.height}, its listing says ${count} of ${size}`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(size * size * 4 * count);
  for (let l = 0; l < count; l++) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(bmp, l * size, 0, size, size, 0, 0, size, size);
    data.set(ctx.getImageData(0, 0, size, size).data, l * size * size * 4);
  }
  bmp.close();
  canvas.width = canvas.height = 0;
  const texture = new THREE.DataArrayTexture(data, size, size, count);
  texture.format = THREE.RGBAFormat; texture.type = THREE.UnsignedByteType; texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  texture.needsUpdate = true;
  return { texture, names: list.layers.map((m) => m.name), metres: list.layers.map((m) => m.metres), means: list.layers.map((m) => m.mean) };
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
 * The ground materials' layers from their sheet (tools/matanui/05_textures.py, "THE SHEET"): slots of
 * `size + 2 * gutter` px, `cols` to a row; slots 0..count-1 hold the colours of the materials, the next `count`
 * their heights (grey). Only the inner `size` px of a slot are read: the gutter around a cell is its own wrapped
 * picture, there so the image codec's filters do not carry the next material into the cell's edge. With `medium` 2
 * the next two slots hold the medium detail's four channels (05_textures.py, THE SHEET: three in the first one's
 * colour, the fourth in the second one's grey): they become one more layer after the materials', its fourth channel
 * in alpha.
 * @returns {Promise<{data:Uint8Array, size:number, count:number, medium:number}>} RGBA per layer: colour, height in
 *   alpha; `count` materials' layers, then the medium detail's at layer `medium` (-1: none)
 */
export async function groundLayers(bytes, { size = 512, cols = 7, count = 16, gutter = 8, medium = 0 } = {}) {
  const bmp = await bitmapOf(bytes, 'image/webp');
  const pitch = size + 2 * gutter, rows = Math.ceil((count * 2 + medium) / cols);
  if (bmp.width < cols * pitch || bmp.height < rows * pitch) throw new Error(`ground sheet is ${bmp.width} x ${bmp.height}, expected ${cols * pitch} x ${rows * pitch}`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  /** The inner picture of slot k. */
  const cell = (k) => {
    ctx.drawImage(bmp, (k % cols) * pitch + gutter, Math.floor(k / cols) * pitch + gutter, size, size, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size).data;
  };
  const extra = medium >= 2 ? 1 : 0;
  const data = new Uint8Array(size * size * 4 * (count + extra));
  for (let l = 0; l < count + extra; l++) {
    const o = l * size * size * 4;
    const first = l < count ? l : 2 * count, second = l < count ? count + l : 2 * count + 1;
    data.set(cell(first), o);
    const alphaPx = cell(second);
    for (let p = 0; p < size * size * 4; p += 4) data[o + p + 3] = alphaPx[p];
  }
  bmp.close();
  canvas.width = canvas.height = 0;
  return { data, size, count, medium: extra ? count : -1 };
}
