// The ground's anti-tiling patches (src/js/world/terrainMaterial.js, antiTile 'patch'; the performance overhaul's phase 3:
// production/perf-overhaul/phase3-terrain.md). The owner's S24 picture of Ta-Wahi's beach showed diamonds and a
// herringbone on the ash: the old patches were 4 bands of one noise with 4-5 readings for the whole island, turned
// -34, +8, -18, +24 degrees in turn, meeting along a narrow seam, over a 1 m ash scan with the strongest broad light and
// shade of all the grounds (audit/01-terrain.md section 7). These are the rules that keep it gone: every patch reads the
// photographs its own way, neighbours are unrelated, the seam is wide and follows the grain, the lattice and the edge
// noise run off the mesh's directions, the medium detail's repeat never lines up, and the ash repeats no more often
// than every 1.5 m - at no more texture reads than before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { patchAt, patchReading, patchBlend, patchConfig, cellHash, edgeLines, edgeNoise, slowNoise, mediumAt, createTerrainMaterial, layerTexture, placeholderLayers } from '../../../src/js/world/terrainMaterial.js';
import { CONFIG } from '../../../src/js/config.js';

const T = CONFIG.matanui.terrain, ANTI = T.antiTile, LOOK = T.look;
const ISLAND = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8'));
/** A deterministic spread of places over a square of `span` m about (x0, z0) (no randomness in a test). */
const places = (n, x0, z0, span) => Array.from({ length: n }, (_, i) => [x0 + ((i * 0.7548776662) % 1 - 0.5) * span, z0 + ((i * 0.5698402910) % 1 - 0.5) * span]);
const key = (p) => `${p[0]},${p[1]}`;
const reads2 = (pick) => pick >= 0.5 - ANTI.seam[0] - ANTI.seam[1];

test('every patch reads the photographs its own way: hundreds of readings on 100 m of beach, none shared island-wide', () => {
  // Arrange: Ta-Wahi's beach, where the owner's picture was taken (the stand at 936, -135)
  const seen = new Set();
  // Act
  for (const [x, z] of places(20000, 936, -135, 100)) seen.add(key(patchAt(x, z, ANTI, slowNoise(x, z, LOOK.vary)).a));
  // Assert: (0.29: 4-5 readings in all, the same everywhere on the island)
  assert.ok(seen.size > 300, `${seen.size} patches, each its own reading`);
  const readings = new Set([...seen].map((k) => { const r = patchReading(k.split(',').map(Number), ANTI); return `${r.turn.toFixed(4)},${r.shift.map((v) => v.toFixed(4))}`; }));
  assert.equal(readings.size, seen.size, 'no two patches read alike');
});

test('a patch\'s turn is hashed, anywhere on the circle, and unrelated to its neighbours\' (no alternating sequence)', () => {
  // Arrange: the lattice points of a stretch of ground and their neighbours
  const pts = new Set();
  for (const [x, z] of places(6000, 900, -100, 160)) pts.add(key(patchAt(x, z, ANTI).a));
  const turn = (p) => patchReading(p, ANTI).turn;
  // Act: the turns' spread over the circle, and how alike a point's turn is to each of its lattice neighbours'
  const bins = new Array(8).fill(0);
  let alike = 0, pairs = 0;
  for (const k of pts) {
    const p = k.split(',').map(Number), t = turn(p);
    bins[Math.floor(((t + Math.PI) / (2 * Math.PI)) * 8) % 8]++;
    for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) { alike += Math.cos(t - turn([p[0] + di, p[1] + dj])); pairs++; }
  }
  // Assert: every eighth of the circle is used; neighbours' turns are uncorrelated (0.29's neighbouring bands differed
  // by 26 degrees, cos 0.9: their lattices bent into chevrons)
  for (const b of bins) assert.ok(b / pts.size > 0.07, `turns cover the circle: ${bins.join(' ')}`);
  assert.ok(Math.abs(alike / pairs) < 0.1, `mean cos of a neighbour's turn difference ${(alike / pairs).toFixed(3)}`);
  // (the measure on 0.29's readings: band i turned (fract(0.618 i) - 0.5) x 2 x 0.6 rad, -34, +8, -18, +24 degrees, each
  //  band beside the next: their mean cos 0.79 fails it)
  const old = [0, 1, 2, 3].map((i) => (((i * 0.618034) % 1) - 0.5) * 2 * 0.6);
  const oldAlike = [0, 1, 2].reduce((sum, i) => sum + Math.cos(old[i + 1] - old[i]), 0) / 3;
  assert.ok(oldAlike > 0.7, `0.29: ${oldAlike.toFixed(2)}`);
  // and each patch's scale is within +-scale
  for (const k of pts) { const s = patchReading(k.split(',').map(Number), ANTI).scale; assert.ok(Math.abs(s - 1) <= ANTI.scale + 1e-12); }
});

test('a place reads one photograph inside a patch and two only near a border: no more ground reads two than before', () => {
  // Arrange / Act
  let two = 0, n = 0;
  for (const [x, z] of places(40000, 600, 0, 400)) { n++; if (reads2(patchAt(x, z, ANTI, slowNoise(x, z, LOOK.vary)).pick)) two++; }
  // Assert: (0.29's patches read two on 30% of the ground at the Ta-Wahi beach)
  assert.ok(two / n < 0.28, `${(100 * two / n).toFixed(1)}% of the ground reads two`);
  assert.ok(two / n > 0.1, 'and the seam is not a crisp line');
  // a ground's reading where none is read: b's share 0 exactly, so the second fetch is never needed there
  assert.equal(patchBlend(0.5 - ANTI.seam[0] - ANTI.seam[1] - 1e-9, 0, 1, ANTI), 0);
});

test('the seam is wide and follows the grain: the blend takes over half a metre in the middle of a border, the higher grain taking more', () => {
  // Arrange: a regular lattice (no wander, equal patches) and the line from one lattice point to its neighbour
  const A = { ...ANTI, wander: 0, unequal: 0 }, P = patchConfig(A), c = Math.cos(P.lean), s = Math.sin(P.lean);
  const world = (qx, qy) => [(c * qx - s * qy) * P.cell, (s * qx + c * qy) * P.cell];   // lattice units -> world (x, z)
  const at = (t) => { const [x, z] = world(t, 0); const p = patchAt(x, z, A); return { p, wb: key(p.a) === '1,0' ? 1 - patchBlend(p.pick, 0.5, 0.5, A) : patchBlend(p.pick, 0.5, 0.5, A) }; };
  // Act: walk from point (0, 0) to point (1, 0) in 1 cm steps; where point (1, 0)'s reading reaches 5% and 95%, and
  // where two readings are fetched
  let from = null, to = null, twoFrom = null, twoTo = null;
  for (let m = 0; m <= P.cell; m += 0.01) {
    const { p, wb } = at(m / P.cell);
    if (from === null && wb >= 0.05) from = m;
    if (to === null && wb >= 0.95) to = m;
    if (reads2(p.pick)) { if (twoFrom === null) twoFrom = m; twoTo = m; }
  }
  // Assert: with even grain the blend takes 0.6 m or more (0.29's band of 0.12 a level: about a third of a metre, the
  // median at Ta-Wahi), two readings over more than a metre; the higher grain takes the larger share on the border
  assert.ok(to - from >= 0.6, `the blend: ${from.toFixed(2)}..${to.toFixed(2)} m`);
  assert.ok(twoTo - twoFrom >= 1.2, `two readings over ${(twoTo - twoFrom).toFixed(2)} m about the border`);
  const mid = P.cell / 2, [x, z] = world(mid / P.cell, 0), pm = patchAt(x, z, A);
  const hi = patchBlend(pm.pick, 0.2, 0.9, A), lo = patchBlend(pm.pick, 0.9, 0.2, A);
  assert.ok(hi > 0.7 && lo < 0.3, `on the border the higher grain takes more: ${hi.toFixed(2)} / ${lo.toFixed(2)}`);
  assert.ok(Math.abs(hi + lo - 1) < 1e-9, 'and as much more as the lower takes less');
  // symmetric: where a and b swap (the place's pick seen from b is 1 - pick), b's share seen from a is what b keeps of
  // its own seen from b (so nothing pops there)
  for (const pick of [0.2, 0.3, 0.42, 0.47, 0.5]) for (const [ha, hb] of [[0.5, 0.5], [0.2, 0.7], [0.8, 0.3]]) {
    assert.ok(Math.abs(patchBlend(pick, ha, hb, A) + patchBlend(1 - pick, hb, ha, A) - 1) < 1e-12, `pick ${pick}, grain ${ha} / ${hb}`);
  }
});

test('each patch\'s share of a place is continuous: a step of a millimetre moves it a little, but where three patches meet', () => {
  // Arrange: (each patch's share by its lattice point; b's by patchBlend with even grain). The blend narrows toward the
  // corner where three patches meet (pick's slope grows as 1 / (e1 + e2 - 2 e3)); only its last few centimetres are left out
  const shareOf = (x, z) => {
    const p = patchAt(x, z, ANTI, slowNoise(x, z, LOOK.vary)), wb = patchBlend(p.pick, 0.5, 0.5, ANTI), m = new Map();
    m.set(key(p.a), 1 - wb); if (wb > 0) m.set(key(p.b), wb);
    const e = [...p.shares].sort((a, b) => b - a);
    return { m, triple: e[0] + e[1] - 2 * e[2] < 0.1 };
  };
  let crossed = 0, triple = 0, n = 0;
  // Act: pairs of places a millimetre apart
  for (const [x, z] of places(40000, 300, 300, 120)) for (const [dx, dz] of [[0.001, 0], [0, 0.001]]) {
    n++;
    const a = shareOf(x, z), b = shareOf(x + dx, z + dz);
    if (a.triple || b.triple) { triple++; continue; }
    if ([...a.m.keys()].some((k) => !b.m.has(k)) || [...b.m.keys()].some((k) => !a.m.has(k))) crossed++;
    for (const k of new Set([...a.m.keys(), ...b.m.keys()])) {
      assert.ok(Math.abs((a.m.get(k) || 0) - (b.m.get(k) || 0)) < 0.05, `patch ${k}'s share jumps between ${x}, ${z} and a millimetre on`);
    }
  }
  // Assert: borders were crossed, and the places left out round the triple points are few
  assert.ok(crossed > 5, `${crossed} border crossings tested`);
  assert.ok(triple / n < 0.02, `${(100 * triple / n).toFixed(2)}% of places lie at a triple point`);
});

test('the patches\' lattice is turned off the world\'s axes and the mesh\'s diagonals, and the slow noise moves it', () => {
  // Arrange: a triangular lattice's rows run at lean + k x 60 degrees; the mesh's at 0, 45, 90, 135
  const P = patchConfig(ANTI), deg = (P.lean * 180) / Math.PI;
  // Act / Assert
  for (const k of [0, 1, 2]) {
    const a = (((deg + k * 60) % 45) + 45) % 45;
    assert.ok(Math.min(a, 45 - a) > 5, `a row of the lattice at ${(deg + k * 60).toFixed(1)} degrees`);
  }
  assert.ok(P.wander > 0 && P.unequal > 0, 'moved by the slow noise, its patches unequal');
  const a = patchAt(10, 10, ANTI, [0, 0]), b = patchAt(10, 10, ANTI, [0.7, -0.7]);
  assert.notDeepEqual([a.a, a.pick], [b.a, b.pick], 'the slow noise moves the lattice');
});

test('the patches\' numbers reach the shader, and a ground with a direction or a pattern is never turned', () => {
  // Arrange
  const materials = [{ color: [200, 180, 140], name: 'a' }, { color: [90, 86, 90], name: 'b' }, { color: [238, 244, 250], name: 'c' }];
  const L = placeholderLayers(materials, 8);
  const means = [0, 1, 2].map(() => new THREE.Vector3(0.4, 0.4, 0.4));
  const surface = new THREE.DataTexture(new Uint8Array([150, 140, 120, 255]), 1, 1, THREE.RGBAFormat);
  // Act
  const mat = createTerrainMaterial({ layers: layerTexture(L.data, L.size, L.count), surface, means, materials, medium: 2, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, tileMeters: 6, antiTile: { ...ANTI, plain: [2], straight: [1] }, look: { ...LOOK, rockOf: [0, 1, 2] } });
  const lambert = THREE.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
  mat.onBeforeCompile(shader);
  // Assert
  const U = shader.uniforms, P = patchConfig(ANTI);
  assert.deepEqual(U.uAnti.value.toArray(), [1 / P.cell, P.cell / 6, P.seam[0], P.seam[1]]);
  assert.deepEqual(U.uAntiQ.value.toArray(), [Math.cos(P.lean), Math.sin(P.lean), P.wander / P.cell, P.unequal]);
  assert.equal(U.uAntiS.value, P.scale);
  assert.equal(U.uMatA.value[2].x, 0, 'the paving: read whole');
  assert.equal(U.uMatA.value[1].y, 0, 'the strata: shifted, not turned');
  assert.ok(shader.fragmentShader.includes('mnPatches(vWPos.xz, mnVar, uvT, gTx, gTy)'));
  assert.ok(!/sin\(|cos\(/.test(shader.fragmentShader.slice(shader.fragmentShader.indexOf('void mnPatchOf'), shader.fragmentShader.indexOf('void mnPatches'))), 'a turn without sine or cosine');
});

test('the rock\'s edge noise runs off the mesh\'s directions (0.29: a lattice at 45 degrees, along the mesh\'s diagonals)', () => {
  // Arrange / Act: the lines of both octaves' lattices on the ground, degrees 0..90
  const lines = edgeLines(LOOK.edge);
  // Assert: each 15 degrees or more from the mesh's cells (0, 90) and diagonals (45)
  for (const a of lines) assert.ok(Math.min(a, Math.abs(a - 45), 90 - a) >= 15, `a lattice line at ${a.toFixed(1)} degrees`);
  assert.ok(Math.abs(lines[0] - lines[1]) >= 15, 'and the two octaves\' lattices off each other');
  assert.equal(edgeLines({ turns: [Math.PI / 4, 0] })[0], 45, '(the measure: a 45 degree turn is the diagonal)');
  // the shader takes them from the config
  const e = edgeNoise(LOOK.edge);
  const mat = createTerrainMaterial({ layers: layerTexture(new Uint8Array(4 * 4 * 4), 2, 1), surface: new THREE.DataTexture(new Uint8Array(4), 1, 1), means: [new THREE.Vector3(0.4, 0.4, 0.4)], grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, look: LOOK });
  const U = mat.userData.uniforms;
  assert.deepEqual(U.uEdge.value.toArray(), [Math.cos(e.turns[0]), Math.sin(e.turns[0]), Math.cos(e.turns[1]), Math.sin(e.turns[1])]);
  assert.deepEqual(U.uEdgeK.value.toArray(), [1 / e.metres, e.fine, e.share]);
});

test('the medium detail is read once, and one of its repeats on it has moved: the 60 m repeat never lines up', () => {
  // Arrange: places, and the place one repeat on along the reading's own axis
  const M = LOOK.medium, c = Math.cos(M.turn), s = Math.sin(M.turn);
  let moved = 0, n = 0, steepest = 0;
  // Act
  for (const [x, z] of places(4000, 0, 0, 2000)) {
    const x2 = x + c * M.metres, z2 = z - s * M.metres;
    const a = mediumAt(x, z, slowNoise(x, z, LOOK.vary), M), b = mediumAt(x2, z2, slowNoise(x2, z2, LOOK.vary), M);
    const du = ((b[0] - a[0]) % 1 + 1.5) % 1 - 0.5, dv = ((b[1] - a[1]) % 1 + 1.5) % 1 - 0.5;
    moved += Math.hypot(du, dv) * M.metres; n++;
    // (how much the move stretches the forms: a metre on, the reading moves by 1 m +- this)
    const d = mediumAt(x + 1, z, slowNoise(x + 1, z, LOOK.vary), M);
    steepest = Math.max(steepest, Math.abs(Math.hypot(d[0] - a[0], d[1] - a[1]) * M.metres - 1));
  }
  // Assert: one repeat on, the forms have moved by metres (without the slow noise: not at all)
  assert.ok(moved / n > 4, `one repeat on the reading has moved ${(moved / n).toFixed(1)} m on average`);
  const still = mediumAt(100, 100, [0, 0], M), next = mediumAt(100 + c * M.metres, 100 - s * M.metres, [0, 0], M);
  assert.ok(Math.abs(next[0] - still[0] - 1) < 1e-9 && Math.abs(next[1] - still[1]) < 1e-9, '(the measure: unmoved, exactly one repeat)');
  assert.ok(steepest < 0.6, `the forms are stretched or squeezed by at most ${(steepest * 100).toFixed(0)}%`);
  // the shader reads the medium layer once
  const mat = createTerrainMaterial({ layers: layerTexture(new Uint8Array(4 * 4 * 4 * 3), 2, 3), surface: new THREE.DataTexture(new Uint8Array(4), 1, 1), means: [new THREE.Vector3(0.4, 0.4, 0.4)], medium: 1, grid: { nx: 4, nz: 4, x0: 0, z0: 0, cell: 3 }, look: LOOK });
  const lambert = THREE.ShaderLib.lambert, shader = { uniforms: {}, vertexShader: lambert.vertexShader, fragmentShader: lambert.fragmentShader };
  mat.onBeforeCompile(shader);
  assert.equal((shader.fragmentShader.match(/float\(MN_MED\)/g) || []).length, 1, 'one fetch of the medium layer');
  assert.deepEqual(shader.uniforms.uMed.value.toArray(), [1 / M.metres, c, s, M.wander]);
  assert.equal(shader.uniforms.uMedK.value, M.gain);
});

test('the ash, Ta-Wahi\'s ground, repeats no more often than every 1.5 m (0.29: 1 m, the diamonds\' lattice)', () => {
  // Arrange / Act
  const ash = ISLAND.materials.find((m) => m.name === 'ash');
  // Assert
  assert.ok(ash.tile >= 1.5, `ash: ${ash.tile} m a repeat`);
  // and no ground read in patches repeats more often than the leaf litter's 1.3 m
  for (const m of ISLAND.materials) assert.ok(m.tile >= 1.3, `${m.name}: ${m.tile} m`);
});

test('the shader\'s hash of a lattice point is 0..1, the same for the same point, and differs from point to point', () => {
  const seen = new Set();
  for (let i = -40; i < 40; i++) for (let j = -40; j < 40; j++) {
    const h = cellHash(i + 0.37, j + 0.37);
    assert.ok(h.every((v) => v >= 0 && v < 1));
    assert.deepEqual(cellHash(i + 0.37, j + 0.37), h);
    seen.add(h.map((v) => v.toFixed(5)).join());
  }
  assert.equal(seen.size, 6400);
});
