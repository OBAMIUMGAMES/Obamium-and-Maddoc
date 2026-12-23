/**
 * Loading an open world at run time (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Streaming"): its data script is
 * added to the page the first time it is wanted (src/js/world/data/), its images are decoded off the main
 * thread, and the result is kept: entering the world again costs nothing.
 */
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { readGpuTexture, gpuTexture, astcBytes } from './gpuTextures.js';
import { createTextureStream, wholePicture } from './textureStream.js';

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
    s.onload = () => { s.remove(); if (have()) give(); else reject(new Error(`world ${id}: its data script ran but registered nothing`)); };
    s.onerror = () => { s.remove(); reject(new Error(`world ${id}: its data script did not load`)); };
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

// A worker that turns a head's text into its bytes: decoding a megabyte and a half of base64 on the main thread was 10 ms
// of a frame on the owner's tablet, and left as much again to be collected. `false` once the page may not have one.
let decoder = null, jobs = 0;
const waiting = new Map();
const DECODER = `onmessage = async (e) => { const [n, t] = e.data; try {
  const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const out = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  postMessage([n, out], [out]); } catch (x) { postMessage([n, null]); } };`;
/** `text` decoded and inflated in the worker; null where that cannot be had (the caller does it itself). */
function inWorker(text) {
  if (decoder === null) {
    decoder = false;
    try {
      if (typeof Worker === 'function' && typeof DecompressionStream === 'function') {
        const url = URL.createObjectURL(new Blob([DECODER], { type: 'text/javascript' }));
        decoder = new Worker(url);
        decoder.onmessage = (e) => { const [n, out] = e.data, give = waiting.get(n); waiting.delete(n); if (give) give(out ? new Uint8Array(out) : null); };
        decoder.onerror = () => { decoder = false; for (const give of waiting.values()) give(null); waiting.clear(); };
      }
    } catch (e) { decoder = false; }
  }
  if (!decoder) return Promise.resolve(null);
  return new Promise((resolve) => { waiting.set(++jobs, resolve); decoder.postMessage([jobs, text]); });
}

/**
 * A picture's larger levels (dist/world/lm/<hash>.js: a deflated run of bytes, as base64 text): decoded and inflated by
 * the browser off the main thread where it can, here where it cannot.
 */
export async function loadHead(hash) {
  const id = `lm/${hash}`;
  try {
    const text = await loadWorldScript(id);
    const apart = await inWorker(text);
    if (apart) return apart;
    try {
      const packed = await (await fetch(`data:application/octet-stream;base64,${text}`)).blob();
      return new Uint8Array(await new Response(packed.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    } catch (e) {
      return unzlibSync(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
    }
  } finally { forgetWorldScript(id); }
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
 *   cover:THREE.Texture, bytes:number}} `bytes`: the GPU memory the textures take, all levels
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
  };
  res.bytes = bytes;
  return res;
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

/**
 * The landmarks' pictures (tools/landmarks/game_export.mjs; landmarks.js): per `<id>_<material>` its colour (sRGB, its
 * occlusion folded in) and its normal map (data), mipmapped - from the GPU texture pack's ASTC where `gpu` holds them,
 * else decoded from the JPEGs of `tex`. On a device with little memory (`small`) one level down: half size.
 * @param {{gpu?:Object<string,{c:Uint8Array,n:Uint8Array}>, tex?:Object<string,{c:Uint8Array,n:Uint8Array}>}} src
 * The ASTC ones are streamed (textureStream.js): what is made here are their small levels, and the stream that brings the
 * rest as they are neared.
 * @returns {Promise<{textures:Object<string,{colour:THREE.Texture, normal:THREE.Texture, heads?:string[]}>, bytes:number,
 *   stream?:object}>} `bytes`: the GPU memory the ASTC ones made here take (0 for decoded pictures); `heads`: the names of
 *   its colour's and its normal map's larger levels
 */
export async function landmarkTextures(src, { maxAnisotropy = 1, small = false } = {}) {
  const textures = {};
  let bytes = 0;
  const anisotropy = Math.min(4, maxAnisotropy);
  const repeats = (k) => k.startsWith('mason_');                    // (a picture many pieces share, run on past its edge: game_export.mjs sharedMaterial)
  if (src.gpu) {
    const tails = new Map();
    const once = (tex) => { tex.onUpdate = () => { for (const m of tex.mipmaps) m.data = null; tex.onUpdate = null; }; return tex; };
    const runs = new Set();                       // (the pictures that repeat, by their larger levels' names)
    const make = (b, repeat) => {
      const t = readGpuTexture(b);
      const tex = gpuTexture(t, { anisotropy, repeat, skip: small && !t.head ? 1 : 0 });
      if (repeat && t.head) runs.add(t.head);
      for (const m of tex.mipmaps) bytes += m.data.byteLength;
      // (a tail's few kilobytes are kept: its levels are the end of the whole picture's)
      if (t.head) { if (!tails.has(t.head)) tails.set(t.head, t); } else once(tex);
      return { tex, head: t.head };
    };
    for (const [k, f] of Object.entries(src.gpu)) {
      const c = make(f.c, repeats(k)), n = make(f.n, repeats(k));
      textures[k] = { colour: c.tex, normal: n.tex, heads: [c.head, n.head] };
    }
    const stream = createTextureStream({ load: loadHead,
      make: (hash, b) => once(gpuTexture(wholePicture(tails.get(hash), b, astcBytes), { anisotropy, repeat: runs.has(hash), skip: small ? 1 : 0 })) });
    return { textures, bytes, stream };
  }
  const tex = async (b, srgb, repeat) => {
    let img = await bitmapOf(b, 'image/jpeg');
    if (small && img.width > 1024 && typeof createImageBitmap === 'function') {
      try { img = await createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high' }); } catch (e) { /* (kept full size) */ }
    }
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };
  for (const [k, f] of Object.entries(src.tex || {})) textures[k] = { colour: await tex(f.c, true, repeats(k)), normal: await tex(f.n, false, repeats(k)) };
  return { textures, bytes };
}

/**
 * The underworld's pictures (tools/onu/textures.mjs; underworld.js): per material its colour (sRGB, its occlusion
 * folded in) and its normal map (data), repeating, mipmapped - ASTC where `gpu` holds them, else decoded from the JPEGs
 * of `tex`. On a device with little memory (`small`) one level down.
 * @param {{gpu?:Object<string,{c:Uint8Array,n:Uint8Array}>, tex?:Object<string,{c:Uint8Array,n:Uint8Array}>}} src
 * @returns {Promise<{textures:Object<string,{colour:THREE.Texture, normal:THREE.Texture}>, bytes:number}>}
 */
export async function onuTextures(src, { maxAnisotropy = 1, small = false } = {}) {
  const textures = {};
  let bytes = 0;
  const anisotropy = Math.min(4, maxAnisotropy);
  if (src.gpu) {
    for (const [k, f] of Object.entries(src.gpu)) {
      const make = (b) => {
        const tex = gpuTexture(readGpuTexture(b), { anisotropy, repeat: true, skip: small ? 1 : 0 });
        for (const m of tex.mipmaps) bytes += m.data.byteLength;
        tex.onUpdate = () => { for (const m of tex.mipmaps) m.data = null; tex.onUpdate = null; };
        return tex;
      };
      textures[k] = { colour: make(f.c), normal: make(f.n) };
    }
    return { textures, bytes };
  }
  const tex = async (b, srgb) => {
    let img = await bitmapOf(b, 'image/jpeg');
    if (small && img.width > 512 && typeof createImageBitmap === 'function') {
      try { img = await createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high' }); } catch (e) { /* (kept full size) */ }
    }
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };
  for (const [k, f] of Object.entries(src.tex || {})) textures[k] = { colour: await tex(f.c, true), normal: await tex(f.n, false) };
  return { textures, bytes };
}
