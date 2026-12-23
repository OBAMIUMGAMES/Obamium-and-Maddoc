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

// The owner's directions for Po-Koro: "the stone statue carvings should be next to market stalls in a dedicated ... market
// district, move the Koli field to one of the sides of the settlement, create roads highlighted by pebbles that connect the
// houses"; and later: "build a better and bigger market district, rebuild the kholi field, it needs to feel like a breathing
// and living city" (tools/landmarks/po_plan.py; 09_structures.py po_koro).
test('Po-Koro has a plan: a great market with the carvers among its stalls, the Koli field to one side, pebble-edged ways', { skip: !existsSync(ISLAND) }, () => {
  const meta = JSON.parse(readFileSync(ISLAND));
  const po = ((meta.structures && meta.structures.sites) || []).find((s) => s.id === 'po_koro');
  assert.ok(po, 'Po-Koro is laid out');
  const of = (m) => po.pieces.filter((p) => p.m === m || p.m.startsWith(m));
  const [carv] = of('lm/po_carvings');
  const stalls = of('lm/po_stall_');
  assert.ok(carv, 'the carvers\' yard stands in the village');
  assert.ok(stalls.length >= 16, `market stalls: ${stalls.length}`);
  assert.ok(of('lm/po_hall').length >= 3 && of('lm/po_canopy').length >= 3, 'halls and cloths over the aisle');
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(stalls.every((s) => d(s, carv) < 60), 'every stall stands by the carvings (one market)');
  // the street runs from the middle to the gate: the field lies well off its line
  const [mid] = of('lm/po_low'), [gate] = of('lm/po_gate');
  const ax = { x: gate.x - mid.x, z: gate.z - mid.z };
  const len = Math.hypot(ax.x, ax.z);
  const off = (p) => Math.abs(((p.x - mid.x) * ax.z - (p.z - mid.z) * ax.x) / len);
  const goals = of('lm/po_goal');
  assert.equal(goals.length, 4, 'the field\'s four goals (the 2001 game\'s)');
  assert.ok(goals.every((t) => off(t) > 20), `the field to one side: ${goals.map((t) => off(t).toFixed(0))}`);
  const peb = of('lm/po_pebbles');
  assert.ok(peb.length >= 60, `pebble strips: ${peb.length}`);
  const houses = of('lm/po_hut_');
  assert.ok(houses.length >= 90, `houses: ${houses.length}`);
  assert.equal(of('lm/po_onewa').length, 1, 'the Turaga\'s house');
  assert.equal(of('lm/po_face_').length, 6, 'six great faces watch the way in');
  assert.equal(of('lm/po_mask_').length, 6, 'the quarry\'s masks');
  // no strip lies inside a house (each house's middle a dome's radius clear of the pebbles)
  for (const p of peb) assert.ok(houses.every((h) => d(p, h) > 3.0), `a pebble strip at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is inside a house`);
  // and no house stands on another
  for (const [i, a] of houses.entries()) for (const b of houses.slice(i + 1)) assert.ok(d(a, b) > 6.0, `two houses ${d(a, b).toFixed(1)} m apart`);
});

// Ta-Koro (09_structures.py ta_koro; tools/landmarks/ta_plan.py, ta_city.py). The owner: the black castle city of the 2001
// game, its walls walkable, round huts, a realistic layout ("no stairs that lead nowhere or huts facing the wrong way"),
// streets wide enough for the Dreadnought, the shore gate set in rock, no carts, no brazier before a door.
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

test('Ta-Koro\'s shore gate: the Dreadnought walks through, piers either side', { skip: !lmGrid('ta_shore') }, () => {
  const at = lmGrid('ta_shore');
  for (const by of [-3, 0, 3]) assert.ok(!(at(0, by) > 0.6), `the passage at y ${by}: ground ${at(0, by)}`);
  for (const bx of [-5.5, 5.5]) assert.ok(at(bx, 0) > 8, `the pier at x ${bx}: ${at(bx, 0)}`);
});

test('Ta-Koro has a plan: gates, bridge, walls and towers, houses each facing a free way, stairs that arrive', { skip: !existsSync(ISLAND) }, () => {
  const meta = JSON.parse(readFileSync(ISLAND));
  const ta = ((meta.structures && meta.structures.sites) || []).find((s) => s.id === 'ta_koro');
  assert.ok(ta, 'Ta-Koro is laid out');
  const of = (m) => ta.pieces.filter((p) => p.m === m || p.m.startsWith(m));
  for (const one of ['gate', 'shore', 'bridge', 'west', 'east', 'middle', 'castle_top', 'vakama']) assert.equal(of(`lm/ta_${one}`).length, 1, `one ${one}`);
  assert.ok(of('lm/ta_wall_stair').length >= 4, 'stairs up the wall');
  assert.ok(of('lm/ta_tower').length >= 8, 'towers along the wall');
  assert.equal(of('koro_ta/').length + of('lm/ta_cart').length, 0, 'no old kit piece and no cart is left');
  const [vak] = of('lm/ta_vakama');
  const houses = of('lm/ta_hut_');
  assert.ok(houses.length >= 50, `houses: ${houses.length}`);
  const walls = of('lm/ta_wall'), lights = [...of('lm/ta_lamp'), ...of('lm/ta_brazier')];
  assert.ok(lights.length >= 30, `lights: ${lights.length}`);
  const R = { 'lm/ta_hut_a': 4.5, 'lm/ta_hut_c': 3.4, 'lm/ta_hut_d': 4.1 };
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (const h of [...houses, vak]) {
    const r = R[h.m] || 5.5, out = [-Math.sin(h.yaw), -Math.cos(h.yaw)];
    for (const reach of [1.5, 3]) {                                  // before every door: no wall, no house, no light
      const q = { x: h.x + out[0] * (r + reach), z: h.z + out[1] * (r + reach) };
      for (const w of walls) {
        const ax = Math.cos(w.yaw), az = -Math.sin(w.yaw);
        const t = Math.max(-7.3, Math.min(7.3, (q.x - w.x) * ax + (q.z - w.z) * az));
        assert.ok(Math.hypot(q.x - (w.x + ax * t), q.z - (w.z + az * t)) > 2.5, `a door at ${h.x}, ${h.z} looks at the wall`);
      }
      for (const o of [...houses, vak]) if (o !== h && Math.abs(o.y - h.y) < 2) assert.ok(d(q, o) > (R[o.m] || 5.5), `a door at ${h.x}, ${h.z} looks into a house at ${o.x}, ${o.z}`);
      for (const o of lights) if (Math.abs(o.y - h.y) < 2) assert.ok(d(q, o) > 1.4, `a light stands before the door at ${h.x}, ${h.z}`);
    }
  }
});
