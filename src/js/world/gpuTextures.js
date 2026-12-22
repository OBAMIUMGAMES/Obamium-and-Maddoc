/**
 * THE GPU TEXTURE PACK (performance overhaul phase 7; production/perf-overhaul/audit/05-assets-textures-cpu.md §7.1):
 * the island's largest pictures - the ground materials' array, the foliage and ground-cover atlases, the scanned rocks'
 * and the bark's sheets - stored ASTC-compressed in KTX 2.0 containers by tools/matanui/10_compress.mjs, mip levels
 * and all. A phone's GPU samples them as they are (3.56 bits a texel at 6x6 against 32 for RGBA8): about a ninth of
 * the memory and of the memory traffic every frame, which is a large part of what heats a phone.
 *
 * Where the GPU has no ASTC (most desktops, some old phones) the game reads the WebP/JPEG originals instead (loader.js),
 * exactly as before: the pack is an alternative, never a requirement.
 *
 * Everything here but `gpuTexture` is pure (unit-tested: tests/unit/world/gpu-textures.test.mjs).
 */
import * as THREE from 'three';
import { read, write, createDefaultContainer, KHR_DF_MODEL_ASTC, KHR_DF_PRIMARIES_BT709, KHR_DF_TRANSFER_SRGB, KHR_DF_TRANSFER_LINEAR } from 'ktx-parse';

/** A KTX 2.0 key's value as text (the reader gives the bytes of a key that is not the format's own), or null. */
const textOf = (v) => (v ? (typeof v === 'string' ? v : new TextDecoder().decode(v)).replace(/\0+$/, '') : null);
/** three's ASTC formats by block size. */
const ASTC_FORMATS = {
  '4x4': THREE.RGBA_ASTC_4x4_Format, '5x4': THREE.RGBA_ASTC_5x4_Format, '5x5': THREE.RGBA_ASTC_5x5_Format,
  '6x5': THREE.RGBA_ASTC_6x5_Format, '6x6': THREE.RGBA_ASTC_6x6_Format, '8x5': THREE.RGBA_ASTC_8x5_Format,
  '8x6': THREE.RGBA_ASTC_8x6_Format, '8x8': THREE.RGBA_ASTC_8x8_Format,
};
/** KTX 2.0's ASTC formats (Vulkan VkFormat): [block w, block h, sRGB] by number. LDR only. */
const VK_ASTC = {
  157: [4, 4, false], 158: [4, 4, true], 159: [5, 4, false], 160: [5, 4, true], 161: [5, 5, false], 162: [5, 5, true],
  163: [6, 5, false], 164: [6, 5, true], 165: [6, 6, false], 166: [6, 6, true], 167: [8, 5, false], 168: [8, 5, true],
  169: [8, 6, false], 170: [8, 6, true], 171: [8, 8, false], 172: [8, 8, true],
};

/** The VkFormat number of LDR ASTC with `bx` x `by` blocks, sRGB or linear (the packer's; tools/matanui/10_compress.mjs). */
export function astcVkFormat(bx, by, srgb) {
  for (const [vk, [w, h, s]] of Object.entries(VK_ASTC)) if (w === bx && h === by && s === !!srgb) return Number(vk);
  throw new Error(`no ASTC format for ${bx}x${by} blocks`);
}

/**
 * The sizes of a full mip chain from `w` x `h` down to 1 x 1 (each level half the one before, rounded down, at least 1),
 * as WebGL counts them.
 * @returns {number[][]} [width, height] per level, the largest first
 */
export function mipChain(w, h) {
  const out = [[w, h]];
  while (w > 1 || h > 1) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); out.push([w, h]); }
  return out;
}

/** Bytes of one ASTC image `w` x `h` in `bx` x `by` blocks (16 bytes a block, partial blocks whole). */
export function astcBytes(w, h, bx, by) {
  return Math.ceil(w / bx) * Math.ceil(h / by) * 16;
}

/**
 * A KTX 2.0 file of ASTC data, read: what three needs to make a texture of it. The level data are views into `bytes`.
 * Throws when it is not LDR ASTC, is supercompressed, or a level's size is not what its format and size make it.
 * @param {Uint8Array} bytes
 * @returns {{format:number, block:number[], srgb:boolean, width:number, height:number, layers:number,
 *   mipmaps:{data:Uint8Array, width:number, height:number}[], bytes:number}} `layers` 0: a plain 2D texture;
 *   `bytes`: what the GPU holds of it, all levels; `head`: the name of the file its larger levels are in
 *   (textureStream.js), or null
 */
export function readGpuTexture(bytes) {
  const c = read(bytes);
  const f = VK_ASTC[c.vkFormat];
  if (!f) throw new Error(`not an LDR ASTC texture (VkFormat ${c.vkFormat})`);
  if (c.supercompressionScheme !== 0) throw new Error('supercompressed KTX 2.0 is not read here');
  if (c.faceCount !== 1 || c.pixelDepth > 1) throw new Error('only 2D textures and 2D arrays are read here');
  const [bx, by, srgb] = f;
  const layers = c.layerCount || 0, chain = mipChain(c.pixelWidth, c.pixelHeight);
  if (c.levels.length < 1 || c.levels.length > chain.length) throw new Error(`${c.levels.length} mip levels for ${c.pixelWidth} x ${c.pixelHeight}`);
  let total = 0;
  const mipmaps = c.levels.map((lv, i) => {
    const [w, h] = chain[i], want = astcBytes(w, h, bx, by) * Math.max(1, layers);
    if (lv.levelData.byteLength !== want) throw new Error(`level ${i} holds ${lv.levelData.byteLength} bytes, ${want} expected`);
    total += want;
    return { data: lv.levelData, width: w, height: h };
  });
  return { format: ASTC_FORMATS[`${bx}x${by}`], block: [bx, by], srgb, width: c.pixelWidth, height: c.pixelHeight, layers, mipmaps, bytes: total, head: textOf(c.keyValue.head) };
}

/**
 * A KTX 2.0 file of ASTC levels (tools/matanui/10_compress.mjs writes the pack with it; readGpuTexture reads it back).
 * @param {Uint8Array[]} levels each mip level's blocks, the largest first; an array texture's layers one after another
 *   within a level
 * @param {{width:number, height:number, layers?:number, block:number[], srgb:boolean}} o `layers` 0: a plain 2D texture
 * @returns {Uint8Array}
 */
export function writeGpuTexture(levels, { width, height, layers = 0, block, srgb, head = null }) {
  const [bx, by] = block;
  const c = createDefaultContainer();
  c.vkFormat = astcVkFormat(bx, by, srgb);
  c.typeSize = 1;
  c.pixelWidth = width; c.pixelHeight = height; c.pixelDepth = 0;
  c.layerCount = layers; c.faceCount = 1; c.levelCount = levels.length;
  c.supercompressionScheme = 0;
  c.levels = levels.map((d) => ({ levelData: d, uncompressedByteLength: d.byteLength }));
  const dfd = c.dataFormatDescriptor[0];
  dfd.colorModel = KHR_DF_MODEL_ASTC;
  dfd.colorPrimaries = KHR_DF_PRIMARIES_BT709;
  dfd.transferFunction = srgb ? KHR_DF_TRANSFER_SRGB : KHR_DF_TRANSFER_LINEAR;
  dfd.flags = 0;
  dfd.texelBlockDimension = [bx - 1, by - 1, 0, 0];
  dfd.bytesPlane = [16, 0, 0, 0, 0, 0, 0, 0];
  // one sample: the whole 128-bit block, ASTC data (channel type 0)
  dfd.samples = [{ bitOffset: 0, bitLength: 127, channelType: 0, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 0xffffffff }];
  c.keyValue = { KTXorientation: 'rd', ...(head ? { head: new TextEncoder().encode(head) } : {}) };   // (row 0 is the picture's top, as the game uploads its pictures: flipY false)
  return write(c);
}

/**
 * A three texture of a packed picture (readGpuTexture): an array texture when it has layers. Trilinear, its own mip
 * levels (a compressed texture's cannot be made on the GPU).
 * @param {ReturnType<typeof readGpuTexture>} t
 * @param {{anisotropy?:number, repeat?:boolean, skip?:number}} [o] `repeat`: wrap (the ground's materials) instead of
 *   clamp; `skip`: leave out that many of the largest levels (a phone with little memory: half size per level)
 */
export function gpuTexture(t, { anisotropy = 1, repeat = false, skip = 0 } = {}) {
  const k = Math.max(0, Math.min(skip, t.mipmaps.length - 1));
  const mipmaps = t.mipmaps.slice(k);
  const { width, height } = mipmaps[0];
  const tex = t.layers
    ? new THREE.CompressedArrayTexture(mipmaps, width, height, t.layers, t.format)
    : new THREE.CompressedTexture(mipmaps, width, height, t.format);
  tex.colorSpace = t.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = false;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = mipmaps.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Whether this renderer's GPU samples ASTC (Android's GPUs do; most desktops do not). */
export function supportsAstc(renderer) {
  try { return !!renderer.extensions.has('WEBGL_compressed_texture_astc'); } catch (e) { return false; }
}
