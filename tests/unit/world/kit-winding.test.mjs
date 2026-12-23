// The props kits built by tools/matanui/kits (rocks, ta, ga, ko, le): what a camera sees of a solid model is its
// outside. Up to the corrective pass the kits' shared builders, shapes.tube and kitlib.spike, wound their faces to
// look INTO the model. The game draws a solid one-sided (its front faces, counter-clockwise seen from the camera), so a
// trunk, a log, a stump or a basalt column showed only the inside of its far wall, lit from the wrong side and in its
// own shadow: Ta-Wahi's 76 basalt column clusters drew as black boxes (production/qa/evidence/corrective/rocks/
// ta-formation), and its charred trees, logs and stumps, Ga-Wahi's bamboo and the spires' far level were inside out.
// Each level of each model is looked at from nine directions (eight round it, a little from above, and one straight
// down) by a grid of rays from outside it: the first solid face a ray meets must be turned toward it. Leaves and cards
// are left out: the game draws them from both sides (propsData.js CROWN_LIT).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKit, CROWN_LIT } from '../../../src/js/world/propsData.js';

const KITS = ['rocks'];                                       // (the first build's plants, kits ta, ga, ko and le, went in 0.52.0: nothing drew them)
// (KITS_DIR: another folder of kits to check, as rebuilt kits are before they are installed; the shipped ones otherwise)
const DIR = process.env.KITS_DIR ? new URL(`file://${process.env.KITS_DIR.replace(/\/?$/, '/')}`) : new URL('../../../assets/world/kits/', import.meta.url);
const FACING = 0.95;      // of the rays that meet a level, at least this share meet a face turned toward them first
const GRID = 24;          // rays across a view, each way
const LEAST = 12;         // a level met by fewer rays than this from every side is too thin to judge (none is, today)

const kit = (name) => parseKit(new Uint8Array(readFileSync(new URL(`${name}.glb`, DIR))));

/** The solid triangles of a level (three [x, y, z] corners each), leaves and cards left out. */
function solids(parts) {
  const out = [];
  for (const p of parts) {
    if (CROWN_LIT.has(p.material)) continue;
    const P = p.position, I = p.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      out.push([0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]));
    }
  }
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

/** The nine directions a level is looked at along: eight round it, 20 degrees down, and straight down. */
const VIEWS = [...Array(8).keys()].map((i) => {
  const a = (i / 8) * Math.PI * 2, down = (20 * Math.PI) / 180;
  return unit([Math.sin(a) * Math.cos(down), -Math.sin(down), Math.cos(a) * Math.cos(down)]);
}).concat([[0, -1, 0]]);

/**
 * Looks at a level's triangles along `d` with a GRID x GRID grid of parallel rays over its outline: how many rays
 * meet it, and how many of those meet first a face wound counter-clockwise as seen from the ray (the side the game
 * draws). Triangles are binned by their outline across the view, so each ray tries only those that may lie on it.
 */
function look(tris, d) {
  const u = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const t of tris) for (const c of t) {
    const a = dot(c, u), b = dot(c, v);
    u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b);
  }
  const su = (u1 - u0) / GRID, sv = (v1 - v0) / GRID;
  const bins = Array.from({ length: GRID * GRID }, () => []);
  tris.forEach((t, k) => {
    const a = t.map((c) => dot(c, u)), b = t.map((c) => dot(c, v));
    const i0 = Math.max(0, Math.floor((Math.min(...a) - u0) / su - 0.5)), i1 = Math.min(GRID - 1, Math.ceil((Math.max(...a) - u0) / su - 0.5));
    const j0 = Math.max(0, Math.floor((Math.min(...b) - v0) / sv - 0.5)), j1 = Math.min(GRID - 1, Math.ceil((Math.max(...b) - v0) / sv - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bins[j * GRID + i].push(k);
  });
  let met = 0, facing = 0;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const pu = u0 + (i + 0.5) * su, pv = v0 + (j + 0.5) * sv;
      const o = [u[0] * pu + v[0] * pv - d[0] * 1e3, u[1] * pu + v[1] * pv - d[1] * 1e3, u[2] * pu + v[2] * pv - d[2] * 1e3];
      let near = Infinity, front = false;
      for (const k of bins[j * GRID + i]) {
        const [a, b, c] = tris[k];
        const e1 = sub(b, a), e2 = sub(c, a), p = cross(d, e2), det = dot(e1, p);
        if (Math.abs(det) < 1e-12) continue;                     // (seen edge on)
        const s = sub(o, a), w = dot(s, p) / det;
        if (w < 0 || w > 1) continue;
        const q = cross(s, e1), x = dot(d, q) / det;
        if (x < 0 || w + x > 1) continue;
        const dist = dot(e2, q) / det;
        if (dist > 0 && dist < near) { near = dist; front = dot(cross(e1, e2), d) < 0; }
      }
      if (near < Infinity) { met++; if (front) facing++; }
    }
  }
  return { met, facing };
}

test('every solid model of the props kits is seen by its outside from every side at every level', () => {
  const inside = [];
  let levels = 0;
  for (const name of KITS) {
    for (const [model, { lods }] of kit(name)) {
      lods.forEach((parts, lod) => {
        const tris = solids(parts || []);
        if (!tris.length) return;
        let met = 0, facing = 0;
        for (const d of VIEWS) { const r = look(tris, d); met += r.met; facing += r.facing; }
        if (met < LEAST) return;
        levels++;
        if (facing / met < FACING) inside.push(`${name}/${model} lod${lod}: ${((100 * facing) / met).toFixed(0)}% of ${met} rays meet its outside first`);
      });
    }
  }
  assert.ok(levels >= 30, `${levels} levels judged: the kits were not read`);
  assert.deepEqual(inside, [], 'model levels seen by the inside of their far faces');
});

test('Ta-Wahi\'s basalt columns are seen by their outside from the chase camera\'s height', () => {
  // the case the owner saw: a cluster from 20 degrees above the horizon, all round
  const tris = solids(kit('rocks').get('columns_a').lods[0]);
  const r = VIEWS.slice(0, 8).map((d) => look(tris, d)).reduce((s, x) => ({ met: s.met + x.met, facing: s.facing + x.facing }), { met: 0, facing: 0 });
  assert.ok(r.met > 500, `the cluster met by ${r.met} rays`);
  assert.ok(r.facing / r.met >= FACING, `${((100 * r.facing) / r.met).toFixed(0)}% of the rays meet a column's outside first`);
});
