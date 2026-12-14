// The rock stage of the village import (tools/villages/lib/rocks.mjs): a faceted rock refined without cracks, rounded
// without shrinking, weathered, shaded; what is pinned and its open borders held.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reshapeRock, relief, carryAlong } from '../../../tools/villages/lib/rocks.mjs';

const SIDE = 4;   // m: the test cube's side, centred on the origin

/** A cube (or, `open`, without its bottom face): 4 corners a face, each face's own normal and planar UVs (metres / side). */
function cube({ open = false } = {}) {
  const faces = [
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  ].filter((f) => !(open && f.n[1] === -1));
  const position = [], normal = [], uv = [], index = [], h = SIDE / 2;
  for (const f of faces) {
    const base = position.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let c = 0; c < 3; c++) position.push((f.n[c] + f.u[c] * a + f.v[c] * b) * h);
      normal.push(...f.n); uv.push((a + 1) / 2, (b + 1) / 2);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), index: Uint32Array.from(index), faces };
}
const at = (r, v) => [r.position[v * 3], r.position[v * 3 + 1], r.position[v * 3 + 2]];
const pkey = (p) => p.map((x) => Math.round(x * 1e4)).join(',');
/** Every edge of the result, by its two points: how many triangles use it, and its length. */
function edges(r) {
  const m = new Map();
  for (let t = 0; t < r.index.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = at(r, r.index[t + e]), b = at(r, r.index[t + (e + 1) % 3]), ka = pkey(a), kb = pkey(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    const E = m.get(k) || { n: 0, l: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) };
    E.n++; m.set(k, E);
  }
  return [...m.values()];
}
const volume = (r) => {
  let s = 0;
  for (let t = 0; t < r.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((e) => at(r, r.index[t + e]));
    s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return s / 6;
};

test('refining splits every edge longer than the target and leaves no crack', () => {
  const r = reshapeRock(cube(), { edge: 1.1 });
  const E = edges(r);
  assert.ok(Math.max(...E.map((e) => e.l)) <= 1.1 + 1e-6, 'no edge longer than the target');
  assert.ok(E.every((e) => e.n === 2), 'every edge shared by exactly two triangles: the closed cube is still closed');
  assert.ok(Math.abs(volume(r) - SIDE ** 3) < 1e-3, 'refining alone does not change the shape');
});

test('a new corner takes its own face\'s texture coordinates (the seams between faces stay seams)', () => {
  const c = cube(), r = reshapeRock(c, { edge: 1.1 }), h = SIDE / 2;
  for (let t = 0; t < r.index.length; t += 3) {
    const v0 = r.index[t];
    // the face this triangle lies on: the one whose normal its own corners share
    const n = [r.normal[v0 * 3], r.normal[v0 * 3 + 1], r.normal[v0 * 3 + 2]];
    const f = c.faces.find((q) => q.n.every((x, i) => Math.abs(x - n[i]) < 1e-6));
    for (let e = 0; e < 3; e++) {
      const v = r.index[t + e], p = at(r, v);
      const u = (p[0] * f.u[0] + p[1] * f.u[1] + p[2] * f.u[2]) / h, w = (p[0] * f.v[0] + p[1] * f.v[1] + p[2] * f.v[2]) / h;
      assert.ok(Math.abs(r.uv[v * 2] - (u + 1) / 2) < 1e-5 && Math.abs(r.uv[v * 2 + 1] - (w + 1) / 2) < 1e-5, `corner ${v} reads its face's picture`);
    }
  }
});

test('smoothing rounds the corners without the rock shrinking (Taubin), where plain averaging shrinks it', () => {
  const taubin = reshapeRock(cube(), { edge: 0.5, smooth: [10, 0.5, -0.53], crease: 180 });
  const plain = reshapeRock(cube(), { edge: 0.5, smooth: [10, 0.5, 0], crease: 180 });
  const far = (r) => Math.max(...Array.from({ length: r.position.length / 3 }, (_, v) => Math.hypot(...at(r, v))));
  assert.ok(far(taubin) < SIDE / 2 * Math.sqrt(3) - 0.1, `the corners are rounded (farthest point ${far(taubin).toFixed(2)} m)`);
  assert.ok(volume(taubin) > 0.9 * SIDE ** 3, `Taubin keeps the volume (${volume(taubin).toFixed(1)} of 64 m3)`);
  assert.ok(volume(plain) < volume(taubin), `plain averaging shrinks it more (${volume(plain).toFixed(1)} m3)`);
});

test('what the caller pins does not move, and an open border stays where it meets the ground', () => {
  const o = { edge: 0.6, smooth: [8, 0.5, -0.53], strata: [1.2, 0.3], joints: [1.5, 0.2], rough: [1, 0.1], fade: 0.8 };
  const pinned = reshapeRock(cube(), o, (x, y) => (y > SIDE / 2 - 0.01 ? 0 : 1));
  for (let v = 0; v < pinned.position.length / 3; v++) {
    const p = at(pinned, v);
    if (Math.abs(p[1] - SIDE / 2) < 1e-4) assert.ok(Math.abs(p[0]) <= SIDE / 2 + 1e-4 && Math.abs(p[2]) <= SIDE / 2 + 1e-4, 'the pinned top keeps its outline');
  }
  assert.ok(pinned.stats.held > 0, 'points were held');
  const open = reshapeRock(cube({ open: true }), o);
  const rim = Array.from({ length: open.position.length / 3 }, (_, v) => at(open, v)).filter((p) => Math.abs(p[1] + SIDE / 2) < 1e-4);
  assert.ok(rim.length >= 4, 'the open bottom\'s border is still at the bottom');
  assert.ok(rim.every((p) => Math.abs(Math.max(Math.abs(p[0]), Math.abs(p[2])) - SIDE / 2) < 1e-4), 'and still on the square it was');
});

test('the relief is the same every time and within its amplitudes', () => {
  const o = { strata: [3, 0.35], joints: [4, 0.3], rough: [5, 0.35], seed: 4 };
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 2000; i++) {
    const x = (i * 7.31) % 97, y = (i * 3.17) % 41, z = (i * 5.77) % 83, d = relief(x, y, z, o);
    assert.equal(d, relief(x, y, z, o));
    lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  assert.ok(lo >= -(0.35 / 2 + 0.3 + 0.35) - 1e-9 && hi <= 0.35 / 2 + 0.35 + 1e-9, `within the amplitudes: ${lo.toFixed(2)}..${hi.toFixed(2)} m`);
  assert.ok(hi - lo > 0.5, 'and not flat');
  assert.notEqual(relief(10, 10, 10, { ...o, seed: 5 }), relief(10, 10, 10, o), 'another seed, another rock');
});

test('a corner\'s normal is its face\'s where the faces meet more sharply than the crease', () => {
  const r = reshapeRock(cube(), { edge: 1.1, crease: 45 });
  const c = cube();
  for (let t = 0; t < r.index.length; t += 3) {
    const [a, b, d] = [0, 1, 2].map((e) => at(r, r.index[t + e]));
    const n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])];
    const l = Math.hypot(...n);
    for (let e = 0; e < 3; e++) {
      const v = r.index[t + e];
      assert.ok(Math.abs(r.normal[v * 3] * n[0] / l + r.normal[v * 3 + 1] * n[1] / l + r.normal[v * 3 + 2] * n[2] / l - 1) < 1e-5, 'flat-shaded face');
    }
  }
  assert.equal(c.faces.length, 6);
});

test('an edge held at both ends, or out of sight at both ends, is not refined (no triangles that cannot change or be seen)', () => {
  const r = reshapeRock(cube(), { edge: 1.1, hidden: (x, y) => y < -SIDE / 2 + 0.01 }, (x, y) => (y > SIDE / 2 - 0.01 ? 0 : 1));
  const pts = new Set(Array.from({ length: r.position.length / 3 }, (_, v) => pkey(at(r, v))));
  const onTop = [...pts].filter((k) => +k.split(',')[1] === SIDE / 2 * 1e4).length;
  const onFloor = [...pts].filter((k) => +k.split(',')[1] === -SIDE / 2 * 1e4).length;
  assert.equal(onTop, 4, 'the held top keeps its four corners');
  assert.equal(onFloor, 4, 'the hidden bottom keeps its four corners');
  assert.ok(edges(r).every((e) => e.n === 2), 'and the cube is still closed');
});

test('a crown draws the top down into a rounded crest and leaves what is below it and what is pinned', () => {
  // the cube's top (y 2) and the band 1.2 m under it; crown: the top 1.2 m keep 40 % of their height over y 0.8
  const c = cube(), r = reshapeRock(c, { edge: 0.5, crown: [1.2, 0.4] });
  const ys = Array.from({ length: r.position.length / 3 }, (_, v) => at(r, v)[1]);
  const top = Math.max(...ys), lim = 0.8 + 1.2 * 0.4;
  assert.ok(top <= lim + 1e-6, `the highest point (${top.toFixed(3)}) is no higher than the crest's limit (${lim})`);
  assert.ok(top > 0.8 + 0.3, 'the crest is rounded, not cut flat at the level it begins');
  assert.ok(Math.min(...ys) === -SIDE / 2, 'the bottom stays where it was');
  // pinned: the same crown moves nothing the caller holds
  const held = reshapeRock(cube(), { edge: 0.5, crown: [1.2, 0.4] }, () => 0);
  assert.ok(Math.max(...Array.from({ length: held.position.length / 3 }, (_, v) => at(held, v)[1])) === SIDE / 2, 'a pinned top is not drawn down');
});

test('what rides on reshaped rock is carried by the rock\'s own movement about it', () => {
  // a crowned cube; an outcrop's points 0.1 m off its top face and one far from it
  const r = reshapeRock(cube(), { edge: 0.5, crown: [1.2, 0.4] });
  const F = r.field;
  assert.equal(F.from.length, F.to.length, 'every point has where it began and where it ended');
  const rider = Float32Array.from([0, SIDE / 2 + 0.1, 0, 0.5, SIDE / 2 + 0.1, 0.5, 40, 0, 40]);
  const res = carryAlong(rider, [F], 1.5);
  // the top fell by (2 - 0.8) - 0.48 = 0.72 m: the riders over it fall about as much; the far point stays
  assert.ok(Math.abs(rider[1] - (SIDE / 2 + 0.1 - 0.72)) < 0.08, `the rider over the top fell with it (to ${rider[1].toFixed(3)})`);
  assert.ok(Math.abs(rider[4] - (SIDE / 2 + 0.1 - 0.72)) < 0.08, 'and its neighbour by as much: the outcrop is not torn');
  assert.deepEqual([rider[6], rider[7], rider[8]], [40, 0, 40], 'a point with no rock within reach stays');
  assert.equal(res.moved, 2);
});

test('a node\'s primitives reshaped together are one surface: no crack at their seam, the crest crowned across it, each triangle tagged with its primitive', () => {
  // the cube's top face is the second primitive (tag 1): alone, each would hold its seam (the top's rim) still
  const c = cube(), tags = new Uint8Array(c.index.length / 3);
  c.faces.forEach((f, i) => { if (f.n[1] === 1) tags.fill(1, i * 2, i * 2 + 2); });
  const r = reshapeRock({ ...c, tags }, { edge: 0.5, crown: [1.2, 0.4] });
  assert.equal(r.tags.length, r.index.length / 3, 'one tag a triangle');
  assert.ok(edges(r).every((e) => e.n === 2), 'closed: the primitives still meet without a crack');
  const ys = (tag) => { const o = []; for (let t = 0; t < r.tags.length; t++) if (r.tags[t] === tag) for (let e = 0; e < 3; e++) o.push(at(r, r.index[t * 3 + e])[1]); return o; };
  assert.ok(Math.max(...ys(0), ...ys(1)) < SIDE / 2 - 0.5, 'the rim where the top meets the sides was crowned too');
  assert.ok(Math.min(...ys(1)) > 0.5, 'the top\'s triangles are still the top\'s');
});
