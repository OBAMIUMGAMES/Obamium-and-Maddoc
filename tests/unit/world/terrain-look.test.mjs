// The ground's look (src/js/world/terrainMaterial.js): the rules its shader follows, checked against the game's config
// (the steep-rock cue against the ground's walking rules, the materials' rocks against the impact table), and the
// shader's assembly against three.js's own Lambert shader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrainMaterial, layerTexture, placeholderLayers, rockIds, rockCover, albedoKnee, materialKeys, materialTiles, TERRAIN_SHADER_VERSION } from '../../../src/js/world/terrainMaterial.js';
import { CONFIG } from '../../../src/js/config.js';

const TERRAIN = CONFIG.matanui.terrain, LOOK = TERRAIN.look, GROUND = CONFIG.matanui.ground;
const NOISE = [-1, -0.5, 0, 0.5, 1];                  // the slow noise's range
const LUMA = [0.2126, 0.7152, 0.0722];
/** Linear luminance of an sRGB byte colour (as the materials' means are listed in 02_surface.py MATERIALS). */
const luminance = (rgb) => rgb.reduce((s, b, i) => s + ((b / 255) ** 2.2) * LUMA[i], 0);
const SNOW = [238, 244, 250], SNOW_ROCK = [200, 204, 210], ROCK_ALPINE = [120, 122, 132];

test('walkable ground bares no rock; past the climbable limit rock shows; ground one slides on is all rock', () => {
  for (const v of NOISE) {
    assert.equal(rockCover(GROUND.slowSlope, LOOK, v), 0, `slowSlope ${GROUND.slowSlope}, noise ${v}`);
    assert.ok(rockCover(GROUND.maxClimb, LOOK, v) >= 0.5, `maxClimb ${GROUND.maxClimb}, noise ${v}: ${rockCover(GROUND.maxClimb, LOOK, v)}`);
    assert.equal(rockCover(GROUND.slideSlope, LOOK, v), 1, `slideSlope ${GROUND.slideSlope}, noise ${v}`);
  }
});

test('the rock grows with the slope and never shrinks', () => {
  for (const v of NOISE) {
    let last = 0;
    for (let i = 0; i <= 200; i++) {
      const c = rockCover(i / 100, LOOK, v);
      assert.ok(c >= last, `slope ${i / 100}, noise ${v}`);
      last = c;
    }
  }
});

test('every material bared is a rock of its own, and stone underfoot', () => {
  const n = TERRAIN.sheet.count, ids = rockIds(LOOK.rockOf, n);
  assert.equal(LOOK.rockOf.length, n, 'one rock per material');
  for (let i = 0; i < n; i++) {
    assert.equal(ids[ids[i]], ids[i], `material ${i}: its rock ${ids[i]} is its own rock`);
    if (ids[i] !== i) assert.equal(CONFIG.matanui.surfaces[ids[i]], 'stone', `material ${i}: its rock ${ids[i]} sounds as stone`);
  }
});

test('a missing or bad entry leaves a material as it is', () => {
  assert.deepEqual([...rockIds([5, -1, 99, 1.5], 4)], [0, 1, 2, 3]);
  assert.deepEqual([...rockIds(undefined, 3)], [0, 1, 2]);
  assert.deepEqual([...rockIds([2, 2, 2], 3)], [2, 2, 2]);
});

test('the albedo knee brings the brightest ground down, keeps the order and leaves the rest alone', () => {
  const k = LOOK.knee;
  const below = k[0] * 0.5;
  assert.equal(albedoKnee(below, k), below);
  assert.ok(Math.abs(albedoKnee(k[0] + 1e-9, k) - k[0]) < 1e-6, 'continuous at the knee');
  let last = -1;
  for (let i = 0; i <= 100; i++) { const out = albedoKnee(i / 100, k); assert.ok(out > last, `monotonic at ${i / 100}`); last = out; }
  const snow = albedoKnee(luminance(SNOW), k), snowRock = albedoKnee(luminance(SNOW_ROCK), k), rock = albedoKnee(luminance(ROCK_ALPINE), k);
  assert.ok(snow > snowRock && snowRock > rock, 'snow stays brighter than snow among rocks, which stays brighter than rock');
  assert.ok(snow / rock < luminance(SNOW) / luminance(ROCK_ALPINE), 'snow is nearer its rock than before');
});

test('the shader is assembled into three.js\'s Lambert shader: every hook found, the version in its cache key', () => {
  const materials = [{ color: [200, 180, 140] }, { color: [90, 86, 90] }, { color: [238, 244, 250] }];
  const L = placeholderLayers(materials, 8);
  const means = [0, 1, 2].map(() => new THREE.Vector3(0.4, 0.4, 0.4));
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, antiTile: TERRAIN.antiTile, look: { ...LOOK, rockOf: [1, 1, 1] } });
  const lambert = THREE.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
  mat.onBeforeCompile(shader);
  for (const hook of ['#include <map_fragment>', '#include <normal_fragment_maps>']) assert.ok(!shader.fragmentShader.includes(hook), `${hook} replaced`);
  for (const mark of ['mnL[i] = mnLayer(', 'reflectedLight.directDiffuse = mnSun * mnShade', 'normal = mnPerturb', 'uniform vec4 uMatK[MN_LAYERS]', 'mnBendOf(mnMacro, mnMeanN)']) assert.ok(shader.fragmentShader.includes(mark), `${mark} injected`);
  assert.ok(shader.vertexShader.includes('vBary = vec3('), 'the corners\' weights injected');
  // (no stray brace or bracket in what was injected: the whole program stays balanced)
  for (const [a, b] of [['{', '}'], ['(', ')'], ['[', ']']]) assert.equal(shader.fragmentShader.split(a).length, shader.fragmentShader.split(b).length, `${a} ${b} balanced`);
  assert.deepEqual(shader.uniforms.uMatK.value.map((k) => k.x), [1, 1, 1]);
  assert.equal(shader.uniforms.uDetail.value.y, LOOK.detail[1]);
  assert.ok(mat.customProgramCacheKey().startsWith(`matanui-terrain-${TERRAIN_SHADER_VERSION}-3-`));
});

test('without a look of its own the material takes the config\'s', () => {
  const L = placeholderLayers([{ color: [200, 180, 140] }], 8);
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means: [new THREE.Vector3(0.4, 0.4, 0.4)], grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 } });
  const U = mat.userData.uniforms;
  assert.equal(U.uSteep.value.x, LOOK.steep[0]);
  assert.equal(U.uKnee.value.x, LOOK.knee[0]);
  assert.equal(U.uDetail.value.x, LOOK.detail[0]);
});

test('each material is read at its own true size: a 2 m scan repeats three times in a 6 m reading', () => {
  const keys = materialKeys([{ tile: 2 }, { tile: 6 }, { tile: 3.2 }], { rockOf: [0, 1, 2] }, 6);
  assert.deepEqual(keys.map((k) => k[1]), [3, 1, 6 / 3.2]);
  // (before the terrain overhaul every material was read at one 6 m repeat whatever its scan covered: a 2 m sand
  // scan drawn 3 x too large, a 1.5 m ash 4 x)
  assert.deepEqual(materialTiles([{ tile: 2 }, {}, { tile: 0 }, { tile: NaN }, null], 6), [2, 6, 6, 6, 6]);
});

test('a material takes its own medium detail, scaled by the look; none without one or with a bad entry', () => {
  const mats = [{ med: [2, 0.5] }, { med: [0, 0.4] }, {}, { med: [7, 0.5] }, { med: [1] }];
  const keys = materialKeys(mats, { medium: { amount: 2 } }, 6);
  assert.deepEqual(keys.map((k) => [k[2], k[3]]), [[2, 1], [0, 0.8], [0, 0], [0, 0], [0, 0]]);
  assert.deepEqual(materialKeys(mats, {}, 6).map((k) => k[3]), [0, 0, 0, 0, 0], 'no look.medium: none');
});

test('the config has one rock, one impact and one texture slot per material, and room for the medium detail', () => {
  const n = TERRAIN.sheet.count;
  assert.equal(LOOK.rockOf.length, n);
  assert.equal(CONFIG.matanui.surfaces.length, n);
  assert.ok(TERRAIN.sheet.cols * Math.ceil((2 * n + TERRAIN.sheet.medium) / TERRAIN.sheet.cols) >= 2 * n + TERRAIN.sheet.medium);
});

test('with a medium layer the shader reads it; without one it is compiled out', () => {
  const materials = [{ color: [200, 180, 140], tile: 2, med: [2, 0.45] }, { color: [90, 86, 90], tile: 3, med: [0, 0.6] }];
  const L = placeholderLayers(materials, 8);
  const means = materials.map(() => new THREE.Vector3(0.4, 0.4, 0.4));
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const grid = { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 };
  const build = (medium) => {
    const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means, materials, medium, grid, tileMeters: 6, look: { ...LOOK, rockOf: [1, 1] } });
    const lambert = THREE.ShaderLib.lambert;
    const shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
    mat.onBeforeCompile(shader);
    return { mat, shader };
  };
  const on = build(2), off = build(undefined);
  assert.ok(on.shader.fragmentShader.includes('#define MN_MED 2'));
  assert.ok(off.shader.fragmentShader.includes('#define MN_MED -1'));
  assert.ok(on.shader.uniforms.uMed && !off.shader.uniforms.uMed);
  assert.ok(Math.abs(on.shader.uniforms.uMed.value.x - 1 / LOOK.medium.metres) < 1e-12);
  assert.deepEqual(on.shader.uniforms.uMatK.value.map((k) => [k.y, k.z]), [[3, 2], [2, 0]]);
  assert.notEqual(on.mat.customProgramCacheKey(), off.mat.customProgramCacheKey());
});
