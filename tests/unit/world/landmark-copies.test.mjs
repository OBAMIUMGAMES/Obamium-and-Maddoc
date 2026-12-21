// Landmarks that stand many times (src/js/world/landmarks.js buildCopies; tools/landmarks/game_export.mjs `copies`):
// Po-Koro's baked houses, ring rocks and head gate are placed by the structures step as pieces `lm/<id>`
// (tools/matanui/09_structures.py po_koro), each copy on its own mound, scaled as the piece is.
// Task: #14 (villages at landmark quality), design/mata-nui/MATA_NUI_EXTERNAL_ASSETS.md PO-01.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Ground } from '../../../src/js/world/ground.js';
import { moundGrid } from '../../../src/js/world/propsData.js';
import { parseLandmark, landmarkMound } from '../../../src/js/world/landmarksData.js';
import { makeWorld } from './fixture.mjs';

const ROOT = new URL('../../../assets/world/landmarks/', import.meta.url);
const LIST = JSON.parse(readFileSync(new URL('landmarks.json', ROOT))).landmarks;
const ISLAND = new URL('../../../assets/world/matanui/island.json', import.meta.url);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);

/** A closed box: x in [-hx, hx], z in [-hz, hz], y in [0, h], as one material part. */
function box(hx, hz, h) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}

test('a copy\'s mound is scaled as the copy is drawn: twice the size, twice as tall and twice as wide', () => {
  const g = new Ground(makeWorld(() => 0));
  const G = moundGrid(box(1, 1, 1.5));
  g.addMound({ x: 10, z: 0, y: 0.5, yaw: 0, s: 2, g: G });
  near(g.moundTop(10, 0), 0.5 + 3.0, 1e-6, 'its top over its middle');
  near(g.moundTop(11.8, 1.8), 0.5 + 3.0, 1e-6, 'its top near a corner of the doubled box');
  assert.equal(g.moundTop(12.4, 0), -Infinity, 'nothing past the doubled side');
});

test('a landmark that stands many times has no place of its own; one that stands once has one', () => {
  for (const L of LIST) {
    if (L.copies) assert.ok(!('at' in L) && !('yaw' in L), `${L.id}: copies but has a place`);
    else assert.ok(Array.isArray(L.at) && typeof L.yaw === 'number', `${L.id}: no place`);
  }
});

test('every structures piece lm/<id> names a landmark that stands many times', { skip: !existsSync(ISLAND) }, () => {
  const meta = JSON.parse(readFileSync(ISLAND));
  const ids = new Set(LIST.filter((L) => L.copies).map((L) => L.id));
  let n = 0;
  for (const st of (meta.structures && meta.structures.sites) || []) {
    for (const p of st.pieces) {
      if (!p.m.startsWith('lm/')) continue;
      n++;
      assert.ok(ids.has(p.m.slice(3)), `${st.id}: ${p.m} is not a copies landmark`);
      assert.ok(!p.s || (p.s > 0.5 && p.s < 2.5), `${p.m}: scale ${p.s}`);
    }
  }
  if (ids.size) assert.ok(n > 0, 'copies landmarks exist but no piece places one');
});

const GATE = LIST.find((L) => L.id === 'po_gate');
const gateFile = new URL('po_gate.glb', ROOT);
test('the Po-Koro gate: the way through the head\'s mouth is ground a body walks, the cliff beside it is not', { skip: !GATE || !existsSync(gateFile) }, () => {
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(gateFile))), 0.4, GATE.clear || []);
  const at = (bx, by) => {                                         // (Blender x, y: the grid's z is -y)
    const i = Math.round((bx - g.x0) / g.cell), k = Math.round((-by - g.z0) / g.cell);
    return i >= 0 && i < g.nx && k >= 0 && k < g.nz ? g.h[k * g.nx + i] : NaN;
  };
  for (const by of [-8, -4, 0, 4, 8]) {
    const h = at(0, by);
    assert.ok(!(h > 1.0), `the way at y ${by}: ground ${h} (the cliff over it is a roof)`);
  }
  for (const bx of [-12, 12]) assert.ok(at(bx, 0) > 8.0, `the cliff at x ${bx} stands tall: ${at(bx, 0)}`);
});

// The owner's direction for Po-Koro's plan: "the stone statue carvings should be next to market stalls in a
// dedicated small market district, move the Koli field to one of the sides of the settlement, create roads
// highlighted by pebbles that connect the houses" (09_structures.py po_koro).
test('Po-Koro has a plan: the carvings among market stalls, the Koli field to one side, pebble-edged ways', { skip: !existsSync(ISLAND) }, () => {
  const meta = JSON.parse(readFileSync(ISLAND));
  const po = ((meta.structures && meta.structures.sites) || []).find((s) => s.id === 'po_koro');
  assert.ok(po, 'Po-Koro is laid out');
  const of = (m) => po.pieces.filter((p) => p.m === m || p.m.startsWith(m));
  const [carv] = of('lm/po_carvings');
  const stalls = of('lm/po_stall_');
  assert.ok(carv, 'the carvers\' yard stands in the village');
  assert.ok(stalls.length >= 4, `market stalls: ${stalls.length}`);
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(stalls.every((s) => d(s, carv) < 25), 'every stall stands by the carvings (one market)');
  // the street runs from the middle (the turaga's door) to the gate: the field lies well off its line
  const [tur] = of('lm/po_turaga');
  const [gate] = of('lm/po_gate');
  const ax = { x: gate.x - tur.x, z: gate.z - tur.z };
  const len = Math.hypot(ax.x, ax.z);
  const off = (p) => Math.abs(((p.x - tur.x) * ax.z - (p.z - tur.z) * ax.x) / len);
  const terraces = of('koro_po/terrace_a');
  assert.ok(terraces.length >= 4, 'the field\'s terraces');
  assert.ok(terraces.every((t) => off(t) > 30), `the field to one side: ${terraces.map((t) => off(t).toFixed(0))}`);
  const peb = of('lm/po_pebbles');
  assert.ok(peb.length >= 60, `pebble strips: ${peb.length}`);
  const houses = of('lm/po_hut_');
  assert.ok(houses.length >= 25, `houses: ${houses.length}`);
  // no strip lies inside a house (each house's middle a dome's radius clear of the pebbles)
  for (const p of peb) assert.ok(houses.every((h) => d(p, h) > 3.0), `a pebble strip at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is inside a house`);
});

// Ta-Koro (09_structures.py ta_koro; tools/landmarks/ta_fort.py, village_po.py --village=ta). The owner: "2001, pale
// domes, no pillar bridge: volcanic rock, natural; make the walls walkable; a realistic layout for the huts and
// streets"; the towers are guard posts (no spires); the merlons one well-made asset reused, not baked into every wall;
// no hut's door toward a wall.
const lmGrid = (id) => {
  const L = LIST.find((x) => x.id === id);
  const f = new URL(`${id}.glb`, ROOT);
  if (!L || !existsSync(f)) return null;
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(f))), 0.4, L.clear || []);
  return (bx, by) => {
    const i = Math.round((bx - g.x0) / g.cell), k = Math.round((-by - g.z0) / g.cell);
    return i >= 0 && i < g.nx && k >= 0 && k < g.nz ? g.h[k * g.nx + i] : NaN;
  };
};

test('Ta-Koro\'s wall is walkable: a stair climbs its inner face to the walk at 8 m', { skip: !lmGrid('ta_wall_stair') }, () => {
  const at = lmGrid('ta_wall_stair');
  near(at(2.0, 0.3), 8.0, 0.35, 'the walk');
  let last = -1;
  for (const bx of [-6.0, -4.0, -2.0, 0.0, 2.0, 4.0]) {             // up the flight (its plane), never a step over 0.6 m
    const h = at(bx, 3.2);
    assert.ok(h > last - 0.01, `the stair climbs at x ${bx}: ${h}`);
    last = h;
  }
  near(at(4.0, 3.2), 7.84 - (7.68 * 0.6) / 11.2, 0.6, 'the stair near its top');
});

test('Ta-Koro\'s gate: a passage the Dreadnought walks through, towers either side', { skip: !lmGrid('ta_gate') }, () => {
  const at = lmGrid('ta_gate');
  for (const by of [-5, -2, 0, 2, 4]) assert.ok(!(at(0, by) > 0.6), `the passage at y ${by}: ground ${at(0, by)}`);
  for (const bx of [-7.5, 7.5]) assert.ok(at(bx, 0) > 10, `the tower at x ${bx}: ${at(bx, 0)}`);
});

test('Ta-Koro\'s merlon stops a body: a block chest high and its spike', { skip: !lmGrid('ta_merlon') }, () => {
  const at = lmGrid('ta_merlon');
  assert.ok(at(0, 0) > 1.1, `the merlon's top over its middle: ${at(0, 0)}`);
});

test('Ta-Koro has a plan: gate, bridge, walkable walls with merlons, houses each facing a way', { skip: !existsSync(ISLAND) }, () => {
  const meta = JSON.parse(readFileSync(ISLAND));
  const ta = ((meta.structures && meta.structures.sites) || []).find((s) => s.id === 'ta_koro');
  assert.ok(ta, 'Ta-Koro is laid out');
  const of = (m) => ta.pieces.filter((p) => p.m === m || p.m.startsWith(m));
  assert.equal(of('lm/ta_gate').length, 2, 'the gate and the shore fort');
  assert.equal(of('lm/ta_bridge').length, 1, 'one bridge');
  assert.ok(of('lm/ta_wall_stair').length >= 4, 'stairs up the wall');
  assert.equal(of('lm/ta_wall_door').length, 1, 'the closed tunnel door');
  assert.ok(of('lm/ta_merlon').length >= 200, `merlons: ${of('lm/ta_merlon').length}`);
  assert.equal(of('koro_ta/').length, 0, 'no old kit piece is left');
  const [vak] = of('lm/ta_vakama');
  assert.ok(vak, 'Turaga Vakama\'s house');
  const houses = of('lm/ta_hut_');
  assert.ok(houses.length >= 30, `houses: ${houses.length}`);
  const walls = of('lm/ta_wall');
  const R = { 'lm/ta_hut_a': 5.0, 'lm/ta_hut_b': 5.4, 'lm/ta_hut_c': 4.1 };
  // in front of every door (4 m past its plinth) is neither a wall nor another house
  for (const h of [...houses, vak]) {
    const r = R[h.m] || 8.0;
    const q = { x: h.x - Math.sin(h.yaw) * (r + 4), z: h.z - Math.cos(h.yaw) * (r + 4) };
    for (const w of walls) {
      const ax = Math.cos(w.yaw), az = -Math.sin(w.yaw);
      const t = Math.max(-7.3, Math.min(7.3, (q.x - w.x) * ax + (q.z - w.z) * az));
      const dd = Math.hypot(q.x - (w.x + ax * t), q.z - (w.z + az * t));
      assert.ok(dd > 4.0, `a door at ${h.x.toFixed(1)}, ${h.z.toFixed(1)} looks at the wall (${dd.toFixed(1)} m)`);
    }
    for (const o of houses) {
      if (o === h) continue;
      assert.ok(Math.hypot(q.x - o.x, q.z - o.z) > (R[o.m] || 5) - 0.5, `a door at ${h.x.toFixed(1)}, ${h.z.toFixed(1)} looks into another house`);
    }
  }
});
