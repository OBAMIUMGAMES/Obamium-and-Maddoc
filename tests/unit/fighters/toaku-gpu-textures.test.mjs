// TOAKU'S GPU TEXTURES (tools/toaku/gpu.mjs; src/js/main.js toakuGpuMaps; characterModel.js opts.gpuMaps): the ASTC
// copies of his colour and normal maps that phones sample instead of the model's WebP pictures - readable as the game
// reads them, a full mip chain, the colour in sRGB and the normal map linear, the sizes the character budget counts,
// and made from the rig's pictures as gpu.json records them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mipChain, readGpuTexture } from '../../../src/js/world/gpuTextures.js';

const DIR = new URL('../../../assets/models/toaku-gpu/', import.meta.url);
const list = JSON.parse(readFileSync(new URL('gpu.json', DIR), 'utf8'));

for (const [name, want] of Object.entries({ color: { px: 2048, srgb: true }, normal: { px: 1024, srgb: false } })) {
  test(`Toaku's ${name} map: ${want.px} px ASTC, every mip level, ${want.srgb ? 'sRGB' : 'linear'}`, () => {
    const bytes = new Uint8Array(readFileSync(new URL(`${name}.ktx2`, DIR)));
    const t = readGpuTexture(bytes);
    assert.equal(t.srgb, want.srgb);
    assert.equal(t.mipmaps[0].width, want.px);
    assert.equal(t.mipmaps[0].height, want.px);
    assert.equal(t.mipmaps.length, mipChain(want.px, want.px).length);
    const rec = list.textures[name];
    assert.equal(rec.fileBytes, bytes.byteLength, 'gpu.json was written with this file');
    assert.equal(rec.gpuBytes, t.bytes);
    assert.ok(rec.psnr >= 33, `level 0 PSNR ${rec.psnr} dB`);
  });
}

test("Toaku's compressed maps fit his texture budget: under 2.5 MB on the GPU, a tenth of RGBA8", () => {
  const gpu = Object.values(list.textures).reduce((s, r) => s + r.gpuBytes, 0);
  const rgba = Object.values(list.textures).reduce((s, r) => s + r.rgba8Bytes, 0);
  assert.ok(gpu < 2.5 * 1048576, `${gpu} bytes`);
  assert.ok(gpu < rgba / 10, `${gpu} vs ${rgba}`);
});
