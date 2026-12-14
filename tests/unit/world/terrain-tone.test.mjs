// The ground's relief: a quarter of the bump it had, and the tone the rest of it gave, given back per material
// (src/js/world/terrainMaterial.js reliefTone, toneAmounts; CONFIG.matanui.terrain.bump, .tone; tools/matanui/bumptone.py;
// TA_KORO_PERFORMANCE_REGRESSION.md, "The noisy terrain"). At 0.2 m the bump's screen-space slopes speckled the ground
// in 2 x 2 blocks; at 0.05 m they do not, and the darkening they also gave is laid on the colour instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createTerrainMaterial, layerTexture, placeholderLayers, reliefTone, toneAmounts, BUMP_FADE, TERRAIN_SHADER_VERSION } from '../../../src/js/world/terrainMaterial.js';
import { CONFIG } from '../../../src/js/config.js';

const TERRAIN = CONFIG.matanui.terrain, TONE = TERRAIN.tone;
const ISLAND = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8'));
const FINE = -12, COARSE = 4;            // log2 m a pixel covers: far finer than any relief, far coarser

test('the bump is a quarter of the 0.2 m that speckled the ground', () => {
  assert.equal(TERRAIN.bump, 0.05);
});

test('every ground material of the island has a tone amount, none of it more than half the colour', () => {
  for (const m of ISLAND.materials) {
    const a = TONE.amount[m.name];
    assert.ok(Number.isFinite(a) && a >= 0 && a <= 0.5, `${m.name}: ${a}`);
  }
  assert.equal(Object.keys(TONE.amount).length, ISLAND.materials.length, 'no amount for a material the island lacks');
  assert.ok(TONE.falloff[0] < TONE.falloff[1], 'the falloff runs from fine to coarse');
});

test('the tone darkens fine ground by its material\'s amount, and leaves coarse ground and far ground as they are', () => {
  for (const a of [0, 0.15, 0.32]) {
    assert.ok(Math.abs(reliefTone(a, FINE, 0, TONE.falloff) - (1 - a)) < 1e-12, `fine, near: ${a}`);
    assert.equal(reliefTone(a, COARSE, 0, TONE.falloff), 1, `coarse: ${a}`);
    assert.equal(reliefTone(a, FINE, BUMP_FADE[1], TONE.falloff), 1, `as far as the bump is gone: ${a}`);
  }
});

test('the tone fades as the pixel covers more ground and as the bump fades with distance, never back', () => {
  let last = 0;
  for (let f = FINE; f <= COARSE; f += 0.1) {
    const t = reliefTone(0.3, f, 0, TONE.falloff);
    assert.ok(t >= last - 1e-12, `footprint ${f.toFixed(1)}: ${t} after ${last}`);
    last = t;
  }
  last = 0;
  for (let d = 0; d <= 100; d += 2) {
    const t = reliefTone(0.3, FINE, d, TONE.falloff);
    assert.ok(t >= last - 1e-12, `${d} m: ${t} after ${last}`);
    last = t;
  }
  assert.equal(reliefTone(0.3, FINE, BUMP_FADE[0], TONE.falloff), 0.7, 'all of it as near as the bump is whole');
});

test('each layer takes its material\'s amount by name; a layer no material names, or a name the table lacks, none', () => {
  // (layer i is island.json's material i, as materialKeys reads them)
  const mats = [{ id: 0, name: 'b' }, { id: 1, name: 'unknown' }, { id: 2, name: 'a' }];
  assert.deepEqual(toneAmounts(mats, { a: 0.1, b: 0.25 }, 5), [0.25, 0, 0.1, 0, 0]);
  assert.deepEqual(toneAmounts(mats, undefined, 3), [0, 0, 0]);
  assert.deepEqual(toneAmounts(undefined, { a: 0.1 }, 2), [0, 0]);
});

test('the shader carries each layer\'s amount beside its mean colour and darkens by it after the albedo balance', () => {
  const materials = [{ id: 0, name: 'sand_beach', color: [200, 180, 140] }, { id: 1, name: 'basalt', color: [90, 86, 90] }, { id: 2, name: 'snow', color: [238, 244, 250] }];
  const L = placeholderLayers(materials, 8);
  const means = [0, 1, 2].map(() => new THREE.Vector3(0.4, 0.3, 0.2));
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means, materials, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 },
    bump: TERRAIN.bump, tone: TONE, antiTile: TERRAIN.antiTile, look: { ...TERRAIN.look, rockOf: [1, 1, 1] } });
  const lambert = THREE.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
  mat.onBeforeCompile(shader);
  const fs = shader.fragmentShader;
  assert.ok(fs.includes('uniform vec4 uMean[MN_LAYERS]'), 'the means carry a fourth channel');
  assert.ok(fs.includes('uniform vec2 uTone;'), 'the falloff');
  const knee = fs.indexOf('if (mnLum > uKnee.x)'), tone = fs.indexOf('mnCol.rgb *= 1.0 - mnTone'), out = fs.indexOf('diffuseColor.rgb = mnCol.rgb;');
  assert.ok(knee >= 0 && tone > knee && out > tone, `the tone after the knee, before the colour is given: ${knee} ${tone} ${out}`);
  assert.deepEqual(shader.uniforms.uMean.value.map((v) => v.w), materials.map((m) => TONE.amount[m.name]));
  assert.deepEqual(shader.uniforms.uMean.value.map((v) => [v.x, v.y, v.z]), means.map(() => [0.4, 0.3, 0.2]), 'the colours kept');
  assert.deepEqual(shader.uniforms.uTone.value.toArray(), TONE.falloff);
  assert.equal(shader.uniforms.uBump.value, 0.05);
  for (const [a, b] of [['{', '}'], ['(', ')'], ['[', ']']]) assert.equal(fs.split(a).length, fs.split(b).length, `${a} ${b} balanced`);
  assert.ok(TERRAIN_SHADER_VERSION >= 15, 'a new version: no program of the old shader is taken from a cache');
});

test('a material made without a tone table draws no tone', () => {
  const materials = [{ id: 0, name: 'sand_beach', color: [200, 180, 140] }];
  const L = placeholderLayers(materials, 8);
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means: [new THREE.Vector3(0.4, 0.3, 0.2)], materials, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, look: { ...TERRAIN.look, rockOf: [0] } });
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  mat.onBeforeCompile(shader);
  assert.deepEqual(shader.uniforms.uMean.value.map((v) => v.w), [0]);
});
