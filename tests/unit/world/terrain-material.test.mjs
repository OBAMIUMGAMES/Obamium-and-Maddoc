// The open world's ground material: what is plain arithmetic in it (src/js/world/terrainMaterial.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layerMeans, placeholderLayers } from '../../../src/js/world/terrainMaterial.js';

const SIZE = 8;
/** Layers of SIZE x SIZE texels, each texel coloured by paint(layer, x, y) -> [r, g, b] bytes. */
function layers(count, paint) {
  const data = new Uint8Array(SIZE * SIZE * 4 * count);
  for (let l = 0; l < count; l++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const p = (l * SIZE * SIZE + y * SIZE + x) * 4, c = paint(l, x, y);
    data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = 200;
  }
  return data;
}
const toLinear = (byte) => { const c = byte / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b}`);

test('a layer of one colour has that colour as its mean, in linear light', () => {
  const colours = [[214, 198, 156], [60, 56, 58], [255, 255, 255], [0, 0, 0]];
  const means = layerMeans(layers(colours.length, (l) => colours[l]), SIZE, colours.length, 1);
  assert.equal(means.length, colours.length);
  colours.forEach((c, l) => c.forEach((byte, k) => near(means[l][k], toLinear(byte), 1e-6, `layer ${l} channel ${k}`)));
});

test('the mean is taken of the light, not of the bytes: half black and half white is half the light', () => {
  const means = layerMeans(layers(1, (l, x) => (x % 2 ? [255, 255, 255] : [0, 0, 0])), SIZE, 1, 1);
  for (let k = 0; k < 3; k++) near(means[0][k], 0.5, 1e-6, `channel ${k}`);
  // (the bytes' own mean, 127.5, would be 0.21 of the light: a blend bent by it would come out far too bright)
  assert.ok(toLinear(127.5) < 0.22);
});

test('each layer is measured on its own texels', () => {
  const means = layerMeans(layers(3, (l) => [l * 100, 0, 255 - l * 100]), SIZE, 3, 1);
  for (let l = 0; l < 3; l++) {
    near(means[l][0], toLinear(l * 100), 1e-6, `layer ${l} red`);
    near(means[l][2], toLinear(255 - l * 100), 1e-6, `layer ${l} blue`);
  }
});

test('measuring every fourth texel of a broken-up layer stays close to the whole', () => {
  const materials = [{ color: [104, 148, 72] }, { color: [224, 188, 122] }];
  const L = placeholderLayers(materials, 64);
  const all = layerMeans(L.data, L.size, L.count, 1), some = layerMeans(L.data, L.size, L.count);
  for (let l = 0; l < 2; l++) for (let k = 0; k < 3; k++) near(some[l][k], all[l][k], all[l][k] * 0.05 + 1e-3, `layer ${l} channel ${k}`);
});
