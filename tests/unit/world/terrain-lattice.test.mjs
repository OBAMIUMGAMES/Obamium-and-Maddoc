// The ground textures' lattice (src/js/world/terrainMaterial.js, the geology overhaul: MATA_NUI_GEOLOGY_OVERHAUL.md,
// "Texture sampling"): every material is read on a lattice of triangles a little smaller than its repeat, each lattice
// point shifting and turning the photograph by its own numbers. These are the rules that keep it seamless: the shares
// sum to 1 and are continuous, two triangles that share an edge blend the same two readings there, and the lattice is a
// function of the place alone (so it is the same on both sides of a terrain tile's edge).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { latticeAt, materialLattice, antiTileMode, createTerrainMaterial, layerTexture, placeholderLayers } from '../../../src/js/world/terrainMaterial.js';
import { CONFIG } from '../../../src/js/config.js';

const ANTI = CONFIG.matanui.terrain.antiTile;
const CELLS = 1 / ANTI.size;
/** A deterministic spread of places (no randomness in a test): a low-discrepancy walk over +-`span` repeats. */
const places = (n, span) => Array.from({ length: n }, (_, i) => [((i * 0.7548776662) % 1 - 0.5) * 2 * span, ((i * 0.5698402910) % 1 - 0.5) * 2 * span]);
const key = (p) => `${p[0]},${p[1]}`;

test('the game reads its ground on the lattice (mode hex), with the paving whole and the strata unturned', () => {
  assert.equal(antiTileMode(ANTI), 2);
  assert.equal(antiTileMode({ noise: 13 }), 1, 'a config without a mode is 0.27\'s patches');
  assert.equal(antiTileMode(null), 0);
  assert.equal(antiTileMode({ mode: 'none' }), 0);
  const names = ['sand_beach', 'sand_dune', 'x', 'x', 'grass', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'paving'];
  const k = materialLattice(names.map((name) => ({ name })), ANTI);
  assert.equal(k[16][0], 0, 'the paving is read whole');
  assert.ok(k[4][0] > 1, 'a lattice triangle is smaller than a repeat: no whole repeat ever shows');
  assert.ok(k[4][1] > 0, 'grass is turned');
  assert.equal(k[1][1], 0, 'the dunes\' ripples keep their direction');
  assert.ok(k.every((v) => v[2] === -1 && v[3] === 0), 'no material takes another\'s grain unless island.json names one');
});

test('an aerial scan names the close-range material whose grain it takes; a name that is not there gives none', () => {
  const k = materialLattice([{ name: 'sand_beach' }, { name: 'sand_coast', grain: 'sand_beach' }, { name: 'odd', grain: 'nothing' }, { name: 'self', grain: 'self' }], ANTI);
  assert.deepEqual(k[1].slice(2), [0, ANTI.grain]);
  assert.deepEqual(k[2].slice(2), [-1, 0]);
  assert.deepEqual(k[3].slice(2), [-1, 0], 'a material is not its own grain');
});

test('the three shares are each within 0..1 and sum to 1 everywhere', () => {
  for (const [u, v] of places(4000, 900)) {
    const { shares } = latticeAt(u, v, CELLS);
    for (const s of shares) assert.ok(s >= -1e-9 && s <= 1 + 1e-9, `share ${s} at ${u}, ${v}`);
    assert.ok(Math.abs(shares[0] + shares[1] + shares[2] - 1) < 1e-9, `sum at ${u}, ${v}`);
  }
});

test('each lattice point\'s share is continuous: a step of a hair moves it by a hair, across triangle edges too', () => {
  // (a point's share by its lattice coordinates, 0 where the triangle does not touch it)
  const shareOf = (u, v) => { const { points, shares } = latticeAt(u, v, CELLS); const m = new Map(); points.forEach((p, i) => m.set(key(p), shares[i])); return m; };
  const eps = 1e-3;
  let crossed = 0;
  for (const [u, v] of places(6000, 40)) {
    for (const [du, dv] of [[eps, 0], [0, eps], [eps, eps]]) {
      const a = shareOf(u, v), b = shareOf(u + du, v + dv);
      if ([...a.keys()].some((k) => !b.has(k))) crossed++;
      for (const k of new Set([...a.keys(), ...b.keys()])) {
        assert.ok(Math.abs((a.get(k) || 0) - (b.get(k) || 0)) < 6 * eps * CELLS, `the share of point ${k} jumps between ${u}, ${v} and its neighbour`);
      }
    }
  }
  assert.ok(crossed > 5, `the walk crossed triangle edges (${crossed}): the edges were tested`);
});

test('on a shared edge the far point of either triangle has no share: both sides blend the same two readings', () => {
  // (walk along the line where the first skewed coordinate is whole: an edge of the lattice)
  for (let i = 0; i < 400; i++) {
    const sy = (i * 0.618034) % 7 - 3.5, sx = Math.round((i * 0.37) % 9) - 4;
    const qy = sy / 1.15470054, qx = sx + 0.57735027 * qy;
    for (const side of [-1e-7, 1e-7]) {
      const { points, shares } = latticeAt((qx + side) / CELLS, qy / CELLS, CELLS);
      const off = points.map((p, k) => [p, shares[k]]).filter(([p]) => p[0] !== sx);
      assert.equal(off.length, 1, 'one point of the triangle is off the edge');
      assert.ok(Math.abs(off[0][1]) < 1e-5, `the far point's share on the edge: ${off[0][1]}`);
    }
  }
});

test('the lattice is a function of the place alone: the same place gives the same points whoever asks', () => {
  const a = latticeAt(123.456, -78.9, CELLS), b = latticeAt(123.456, -78.9, CELLS);
  assert.deepEqual(a, b);
  // (lattice points are whole numbers: a hash of them is the same in every tile of the quadtree)
  for (const [u, v] of places(500, 2000)) for (const p of latticeAt(u, v, CELLS).points) assert.ok(Number.isInteger(p[0]) && Number.isInteger(p[1]));
});

test('the shader carries the lattice: three readings with their own gradients, the plain path kept for the paving', () => {
  const materials = [{ color: [200, 180, 140], name: 'a' }, { color: [90, 86, 90], name: 'b', grain: 'a' }, { color: [238, 244, 250], name: 'c' }];
  const L = placeholderLayers(materials, 8);
  const means = [0, 1, 2].map(() => new THREE.Vector3(0.4, 0.4, 0.4));
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  const make = (antiTile) => {
    const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means, materials, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, antiTile, look: CONFIG.matanui.terrain.look });
    const lambert = THREE.ShaderLib.lambert;
    const shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
    mat.onBeforeCompile(shader);
    return { mat, shader };
  };
  const hex = make({ ...ANTI, plain: [2] });
  assert.ok(hex.shader.fragmentShader.includes('#define MN_ANTI 2'));
  assert.equal(hex.shader.uniforms.uMatA.value.length, 3);
  assert.equal(hex.shader.uniforms.uMatA.value[2].x, 0, 'the plain material');
  assert.equal(hex.shader.uniforms.uMatA.value[1].z, 0, 'b takes a\'s grain');
  assert.equal(hex.shader.uniforms.uHex.value.x, ANTI.band);
  const patch = make({ noise: 13, levels: 8, turn: 0.6, scale: 0.1 });
  assert.ok(patch.shader.fragmentShader.includes('#define MN_ANTI 1'));
  assert.ok(patch.shader.uniforms.uAnti && !patch.shader.uniforms.uMatA);
  const none = make(null);
  assert.ok(none.shader.fragmentShader.includes('#define MN_ANTI 0'));
  // (each mode is its own program)
  assert.equal(new Set([hex, patch, none].map((m) => m.mat.customProgramCacheKey())).size, 3);
});
