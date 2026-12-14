// Resident texture bytes by format (src/js/perf/texBytes.js; the TA notes §5, the Stage 0 plan §3.6): exact level sums,
// blocks rounded up, layers and faces, unknown formats counted apart. Byte counts here are the point of each case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { textureBytes, describeTexture, tally, formatTally, framebufferBytes, renderTargetBytes, formatInfo } from '../../../src/js/perf/texBytes.js';

const MIB = 1048576;

test('RGBA8 2D without and with mips: the base alone, then the exact sum of the levels', () => {
  assert.equal(textureBytes({ name: 'RGBA8', width: 256, height: 128 }), 256 * 128 * 4);
  const texels = 256 * 128 + 128 * 64 + 64 * 32 + 32 * 16 + 16 * 8 + 8 * 4 + 4 * 2 + 2 * 1 + 1 * 1;
  assert.equal(textureBytes({ name: 'RGBA8', width: 256, height: 128, levels: Infinity }), texels * 4);
  assert.equal(textureBytes({ name: 'RGBA8', width: 256, height: 128, levels: 2 }), (256 * 128 + 128 * 64) * 4);
  assert.equal(textureBytes({ name: 'RGB8', width: 10, height: 10 }), 400, 'RGB8 counted as 4 bytes: drivers pad it');
});

test('a 2D array counts every layer; a cube six faces; a 3D texture\'s depth halves with its levels', () => {
  assert.equal(textureBytes({ name: 'RGBA8', width: 64, height: 64, layers: 6 }), 64 * 64 * 4 * 6);
  assert.equal(textureBytes({ name: 'RGBA8', width: 32, height: 32, faces: 6 }), 32 * 32 * 4 * 6);
  assert.equal(textureBytes({ name: 'RGBA8', width: 8, height: 8, layers: 8, depth3d: true, levels: 4 }), (8 * 8 * 8 + 4 * 4 * 4 + 2 * 2 * 2 + 1) * 4);
});

test('ASTC 4x4, 6x6 and 8x8 on sizes that are not block multiples: partial blocks are whole, 16 bytes each', () => {
  assert.equal(textureBytes({ name: 'ASTC4x4', width: 10, height: 10 }), 3 * 3 * 16);
  assert.equal(textureBytes({ name: 'ASTC8x8', width: 9, height: 9 }), 2 * 2 * 16);
  // 100x50, 50x25, 25x12 in 6x6 blocks: 17x9 + 9x5 + 5x2
  assert.equal(textureBytes({ name: 'ASTC6x6', width: 100, height: 50, levels: 3 }), (17 * 9 + 9 * 5 + 5 * 2) * 16);
  assert.deepEqual(formatInfo('ASTC6x6'), { block: [6, 6], blockBytes: 16 });
  assert.deepEqual(formatInfo('RGBA16F'), { bpp: 8 });
  assert.equal(formatInfo('PVRTC9'), null);
});

test('a compressed array: every layer of every level', () => {
  // 64x64 then 32x32 in 6x6 blocks: 11x11 + 6x6 blocks, 4 layers
  assert.equal(textureBytes({ name: 'ASTC6x6', width: 64, height: 64, levels: 2, layers: 4 }), (11 * 11 + 6 * 6) * 16 * 4);
});

test('ETC2: 8 bytes a 4x4 block for RGB, 16 with alpha', () => {
  assert.equal(textureBytes({ name: 'ETC2_RGB', width: 10, height: 10 }), 3 * 3 * 8);
  assert.equal(textureBytes({ name: 'ETC2_RGBA', width: 10, height: 10 }), 3 * 3 * 16);
});

test('half and float textures by their channels', () => {
  assert.equal(textureBytes({ name: 'RGBA16F', width: 16, height: 16 }), 16 * 16 * 8);
  assert.equal(textureBytes({ name: 'RGBA32F', width: 16, height: 16 }), 16 * 16 * 16);
  assert.equal(textureBytes({ name: 'R16F', width: 16, height: 16 }), 16 * 16 * 2);
  assert.equal(textureBytes({ name: 'RG32F', width: 16, height: 16 }), 16 * 16 * 8);
});

test('an unknown format is counted as unknown, with how many, and adds no bytes', () => {
  assert.equal(textureBytes({ name: 'PVRTC9', width: 8, height: 8 }), 0);
  const t = tally([
    { name: 'ASTC6x6', width: 100, height: 50, levels: 3 },
    { name: 'ASTC6x6', width: 10, height: 10 },
    { name: 'RGBA8', width: 16, height: 16 },
    { name: 'PVRTC9', width: 8, height: 8 },
    { name: 'unknown', width: 0, height: 0 },
  ]);
  assert.deepEqual(t.byFormat.ASTC6x6, { bytes: (17 * 9 + 9 * 5 + 5 * 2) * 16 + 2 * 2 * 16, count: 2 });
  assert.deepEqual(t.byFormat.RGBA8, { bytes: 16 * 16 * 4, count: 1 });
  assert.deepEqual(t.byFormat.unknown, { bytes: 0, count: 2 });
  assert.equal(t.bytes, t.byFormat.ASTC6x6.bytes + t.byFormat.RGBA8.bytes);
  assert.equal(t.count, 5);
});

test('the tally line: largest first, MB as the pack reports them, unknown last', () => {
  const t = tally([
    { name: 'RGBA8', width: 1024, height: 1024 },
    { name: 'ASTC4x4', width: 2048, height: 2048 },
    { name: 'ASTC4x4', width: 2048, height: 2048 },
    { name: 'weird' },
  ]);
  assert.equal(formatTally(t), 'ASTC4x4 8.0 MB (2) · RGBA8 4.0 MB (1) · unknown (1)');
});

test('three\'s textures described: compressed levels from their sizes (the data freed), arrays, images, data, depth', () => {
  const lv = (w, h) => ({ data: null, width: w, height: h });
  const astc = new THREE.CompressedTexture([lv(100, 50), lv(50, 25), lv(25, 12)], 100, 50, THREE.RGBA_ASTC_6x6_Format);
  const a = describeTexture(astc);
  assert.equal(a.name, 'ASTC6x6');
  assert.equal(textureBytes(a), (17 * 9 + 9 * 5 + 5 * 2) * 16);
  const arr = new THREE.CompressedArrayTexture([lv(64, 64), lv(32, 32)], 64, 64, 4, THREE.RGBA_ASTC_6x6_Format);
  assert.equal(describeTexture(arr).layers, 4);
  assert.equal(textureBytes(describeTexture(arr)), (11 * 11 + 6 * 6) * 16 * 4);
  const sizeless = new THREE.CompressedTexture([{ data: null }, { data: null }], 64, 64, THREE.RGBA_ASTC_4x4_Format);
  assert.equal(textureBytes(describeTexture(sizeless)), (16 * 16 + 8 * 8) * 16, 'levels without sizes: the mip chain\'s');

  const img = new THREE.Texture({ width: 256, height: 128 });
  const texels = 256 * 128 + 128 * 64 + 64 * 32 + 32 * 16 + 16 * 8 + 8 * 4 + 4 * 2 + 2 * 1 + 1 * 1;
  assert.equal(describeTexture(img).name, 'RGBA8');
  assert.equal(textureBytes(describeTexture(img)), texels * 4, 'mips generated with a mipmapped filter');
  img.minFilter = THREE.LinearFilter;
  assert.equal(textureBytes(describeTexture(img)), 256 * 128 * 4, 'no mipmapped filter: no mips');
  img.minFilter = THREE.LinearMipmapLinearFilter; img.generateMipmaps = false;
  assert.equal(textureBytes(describeTexture(img)), 256 * 128 * 4, 'none generated');

  assert.equal(describeTexture(new THREE.DataTexture(null, 16, 16, THREE.RGBAFormat, THREE.HalfFloatType)).name, 'RGBA16F');
  assert.equal(textureBytes(describeTexture(new THREE.DataTexture(null, 10, 10, THREE.RGBFormat))), 400);
  const darr = describeTexture(new THREE.DataArrayTexture(null, 8, 8, 3));
  assert.deepEqual([darr.name, darr.layers, textureBytes(darr)], ['RGBA8', 3, 8 * 8 * 4 * 3]);
  const depth = describeTexture(new THREE.DepthTexture(1024, 1024));
  assert.deepEqual([depth.name, textureBytes(depth)], ['DEPTH24', 4 * MIB]);
  const cube = new THREE.CubeTexture(Array.from({ length: 6 }, () => ({ width: 32, height: 32 })));
  cube.generateMipmaps = false;
  assert.deepEqual([describeTexture(cube).faces, textureBytes(describeTexture(cube))], [6, 32 * 32 * 4 * 6]);
  assert.equal(describeTexture(new THREE.CompressedTexture([lv(8, 8)], 8, 8, 4242)).name, 'unknown');
  assert.equal(describeTexture(new THREE.Texture()).name, 'unknown', 'no image yet');
});

test('estimates outside the census: the drawing buffer and a render target', () => {
  const w = 1316, h = 823;
  assert.equal(framebufferBytes(w, h, 0), w * h * 8);
  assert.equal(framebufferBytes(w, h, 4), w * h * 8 * 4 + w * h * 4, 'MSAA: each sample, plus the resolve');
  assert.equal(renderTargetBytes({ width: 1024, height: 1024 }), 8 * MIB, 'the shadow map: RGBA8 and a 4-byte depth');
  assert.equal(renderTargetBytes({ width: 1024, height: 1024, samples: 4 }), 4 * MIB * 4 + 4 * MIB * 4 + 4 * MIB);
  assert.equal(renderTargetBytes({ width: 512, height: 512, depthBpp: 0 }), 1 * MIB);
});
