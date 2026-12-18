// THE GPU TEXTURE PACK (src/js/world/gpuTextures.js; tools/matanui/10_compress.mjs; performance overhaul phase 7):
// the KTX 2.0 reader and writer, the mip arithmetic, and the committed pack - every texture readable as the game reads
// it, a full mip chain, made from the pictures as they are now (a picture made again without the pack made again fails
// here), for the ground sheet the game reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { astcBytes, astcVkFormat, mipChain, readGpuTexture, writeGpuTexture } from '../../../src/js/world/gpuTextures.js';
import { CONFIG } from '../../../src/js/config.js';

const ROOT = new URL('../../../', import.meta.url);
const GPU = new URL('assets/world/matanui/gpu/', ROOT);

test('a mip chain halves each side, rounded down, to 1 x 1', () => {
  assert.deepEqual(mipChain(512, 512).map(([w]) => w), [512, 256, 128, 64, 32, 16, 8, 4, 2, 1]);
  const tall = mipChain(4096, 1536);
  assert.equal(tall.length, 13);
  assert.deepEqual(tall.slice(-5), [[16, 6], [8, 3], [4, 1], [2, 1], [1, 1]]);
  assert.deepEqual(mipChain(1, 1), [[1, 1]]);
});

test('an ASTC image takes 16 bytes a block, partial blocks whole', () => {
  assert.equal(astcBytes(512, 512, 6, 6), 86 * 86 * 16);
  assert.equal(astcBytes(6, 6, 6, 6), 16);
  assert.equal(astcBytes(1, 1, 6, 6), 16);
  assert.equal(astcBytes(13, 7, 6, 6), 3 * 2 * 16);
});

test('the ASTC VkFormat numbers are Vulkan\'s', () => {
  assert.equal(astcVkFormat(4, 4, false), 157);
  assert.equal(astcVkFormat(6, 6, false), 165);
  assert.equal(astcVkFormat(6, 6, true), 166);
  assert.throws(() => astcVkFormat(7, 7, true));
});

/** Levels of a `w` x `h` picture in 6x6 blocks, each byte its level's number (so a mix-up shows). */
const fakeLevels = (w, h, layers = 1) => mipChain(w, h).map(([lw, lh], i) => new Uint8Array(astcBytes(lw, lh, 6, 6) * layers).fill(i + 1));

test('a written KTX 2.0 file reads back as the texture it was written as', () => {
  const levels = fakeLevels(12, 6);
  const t = readGpuTexture(writeGpuTexture(levels, { width: 12, height: 6, block: [6, 6], srgb: true }));
  assert.equal(t.format, THREE.RGBA_ASTC_6x6_Format);
  assert.equal(t.srgb, true);
  assert.deepEqual(t.block, [6, 6]);
  assert.equal(t.layers, 0);
  assert.deepEqual(t.mipmaps.map((m) => [m.width, m.height]), [[12, 6], [6, 3], [3, 1], [1, 1]]);
  assert.deepEqual(t.mipmaps.map((m) => m.data[0]), [1, 2, 3, 4]);
  assert.equal(t.bytes, 32 + 16 + 16 + 16);
  // an array texture: every layer of a level in that level
  const arr = readGpuTexture(writeGpuTexture(fakeLevels(12, 12, 3), { width: 12, height: 12, layers: 3, block: [6, 6], srgb: false }));
  assert.equal(arr.layers, 3);
  assert.equal(arr.srgb, false);
  assert.equal(arr.mipmaps[0].data.byteLength, 4 * 16 * 3);
});

test('a level of the wrong size, or a format that is not ASTC, is refused', () => {
  const levels = fakeLevels(12, 6);
  levels[1] = new Uint8Array(32);
  assert.throws(() => readGpuTexture(writeGpuTexture(levels, { width: 12, height: 6, block: [6, 6], srgb: true })), /level 1/);
  const bytes = writeGpuTexture(fakeLevels(12, 6), { width: 12, height: 6, block: [6, 6], srgb: true });
  new DataView(bytes.buffer, bytes.byteOffset).setUint32(12, 37, true);   // (the header's vkFormat: R8G8B8A8_UNORM)
  assert.throws(() => readGpuTexture(bytes), /not an LDR ASTC/);
});

const list = existsSync(new URL('gpu.json', GPU)) ? JSON.parse(readFileSync(new URL('gpu.json', GPU), 'utf8')) : null;

test('the committed pack holds every texture the game reads from it, each readable with a full mip chain', { skip: !list && 'no pack made yet' }, () => {
  for (const name of ['ground', 'foliage', 'cover', 'barkC', 'barkN', 'rockC', 'rockN']) {
    const e = list.textures[name];
    assert.ok(e, `${name} is listed`);
    const t = readGpuTexture(new Uint8Array(readFileSync(new URL(e.file, GPU))));
    assert.equal(t.width, e.width, name);
    assert.equal(t.height, e.height, name);
    assert.equal(t.mipmaps.length, mipChain(t.width, t.height).length, `${name}: a full mip chain`);
    assert.equal(t.srgb, e.srgb, name);
    assert.equal(t.bytes, e.gpuBytes, name);
  }
  // colour is sRGB, the relief sheets data
  assert.equal(list.textures.rockN.srgb, false);
  assert.equal(list.textures.barkN.srgb, false);
  assert.equal(list.textures.foliage.srgb, true);
});

test('the pack was made from the pictures as they are now (run tools/matanui/10_compress.mjs when one changes)', { skip: !list && 'no pack made yet' }, () => {
  for (const [name, e] of Object.entries(list.textures)) {
    const now = createHash('sha256').update(readFileSync(new URL(e.source, ROOT))).digest('hex');
    assert.equal(now, e.sha256, `${name}: ${e.source} changed since the pack was made`);
  }
});

test('the pack\'s ground is the ground sheet the game reads: its layers and their mean colours', { skip: !list && 'no pack made yet' }, () => {
  const sheet = CONFIG.matanui.terrain.sheet, g = list.ground;
  for (const k of ['size', 'cols', 'count', 'gutter', 'medium']) assert.equal(g.sheet[k], sheet[k], k);
  assert.equal(list.textures.ground.layers, sheet.count + (sheet.medium >= 2 ? 1 : 0));
  assert.equal(g.means.length, sheet.count);
  for (const c of g.means) for (const v of c) assert.ok(v >= 0 && v <= 1);
});

test('the pack\'s Ta-Koro materials are its strip as listed, and every one the structures name is in it', { skip: !(list && list.koroTa) && 'no Ta-Koro strip packed yet' }, () => {
  const strip = JSON.parse(readFileSync(new URL('assets/world/kits/koro_ta_tex.json', ROOT), 'utf8'));
  const k = list.koroTa;
  assert.equal(list.textures.koroTa.layers, strip.layers.length);
  assert.equal(list.textures.koroTa.width, strip.size);
  assert.deepEqual(k.names, strip.layers.map((m) => m.name));
  assert.deepEqual(k.metres, strip.layers.map((m) => m.metres));
  assert.deepEqual(k.means, strip.layers.map((m) => m.mean));
  for (const m of strip.layers) assert.match(m.licence, /^CC0/, `${m.name}: ${m.licence}`);
  // a structures material named '@layer:ground' needs its layer in the strip and its ground fallback on the island
  const S = CONFIG.matanui.structures;
  for (const what of ['stone', 'fibre', 'earth']) {
    for (const [kit, name] of Object.entries(S[what])) {
      if (!name.startsWith('@')) continue;
      const [layer, ground] = name.slice(1).split(':');
      assert.ok(k.names.includes(layer), `${what}.${kit}: no layer ${layer}`);
      assert.ok(ground, `${what}.${kit}: no ground fallback`);
    }
  }
});
