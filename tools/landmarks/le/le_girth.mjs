// What a rope finds to go round, high on Le-Koro's giants, in the plan's own frame (le_plan.py): each trunk's outline at every half metre
// up to where it forks, and round its branches the outlines cut square to them. Run again when the giants or their places change.
//   node --no-warnings tools/landmarks/le/le_girth.mjs   -> tools/landmarks/le/le_girth.json
import { writeFileSync } from 'node:fs';
import { gather } from '../../matanui/drawn.mjs';

const { tris, own, names, centre } = await gather({ site: 'le_koro' }, /card|_solid$/i, true), Y0 = 28.69, LOW = -2, HIGH = 16, STEP = 0.5;
const trees = new Map(), r2 = (v) => +v.toFixed(2);
for (let t = 0; t < own.length; t++) {
  const n = names[own[t]];
  if (!/giant_lk.*bark/.test(n.name)) continue;
  const at = [n.p.x - centre[0], centre[1] - n.p.z], key = at.map((v) => v.toFixed(1)).join(' '), e = trees.get(key) || { at: at.map(r2), tri: [] };
  trees.set(key, e);
  const p = [0, 3, 6].map((o) => [tris[t * 9 + o] - centre[0], centre[1] - tris[t * 9 + o + 2], tris[t * 9 + o + 1] - Y0]);
  if (Math.max(p[0][2], p[1][2], p[2][2]) > LOW - 1 && Math.min(p[0][2], p[1][2], p[2][2]) < HIGH + 2) e.tri.push(p);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The outlines a plane (a point of it, its normal) cuts from a tree: lists of points on it, a list for each round that closes. */
function slice(tri, o, n) {
  const u = unit(Math.abs(n[2]) > 0.9 ? cross([0, 1, 0], n) : cross([0, 0, 1], n)), v = cross(n, u), k = dot(o, n), id = new Map(), up = [], pts = [];
  const root = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const no = (q) => { const c = [dot(q, u), dot(q, v)], s = `${Math.round(c[0] * 200)} ${Math.round(c[1] * 200)}`; if (!id.has(s)) { id.set(s, up.length); up.push(up.length); pts.push(c); } return id.get(s); };
  for (const p of tri) {
    const d = p.map((q) => dot(q, n) - k), s = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (d[i] < 0 !== d[j] < 0) { const f = d[i] / (d[i] - d[j]); s.push(p[i].map((c, x) => c + (p[j][x] - c) * f)); } }
    if (s.length === 2) up[root(no(s[0]))] = root(no(s[1]));
  }
  const out = new Map();
  pts.forEach((c, i) => { const r = root(i); if (!out.has(r)) out.set(r, []); out.get(r).push(c); });
  return [...out.values()].filter((l) => l.length > 4).map((l) => hull(l).map((c) => [0, 1, 2].map((x) => n[x] * k + u[x] * c[0] + v[x] * c[1])));
}
/** The rope's way round a set of points: their convex outline. */
function hull(l) {
  const p = l.sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const o = []; for (const c of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (c[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (c[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(c); } return o.slice(0, -1); };
  return [...half(p), ...half([...p].reverse())];
}
const mid = (l) => [0, 1, 2].map((x) => l.reduce((a, q) => a + q[x], 0) / l.length), far = (l, c) => Math.max(...l.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])));
const list = [...trees.values()].map(({ at, tri }) => {
  const cut = {}, limb = [];
  let fork = null;
  for (let h = LOW; h <= HIGH && fork === null; h += STEP) { const l = slice(tri, [0, 0, h], [0, 0, 1]); if (l.length > 1) fork = h; else if (l.length) cut[h] = l[0].map((q) => [r2(q[0]), r2(q[1])]); }
  // each way round, two and a half to five and a half metres out: an upright cut finds the branches there, a second one farther out the way they go
  if (fork !== null) for (let a = 0; a < 24; a++) for (const out of [2.6, 3.2, 3.8, 4.4, 5.0, 5.6]) {
    const w = [Math.cos(a * Math.PI / 12), Math.sin(a * Math.PI / 12), 0], o = (d) => [at[0] + w[0] * d, at[1] + w[1] * d, 0];
    const near = (l, c, r) => l.map((q) => [q, mid(q)]).filter(([, m]) => Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]) < r).sort((p, q) => Math.hypot(...p[1].map((v, x) => v - c[x])) - Math.hypot(...q[1].map((v, x) => v - c[x])))[0];
    const l0 = slice(tri, o(out), w), l1 = slice(tri, o(out + 0.5), w);
    for (const q of l0) {
      const c = mid(q), side = Math.abs((c[0] - at[0]) * w[1] - (c[1] - at[1]) * w[0]);
      if (side > 0.45 || c[2] < fork - 2 || c[2] > HIGH || far(q, c) > 2) continue;
      const next = near(l1, c, 1.3);
      if (!next) continue;
      const way = unit(next[1].map((v, x) => v - c[x])), s = near(slice(tri, c, way), c, 0.5);
      if (!s || far(s[0], s[1]) > 1.6 || far(s[0], s[1]) < 0.3) continue;
      if (!limb.some((e) => Math.hypot(...e.at.map((v, x) => v - s[1][x])) < 0.5)) limb.push({ at: s[1].map(r2), way: way.map((v) => +v.toFixed(3)), ring: s[0].map((p) => p.map(r2)) });
    }
  }
  return { at, fork, cut, limb };
});
writeFileSync(new URL('le_girth.json', import.meta.url), `${JSON.stringify(list)}\n`);
for (const e of list) console.log(e.at.join(' '), '| forks at', e.fork, '|', e.limb.map((l) => `${Math.round(Math.atan2(l.at[1] - e.at[1], l.at[0] - e.at[0]) * 57.3)}deg z${l.at[2].toFixed(1)}`).join(', '));
