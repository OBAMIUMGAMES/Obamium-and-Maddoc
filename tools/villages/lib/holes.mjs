/**
 * The faces a model leaves out of its shapes (tools/villages/README.md, "Collision"). A model made for the eye often
 * has no face under a box (a roof slab, a lintel, a stair's step, a wall's foot) and none on top of one another sits on
 * (a seat's block under its capstone), as they are taken to be hidden: under a roof over a room they are not. The
 * collision reads a column's solids from the faces it meets going down (a top enters a solid, an underside leaves it),
 * so a roof with no underside fills the room under it to the ground, a block with an underside and no top is lost, and
 * from inside the room the roof is not drawn. `closeHoles` gives back the missing faces.
 */
import { ShapeUtils, Vector2 } from 'three';

/**
 * A shape's flat holes, closed: the triangles of every hole that is a flat loop of open edges with the shape going up
 * from it (a face left out under it: `under`, the closing triangles facing down) or down from it (a face left out on
 * top, where another shape covers it - a seat's block under its capstone: `over`, facing up). An open edge is a
 * triangle's edge that no triangle runs the other way (vertices welded by position, `weld` m); the open edges join in
 * loops. A loop is a hole when it is flat (within `flat` m) and the triangles along it are on one side of it (a cloth's
 * edge is level with it: not closed). Loops at one height inside one another are one face with holes, even-odd: a
 * ring's inside stays open. A loop that cannot be filled as a plain polygon (one that crosses itself) is left (`bad`).
 * @param {Float32Array} position xyz
 * @param {Uint32Array} index triangles (counter-clockwise seen from outside, glTF's front)
 * @param {{flat?:number, weld?:number}} [o]
 * @returns {{under:{position:Float32Array, index:Uint32Array}, over:{position:Float32Array, index:Uint32Array},
 *   loops:number, bad:number}} the closing triangles, their own vertices; `loops` the holes closed
 */
export function closeHoles(position, index, o = {}) {
  const flat = o.flat ?? 0.01, weld = o.weld ?? 1e-3;
  const nv = position.length / 3;
  const ids = new Map(), wid = new Int32Array(nv), rep = [];
  for (let v = 0; v < nv; v++) {
    const k = `${Math.round(position[v * 3] / weld)},${Math.round(position[v * 3 + 1] / weld)},${Math.round(position[v * 3 + 2] / weld)}`;
    let w = ids.get(k);
    if (w === undefined) { w = rep.length; ids.set(k, w); rep.push(v); }
    wid[v] = w;
  }
  const W = rep.length, X = (w) => position[rep[w] * 3], Y = (w) => position[rep[w] * 3 + 1], Z = (w) => position[rep[w] * 3 + 2];
  // the directed edges, each with how often it is run and the far corner of a triangle that runs it
  const runs = new Map(), far = new Map();
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = wid[index[t + e]], b = wid[index[t + (e + 1) % 3]], c = wid[index[t + (e + 2) % 3]];
    if (a === b || b === c || a === c) continue;
    const k = a * W + b;
    runs.set(k, (runs.get(k) || 0) + 1);
    if (!far.has(k)) far.set(k, c);
  }
  // the open edges (run more often one way than the other), by their first corner
  const out = new Map();
  for (const [k, n] of runs) {
    const a = Math.floor(k / W), b = k - a * W, open = n - (runs.get(b * W + a) || 0);
    for (let i = 0; i < open; i++) (out.get(a) || out.set(a, []).get(a)).push({ a, b, c: far.get(k), used: false });
  }
  // loops
  const loops = [];
  for (const list of out.values()) for (const e0 of list) {
    if (e0.used) continue;
    const edges = [e0];
    e0.used = true;
    let at = e0.b, closed = at === e0.a;
    while (!closed) {
      const nx = (out.get(at) || []).find((f) => !f.used);
      if (!nx) break;
      nx.used = true; edges.push(nx); at = nx.b; closed = at === e0.a;
    }
    if (closed) loops.push(edges);
  }
  // the flat ones with the shape on one side of them, by side and height
  const levels = new Map();
  for (const edges of loops) {
    let lo = Infinity, hi = -Infinity, above = 0, below = 0;
    for (const e of edges) { lo = Math.min(lo, Y(e.a)); hi = Math.max(hi, Y(e.a)); }
    if (hi - lo > flat) continue;
    for (const e of edges) { if (Y(e.c) > hi + flat) above++; else if (Y(e.c) < lo - flat) below++; }
    const side = above >= edges.length * 0.75 ? 'under' : below >= edges.length * 0.75 ? 'over' : null;
    if (!side) continue;
    const y = (lo + hi) / 2, key = Math.round(y / flat);
    const ring = edges.map((e) => new Vector2(X(e.a), Z(e.a)));
    const at = (q) => levels.get(`${side}${q}`);
    let lv = at(key) || at(key - 1) || at(key + 1);
    if (!lv) { lv = { side, y, rings: [] }; levels.set(`${side}${key}`, lv); }
    lv.rings.push(ring);
  }
  const mesh = { under: { P: [], I: [] }, over: { P: [], I: [] } };
  let closedLoops = 0, bad = 0;
  for (const { side, y, rings } of levels.values()) {
    const { P, I } = mesh[side], down = side === 'under';
    // how deep each ring sits inside the others (even: a face's outline, odd: a hole in one)
    const depth = rings.map((r, i) => rings.reduce((d, s, j) => d + (j !== i && inside(r[0], s) ? 1 : 0), 0));
    for (let i = 0; i < rings.length; i++) {
      if (depth[i] % 2) continue;
      const holes = rings.filter((s, j) => depth[j] === depth[i] + 1 && inside(s[0], rings[i]));
      let faces;
      try { faces = ShapeUtils.triangulateShape(rings[i].map((v) => v.clone()), holes.map((h) => h.map((v) => v.clone()))); } catch { faces = []; }
      const pts = [rings[i], ...holes].flat();
      const want = Math.abs(ShapeUtils.area(rings[i])) - holes.reduce((s, h) => s + Math.abs(ShapeUtils.area(h)), 0);
      let got = 0;
      for (const [a, b, c] of faces) got += Math.abs((pts[b].x - pts[a].x) * (pts[c].y - pts[a].y) - (pts[c].x - pts[a].x) * (pts[b].y - pts[a].y)) / 2;
      if (!(want > 0) || Math.abs(got - want) > want * 0.01 + 1e-6) { bad += 1 + holes.length; continue; }
      closedLoops += 1 + holes.length;
      for (const [a, b, c] of faces) {
        // the normal's y, (b - a) x (c - a): below zero facing down
        const ny = (pts[b].y - pts[a].y) * (pts[c].x - pts[a].x) - (pts[b].x - pts[a].x) * (pts[c].y - pts[a].y);
        const tri = (ny > 0) === down ? [a, c, b] : [a, b, c];
        for (const v of tri) { I.push(P.length / 3); P.push(pts[v].x, y, pts[v].y); }
      }
    }
  }
  const pack = ({ P, I }) => ({ position: Float32Array.from(P), index: Uint32Array.from(I) });
  return { under: pack(mesh.under), over: pack(mesh.over), loops: closedLoops, bad };
}

/** The faces left out under a shape, closed (closeHoles' `under`, with its counts). */
export function bottomCaps(position, index, o = {}) {
  const c = closeHoles(position, index, o);
  return { ...c.under, loops: c.loops, bad: c.bad };
}

/** Whether point p is inside the ring (even-odd). */
function inside(p, ring) {
  let k = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) k = !k;
  }
  return k;
}
