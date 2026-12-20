// The stylized look's anti-tiling (MN_ANTI 3, Quilez's virtual offsets) and the land's gradient tint (0.37).
// Design: design/mata-nui/research/STYLIZED_TERRAIN_TEXTURING.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { virtualConfig, virtualBlend, virtualReading } from '../../../src/js/world/terrainMaterial.js';
import { gradientConfig, gradientTint } from '../../../src/js/world/style.js';
import { CONFIG } from '../../../src/js/config.js';

const ANTI = CONFIG.matanui.terrain.antiTile;
const STYLE = CONFIG.matanui.style;

test('the game config turns the virtual readings on for the stylized look', () => {
  const V = virtualConfig(ANTI);
  assert.equal(V.on, true);
  assert.ok(V.count >= 4, 'enough readings that no two neighbours repeat often');
  assert.ok(V.metres >= 4 && V.metres <= 20);
});

test('virtual readings are off with antiTile mode none or virtual false', () => {
  assert.equal(virtualConfig({ mode: 'none' }).on, false);
  assert.equal(virtualConfig({ ...ANTI, virtual: false }).on, false);
  assert.equal(virtualConfig(null).on, false);
});

test('one reading over most of the ground, two only near the middle between them', () => {
  const V = virtualConfig(ANTI), lo = 0.5 - V.band - V.lift, hi = 0.5 + V.band + V.lift;
  assert.deepEqual(virtualBlend(0, 0.3, 0.9, ANTI), { weight: 0, reads: 1 });
  assert.deepEqual(virtualBlend(lo, 0.3, 0.9, ANTI), { weight: 0, reads: 1 });
  assert.deepEqual(virtualBlend(1, 0.3, 0.9, ANTI), { weight: 1, reads: 1 });
  assert.deepEqual(virtualBlend(hi, 0.3, 0.9, ANTI), { weight: 1, reads: 1 });
  assert.equal(virtualBlend(0.5, 0.5, 0.5, ANTI).reads, 2);
  // share of the pick range that reads two textures (pick is spread about evenly): under half
  assert.ok(hi - lo < 0.5, `two readings on ${(hi - lo).toFixed(2)} of the ground`);
});

test('the blend is continuous at both ends of its band and the higher grain wins', () => {
  const V = virtualConfig(ANTI), lo = 0.5 - V.band - V.lift, hi = 0.5 + V.band + V.lift, e = 1e-6;
  for (const [ha, hb] of [[0, 1], [1, 0], [0.5, 0.5]]) {
    assert.ok(virtualBlend(lo + e, ha, hb, ANTI).weight < 1e-3);
    assert.ok(virtualBlend(hi - e, ha, hb, ANTI).weight > 1 - 1e-3);
  }
  assert.ok(virtualBlend(0.5, 0.2, 0.8, ANTI).weight > virtualBlend(0.5, 0.8, 0.2, ANTI).weight);
});

test('every virtual reading is its own: shift, turn and scale differ from its neighbours', () => {
  const V = virtualConfig(ANTI);
  const r = Array.from({ length: 16 }, (_, i) => virtualReading(i, ANTI));
  for (let i = 1; i < r.length; i++) {
    const d = Math.abs(Math.atan2(Math.sin(r[i].turn - r[i - 1].turn), Math.cos(r[i].turn - r[i - 1].turn)));
    const s = Math.hypot(r[i].shift[0] - r[i - 1].shift[0], r[i].shift[1] - r[i - 1].shift[1]);
    assert.ok(d > 0.05 || s > 1, `readings ${i - 1} and ${i} alike`);
    assert.ok(Math.abs(r[i].scale - 1) <= V.scale + 1e-9);
  }
});

test('the land gradient: low ground warmer, high ground cooler, far ground keeps its brightness', () => {
  const G = STYLE.gradient, grey = [0.3, 0.3, 0.3], L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const low = gradientTint(grey, 0, 0, G), high = gradientTint(grey, 1000, 0, G);
  assert.ok(low[0] > low[2], 'low: warm');
  assert.ok(high[2] > high[0], 'high: cool');
  const near = gradientTint([0.4, 0.3, 0.1], 100, 0, G), far = gradientTint([0.4, 0.3, 0.1], 100, 5000, G);
  assert.ok(Math.abs(L(near) - L(far)) < 0.02, 'the far hue keeps the brightness');
  assert.ok(far[2] > near[2], 'far: toward the sky hue');
  // small: a tint, never a recolour
  for (const c of [low, high]) for (const v of c) assert.ok(Math.abs(v - 0.3) < 0.3 * 0.08);
});

test('gradient false is the identity', () => {
  const c = [0.2, 0.5, 0.1];
  assert.deepEqual(gradientTint(c, 400, 3000, false).map((v) => +v.toFixed(9)), c);
  assert.equal(gradientConfig(false).far[3], 0);
});
