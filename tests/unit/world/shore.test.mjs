// The sea's smooth shore (src/js/world/shoreData.js): a distance out to sea from a shoreline that is smooth below the
// height grid's 3 m cell, though the island's coast is a land mask on that grid - drawn, it is a stair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxWeights, shoreProfile, shoreField, packShore, unpackShore } from '../../../src/js/world/shoreData.js';
import { cellTriangle } from '../../../src/js/world/heightfield.js';
import { CONFIG } from '../../../src/js/config.js';

const W = CONFIG.matanui.water;
const OPT = W.coast.field;                  // the island's own options
const CELL = 3, LAND = 0.2, BEACH = -0.18;  // (tools/matanui/01_terrain.py: land at 0.2 m or more, a beach's sea just under)

/** A grid of `nx` x `nz` samples: land where `isLand(i, k)`, else sea `sea` m deep. */
function coast(nx, nz, isLand, sea = BEACH) {
  const h = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h[k * nx + i] = isLand(i, k) ? LAND : sea;
  return { h, nx, nz };
}
/** A field bilinear between its samples, as the sea's texture reads it (fx, fz in samples). */
function bilinear(f, nx, fx, fz) {
  const i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k, p = k * nx + i;
  return (f[p] * (1 - tx) + f[p + 1] * tx) * (1 - tz) + (f[p + nx] * (1 - tx) + f[p + nx + 1] * tx) * tz;
}
/** The drawn ground's height (the terrain tiles' two triangles a cell: cellTriangle). */
function drawn(g, fx, fz) {
  const i = Math.floor(fx), k = Math.floor(fz), p = k * g.nx + i, h = g.h;
  return cellTriangle(h[p], h[p + 1], h[p + g.nx], h[p + g.nx + 1], fx - i, fz - k, (i + k) & 1);
}
/** Along the line z = fz (samples), every x where `fn` crosses `level` (found `per` steps a cell, then linear). */
function crossings(fn, fz, x0, x1, level, per = 16) {
  const out = [];
  let px = x0, pv = fn(x0, fz) - level;
  for (let s = 1; s <= (x1 - x0) * per; s++) {
    const x = x0 + s / per, v = fn(x, fz) - level;
    if ((pv < 0) !== (v < 0)) out.push(px + (x - px) * pv / (pv - v));
    px = x; pv = v;
  }
  return out;
}
/** The most a line's points (one per z) stray either side of the straight line fitted to them (m). */
function wobble(pts) {
  const n = pts.length, mz = pts.reduce((s, p) => s + p[0], 0) / n, mx = pts.reduce((s, p) => s + p[1], 0) / n;
  let a = 0, b = 0;
  for (const [z, x] of pts) { a += (z - mz) * (x - mx); b += (z - mz) ** 2; }
  const slope = a / b;
  let lo = 0, hi = 0;
  for (const [z, x] of pts) { const r = x - (mx + slope * (z - mz)); lo = Math.min(lo, r); hi = Math.max(hi, r); }
  return (hi - lo) * CELL;
}

test('three boxes of three samples weigh 1 3 6 7 6 3 1 over 27, and any boxes weigh one in all', () => {
  // Arrange / Act
  const w = boxWeights(1, 3);
  // Assert
  assert.deepEqual([...w].map((v) => Math.round(v * 27 * 1e9) / 1e9), [1, 3, 6, 7, 6, 3, 1]);
  for (const [r, p] of [[1, 1], [2, 2], [1, 4], [3, 3]]) assert.ok(Math.abs(boxWeights(r, p).reduce((s, v) => s + v, 0) - 1) < 1e-12, `${r} x ${p}`);
});

test('a straight coast blurred lies further out to sea the less of it is land', () => {
  const P = shoreProfile(OPT.blur[0], OPT.blur[1], CELL);
  for (let j = 1; j < P.m.length; j++) {
    assert.ok(P.m[j] > P.m[j - 1], `mask ${j} rises toward land`);
    assert.ok(P.d[j] < P.d[j - 1], `distance ${j} falls toward land`);
  }
  assert.ok(P.d[0] > 0 && P.d[P.d.length - 1] < 0, 'the profile runs from the sea onto the land');
});

test('a straight coast reads its true distance out to sea at every sample, saturating at the reach', () => {
  // Arrange: land to sample 20 of each row, sea from 21 (the shoreline halfway between)
  const g = coast(48, 24, (i) => i <= 20);
  // Act
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT);
  // Assert
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
    const want = Math.max(-f.reach, Math.min(f.reach, (i - 20.5) * CELL));
    assert.ok(Math.abs(f.sd[k * g.nx + i] - want) < 0.02, `sample ${i}, ${k}: ${f.sd[k * g.nx + i]} not ${want}`);
  }
  assert.equal(f.pulled, 0, 'nothing of a straight coast needs pulling');
});

test('a coast slanting across the grid is drawn as a stair, but the sea edge drawn from the field is a smooth line', (t) => {
  // Arrange: the true coast runs one sample across for every three down; the land mask makes a stair of it
  const g = coast(64, 72, (i, k) => i < 20 + k / 3);
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT);
  const delta = W.coast.edge[0];
  const edge = [], stair = [], old = [];
  const depth = g.h.map((v) => (v >= 0 ? 0 : -v));             // (the old edge: the depth, land held at 0)
  // Act: along lines a sixth of a cell apart, where each crosses
  for (let fz = 8; fz <= 60; fz += 1 / 6) {
    const e = crossings((x, z) => bilinear(f.sd, g.nx, x, z), fz, 10, 50, delta);
    const s = crossings((x, z) => drawn(g, x, z), fz, 10, 50, 0);
    const o = crossings((x, z) => bilinear(depth, g.nx, x, z), fz, 10, 50, 0.055);
    assert.equal(e.length, 1, `the sea's edge crosses z ${fz.toFixed(2)} once`);
    edge.push([fz, e[0]]); stair.push([fz, s[s.length - 1]]); old.push([fz, o[0]]);
  }
  // Assert: the edge strays from a straight line by under a tenth of a cell; the stair, and the old edge on the depth,
  // by half a cell and more
  const we = wobble(edge), ws = wobble(stair), wo = wobble(old);
  t.diagnostic(`strays: the sea's edge ${we.toFixed(2)} m, the drawn stair ${ws.toFixed(2)} m, the old edge ${wo.toFixed(2)} m`);
  assert.ok(we < CELL / 10, `the sea's edge strays ${we.toFixed(2)} m`);
  assert.ok(ws > CELL / 2, `the drawn stair strays ${ws.toFixed(2)} m (the fixture has a stair)`);
  assert.ok(wo > CELL / 2, `the old edge on the depth strays ${wo.toFixed(2)} m (it traced the stair)`);
});

test('the sea edge is drawn clear of the stair: it lies out to sea of the drawn ground at every point', () => {
  const g = coast(64, 72, (i, k) => i < 20 + k / 3 || (i === Math.floor(20 + k / 3) + 1 && k === 40));
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT);
  for (let fz = 4; fz <= 66; fz += 1 / 8) {
    for (const x of crossings((a, z) => drawn(g, a, z), fz, 4, 60, 0)) {
      const sd = bilinear(f.sd, g.nx, x, fz);
      assert.ok(sd <= OPT.tolerance + 0.02, `the stair at ${x.toFixed(2)}, ${fz.toFixed(2)} lies ${sd.toFixed(2)} m out`);
    }
  }
});

test('a lone sample of land out at sea, and one on the coast, are pulled clear (and would stand out unpulled)', () => {
  // Arrange: a straight coast with one sample of land standing out of it, and an islet of one sample offshore
  const g = coast(64, 48, (i, k) => i <= 20 || (i === 21 && k === 14) || (i === 27 && k === 32));
  const loose = { ...OPT, tolerance: Infinity };
  // Act
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT), u = shoreField(g.h, g.nx, g.nz, CELL, loose);
  // Assert: the most any point of the drawn ground's sea line lies out to sea, pulled and unpulled
  let most = -Infinity, mostLoose = -Infinity;
  for (let fz = 2; fz <= 45; fz += 1 / 8) {
    for (const x of crossings((a, z) => drawn(g, a, z), fz, 2, 60, 0)) {
      most = Math.max(most, bilinear(f.sd, g.nx, x, fz));
      mostLoose = Math.max(mostLoose, bilinear(u.sd, g.nx, x, fz));
    }
  }
  assert.ok(most <= OPT.tolerance + 0.02, `pulled: ${most.toFixed(2)} m out`);
  assert.ok(mostLoose > OPT.tolerance + 2, `unpulled: ${mostLoose.toFixed(2)} m out (the fixture needs the pull)`);
  assert.ok(f.pulled > 0 && u.pulled === 0);
});

test('the distance rises steadily from the land out to sea along every row of a slanting coast', () => {
  const g = coast(64, 72, (i, k) => i < 20 + k / 3);
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT);
  for (let k = 0; k < g.nz; k++) for (let i = 1; i < g.nx; i++) {
    assert.ok(f.sd[k * g.nx + i] >= f.sd[k * g.nx + i - 1] - 1e-6, `row ${k} at ${i}`);
  }
});

test('the depth is the sea floor\'s away from the coast, none on land away from it, and the heights are left alone', () => {
  // Arrange: a bluff - its sea drops to 6 m within a few samples
  const g = coast(64, 32, (i) => i <= 20, -6);
  const before = Float32Array.from(g.h);
  // Act
  const f = shoreField(g.h, g.nx, g.nz, CELL, OPT);
  // Assert
  assert.deepEqual(g.h, before, 'the height field is not touched');
  for (let k = 0; k < g.nz; k++) {
    for (let i = 0; i < 14; i++) assert.equal(f.depth[k * g.nx + i], 0, `land ${i}, ${k}`);
    for (let i = 28; i < g.nx; i++) assert.equal(f.depth[k * g.nx + i], 6, `sea ${i}, ${k}`);
    for (let i = 1; i < g.nx; i++) assert.ok(f.depth[k * g.nx + i] >= f.depth[k * g.nx + i - 1] - 1e-6, `deepening ${i}, ${k}`);
  }
});

test('the packed bytes read back within a step of each field', () => {
  // Arrange: distances across the range and past it, depths from the shallows to past the deepest
  const sd = Float32Array.from({ length: 201 }, (_, j) => -10 + j * 0.1);
  const depth = Float32Array.from({ length: 201 }, (_, j) => (j / 200) ** 2 * 30);
  const o = { range: W.coast.range, depthMax: OPT.depthMax };
  // Act
  const b = packShore(sd, depth, o);
  // Assert
  for (let j = 0; j < sd.length; j++) {
    const r = unpackShore(b[j * 2], b[j * 2 + 1], o);
    const s = Math.max(-o.range, Math.min(o.range, sd[j])), d = Math.min(o.depthMax, depth[j]);
    assert.ok(Math.abs(r.sd - s) <= o.range / 255 + 1e-6, `sd ${sd[j]} read ${r.sd}`);
    const v = Math.sqrt(d / o.depthMax), step = o.depthMax * ((v + 1 / 255) ** 2 - v * v);
    assert.ok(Math.abs(r.depth - d) <= step + 1 / 256, `depth ${depth[j]} read ${r.depth}`);
  }
});
