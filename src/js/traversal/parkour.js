/**
 * PARKOUR AT RUN TIME (docs/TRAVERSAL_SYSTEM.md): a few clips (tools/parkour/, the PK_* of a fighter's library), each
 * fitted to whatever stands in his way.
 *
 *   Placed     MOTION WARPING. A clip laid over the real place: its root goes where the clip's does, plus an offset that
 *              runs smoothly from key to key - where he really set off, where the obstacle's top really is as his hands
 *              or feet come onto it, where it really ends, how high the ground beyond it is.
 *   contacts   which hand or foot is planted when, and where on the real surface under it.
 *   Limbs      PROCEDURAL IK (limbIk.js) after the clips are blended: planted hands and feet are brought to their real
 *              places and held there, feet that swing over something are lifted clear of it, a climber's hands and feet
 *              are set on the rock itself.
 *   gait       which moment of the run has the feet as they are now: a run goes into a clip, and out of it, in step.
 *
 * Units: clips in rig units (x `s` = metres), everything else in metres. In a clip: +z ahead, +x his left, z = 0 the
 * near face of what he goes over (or the wall), y = 0 the ground he comes from.
 */
import * as THREE from 'three';
import { rootAt } from './clips.js';
import { LimbIk, LIMB_KEYS } from './limbIk.js';
import { clamp, clamp01, smooth } from './kit.js';

const _r = { x: 0, y: 0, z: 0 }, _r2 = { x: 0, y: 0, z: 0 }, _o = { x: 0, y: 0, z: 0 }, _p = { x: 0, y: 0, z: 0 }, _p2 = { x: 0, y: 0, z: 0 };

// ================================================================= what is under a point
/**
 * The top of what stands at (x, z) - the ground, a rock, a deck, an obstacle - for a hand or a foot about height `y`:
 * nothing that begins over `y` counts, and no deck more than `up` over it.
 */
export function surfaceTop(g, x, z, y, up = 0.4) {
  const h = g.height(x, z, y + up - g.c.stepUp), o = g.obstacleTop(x, z, y);
  return o > h ? o : h;
}

// ================================================================= a clip over the real place
export class Placed {
  /**
   * @param {string} clip its name (the channel it plays on)
   * @param {object} m its metadata
   * @param {number} s metres in a rig unit
   * @param {{x:number, y:number, z:number, facing:number}} at where the clip's origin is, and which way it goes
   */
  constructor(clip, m, s, at) {
    this.clip = clip; this.m = m; this.s = s;
    this.x = at.x; this.y = at.y; this.z = at.z; this.facing = at.facing;
    this.fx = Math.sin(at.facing); this.fz = Math.cos(at.facing);
    /** The offsets (m, in the clip's frame) at their times: t, x, y, z each. */
    this.keys = [];
    /** rad he still has to turn into the clip's line at `turn0`, gone by `turn1` (clip seconds). */
    this.turn = 0; this.turn0 = 0; this.turn1 = 0;
    this.plants = [];
    /** Where the clip is now (s). */
    this.t = 0;
  }

  /** At clip time `t` he is (x, y, z) m off where the clip has him (in time order). */
  key(t, x, y, z) {
    const K = this.keys, n = K.length;
    if (n && t <= K[n - 1][0] + 1e-3) t = K[n - 1][0] + 1e-3;
    K.push([t, x, y, z]);
    return this;
  }
  /** ... he is AT the place (x, y, z) of the world. */
  keyAt(t, x, y, z) {
    const r = rootAt(this.m, t, _r), dx = x - this.x, dz = z - this.z;
    return this.key(t, dx * this.fz - dz * this.fx - r.x * this.s, y - this.y - r.y * this.s, dx * this.fx + dz * this.fz - r.z * this.s);
  }

  /** The offset at clip time t: the keys', and (`even`, 60 a second from `even0`) what evens out his way over an obstacle. */
  offset(t, out) {
    this.keyed(t, out);
    const E = this.even;
    if (E) { const k = clamp((t - this.even0) * 60, 0, E.length - 1), i = Math.min(E.length - 2, Math.floor(k)); out.z += E[i] + (E[i + 1] - E[i]) * (k - i); }
    return out;
  }
  /** Through the keys: a monotone cubic (no overshoot, no stop at a key passed through). */
  keyed(t, out) {
    const K = this.keys, n = K.length;
    if (!n) { out.x = out.y = out.z = 0; return out; }
    if (n === 1 || t <= K[0][0]) { out.x = K[0][1]; out.y = K[0][2]; out.z = K[0][3]; return out; }
    if (t >= K[n - 1][0]) { const k = K[n - 1]; out.x = k[1]; out.y = k[2]; out.z = k[3]; return out; }
    let i = 0;
    while (t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], h = b[0] - a[0], u = (t - a[0]) / h;
    const h1 = u * u * (3 - 2 * u), h2 = u * (1 - u) * (1 - u), h3 = u * u * (u - 1);
    for (let c = 1; c < 4; c++) {
      const v = a[c] + (b[c] - a[c]) * h1 + h * (h2 * slope(K, i, c) + h3 * slope(K, i + 1, c));
      if (c === 1) out.x = v; else if (c === 2) out.y = v; else out.z = v;
    }
    return out;
  }

  /** Where the body is at clip time t (world). */
  body(t, out) {
    const r = rootAt(this.m, t, _r), o = this.offset(t, _o), X = r.x * this.s + o.x, Z = r.z * this.s + o.z;
    out.x = this.x + this.fx * Z + this.fz * X; out.y = this.y + r.y * this.s + o.y; out.z = this.z + this.fz * Z - this.fx * X;
    return out;
  }
  /** What is left of his turn into the clip's line at t (rad). */
  left(t) { return this.turn ? this.turn * (1 - smooth(this.turn0, this.turn1, t)) : 0; }
  /** Which way he faces at clip time t. */
  yaw(t) { return this.facing + this.left(t) + yawAt(this.m, t); }
  /** Where a point of the clip (rig units) is carried to by the body as it stands at clip time t (world). */
  carry(x, y, z, t, out) {
    const r = rootAt(this.m, t, _r2), X = (x - r.x) * this.s, Y = (y - r.y) * this.s, Z = (z - r.z) * this.s;
    const f = this.facing + this.left(t), c = Math.cos(f), n = Math.sin(f);
    this.body(t, out);
    out.x += n * Z + c * X; out.y += Y; out.z += c * Z - n * X;
    return out;
  }
  /** How far ahead (m) he goes from clip time a to b as placed, and how far the clip itself does. */
  travel(a, b) { const z0 = rootAt(this.m, a, _r).z * this.s + this.offset(a, _o).z; return rootAt(this.m, b, _r).z * this.s + this.offset(b, _o).z - z0; }

  /**
   * The clip's contacts on the real surfaces. `place(c)`: where contact c = [limb, t0, t1, x, y, z] goes, in the clip's
   * frame in metres {x, y, z} (null: it is left out); it is then set on the top of what really is there, if that is
   * within `most` m of that height (or, near by along his line, somewhere that is).
   */
  plant(g, most, place, after = -Infinity) {
    this.plants = [];
    for (const c of this.m.contacts || []) {
      if (c[2] <= after) continue;
      const q = place(c);
      if (!q) continue;
      const X = { x: this.x + this.fx * q.z + this.fz * q.x, y: this.y + q.y, z: this.z + this.fz * q.z - this.fx * q.x };
      if (!q.fixed) {
        const yc = X.y, step = most * 0.2;
        let top = surfaceTop(g, X.x, X.z, yc + most), best = Math.abs(top - yc), dx = 0;
        if (!(best <= most * 0.35)) {
          for (let k = 1; k <= 4; k++) for (const sg of [1, -1]) {
            const d = sg * k * step, tt = surfaceTop(g, X.x + this.fx * d, X.z + this.fz * d, yc + most), e = Math.abs(tt - yc) + 0.1 * k * step;
            if (e < best - 0.01 || !(best <= Infinity)) { best = e; top = tt; dx = d; }
          }
        }
        if (!(best <= most)) continue;                                     // (nothing there to hold: the clip's own hand)
        X.x += this.fx * dx; X.z += this.fz * dx; X.y = top;
      }
      this.plants.push({ limb: c[0], t0: c[1], t1: c[2], x: c[3], y: c[4], z: c[5], X });
    }
    return this.plants;
  }
}
/** The slope of keyed value c at key i (Fritsch-Carlson: none at an end or a turn). */
function slope(K, i, c) {
  if (i === 0 || i === K.length - 1) return 0;
  const a = (K[i][c] - K[i - 1][c]) / (K[i][0] - K[i - 1][0]), b = (K[i + 1][c] - K[i][c]) / (K[i + 1][0] - K[i][0]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}
/** The way a clip has turned him at t (rad). */
export function yawAt(m, t) {
  const Y = m.yaw;
  if (!Y) return 0;
  const k = clamp((t / m.duration) * (Y.length - 1), 0, Y.length - 1), i = Math.min(Y.length - 2, Math.floor(k));
  return Y[i] + (Y[i + 1] - Y[i]) * (k - i);
}
/** How fast a clip's root goes ahead at t (rig units / s). */
export function speedAt(m, t, w = 0.08) {
  const a = Math.max(0, t - w), b = Math.min(m.duration, t + w), z = rootAt(m, a, _r).z;
  return (rootAt(m, b, _r).z - z) / Math.max(1e-3, b - a);
}
/** The clip time in [a, b] at which its root has come to z (rig units), going ahead. */
export function timeAtZ(m, z, a, b) {
  if (rootAt(m, a, _r).z >= z) return a;
  if (rootAt(m, b, _r).z <= z) return b;
  for (let i = 0; i < 20; i++) { const k = (a + b) / 2; if (rootAt(m, k, _r).z < z) a = k; else b = k; }
  return (a + b) / 2;
}

// ================================================================= in step
/** How a clip's feet stand to each other at t: (left - right) ahead, and in height. */
function stepsAt(m, t, out) {
  const S = m.steps, n = S.length / 2, k = clamp((t / m.duration) * (n - 1), 0, n - 1), i = Math.min(n - 2, Math.floor(k)), f = k - i;
  out.x = S[i * 2] + (S[i * 2 + 2] - S[i * 2]) * f; out.y = S[i * 2 + 1] + (S[i * 2 + 3] - S[i * 2 + 1]) * f;
  return out;
}
/** The feet's difference as the bones are posed now, in the body's own frame (rig units). */
const LEGS = [['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']];
const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _qa = new THREE.Quaternion();
function feetNow(bones, quat, out) {
  for (let i = 0; i < 2; i++) {
    const at = i ? _vb : _va;
    at.set(0, 0, 0); _qa.copy(quat('Hips'));
    const L = LEGS[i];
    at.add(_vc.copy(bones[L[0]].position).applyQuaternion(_qa)); _qa.multiply(quat(L[0]));
    at.add(_vc.copy(bones[L[1]].position).applyQuaternion(_qa)); _qa.multiply(quat(L[1]));
    at.add(_vc.copy(bones[L[2]].position).applyQuaternion(_qa));
  }
  out.x = _va.z - _vb.z; out.y = _va.y - _vb.y;
  return out;
}
const _vc = new THREE.Vector3();

/** Whether this fighter's bones are here to be read (a test bench has none). */
const posable = (inst) => !!(inst.bones && inst.bones.Hips && inst.bones.LeftFoot && inst.bones.RightFoot);

/** A gait clip's feet round its cycle (once per clip): 24 moments of (ahead, height). */
function gaitFeet(inst, action) {
  const clip = action.getClip ? action.getClip() : null;
  if (!clip) return null;
  if (clip._feet) return clip._feet;
  const tracks = {}, names = new Set(['Hips', ...LEGS[0], ...LEGS[1]]);
  for (const t of clip.tracks) { const k = /^(?:.*\.)?(?:mixamorig:?)?(\w+)\.quaternion$/.exec(t.name); if (k && names.has(k[1])) tracks[k[1]] = t.createInterpolant(); }
  if (!tracks.Hips) return null;
  const N = 24, F = new Float32Array(N * 2), q = {}, b = inst.bones;
  for (let i = 0; i < N; i++) {
    for (const n of names) (q[n] || (q[n] = new THREE.Quaternion())).copy(b[n].quaternion);
    for (const n in tracks) q[n].fromArray(tracks[n].evaluate((clip.duration * i) / N));
    feetNow(b, (n) => q[n], _p); F[i * 2] = _p.x; F[i * 2 + 1] = _p.y;
  }
  clip._feet = F;
  return F;
}

/**
 * The moment of clip `m`, near `t0` (within `most` s, in [lo, hi]), whose feet stand as his do now: a run goes into the
 * clip on the foot it is on. Further from t0 costs a little.
 */
export function inStep(inst, m, t0, most, lo, hi) {
  if (!posable(inst) || !m.steps) return t0;
  const b = inst.bones, now = feetNow(b, (n) => b[n].quaternion, _p), nx = now.x, ny = now.y;
  let best = Infinity, at = t0;
  for (let t = Math.max(lo, t0 - most); t <= Math.min(hi, t0 + most) + 1e-6; t += 0.025) {
    stepsAt(m, t, _p2);
    const e = (_p2.x - nx) ** 2 + 0.7 * (_p2.y - ny) ** 2 + 0.02 * ((t - t0) / most) ** 2;
    if (e < best) { best = e; at = t; }
  }
  return at;
}
/** Set the gait clips to the moment their feet stand as clip `m`'s do at `t` (and `dir`: the way the feet are passing). */
export function runInStep(inst, m, t, names, clip = '') {
  if (!posable(inst)) return;
  if (!m.steps) { const F = inst.actions[clip] && gaitFeet(inst, inst.actions[clip]); if (!F) return; m.steps = F; }      // (a clip of the capture's: read off it, once)
  stepsAt(m, t, _p); stepsAt(m, Math.min(m.duration, t + 0.05), _p2);
  const x = _p.x, y = _p.y, vx = _p2.x - x;
  for (const n of names) {
    const a = inst.actions[n]; if (!a) continue;
    const F = gaitFeet(inst, a); if (!F) continue;
    const N = F.length / 2; let best = Infinity, at = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, dv = (F[j * 2] - F[i * 2]) * vx;
      const e = (F[i * 2] - x) ** 2 + 0.7 * (F[i * 2 + 1] - y) ** 2 + (dv < 0 ? 0.03 : 0);
      if (e < best) { best = e; at = i; }
    }
    a.time = (a.getClip().duration * at) / N;
  }
}

// ================================================================= hands and feet
/** s a planted hand or foot takes to come to its place, and to leave it. */
const SOFT = 0.13;
const _off = { x: 0, y: 0, z: 0 }, _out = { x: 0, y: 0, z: 0 }, _pt = new THREE.Vector3();

/** The ways a hand's or a foot's farthest points are looked for: to its sides and to its corners. */
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])))];
/**
 * His hands and feet as they are drawn: for each limb, bone by bone (the hand and every finger; the foot and its toes), the
 * few points that stand out farthest, in the bone's own space - so that a hand is as big as it is held now, its fingers
 * open or shut, and it is his fingers that touch the stone and not a wrist some way short of it.
 */
function drawnLimbs(limbs) {
  const out = {}, of = new Map();
  let top = null;
  for (const [key, L] of Object.entries(limbs)) { const b = L.bones[2]; out[key] = []; b.traverse((o) => of.set(o, key)); for (top = b; top.parent;) top = top.parent; }
  const far = new Map();
  if (top) top.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const P = m.geometry.attributes.position, I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, B = m.skeleton.bones;
    const to = B.map((b, i) => {
      if (!of.has(b)) return null;
      if (!far.has(b)) far.set(b, WAYS.map(() => ({ d: -Infinity, p: new THREE.Vector3() })));
      return { m: new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[i], m.bindMatrix), F: far.get(b) };
    });
    for (let i = 0; i < I.count; i++) {
      let j = 0;
      for (let n = 1; n < 4; n++) if (W.getComponent(i, n) > W.getComponent(i, j)) j = n;
      const t = to[I.getComponent(i, j)];
      if (!t) continue;
      _pt.fromBufferAttribute(P, i).applyMatrix4(t.m);
      const F = t.F;
      for (let n = 0; n < WAYS.length; n++) { const d = _pt.x * WAYS[n][0] + _pt.y * WAYS[n][1] + _pt.z * WAYS[n][2]; if (d > F[n].d) { F[n].d = d; F[n].p.copy(_pt); } }
    }
  });
  for (const [b, F] of far) {
    const key = of.get(b), end = limbs[key].bones[2], path = [], pts = [];
    for (let o = b; o !== end; o = o.parent) path.push(o);
    for (const { d, p } of F) if (d > -Infinity && !pts.some((q) => q.distanceToSquared(p) < 1e-10)) pts.push(p);
    if (pts.length) out[key].push({ path, pts, now: pts.map(() => new THREE.Vector3()) });
  }
  return out;
}
const _rel = new THREE.Matrix4(), L_ARM = { hL: true, hR: true };
/** A limb's drawn points in its hand's or foot's own space, as its fingers are held now (kept: refreshed in place). */
function pointsNow(groups, out) {
  let n = 0;
  for (const G of groups) {
    _rel.identity();
    for (const o of G.path) { o.updateMatrix(); _rel.premultiply(o.matrix); }
    for (let i = 0; i < G.pts.length; i++) { G.now[i].copy(G.pts[i]).applyMatrix4(_rel); out[n++] = G.now[i]; }
  }
  out.length = n;
  return out;
}

export class Limbs {
  /** @param {import('./traverser.js').Traverser} tr */
  constructor(tr) {
    this.tr = tr;
    this.ik = posable(tr.f.inst) ? new LimbIk(tr.f.inst) : null;
    /** How far each limb is held off where the clip has it (m, world), eased, and the lift of a swinging one. */
    this.off = Object.fromEntries(LIMB_KEYS.map((k) => [k, { x: 0, y: 0, z: 0, lift: 0, cx: 0, cy: 0, cz: 0 }]));
    /** Each hand and foot as drawn (made when first needed), and this frame's points of it: all, and the farthest few. */
    this.drawnAs = null;
    this.all = {}; this.points = {};
    /** Going across a face: how still each limb is on it, and where it was last frame. */
    this.still = { hL: 1, hR: 1, fL: 1, fR: 1 }; this.seen = {};
    this.live = 0;
    /** On a wall: 1 while he goes, down to 0 as he stops - then what was on its way to a hold takes hold where it is. */
    this.moves = 1;
    /** The pose the clips made of the bones the last frame's IK turned (given back before the next: the mixer writes
     *  only what changed). */
    this.kept = [];
    if (this.ik) for (const L of Object.values(this.ik.limbs)) for (const b of L.bones) this.kept.push({ b, q: new THREE.Quaternion(), was: new THREE.Quaternion() });
    this.dirty = false;
    /** Whether the last frame was posed here too (`was`: as it was drawn). */
    this.drawn = false;
    /** A foot's joint over its sole, a hand's over its palm (m). */
    this.sole = 0.05 * tr.H; this.palm = 0.02 * tr.H;
    /** For the tests: how far the last frame's planted limbs were from their places (m), and the deepest any was in rock. */
    this.worst = 0;
  }

  /** The hands' and feet's points as they are held now. */
  shape() {
    if (!this.drawnAs) this.drawnAs = drawnLimbs(this.ik.limbs);
    for (const key in this.drawnAs) {
      const A = pointsNow(this.drawnAs[key], this.all[key] ||= []), F = this.points[key] ||= [];
      // (the few farthest of them all: what is kept out of the stone)
      let n = 0;
      if (A.length) for (const w of WAYS) { let b = A[0], d = -Infinity; for (const p of A) { const e = p.x * w[0] + p.y * w[1] + p.z * w[2]; if (e > d) { d = e; b = p; } } let had = false; for (let i = 0; i < n; i++) if (F[i] === b) had = true; if (!had) F[n++] = b; }
      F.length = n;
    }
  }

  /** The point of limb `key` that is farthest ahead along (fx, fz) (world, in `out`), lifted `up` with it; false: nothing drawn. */
  foremost(key, L, fx, fz, out) {
    const M = L.bones[2].matrixWorld, A = this.all[key];
    let d = -Infinity;
    if (A) for (const p of A) { _pt.copy(p).applyMatrix4(M); const e = _pt.x * fx + _pt.z * fz; if (e > d) { d = e; out.x = _pt.x; out.y = _pt.y; out.z = _pt.z; } }
    return d > -Infinity;
  }

  /**
   * Going along an edge: the pack's clips lean far back from a wall that was at their toes. Leant forward about his feet
   * as far as brings his hands over the edge his feet are under, and stood off the wall by his feet as they are drawn.
   * Once, before he first goes along one.
   */
  fitShimmy() {
    const tr = this.tr, M = tr.M, C = tr.C, I = tr.f.inst;
    if (this.fitted || !this.ik || M.hang.at === undefined) return;
    this.fitted = true;
    this.drawnAs ||= drawnLimbs(this.ik.limbs);
    const B = I.bones, sc = tr.s, all = {};
    for (const k in this.drawnAs) all[k] = pointsNow(this.drawnAs[k], []);
    // where a clip has his hands and feet at t, his root at the origin: their joints and how far ahead they reach (m)
    const read = (name, t) => {
      const T = this.tracks(name), out = {};
      if (!T) return null;
      for (const k in this.ik.limbs) {
        const at = new THREE.Vector3(), q = new THREE.Quaternion(), chain = [];
        for (let o = this.ik.limbs[k].bones[2]; o !== B.Hips.parent; o = o.parent) chain.unshift(o);
        for (const o of chain) { const w = T[o.name]; at.add(_vc.fromArray(w && w.p ? w.p.evaluate(t) : o.position.toArray()).applyQuaternion(q)); q.multiply(_qa.fromArray(w && w.q ? w.q.evaluate(t) : o.quaternion.toArray())); }
        let e = 0; for (const p of all[k]) e = Math.max(e, _vc.copy(p).applyQuaternion(q).z);
        out[k] = { y: at.y * sc, z: at.z * sc, e: e * sc };
      }
      return out;
    };
    const mid = (r, a, b, f) => (f(r[a]) + f(r[b])) / 2, H0 = read('PK_Down', M.hang.at);
    if (!H0) return;
    const over = M.hang.up - mid(H0, 'hL', 'hR', (j) => j.y);
    for (const [name, m] of [['TR_ShimmyR', M.shimmyR], ['TR_ShimmyL', M.shimmyL]]) {
      const D = C[name] && C[name].duration, N = 12;
      let hy = 0, hz = 0, fy = 0, fz = 0;
      for (let i = 0; i < N; i++) {
        const r = read(name, (D * i) / N); if (!r) return;
        hy += mid(r, 'hL', 'hR', (j) => j.y) / N; hz += mid(r, 'hL', 'hR', (j) => j.z + j.e) / N;
        fy += mid(r, 'fL', 'fR', (j) => j.y) / N; fz += Math.max(r.fL.z + r.fL.e, r.fR.z + r.fR.e) / N;
      }
      const past = tr.cfg.climb.over * tr.H;
      let b = 0; for (let i = 0; i < 6; i++) b = clamp(Math.asin(clamp((past - (hz - fz) * Math.cos(b)) / (hy - fy), -1, 1)), 0, 0.35);
      m.pitch = b; m.out = fz * Math.cos(b) + fy * Math.sin(b) + 0.004 * tr.H; m.up = hy * Math.cos(b) - (hz - 0.06 * tr.H) * Math.sin(b) + over;
    }
  }
  /** Clip `name`'s tracks by bone, to be read at a time: {bone: {q, p}}. */
  tracks(name) {
    const a = this.tr.f.inst.actions[name], clip = a && a.getClip ? a.getClip() : null;
    if (!clip) return null;
    const out = {};
    for (const t of clip.tracks) { const i = t.name.lastIndexOf('.'), b = t.name.slice(0, i), k = t.name.slice(i + 1); if (k === 'quaternion' || k === 'position') (out[b] ||= {})[k[0]] = t.createInterpolant(); }
    return out;
  }

  /** Along a face: which limbs stay where they are on it (1) and which are on their way (0), by how fast each goes over it. */
  watch(dt) {
    const tr = this.tr, f = tr.f, rx = Math.cos(f.facing), rz = -Math.sin(f.facing), sp = Math.max(0.15, Math.abs(tr.side || 0));
    for (const key of LIMB_KEYS) {
      const L = this.ik.limbs[key]; if (!L) continue;
      const x = L.end.x * rx + L.end.z * rz, y = L.end.y, W = this.seen[key], v = W && dt > 0 ? Math.hypot(x - W.x, y - W.y) / dt : 0;
      this.still[key] += ((Math.abs(tr.side || 0) < 0.05 ? 1 : 1 - smooth(0.7 * sp, 1.6 * sp, v)) - this.still[key]) * (1 - Math.exp(-14 * dt));
      if (W) { W.x = x; W.y = y; } else this.seen[key] = { x, y };
    }
  }

  /** Hanging: his feet against the wall under the edge, where there is one within their reach. */
  under(key, L, out) {
    const tr = this.tr, E = tr.ledge;
    if (!E) return;
    const fx = -E.nx, fz = -E.nz, H = tr.H;
    if (!this.foremost(key, L, fx, fz, _p)) return;
    const u = -((_p.x - E.ax) * fx + (_p.z - E.az) * fz), most = 0.2 * H;
    if (Math.abs(u) > 1.6 * most) return;
    const x = _p.x + fx * (u + 0.03 * H), z = _p.z + fz * (u + 0.03 * H);
    if ((E.surface ? tr.g.openGround(x, z) : tr.g.height(x, z, E.y + 0.3)) < _p.y) return;   // (nothing there: they hang free)
    const m = clamp(u, -most, most), go = clamp01(Math.abs(tr.shim) / tr.prof.shimmy);
    out.x = fx * m * (1 - 0.5 * go); out.z = fz * m * (1 - 0.5 * go);
  }

  /** Before the mixer's update: the clips' own pose back on the bones. */
  restore() {
    if (!this.dirty) return;
    for (const k of this.kept) k.b.quaternion.copy(k.q);
    this.dirty = false;
  }

  /** After the frame's pose is made and the body stands where it will be drawn. True when it moved a limb's bones. */
  apply(dt) {
    const tr = this.tr, ik = this.ik;
    if (!ik) return false;
    const P = tr.active ? tr.placed : null, w = P ? clamp01((tr.f.weights[P.clip] || 0) * 1.05) : 0;
    const wall = tr.active && tr.mode === 'climb' && tr.face, rock = wall && tr.face.surface, hang = tr.active && tr.mode === 'hang', hop = tr.active && tr.mode === 'air' && tr.hop, walks = tr.active && tr.mode === 'ground';
    if (wall) this.moves = clamp01(this.moves + (tr.on || Math.abs(tr.vy) > 0.1 || Math.abs(tr.side) > 0.1 ? 6 : -4) * dt); else this.moves = 1;
    if (P || wall || hang || hop) this.live = 0.35; else if ((this.live -= dt) <= 0) { this.drawn = false; return false; }
    for (const k of this.kept) k.q.copy(k.b.quaternion);
    this.dirty = true;
    ik.refresh();
    this.shape();
    if (wall) this.watch(dt);
    this.worst = 0;
    const k = 1 - Math.exp(-22 * dt);
    for (const key of LIMB_KEYS) {
      const L = ik.limbs[key]; if (!L) continue;
      const O = this.off[key], T = _off;
      T.x = T.y = T.z = 0;
      let planted = 0, c = null;
      if (P) {
        for (const q of P.plants) {
          if (q.limb !== key) continue;
          const v = Math.min(smooth(q.t0 - SOFT, q.t0, P.t), 1 - smooth(q.t1, q.t1 + SOFT, P.t));
          if (v > planted) { planted = v; c = q; }
        }
        if (c) {
          P.carry(c.x, c.y, c.z, P.t, _p);
          // (a hand he has come right over lets go: his elbow has no way to bend there)
          const over = L.arm ? smooth(0.16, 0.34, Math.hypot(L.end.x + c.X.x - _p.x - L.root.x, L.end.y + c.X.y - _p.y - L.root.y, L.end.z + c.X.z - _p.z - L.root.z) / L.len) : 1, v = planted * w * over;
          T.x = (c.X.x - _p.x) * v; T.y = (c.X.y - _p.y) * v; T.z = (c.X.z - _p.z) * v;
          const d = Math.hypot(T.x, T.y, T.z), most = 0.35 * tr.H;           // (further off than that he misses it)
          if (d > most) { T.x *= most / d; T.y *= most / d; T.z *= most / d; }
        }
        else if (P.brace && !L.arm) this.brace(L, Math.min(smooth(P.brace[0], P.brace[0] + 0.1, P.t), 1 - smooth(P.brace[1], P.brace[1] + 0.12, P.t)) * w, T);
      } else if (wall) this.onRock(key, L, T);
      else if (hang) { if (L.arm) this.onLedge(key, L, T); else this.under(key, L, T); }
      if (P && L.arm && planted < 0.5 && w > 0.3) this.inward(L, T);
      const held = planted > 0.98 && w > 0.98;
      if (held) { O.x = T.x; O.y = T.y; O.z = T.z; } else { O.x += (T.x - O.x) * k; O.y += (T.y - O.y) * k; O.z += (T.z - O.z) * k; }
      const x = L.end.x + O.x, z = L.end.z + O.z;
      let y = L.end.y + O.y, lift = 0;
      // nothing goes through what he is going over
      // (a leg only as far up as it bends well: a foot deeper in a rock's face is drawn back out of it, below)
      if (P && planted < 0.5) lift = clamp(surfaceTop(tr.g, x, z, L.root.y) + (L.arm ? this.palm : this.sole) - y, 0, (L.arm || !P.face ? 0.28 : 0.1) * tr.H) * w;
      O.lift += (lift - O.lift) * (1 - Math.exp(-(lift > O.lift ? 30 : 12) * dt));
      y += O.lift;
      let short = 0;
      if (Math.abs(O.x) + Math.abs(O.y) + Math.abs(O.z) + O.lift >= 2e-3) short = ik.solve(key, x, y, z);
      // all of the hand or the foot, not only its joint, is out of the stone
      const C = this.clear(key, L, P ? (P.face ? 1 : w) : rock || hang || ((hop || walks) && !L.arm) ? 1 : 0, rock, planted), q = 1 - Math.exp(-(C.x * C.x + C.y * C.y + C.z * C.z > O.cx * O.cx + O.cy * O.cy + O.cz * O.cz ? (P && L.arm ? 160 : hop || walks || L.arm ? 70 : 34) : 10) * dt);
      O.cx += (C.x - O.cx) * q; O.cy += (C.y - O.cy) * q; O.cz += (C.z - O.cz) * q;
      if (Math.abs(O.cx) + Math.abs(O.cy) + Math.abs(O.cz) > 2e-3) {
        // (never up under his own hip: the knee has a way to bend)
        let tx = L.end.x + O.cx, ty = L.end.y + O.cy, tz = L.end.z + O.cz;
        const near = 0.24 * tr.H, dx = tx - L.root.x, dy = ty - L.root.y, dz = tz - L.root.z, d = Math.hypot(dx, dy, dz);
        if (!L.arm && d < near && wall && !P) ty = L.root.y - Math.sqrt(Math.max(0, near * near - dx * dx - dz * dz));   // (on a face: lower on it, not into it)
        else if (!L.arm && d < near && d > 1e-4) { const m = near / d; tx = L.root.x + dx * m; ty = L.root.y + dy * m; tz = L.root.z + dz * m; }
        ik.solve(key, tx, ty, tz);
      }
      if (held) this.worst = Math.max(this.worst, short);
    }
    // nothing turns faster than a limb can: an elbow his body passes over comes round in a few frames, not in one
    const most = tr.cfg.limbTurn * dt;
    for (const q of this.kept) { if (this.drawn) { q.b.quaternion.copy(q.was.rotateTowards(q.b.quaternion, most)); } q.was.copy(q.b.quaternion); }
    this.drawn = true;
    return true;
  }

  /**
   * The shortest way out for a hand or a foot that is in the ground or the rock as it is posed now: up, or back the way
   * he came from, whichever is nearer for each of its farthest points.
   */
  clear(key, L, w, rock, planted) {
    const out = _out, tr = this.tr, g = tr.g, f = tr.f, H = tr.H;
    out.x = out.y = out.z = 0;
    if (!(w > 0.3)) return out;
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing), step = 0.03 * H, M = L.bones[2].matrixWorld, from = Math.max(L.root.y, f.pos.y + 0.5 * H);
    const top = (x, z) => (rock ? g.openGround(x, z) : surfaceTop(g, x, z, from));
    // (at a face he is pulling himself up, out of it is back, not up)
    const rise = L.arm || !(tr.placed && tr.placed.face);
    let up = 0, back = 0;
    for (const p of this.points[key]) {
      _pt.copy(p).applyMatrix4(M);
      const v = top(_pt.x, _pt.z) - _pt.y;
      if (!(v > 0.004 * H)) continue;
      let b = Infinity;
      for (let u = step; u <= 0.24 * H; u += step) if (top(_pt.x - fx * u, _pt.z - fz * u) <= _pt.y) { b = u; break; }
      // (to the stone, not a step off it)
      if (b < Infinity) { let a = b - step; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (top(_pt.x - fx * m, _pt.z - fz * m) <= _pt.y) b = m; else a = m; } }
      if (b < (rise ? v : 4 * v)) back = Math.max(back, b); else if (v < 0.3 * H) up = Math.max(up, v);
    }
    // (a foot that stands is where the ground is: only a little of it)
    if (!L.arm && planted > 0.5) { up = Math.min(up, 0.05 * H); back = Math.min(back, 0.05 * H); }
    // (and a leg bends back and up only so far)
    if (!L.arm) { back = Math.min(back, (rise ? 0.13 : 0.18) * H); up = Math.min(up, Math.max(0, L.root.y - 0.2 * H - L.end.y)); }
    // (and a hand never back past his own shoulder: the elbow would turn over)
    else back = Math.min(back, Math.max(0, (L.end.x - L.root.x) * fx + (L.end.z - L.root.z) * fz - 0.3 * L.len));
    out.x = -fx * back * w; out.z = -fz * back * w; out.y = up * w;
    return out;
  }

  /** A free hand where the rock stands well above it: drawn in to his side, where it is not (never thrown up over his head). */
  inward(L, T) {
    const tr = this.tr, H = tr.H, x = L.end.x + T.x, z = L.end.z + T.z, y = L.end.y + T.y, over = (u) => surfaceTop(tr.g, x + dx * u, z + dz * u, L.root.y) + this.palm - y;
    let dx = tr.f.pos.x - x, dz = tr.f.pos.z - z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 * H) return;
    dx /= d; dz /= d;
    if (!(over(0) > 0.08 * H)) return;
    for (let u = 0.06 * H; u < Math.min(d, 0.36 * H); u += 0.06 * H) if (!(over(u) > 0.05 * H)) { T.x += dx * u; T.z += dz * u; return; }
  }

  /**
   * Hands on the edge he hangs from: his fingers `over` H past it, lying on its top - as he is drawn, however long his
   * hands are and however they are held. Going along it a hand his clip lifts to its next hold is lifted.
   */
  onLedge(key, L, out) {
    const tr = this.tr, E = tr.ledge, A = this.all[key];
    if (!E || !A || !A.length) return;
    const M = L.bones[2].matrixWorld, fx = -E.nx, fz = -E.nz, past = tr.cfg.climb.over * tr.H;
    this.foremost(key, L, fx, fz, _p);
    const u = past - ((_p.x - E.ax) * fx + (_p.z - E.az) * fz);
    let low = Infinity;
    for (const p of A) { _pt.copy(p).applyMatrix4(M); if ((_pt.x - E.ax) * fx + (_pt.z - E.az) * fz + u > 0.002 * tr.H) low = Math.min(low, _pt.y); }
    out.x = fx * u; out.z = fz * u;
    const up = E.y - low, go = Math.abs(tr.shim) > 0.05 * tr.prof.shimmy;
    out.y = go ? Math.max(up, Math.min(0, up + 0.05 * tr.H)) : up;
  }

  /**
   * On a natural face: how far limb L is off the rock where its hand or foot is, along the way he faces - his hold is
   * the rock's, wherever it stands out or falls back from the plane his clip climbs. One on its way to the next hold
   * stays close to the rock too (`near` H at most), and is on it when he stops.
   */
  onRock(key, L, out) {
    const tr = this.tr, f = tr.f, g = tr.g, b = tr.surf ? tr.surf.beta : 0, fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    const W = tr.M.climbIdle, dy = L.end.y - f.pos.y, cb = Math.cos(b), sb = Math.sin(b);
    const plane = W * cb + ((dy + W * sb) / cb) * sb;                      // (the clip's wall, leaning with him, at this height)
    const S = tr.cfg.climb, most = S.near * tr.H * this.moves * (1 - this.holding(key));
    // (`u` ahead is the rock, from the foremost of his fingers or his toes: on it, or as near as one on its way goes)
    if (!this.foremost(key, L, fx, fz, _p)) return;
    const F = _p, to = (u) => { const m = u - (u > 0 && most > 1e-3 ? most * Math.tanh(u / most) : 0); out.x = fx * m; out.z = fz * m; };
    const at = (u) => g.openGround(F.x + fx * u, F.z + fz * u) - F.y, on = (u) => g.openGround(L.end.x + fx * u, L.end.z + fz * u) - L.end.y;
    const j0 = plane - ((L.end.x - f.pos.x) * fx + (L.end.z - f.pos.z) * fz), s0 = j0 - ((F.x - L.end.x) * fx + (F.z - L.end.z) * fz), R = 0.24 * tr.H, step = 0.06 * tr.H;
    if (!tr.face.surface) { to(s0); return; }
    let a = s0 - R;
    if (at(a) <= 0) {
      let hit = -1;
      for (let u = a + step; u <= s0 + R + 1e-6; u += step) { if (at(u) > 0) { hit = u; break; } a = u; }
      if (hit === -1) {
        // past the lip, where the rock slopes back out of his reach: a hand down on the slope itself, just past its edge
        if (!L.arm) return;
        const u = j0 + 0.09 * tr.H, dy = on(u) + this.palm, v = Math.max(1 - this.moves, this.holding(key));
        if (dy < -0.4 * tr.H) return;
        out.x = fx * u * v; out.z = fz * u * v; out.y = dy * v;
        return;
      }
      for (let i = 0; i < 4; i++) { const m = (a + hit) / 2; if (at(m) > 0) hit = m; else a = m; }
      a = hit;
    }
    to(a);
  }

  /** Pulling himself up a rock's sloping side: the foot braced on the slope in front of it (`v` 0..1). */
  brace(L, v, out) {
    if (!(v > 0)) return;
    const tr = this.tr, f = tr.f, fx = Math.sin(f.facing), fz = Math.cos(f.facing), step = 0.02 * tr.H, y = L.end.y - this.sole;
    for (let u = 0; u <= 0.24 * tr.H; u += step) if (tr.g.height(L.end.x + fx * u, L.end.z + fz * u, L.root.y) >= y) { out.x = fx * u * v; out.z = fz * u * v; return; }
  }

  /** How much of its hold limb `key` has in the climb's cycle now (0..1). */
  holding(key) {
    const tr = this.tr, on = tr.on ? 'PK_ClimbOn' : 'PK_Climb', m = tr.C[on], a = tr.f.inst.actions[on];
    if (!m || !a) return 0;
    // (across a face: the limbs that stay where they are on it as he goes)
    const W = tr.f.weights, side = Math.min(1, (W.PK_SideR || 0) + (W.PK_SideL || 0) + (W.TR_ShimmyR || 0) + (W.TR_ShimmyL || 0));
    if (side > 0.5) return this.still[key];
    const T = m.duration, t = tr.on ? tr.on.t : ((a.time % T) + T) % T;
    let v = 0;
    for (const c of m.contacts) {
      if (c[0] !== key || (tr.on && !L_ARM[key] && c[4] < 0.05)) continue;
      const t0 = tr.on ? c[1] : c[1] < 0.02 ? -9 : c[1], t1 = c[2] > T - 0.04 ? 9 : c[2];   // (one that runs over the cycle's seam goes on)
      v = Math.max(v, Math.min(smooth(t0 - SOFT, t0, t), 1 - smooth(t1, t1 + SOFT, t)));
    }
    return v;
  }
}
