/**
 * RESIDENT TEXTURE BYTES BY FORMAT (the technical-artist's notes §5, production/polish/
 * ta-koro-stage0-render-notes-2026-12-14.md; the engine plan §3.6). The overlay's census is estimated from three's
 * descriptions of the textures it has uploaded. WebGL has no texture-size query, and driver padding, tiling and AFBC
 * headers are not visible to it: these are payload bytes, not allocations.
 *
 * Rules:
 * - Compressed: the sum over the uploaded levels (`mipmaps` after the pack's skip) of whole blocks. ASTC is 16 B per
 *   block of any size; ETC2 RGB, ETC1, DXT1 and RGTC1 are 8 B per 4x4 block; the others 16 B. Each level is multiplied
 *   by its layers. The sizes come from the level descriptors: the level data is freed after upload.
 * - Uncompressed: width x height x bytes per texel, by layers (or by a 3D texture's halving depth), x 6 for a cube.
 *   RGB is counted as RGBA, because drivers pad it. The mip factor is the exact sum over the mip chain when mips exist
 *   (generated with a mipmapped min filter, or supplied).
 * - An unknown format counts in the tally as 'unknown', with how many, and adds no bytes.
 * The level arithmetic reuses gpuTextures.js's mipChain and astcBytes (unit-tested there).
 *
 * Pure: run on demand (a button, at most once a second), never per frame (tests/unit/perf/tex-bytes.test.mjs).
 */
import * as THREE from 'three';
import { mipChain, astcBytes } from '../world/gpuTextures.js';

/** Block formats by name: [block width, block height, bytes per block]. */
const BLOCKS = {};
for (const [bx, by] of [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]]) BLOCKS[`ASTC${bx}x${by}`] = [bx, by, 16];
Object.assign(BLOCKS, {
  ETC1: [4, 4, 8], ETC2_RGB: [4, 4, 8], ETC2_RGBA: [4, 4, 16], DXT1: [4, 4, 8], DXT3: [4, 4, 16], DXT5: [4, 4, 16],
  BPTC: [4, 4, 16], RGTC1: [4, 4, 8], RGTC2: [4, 4, 16],
});

/** Uncompressed formats by name: bytes per texel (channels x channel size; RGB counted as 4 channels). */
const TEXEL = {};
const CHANNELS = { RGBA: 4, RGB: 4, RG: 2, R: 1, A: 1, L: 1, LA: 2 };
const CHANNEL_BYTES = { 8: 1, 16: 2, '16F': 2, 32: 4, '32F': 4 };
for (const [c, n] of Object.entries(CHANNELS)) for (const [s, b] of Object.entries(CHANNEL_BYTES)) TEXEL[c + s] = n * b;
Object.assign(TEXEL, { RGBA4: 2, RGB5A1: 2, RGB9E5: 4, DEPTH16: 2, DEPTH24: 4, DEPTH32F: 4, DEPTH24_8: 4, DEPTH32F_8: 8 });

const COMPRESSED = {};
for (const [bx, by] of [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]]) COMPRESSED[THREE[`RGBA_ASTC_${bx}x${by}_Format`]] = `ASTC${bx}x${by}`;
Object.assign(COMPRESSED, {
  [THREE.RGB_ETC1_Format]: 'ETC1', [THREE.RGB_ETC2_Format]: 'ETC2_RGB', [THREE.RGBA_ETC2_EAC_Format]: 'ETC2_RGBA',
  [THREE.RGB_S3TC_DXT1_Format]: 'DXT1', [THREE.RGBA_S3TC_DXT1_Format]: 'DXT1', [THREE.RGBA_S3TC_DXT3_Format]: 'DXT3',
  [THREE.RGBA_S3TC_DXT5_Format]: 'DXT5', [THREE.RGBA_BPTC_Format]: 'BPTC', [THREE.RGB_BPTC_SIGNED_Format]: 'BPTC',
  [THREE.RGB_BPTC_UNSIGNED_Format]: 'BPTC', [THREE.RED_RGTC1_Format]: 'RGTC1', [THREE.SIGNED_RED_RGTC1_Format]: 'RGTC1',
  [THREE.RED_GREEN_RGTC2_Format]: 'RGTC2', [THREE.SIGNED_RED_GREEN_RGTC2_Format]: 'RGTC2',
});
const CHANNELS_OF = {
  [THREE.RGBAFormat]: 'RGBA', [THREE.RGBFormat]: 'RGB', [THREE.RGFormat]: 'RG', [THREE.RedFormat]: 'R',
  [THREE.AlphaFormat]: 'A', [THREE.LuminanceFormat]: 'L', [THREE.LuminanceAlphaFormat]: 'LA',
  [THREE.RGBAIntegerFormat]: 'RGBA', [THREE.RGBIntegerFormat]: 'RGB', [THREE.RGIntegerFormat]: 'RG', [THREE.RedIntegerFormat]: 'R',
};
const SIZE_OF = {
  [THREE.UnsignedByteType]: '8', [THREE.ByteType]: '8', [THREE.ShortType]: '16', [THREE.UnsignedShortType]: '16',
  [THREE.HalfFloatType]: '16F', [THREE.IntType]: '32', [THREE.UnsignedIntType]: '32', [THREE.FloatType]: '32F',
};
const PACKED = { [THREE.UnsignedShort4444Type]: 'RGBA4', [THREE.UnsignedShort5551Type]: 'RGB5A1', [THREE.UnsignedInt5999Type]: 'RGB9E5' };
const MIPMAPPED = new Set([THREE.NearestMipmapNearestFilter, THREE.NearestMipmapLinearFilter, THREE.LinearMipmapNearestFilter, THREE.LinearMipmapLinearFilter]);

/**
 * What a format name costs: `{block, blockBytes}` for a block format, `{bpp}` for an uncompressed one, null if unknown.
 * @example formatInfo('ASTC6x6'); // { block: [6, 6], blockBytes: 16 }
 */
export function formatInfo(name) {
  const b = BLOCKS[name];
  if (b) return { block: [b[0], b[1]], blockBytes: b[2] };
  return TEXEL[name] ? { bpp: TEXEL[name] } : null;
}

/** The first `levels` sizes of the mip chain of `w` x `h` (Infinity: all of it). */
function levelSizes(w, h, levels = 1) {
  if (!(w > 0 && h > 0)) return [];
  const chain = mipChain(w, h);
  return levels >= chain.length ? chain : chain.slice(0, Math.max(1, Math.floor(levels) || 1));
}

/**
 * The bytes a described texture holds on the GPU (payload, by the rules above); 0 for an unknown format.
 * @param {{name:string, width?:number, height?:number, levels?:number, sizes?:number[][], layers?:number,
 *   faces?:number, depth3d?:boolean}} desc `levels`: how many of the mip chain (1: the base; Infinity: all);
 *   `sizes`: the levels' [w, h] given instead; `layers`: array layers, or a 3D texture's depth when `depth3d`
 * @example textureBytes({ name: 'ASTC6x6', width: 2048, height: 2048, levels: Infinity, layers: 8 });
 */
export function textureBytes(desc) {
  if (!desc) return 0;
  const blk = BLOCKS[desc.name], bpp = TEXEL[desc.name];
  if (!blk && !bpp) return 0;
  const sizes = desc.sizes || levelSizes(desc.width, desc.height, desc.levels);
  const layers = Math.max(1, desc.layers || 1), faces = Math.max(1, desc.faces || 1);
  let sum = 0;
  for (let l = 0; l < sizes.length; l++) {
    const w = sizes[l][0], h = sizes[l][1];
    const plane = blk ? astcBytes(w, h, blk[0], blk[1]) * blk[2] / 16 : w * h * bpp;
    sum += plane * (desc.depth3d ? Math.max(1, layers >> l) : layers);
  }
  return sum * faces;
}

/** The uncompressed format name of three's `format` and `type`, or 'unknown'. */
function uncompressedName(format, type) {
  if (format === THREE.DepthFormat) return type === THREE.UnsignedShortType ? 'DEPTH16' : type === THREE.FloatType ? 'DEPTH32F' : 'DEPTH24';
  if (format === THREE.DepthStencilFormat) return type === THREE.FloatType ? 'DEPTH32F_8' : 'DEPTH24_8';
  if (PACKED[type]) return PACKED[type];
  const c = CHANNELS_OF[format], s = SIZE_OF[type];
  return c && s ? c + s : 'unknown';
}

const sideOf = (img, k) => (img ? img[`video${k}`] || img[`natural${k}`] || img[k.toLowerCase()] || 0 : 0);

/**
 * A three texture as a plain descriptor for textureBytes and tally. Compressed levels come from the level
 * descriptors' width and height, with the mip chain's where a descriptor lacks them. Array layers come from
 * `image.depth`. Mips count when supplied, or when generated with a mipmapped min filter.
 * @param {object} t a THREE.Texture (any kind)
 * @returns {{name:string, width:number, height:number, layers:number, faces:number, depth3d:boolean, sizes:number[][]}}
 * @example tally(uploaded.map(describeTexture)); // uploaded: textures with renderer.properties.get(t).__webglTexture
 */
export function describeTexture(t) {
  const img = t && t.image;
  const cube = !!(t && t.isCubeTexture && Array.isArray(img));
  const base = cube ? img[0] : img;
  if (t && t.isCompressedTexture) {
    const mm = (cube ? base && base.mipmaps : t.mipmaps) || [];
    const w = (base && base.width) || (mm[0] && mm[0].width) || 0, h = (base && base.height) || (mm[0] && mm[0].height) || 0;
    const chain = w && h ? mipChain(w, h) : [];
    const sizes = mm.length ? mm.map((m, k) => [m.width || (chain[k] || chain[chain.length - 1])[0], m.height || (chain[k] || chain[chain.length - 1])[1]]) : chain.slice(0, 1);
    return { name: (w && h && COMPRESSED[t.format]) || 'unknown', width: w, height: h, layers: t.isCompressedArrayTexture ? Math.max(1, (img && img.depth) || 1) : 1, faces: cube ? 6 : 1, depth3d: false, sizes };
  }
  const w = sideOf(base, 'Width'), h = sideOf(base, 'Height');
  if (!t || !w || !h) return { name: 'unknown', width: w, height: h, layers: 1, faces: 1, depth3d: false, sizes: [] };
  const is3d = !!t.isData3DTexture;
  const layers = t.isDataArrayTexture || is3d ? Math.max(1, (img && img.depth) || 1) : 1;
  let sizes;
  if (t.mipmaps && t.mipmaps.length) {
    const chain = mipChain(w, h);
    sizes = t.mipmaps.map((m, k) => [(m && m.width) || (chain[k] || chain[chain.length - 1])[0], (m && m.height) || (chain[k] || chain[chain.length - 1])[1]]);
  } else if (t.generateMipmaps && MIPMAPPED.has(t.minFilter)) sizes = mipChain(w, h);
  else sizes = [[w, h]];
  return { name: uncompressedName(t.format, t.type), width: w, height: h, layers, faces: cube ? 6 : 1, depth3d: is3d, sizes };
}

/**
 * Descriptors grouped by format name: `{byFormat: {name: {bytes, count}}, bytes, count}`. A name not known here goes
 * into 'unknown' (bytes 0).
 * @example const t = tally(textures.map(describeTexture)); t.byFormat.ASTC6x6.bytes;
 */
export function tally(descs) {
  const byFormat = {};
  let bytes = 0, count = 0;
  for (const d of descs) {
    const known = !!d && !!(BLOCKS[d.name] || TEXEL[d.name]);
    const key = known ? d.name : 'unknown';
    const b = known ? textureBytes(d) : 0;
    const g = byFormat[key] || (byFormat[key] = { bytes: 0, count: 0 });
    g.bytes += b; g.count++;
    bytes += b; count++;
  }
  return { byFormat, bytes, count };
}

/**
 * The overlay's census line: largest first, 'unknown' last. MB here are MiB, as G.worldTextures.mb reports the pack,
 * so the ASTC total can be checked against it.
 * @example formatTally(t); // 'ASTC4x4 71.0 MB (180) · ASTC6x6 10.2 MB (32) · RGBA8 23.4 MB (57) · unknown (2)'
 */
export function formatTally(t, unit = 1048576) {
  const names = Object.keys(t.byFormat).sort((a, b) => (a === 'unknown') - (b === 'unknown') || t.byFormat[b].bytes - t.byFormat[a].bytes || (a < b ? -1 : 1));
  return names.map((n) => {
    const g = t.byFormat[n];
    return n === 'unknown' ? `unknown (${g.count})` : `${n} ${(g.bytes / unit).toFixed(1)} MB (${g.count})`;
  }).join(' · ');
}

/**
 * The default framebuffer, estimated: w x h x 8 (colour and depth) x the samples, plus a w x h x 4 resolve under MSAA.
 * The swap chain's extra buffers and the compositor's layers are not counted.
 * @example framebufferBytes(gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getParameter(gl.SAMPLES));
 */
export function framebufferBytes(w, h, samples = 0) {
  return w * h * 8 * Math.max(1, samples) + (samples > 0 ? w * h * 4 : 0);
}

/**
 * A render target, estimated: its colour by the samples, a depth buffer (4 B a pixel assumed: not verified for
 * r170's shadow target), and a resolve texture under MSAA.
 * @param {{width:number, height:number, colorBpp?:number, depthBpp?:number, samples?:number, layers?:number}} o
 * @example renderTargetBytes({ width: light.shadow.mapSize.x, height: light.shadow.mapSize.y }); // 1024²: 8 MiB
 */
export function renderTargetBytes({ width, height, colorBpp = 4, depthBpp = 4, samples = 0, layers = 1 }) {
  const px = width * height, s = Math.max(1, samples), l = Math.max(1, layers);
  return px * colorBpp * s * l + px * depthBpp * s + (samples > 0 ? px * colorBpp * l : 0);
}
