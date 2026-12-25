// The landmarks' pure data (src/js/world/landmarksData.js): reading a landmark file, the frame it stands in, the level
// of detail drawn by distance, and the ground it makes. Task: production/landmarks/README.md (stone Toa head, Great
// Telescope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moundHeight } from '../../../src/js/world/ground.js';
import { parseLandmark, drawnParts, landmarkMound, toGame, toLocal, landmarkLevel, clearClip, rampWay, planeWay, floorWay } from '../../../src/js/world/landmarksData.js';

const ROOT = new URL('../../../assets/world/landmarks/', import.meta.url);
const LIST = JSON.parse(readFileSync(new URL('landmarks.json', ROOT))).landmarks;

/** A minimal glb holding one triangle as the mesh `rock__lod0` and a node without a level (ignored). */
function tinyGlb() {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 1]);
  const nor = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const idx = new Uint16Array([0, 1, 2, 0]);                                  // (padded to 4 bytes; count 3)
  const bin = new Uint8Array(36 + 36 + 8);
  bin.set(new Uint8Array(pos.buffer), 0); bin.set(new Uint8Array(nor.buffer), 36); bin.set(new Uint8Array(idx.buffer), 72);
  const doc = {
    asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 36 }, { buffer: 0, byteOffset: 72, byteLength: 6 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
    nodes: [{ name: 'rock__lod0', mesh: 0 }, { name: 'helper', mesh: 0 }],
  };
  let json = new TextEncoder().encode(JSON.stringify(doc));
  const pad = (4 - (json.length % 4)) % 4;
  json = new Uint8Array([...json, ...new Array(pad).fill(0x20)]);
  const out = new Uint8Array(12 + 8 + json.length + 8 + bin.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, json.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(json, 20);
  dv.setUint32(20 + json.length, bin.length, true); dv.setUint32(24 + json.length, 0x004e4942, true); out.set(bin, 28 + json.length);
  return out;
}

test('parseLandmark reads each <material>__lod<k> node and ignores the rest', () => {
  const parts = parseLandmark(tinyGlb());
  assert.deepEqual([...parts.keys()], ['rock']);
  const l0 = parts.get('rock').lods[0];
  assert.deepEqual([...l0.position], [0, 0, 0, 1, 0, 0, 0, 2, 1]);
  assert.deepEqual([...l0.index], [0, 1, 2]);
  assert.equal(l0.uv, null);
});

test('parseLandmark refuses a file that is not a glb', () => {
  assert.throws(() => parseLandmark(new Uint8Array(32)), /not a glb/);
});

test('toLocal undoes toGame for any yaw', () => {
  for (const yaw of [0, 1, Math.PI, 2.007129, -0.7]) {
    const L = { at: [12.5, 3, -40], yaw };
    for (const [lx, lz] of [[0, 0], [5, -3], [-20, 11.5]]) {
      const [x, z] = toGame(L, lx, lz);
      const [bx, bz] = toLocal(L, x, z);
      assert.ok(Math.abs(bx - lx) < 1e-9 && Math.abs(bz - lz) < 1e-9, `yaw ${yaw}: (${lx}, ${lz}) came back as (${bx}, ${bz})`);
    }
  }
});

test('toGame turns as three.js rotation.y does (yaw pi faces the site back to front)', () => {
  const [x, z] = toGame({ at: [0, 0, 0], yaw: Math.PI }, 1, 2);
  assert.ok(Math.abs(x + 1) < 1e-9 && Math.abs(z + 2) < 1e-9);
});

test('landmarkLevel picks by distance and holds the level it draws a little past its line', () => {
  const lod = [100, 300];
  assert.equal(landmarkLevel(50, lod), 0);
  assert.equal(landmarkLevel(200, lod), 1);
  assert.equal(landmarkLevel(400, lod), 2);
  // Held: 0 kept to 108 m, 1 kept to 324 m.
  assert.equal(landmarkLevel(105, lod, 0, 1.08), 0);
  assert.equal(landmarkLevel(110, lod, 0, 1.08), 1);
  assert.equal(landmarkLevel(310, lod, 1, 1.08), 1);
  // Coming nearer, a coarser level gives way only inside the line by the same factor.
  assert.equal(landmarkLevel(95, lod, 1, 1.08), 1);
  assert.equal(landmarkLevel(90, lod, 1, 1.08), 0);
  assert.equal(landmarkLevel(290, lod, 2, 1.08), 2);
  assert.equal(landmarkLevel(270, lod, 2, 1.08), 1);
});

test('every landmark in landmarks.json is in the files it names, at three levels of detail, with fewer triangles each level', () => {
  assert.ok(LIST.length >= 2);
  for (const L of LIST) {
    const parts = parseLandmark(new Uint8Array(readFileSync(new URL(`${L.id}.glb`, ROOT))));
    let tris = [0, 0, 0];
    for (const [name, e] of drawnParts(parts)) for (let k = 0; k < 3; k++) {   // (`*_solid`: a shape bodies stand against, never drawn)
      // (a piece's small ironwork, or a path's stones, may be left out far off: gone at a level, gone at the next)
      if (!e.lods[k] && k && L.copies && e.lods[0] && !e.lods[k + 1]) continue;
      // (the villages' far levels draw all of a small thing's stuffs in one plain one: it stands in for them from there on)
      if (!e.lods[k] && /_plain$/.test(name) && L.copies && e.lods[2]) continue;
      assert.ok(e.lods[k], `${L.id}: a material without level ${k}`);
      tris[k] += e.lods[k].index.length / 3;
    }
    assert.deepEqual(tris, L.tris, `${L.id}: triangles`);
    // (Le-Wahi's tunnel mouth is but the tunnel's dark, a plane: its rock is the cliff kit's)
    // (the rope of Le-Koro's lift is fourteen triangles at every level)
    // (the bridge at Ta-Koro is one light level: a stand-in inside the cliff kit's basalt span)
    assert.ok(tris[0] <= 2 || (tris[0] > tris[1] && tris[1] > tris[2]) || (L.id === 'ta_bridge' && tris[0] < 1500) || L.id === 'le_lift_rope', `${L.id}: ${tris}`);
    for (const m of Object.keys(L.materials)) assert.ok(parts.has(m), `${L.id}: material ${m} listed but not in the file`);
  }
});

test('the head ground: a grid from the crown of the massif down to the piers of the viaduct', () => {
  const mound = (id) => landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`${id}.glb`, ROOT)))), 0.4);
  const g = mound('toa_head'), bridge = mound('toa_bridge');       // (the terrace and the bridge are their own pieces: amaja.py)
  assert.ok(g && g.nx > 10 && g.nz > 10);
  assert.ok(g.cell <= 0.4 + 1e-9);
  let holes = 0;
  for (const y of g.h) if (y !== y) holes++;
  assert.ok(holes < g.h.length, 'a grid with nothing in it');
  assert.ok(g.top > 15, `the massif rises ${g.top.toFixed(1)} m over the site's origin`);
  assert.ok(bridge.base < -10, `the viaduct's piers reach ${bridge.base.toFixed(1)} m into the gorge`);
});

test('clearClip: inside a way with headroom a surface higher than `head` over its floor is a roof, lower ones ground', () => {
  const clip = clearClip([{ x: [0, 10], y: [-2, 2], floor: [0, 5], head: 4 }]);
  // (the site's glTF frame: z = -by) at bx 5 the floor is 2.5, so 6.5 is the roof's line
  assert.equal(clip(5, 0, 3), false);
  assert.equal(clip(5, 0, 6.4), false);
  assert.equal(clip(5, 0, 6.6), true);
  assert.equal(clip(5, -1.5, 9), true);            // by 1.5: inside
  assert.equal(clip(5, -2.5, 9), false);           // by 2.5: outside the way, so a roof there stays ground
  assert.equal(clip(11, 0, 9), false);             // past its end
});

test('the telescope stair is one flight under the rock that hangs over it, its ground a ramp a body walks up', () => {
  const L = LIST.find((l) => l.id === 'great_telescope');
  assert.ok(L.clear && L.clear.length, 'landmarks.json: the stair\'s headroom');
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`${L.id}.glb`, ROOT)))), 0.4, L.clear);
  const at = (bx, by) => {
    const fx = (bx - g.x0) / g.cell, fz = (-by - g.z0) / g.cell, i = Math.round(fx), k = Math.round(fz);
    return g.h[k * g.nx + i];
  };
  // from the beach (the island's sand, laid level with the first tread at -19.4: layout.LANDMARK_GROUNDS) to the
  // stair's foot: a walker comes from the sand on its outer side (by > 10) and turns right onto it. No rock stands
  // in that corner, over more than a body's width (Toaku: 1.8 m across)
  for (let by = 7.0; by <= 13.0; by += 0.4) {
    for (let bx = -95.0; bx <= -91.6; bx += 0.4) {
      const y = at(bx, by);
      assert.ok(!(y > -19.4 + 0.6), `by ${by.toFixed(1)}: at bx ${bx.toFixed(1)} rock stands ${(y + 19.4).toFixed(2)} m over the sand before the stair`);
    }
  }
  // wide enough for every fighter: across 3.6 m of it (a body of Toaku's 0.9 m radius has 1.8 m to stand in) the
  // ground is one tread, level side to side; at 3.0 m wide he had some 1.5 m and caught on its walls
  for (let bx = -91.0; bx <= -43.0; bx += 2.0) {
    const ys = [];
    for (let by = 6.1; by <= 9.7 + 1e-6; by += 0.4) ys.push(at(bx, by));
    const lo = Math.min(...ys), hi = Math.max(...ys);
    assert.ok(ys.every((y) => y === y) && hi - lo < 0.45, `at bx ${bx.toFixed(1)} the stair is not 3.6 m wide: its ground across by 6.1..9.7 runs ${lo.toFixed(2)}..${hi.toFixed(2)}`);
  }
  for (const by of [6.6, 7.9, 9.2]) {                 // (the site is mirrored: its stair runs at by +7.9, `clear` y 5.6 .. 10.2)
    let prev = at(-91.5, by);
    for (let bx = -91.1; bx <= -42.5; bx += 0.4) {
      const y = at(bx, by);
      assert.ok(y - prev <= 0.6 + 1e-6, `by ${by}: at bx ${bx.toFixed(1)} the ground rises ${(y - prev).toFixed(2)} m`);
      prev = y;
    }
    // ground.js stops a body where a mound rises 1:1 over 0.6 m and slows it from 0.7: the stair's ground is a ramp
    for (let bx = -90.0; bx <= -43.0; bx += 0.4) {
      const s = (at(bx + 0.6, by) - at(bx, by)) / 0.6;
      assert.ok(s < 0.7, `by ${by}: at bx ${bx.toFixed(1)} the stair's ground climbs ${s.toFixed(2)} (rise over run)`);
    }
  }
});

test('rampWay along y: a flight of treads narrower than the grid reads as its slope, and nothing outside it moves', () => {
  // a 6 x 12 grid, 0.4 m cells, the site's frame (by = -z): a stair rising 0.25 m every 0.4 m toward -by
  const nx = 6, nz = 12, cell = 0.4, h = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h[k * nx + i] = 0.25 * k;
  const g = { x0: 0, z0: -4.4, cell, nx, nz, h };
  const before = Float32Array.from(h);
  rampWay(g, { x: [0.3, 1.3], y: [0, 4.4], ramp: 1.2, along: 'y' });
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const bx = i * cell, v = g.h[k * nx + i];
      if (bx < 0.3 || bx > 1.3) assert.equal(v, before[k * nx + i], `outside the way (bx ${bx}) is untouched`);
    }
  }
  // inside, away from its ends: the mean over 5 points of a straight slope is the slope itself
  assert.ok(Math.abs(g.h[5 * nx + 2] - before[5 * nx + 2]) < 1e-6);
  // a riser twice as tall every other cell (two risers in one cell): over 5 points no step is more than 0.3 m
  const s = { x0: 0, z0: -4.4, cell, nx, nz, h: new Float32Array(nx * nz) };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) s.h[k * nx + i] = 0.5 * Math.floor(k / 2);
  rampWay(s, { x: [0, 2.4], y: [0, 4.4], ramp: 1.6, along: 'y' });
  for (let k = 3; k < nz - 3; k++) {
    const step = Math.abs(s.h[(k + 1) * nx + 2] - s.h[k * nx + 2]);
    assert.ok(step <= 0.3 + 1e-6, `row ${k}: a step of ${step.toFixed(3)} m over one cell`);
  }
});

test('clearClip: a way without `head` (a ramp only) clips nothing', () => {
  const clip = clearClip([{ x: [0, 10], y: [-2, 2], ramp: 1.2, along: 'y' }]);
  assert.equal(clip(5, 0, 100), false);
});

test('floorWay: a way under a roof keeps its floor where the grid closed the gap at the roof\'s height; what is lower, or outside it, stays', () => {
  const nx = 6, nz = 3, h = new Float32Array(nx * nz).fill(9);
  h[nx + 2] = 0.4;                                                    // (a step inside the way)
  const g = { x0: 0, z0: -2, cell: 1, nx, nz, h };
  floorWay(g, { x: [1, 4], y: [0.5, 1.5], floor: [0, 0.3], head: 3 });
  assert.deepEqual([...g.h].map((v) => Math.round(v * 10) / 10), [9, 9, 9, 9, 9, 9, 9, 0, 0.4, 0.2, 0.3, 9, 9, 9, 9, 9, 9, 9]);
});

test('planeWay by foot and direction: a flight turned off the axes takes its plane, and nothing beside it moves', () => {
  const cell = 0.4, n = 26, d = [Math.SQRT1_2, Math.SQRT1_2], h = new Float32Array(n * n);
  const along = (i, k) => { const x = i * cell, y = 10 - k * cell; return [(x - 2) * d[0] + (y - 2) * d[1], (x - 2) * d[1] - (y - 2) * d[0]]; };
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) h[k * n + i] = Math.min(2, Math.max(0, Math.ceil(along(i, k)[0] / 0.5) * 0.25));
  const g = { x0: 0, z0: -10, nx: n, nz: n, cell, h: Float32Array.from(h) };
  planeWay(g, { foot: [2, 2], d, w: 3, run: 4, plane: [0, 2] });
  let on = 0;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const [t, s] = along(i, k), v = g.h[k * n + i];
    if (t > 0.01 && t < 3.99 && Math.abs(s) < 1.49) { on++; assert.ok(Math.abs(v - t / 2) < 1e-4, `at ${t} along: ${v}`); }
    else if (t < -0.01 || t > 4.01 || Math.abs(s) > 1.51) assert.equal(v, h[k * n + i]);
  }
  assert.ok(on > 40);
});

test('planeWay: a flight\'s treads take the plane it climbs, a wall beside it keeps its height', () => {
  // the site's frame (by = -z): 0.45 m treads rising 0.25 m toward -by, a 3 m wall in the first column
  const nx = 4, nz = 10, cell = 0.4, h = new Float32Array(nx * nz);
  const tread = (by) => 0.25 * Math.ceil((4.0 - by) / 0.45);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h[k * nx + i] = i === 0 ? 3.0 : tread(-(-4.0 + k * cell));
  const g = { x0: 0, z0: -4.0, cell, nx, nz, h };
  planeWay(g, { x: [0, 1.2], y: [0, 4.0], plane: [2.25, 0], along: 'y' });
  for (let k = 0; k < nz; k++) {
    const by = -(-4.0 + k * cell);
    assert.equal(g.h[k * nx], 3.0, 'the wall stands');
    assert.ok(Math.abs(g.h[k * nx + 2] - (2.25 - 2.25 * by / 4.0)) < 1e-5, `by ${by.toFixed(1)}: on the plane`);
  }
  // the Kini temple's podium flights: a 0.9 m body's ring (ground.js pushOut, stepUp 0.6) meets no wall up them
  const L = LIST.find((l) => l.id === 'kini_temple');
  const m = landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`${L.id}.glb`, ROOT)))), 0.4, L.clear);
  const at = (bx, by) => m.h[Math.round((-by - m.z0) / m.cell) * m.nx + Math.round((bx - m.x0) / m.cell)];
  for (let by = 5.6; by <= 8.8; by += 0.2) {
    const rise = at(2.85, by - 0.9) - at(2.85, by);
    assert.ok(rise < 0.6, `by ${by.toFixed(1)}: ${rise.toFixed(2)} m within a 0.9 m radius`);
  }
});

// A landmark on its place's own anchor (a village's Suva): fast travel arrives in front of it, facing it, never on it.
test('clearArrival moves an arrival on a keep-clear landmark out in front of it, facing it', async () => {
  const { clearArrival } = await import('../../../src/js/world/landmarksData.js');
  const L = { at: [100, 5, -50], yaw: 0.7, keepClear: 4.5 };
  const standNear = (x, z) => ({ x, y: 5, z });                     // open ground everywhere
  const a = clearArrival(L, { x: 100.5, y: 6.2, z: -50.3 }, standNear);
  assert.ok(a, 'an arrival on the landmark is moved');
  assert.ok(Math.hypot(a.x - 100, a.z + 50) >= 4.5, 'at least keepClear from its centre');
  const [fx, fz] = toGame(L, 0, 1);                                   // in front: along the landmark's local +z
  assert.ok((a.x - 100) * (fx - 100) + (a.z + 50) * (fz + 50) > 0.99 * Math.hypot(a.x - 100, a.z + 50), 'straight in front');
  // facing it: the player looks along (sin f, cos f)
  const look = [Math.sin(a.facing), Math.cos(a.facing)], to = [100 - a.x, -50 - a.z], n = Math.hypot(...to);
  assert.ok(look[0] * to[0] / n + look[1] * to[1] / n > 0.999, 'facing its centre');
});

test('clearArrival leaves an arrival already clear of the landmark, or of one without keepClear', async () => {
  const { clearArrival } = await import('../../../src/js/world/landmarksData.js');
  const standNear = (x, z) => ({ x, y: 0, z });
  assert.equal(clearArrival({ at: [0, 0, 0], yaw: 0, keepClear: 4.5 }, { x: 6, y: 0, z: 0 }, standNear), null);
  assert.equal(clearArrival({ at: [0, 0, 0], yaw: 0 }, { x: 0.5, y: 1, z: 0 }, standNear), null);
});

test('clearArrival turns round the landmark when the ground in front of it is not to be stood on', async () => {
  const { clearArrival } = await import('../../../src/js/world/landmarksData.js');
  const L = { at: [0, 0, 0], yaw: 0, keepClear: 4.5 };                // in front: +z
  const standNear = (x, z) => (z > 1 ? null : { x, y: 0, z });        // nothing to stand on in front of it
  const a = clearArrival(L, { x: 0.2, y: 1, z: 0.1 }, standNear);
  assert.ok(a && a.z <= 1 && Math.hypot(a.x, a.z) >= 4.5);
});

test('every landmark listed, and every picture it names, is among what the game brings along (an `optional:` import missing says nothing)', () => {
  const list = JSON.parse(readFileSync(new URL('landmarks.json', ROOT), 'utf8')).landmarks, data = (n) => readFileSync(new URL(`../../../src/js/world/data/${n}.js`, import.meta.url), 'utf8');
  const files = data('matanuiData'), pictures = [data('matanuiGpuData'), data('matanuiTexData')];
  for (const L of list) {
    if (L.id !== 'toa_head') assert.ok(files.includes(`/${L.id}.glb'`) && files.includes(` ${L.id}: `), `${L.id} is not in matanuiData.js`);
    for (const m of Object.values(L.materials)) for (const p of [m.colour, m.normal]) if (p) for (const d of pictures) assert.ok(d.includes(`/${p}.`) || d.includes(`lm_${p}`), `${L.id}: picture ${p}`);
  }
});

test('two fields of one floor, cut along a line: no point between them is without ground', async () => {
  const { landmarkMound } = await import('../../../src/js/world/landmarksData.js');
  const { moundHeight } = await import('../../../src/js/world/ground.js');
  // a flat floor cut at x = 62: the first field's last grid point stands 0.3 m short of the cut, the second's first point on it
  const TOP = 2, quad = (x0, x1) => [[x0, TOP, 10], [x0, TOP, 38], [x1, TOP, 38], [x1, TOP, 10]], cut = [quad(46.5, 62), quad(62, 75)];
  const mound = (Q, seam) => landmarkMound(new Map([['stone', { lods: [{ position: new Float32Array(Q.flat()), index: new Uint32Array([0, 1, 2, 0, 2, 3]) }] }]]), 0.4, [], seam);
  const holes = (seam) => {
    const g = cut.map((Q) => mound(Q, seam)); let n = 0;
    for (let x = 56; x < 68; x += 0.07) for (let z = 13; z < 36; z += 0.07) if (!g.some((q) => moundHeight(q, x, z) === TOP)) n++;
    return n;
  };
  assert.ok(holes(0) > 0, 'the case is the one that was met');
  assert.equal(holes(62), 0);
  // (away from the cut the floor ends where it is drawn)
  assert.ok(Number.isNaN(moundHeight(mound(cut[0], 62), 46.2, 20)) && Number.isNaN(moundHeight(mound(cut[0], 62), 50, 9.7)));
});

// (0.61.0: each piece is walked on by its own grid of heights; at the line where the head's landing and its bridge meet
// there was a crack 0.15 m wide between the two grids, and a body crossing the bridge fell 2.3 m into it)
test("the Toa head's landing and its bridge are one floor: no crack where the two pieces meet", () => {
  // Arrange
  const { landmarks } = JSON.parse(readFileSync(new URL('landmarks.json', ROOT), 'utf8'));
  const [landing, bridge] = ['toa_amaja', 'toa_bridge'].map((id) => {
    const L = landmarks.find((l) => l.id === id);
    return { L, g: landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`${id}.glb`, ROOT)))), 0.4, L.clear) };
  });
  const top = (x, z) => Math.max(...[landing, bridge].map(({ L, g }) => {
    const dx = x - L.at[0], dz = z - L.at[2], c = Math.cos(L.yaw), s = Math.sin(L.yaw), h = moundHeight(g, dx * c - dz * s, dx * s + dz * c);
    return h === h ? L.at[1] + h : -Infinity;
  }));
  const floor = landing.L.at[1] - 7.37, low = [];
  // Act: every 5 cm along the way, over the joint, across the bridge's breadth
  for (let x = -330; x <= -321; x += 0.5) for (let z = 484; z <= 489; z += 0.05) if (top(x, z) < floor - 0.1) low.push([x, +z.toFixed(2), +top(x, z).toFixed(2)]);
  // Assert
  assert.deepEqual(low.slice(0, 5), []);
});
