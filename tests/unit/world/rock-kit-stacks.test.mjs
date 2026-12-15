// The rocks kit's pinnacles (assets/world/kits/rocks.glb `spire_a`, `spire_b`; tools/matanui/kits/kit_rocks.py
// stack()): Po-Wahi's hoodoos and Onu-Wahi's crags, 182 on the island, each a stack of stones. Up to the corrective
// pass the stones did not meet: spire_a's top stone floated 0.32 m over the one under it, spire_b's 0.2 m, and at the
// mid level (lod2) spire_b's middle stone hung a metre over its foot. Each level rolled its own random stones, so a
// stone changed size from one level to the next, and every stone over the foot was shaded as if it lay in the ground
// (the contact shadow over all of it), drawn dark over a pale foot - from the chase camera, dark blocks floating in a
// column (the owner's "artificial blocks"). A level's stones are read welded by position: each connected piece is one
// stone, ordered from the foot up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKit } from '../../../src/js/world/propsData.js';

// (ROCKS_KIT: another rocks.glb to check, as a rebuilt kit is before it is installed; the shipped one otherwise)
const KIT = () => parseKit(new Uint8Array(readFileSync(process.env.ROCKS_KIT || new URL('../../../assets/world/kits/rocks.glb', import.meta.url))));
const STACKS = ['spire_a', 'spire_b'];
const LEVELS = [0, 1, 2];            // (the far level, lod3, is one tapering pinnacle: no stones to stack)
const REST = 0.25;                   // a stone sits into the one under it over at least this share of its foot
const SAME = 0.1;                    // a stone's height at every level within this share of its finest level's
const SHADE = 0.1;                   // a stone over the foot no darker on average than the foot over its contact band

/**
 * The stones of one level: its triangles split into pieces connected by shared corners (welded by position), from
 * the lowest up. Each: its triangles (three [x, y, z] corners), the box round it, and its corners' shades (COLOR_0's
 * red, 0..1: the baked shade; the stone's colour is the ground's) with their heights.
 */
function stones(parts) {
  const pos = [], tris = [], shade = [];
  for (const p of parts) {
    const base = pos.length;
    for (let i = 0; i < p.position.length; i += 3) pos.push([p.position[i], p.position[i + 1], p.position[i + 2]]);
    for (let i = 0; i < p.position.length / 3; i++) shade.push(p.color[i * 4] / 255);
    for (let t = 0; t < p.index.length; t += 3) tris.push([base + p.index[t], base + p.index[t + 1], base + p.index[t + 2]]);
  }
  const ids = new Map(), id = pos.map((v) => { const k = v.join(','); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const up = [...Array(ids.size).keys()], root = (a) => (up[a] === a ? a : (up[a] = root(up[a])));
  for (const [a, b, c] of tris) { up[root(id[a])] = root(id[b]); up[root(id[b])] = root(id[c]); }
  const by = new Map();
  for (const t of tris) {
    const r = root(id[t[0]]);
    const s = by.get(r) || { tris: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], shades: [] };
    s.tris.push(t.map((i) => pos[i]));
    for (const i of t) for (let k = 0; k < 3; k++) { s.lo[k] = Math.min(s.lo[k], pos[i][k]); s.hi[k] = Math.max(s.hi[k], pos[i][k]); }
    by.set(r, s);
  }
  pos.forEach((v, i) => { const s = by.get(root(id[i])); if (s) s.shades.push([v[1], shade[i]]); });
  return [...by.values()].sort((a, b) => a.lo[1] - b.lo[1]);
}

/** Where the vertical line at (x, z) meets a stone's surface: its lowest and highest crossing, or null. */
function crossing(stone, x, z) {
  let lo = Infinity, hi = -Infinity;
  for (const [a, b, c] of stone.tris) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;                          // a face seen edge on from above
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
    const y = u * a[1] + v * b[1] + (1 - u - v) * c[1];
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return lo === Infinity ? null : { lo, hi };
}

/**
 * How much of a stone's foot sits into the stone under it: of the points of a 6 cm grid under the stone, the share
 * where the stone under it reaches up to its underside or into it (no air between them there).
 */
function restShare(upper, lower) {
  let foot = 0, rests = 0;
  for (let x = upper.lo[0]; x <= upper.hi[0]; x += 0.06) {
    for (let z = upper.lo[2]; z <= upper.hi[2]; z += 0.06) {
      const u = crossing(upper, x, z);
      if (!u) continue;
      foot++;
      const l = crossing(lower, x, z);
      if (l && l.hi >= u.lo) rests++;
    }
  }
  return foot ? rests / foot : 0;
}

test('a spire\'s stones rest in one another at every level: each over the foot sits into the one under it over a quarter of its foot or more', () => {
  const kit = KIT(), bad = [];
  for (const name of STACKS) {
    for (const l of LEVELS) {
      const s = stones(kit.get(name).lods[l]);
      for (let k = 1; k < s.length; k++) {
        const share = restShare(s[k], s[k - 1]);
        if (share < REST) bad.push(`${name} lod${l} stone ${k}: ${(share * 100).toFixed(0)}% of its foot on the one under it (its foot at ${s[k].lo[1].toFixed(2)} m, that one's top ${s[k - 1].hi[1].toFixed(2)} m)`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('a spire is the same stones at every level: as many, each as tall as at its finest level and standing where it does', () => {
  const kit = KIT(), bad = [];
  for (const name of STACKS) {
    const fine = stones(kit.get(name).lods[0]);
    for (const l of LEVELS.slice(1)) {
      const s = stones(kit.get(name).lods[l]);
      if (s.length !== fine.length) { bad.push(`${name} lod${l}: ${s.length} stones, ${fine.length} at lod0`); continue; }
      s.forEach((st, k) => {
        const h = st.hi[1] - st.lo[1], h0 = fine[k].hi[1] - fine[k].lo[1];
        if (Math.abs(h - h0) > SAME * h0) bad.push(`${name} lod${l} stone ${k}: ${h.toFixed(2)} m tall, ${h0.toFixed(2)} m at lod0`);
        const mid = (b) => [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2];
        const off = Math.hypot(...mid(st).map((v, i) => v - mid(fine[k])[i]));
        if (off > 0.25) bad.push(`${name} lod${l} stone ${k}: its middle ${off.toFixed(2)} m from lod0's`);
      });
    }
  }
  assert.deepEqual(bad, []);
});

test('a spire\'s upper stones are not shaded as if buried: where each shows over the stone under it, on average no darker than its foot over the foot\'s contact band', () => {
  const kit = KIT(), bad = [];
  for (const name of STACKS) {
    const s = stones(kit.get(name).lods[0]);
    const mean = (rows) => rows.reduce((t, [, v]) => t + v, 0) / rows.length;
    const foot = mean(s[0].shades.filter(([y]) => y > 1.0));
    s.slice(1).forEach((st, k) => {
      // (its corners over the top of the stone under it: what shows of it; its seam's own contact shadow is in there)
      const m = mean(st.shades.filter(([y]) => y > s[k].hi[1]));
      if (!(m >= foot - SHADE)) bad.push(`${name} stone ${k + 1}: shade ${m.toFixed(2)} where it shows, against the foot's ${foot.toFixed(2)}`);
    });
  }
  assert.deepEqual(bad, []);
});
