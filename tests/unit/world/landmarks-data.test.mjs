// The landmarks' pure data (src/js/world/landmarksData.js): reading a landmark file, the frame it stands in, the level
// of detail drawn by distance, and the ground it makes. Task: production/landmarks/README.md (stone Toa head, Great
// Telescope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLandmark, landmarkMound, toGame, toLocal, landmarkLevel, clearClip } from '../../../src/js/world/landmarksData.js';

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
    for (const [, e] of parts) for (let k = 0; k < 3; k++) {
      assert.ok(e.lods[k], `${L.id}: a material without level ${k}`);
      tris[k] += e.lods[k].index.length / 3;
    }
    assert.deepEqual(tris, L.tris, `${L.id}: triangles`);
    assert.ok(tris[0] > tris[1] && tris[1] > tris[2], `${L.id}: ${tris}`);
    for (const m of Object.keys(L.materials)) assert.ok(parts.has(m), `${L.id}: material ${m} listed but not in the file`);
  }
});

test('the head ground: a grid from the crown of the massif down to the piers of the viaduct', () => {
  const L = LIST.find((l) => l.id === 'toa_head');
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`${L.id}.glb`, ROOT)))), 0.4);
  assert.ok(g && g.nx > 10 && g.nz > 10);
  assert.ok(g.cell <= 0.4 + 1e-9);
  let holes = 0;
  for (const y of g.h) if (y !== y) holes++;
  assert.ok(holes < g.h.length, 'a grid with nothing in it');
  assert.ok(g.top > 15, `the massif rises ${g.top.toFixed(1)} m over the site's origin`);
  assert.ok(g.base < -10, `the viaduct's piers reach ${g.base.toFixed(1)} m into the gorge`);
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
