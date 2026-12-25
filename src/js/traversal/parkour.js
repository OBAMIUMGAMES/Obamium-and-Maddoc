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

  /** The offset at clip time t: a monotone cubic through the keys (no overshoot, no stop at a key passed through). */
  offset(t, out) {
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
export function runInStep(inst, m, t, names) {
  if (!posable(inst) || !m.steps) return;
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
const _off = { x: 0, y: 0, z: 0 };

export class Limbs {
  /** @param {import('./traverser.js').Traverser} tr */
  constructor(tr) {
    this.tr = tr;
    this.ik = posable(tr.f.inst) ? new LimbIk(tr.f.inst) : null;
    /** How far each limb is held off where the clip has it (m, world), eased, and the lift of a swinging one. */
    this.off = Object.fromEntries(LIMB_KEYS.map((k) => [k, { x: 0, y: 0, z: 0, lift: 0 }]));
    this.live = 0;
    /** The pose the clips made of the bones the last frame's IK turned (given back before the next: the mixer writes
     *  only what changed). */
    this.kept = [];
    if (this.ik) for (const L of Object.values(this.ik.limbs)) for (const b of L.bones) this.kept.push({ b, q: new THREE.Quaternion() });
    this.dirty = false;
    /** A foot's joint over its sole, a hand's over its palm (m). */
    this.sole = 0.05 * tr.H; this.palm = 0.02 * tr.H;
    /** For the tests: how far the last frame's planted limbs were from their places (m), and the deepest any was in rock. */
    this.worst = 0;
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
    const rock = tr.active && tr.mode === 'climb' && tr.face && tr.face.surface, hang = tr.active && tr.mode === 'hang' && tr.t < 0.5;
    if (P || rock || hang) this.live = 0.35; else if ((this.live -= dt) <= 0) return false;
    for (const k of this.kept) k.q.copy(k.b.quaternion);
    this.dirty = true;
    ik.refresh();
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
          const v = planted * w;
          T.x = (c.X.x - _p.x) * v; T.y = (c.X.y - _p.y) * v; T.z = (c.X.z - _p.z) * v;
          const d = Math.hypot(T.x, T.y, T.z), most = 0.35 * tr.H;           // (further off than that he misses it)
          if (d > most) { T.x *= most / d; T.y *= most / d; T.z *= most / d; }
        }
      } else if (rock) this.onRock(key, L, T);
      else if (hang && L.arm) this.onLedge(L, T);
      const held = planted > 0.98 && w > 0.98;
      if (held) { O.x = T.x; O.y = T.y; O.z = T.z; } else { O.x += (T.x - O.x) * k; O.y += (T.y - O.y) * k; O.z += (T.z - O.z) * k; }
      const x = L.end.x + O.x, z = L.end.z + O.z;
      let y = L.end.y + O.y, lift = 0;
      // nothing goes through what he is going over
      if (P && planted < 0.5) lift = clamp(surfaceTop(tr.g, x, z, L.root.y) + (L.arm ? this.palm : this.sole) - y, 0, 0.28 * tr.H) * w;
      O.lift += (lift - O.lift) * (1 - Math.exp(-(lift > O.lift ? 30 : 12) * dt));
      y += O.lift;
      if (Math.abs(O.x) + Math.abs(O.y) + Math.abs(O.z) + O.lift < 2e-3) continue;
      const short = ik.solve(key, x, y, z);
      if (held) this.worst = Math.max(this.worst, short);
    }
    return true;
  }

  /** Hands on the edge he has just come to hang from, while his body settles under them. */
  onLedge(L, out) {
    const tr = this.tr, E = tr.ledge;
    if (!E) return;
    const v = 1 - smooth(0.3, 0.5, tr.t), in_ = (L.end.x - E.ax) * E.nx + (L.end.z - E.az) * E.nz + 0.02 * tr.H;   // (how far short of the edge)
    out.x = -E.nx * in_ * v; out.z = -E.nz * in_ * v; out.y = (E.y + this.palm - L.end.y) * v;
  }

  /**
   * On a natural face: how far limb L is off the rock where its hand or foot is, along the way he faces - his hold is
   * the rock's, wherever it stands out or falls back from the plane his clip climbs.
   */
  onRock(key, L, out) {
    const tr = this.tr, f = tr.f, g = tr.g, b = tr.surf ? tr.surf.beta : 0, fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    const W = tr.M.climbIdle, dy = L.end.y - f.pos.y, cb = Math.cos(b), sb = Math.sin(b);
    const plane = W * cb + ((dy + W * sb) / cb) * sb;                      // (the clip's wall, leaning with him, at this height)
    const at = (u) => g.openGround(L.end.x + fx * u, L.end.z + fz * u) - L.end.y;
    const s0 = plane - ((L.end.x - f.pos.x) * fx + (L.end.z - f.pos.z) * fz), R = 0.24 * tr.H, step = 0.06 * tr.H;
    let a = s0 - R, d = -R;
    if (at(a) <= 0) {
      let hit = -1;
      for (let u = a + step; u <= s0 + R + 1e-6; u += step) { if (at(u) > 0) { hit = u; break; } a = u; }
      if (hit === -1) {
        // past the lip, where the rock slopes back out of his reach: a hand down on the slope itself, just past its edge
        if (!L.arm) return;
        const u = s0 + 0.09 * tr.H, dy = at(u) + this.palm, v = this.holding(key);
        if (dy < -0.4 * tr.H) return;
        out.x = fx * u * v; out.z = fz * u * v; out.y = dy * v;
        return;
      }
      for (let i = 0; i < 4; i++) { const m = (a + hit) / 2; if (at(m) > 0) hit = m; else a = m; }
      d = hit - s0;
    }
    // a hold is on the rock; a hand or a foot on its way to the next only keeps out of it
    const v = d < 0 ? 1 : this.holding(key);
    out.x = fx * d * v; out.z = fz * d * v;
  }

  /** How much of its hold limb `key` has in the climb's cycle now (0..1). */
  holding(key) {
    const m = this.tr.C.PK_Climb, a = this.tr.f.inst.actions.PK_Climb;
    if (!m || !a) return 0;
    const T = m.duration, t = ((a.time % T) + T) % T;
    let v = 0;
    for (const c of m.contacts) {
      if (c[0] !== key) continue;
      const t0 = c[1] < 0.02 ? -9 : c[1], t1 = c[2] > T - 0.04 ? 9 : c[2];     // (one that runs over the cycle's seam goes on)
      v = Math.max(v, Math.min(smooth(t0 - SOFT, t0, t), 1 - smooth(t1, t1 + SOFT, t)));
    }
    return v;
  }
}
