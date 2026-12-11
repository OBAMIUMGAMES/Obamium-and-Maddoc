/**
 * The baker of the greatsword animation pipeline: a clip is a list of KEY POSES (tools/greatsword/solver.mjs pose
 * parameters) on a timeline; every frame between them is interpolated per channel and then SOLVED (legs and arms by
 * IK, the hands on the handle), and the skeleton's resulting rotations are recorded as keyframes - a real skeletal
 * clip, played by the game's mixer like any other, with no IK left for run time.
 *
 * Interpolation, per channel, between consecutive keys (each key sets the channels it names; the others hold):
 *   - body and blade channels: cubic Hermite with Catmull-Rom tangents over the keys' real times (C1: motion flows
 *     through a key), a key with `stop: true` has zero tangents (the motion settles into it and starts out of it:
 *     anticipation holds, the end of a follow-through); a key with `hit` (true, or the gain) is an IMPACT: the motion
 *     arrives at full speed - its incoming tangent the last segment's own velocity times the gain (1.5) - and stops
 *     dead there (zero outgoing tangent): a blade driven into the ground, never eased into it;
 *   - feet: each on ITS OWN TRACK - the keys that name it (the others leave it alone): from one of its entries to the
 *     next it settles (zero speed at each: a planted foot stays exactly where it is), unless the entry has `flow: true`
 *     (a foot on a path in the air - the kick's chamber - passes through it); `hold: true` keeps it where it was until
 *     that key (planted until then); an entry's `lift` raises it on an arc on its way there (a step). A step lasts
 *     from the foot's previous entry to this one, whatever other channels are keyed between;
 *   - `ease` on a key warps the time of the segment that ends at it ('in': accelerate, 'out': decelerate).
 * Overlapping action: `lag: { pelvis, chest, head, sword }` (s) samples a channel that much later than the clock (a
 * negative lag leads) - the hips start the turn, the chest follows, the blade comes through last, the head settles.
 * Edge alignment: with `autoEdge` (a channel, 0..1) the blade is turned about its axis so its edge leads its own
 * motion (a cut, never a slap with the flat); otherwise its keyed `roll`.
 */
import * as THREE from 'three';
import { rollForEdge, aimRollOf } from './solver.mjs';
import { weaponQuat } from '../../src/js/weapons.js';
import { skinSubset } from './optimize.mjs';

/** The lowest skinned point (y) of a vertex subset. */
function lowest(rig, set, pts) {
  skinSubset(rig, set, pts);
  let low = Infinity;
  for (let j = 1; j < pts.length; j += 3) if (pts[j] < low) low = pts[j];
  return low;
}

const CH_SMOOTH = ['hips', 'pelvis', 'chest', 'head', 'rpole', 'lclav', 'rclav'];
const EASE = {
  lin: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  in3: (u) => u * u * u,
  out3: (u) => 1 - (1 - u) ** 3,
  inout: (u) => u * u * (3 - 2 * u),
};

/** Every key with every channel (a key that does not name one holds the previous key's). */
function normalise(keys) {
  const out = [];
  let prev = {};
  for (const k of keys) {
    const n = { ...prev, ...k };
    if (k.sword || prev.sword) n.sword = { ...(prev.sword || {}), ...(k.sword || {}) };
    for (const f of ['lfoot', 'rfoot']) if (k[f] || prev[f]) n[f] = { ...(prev[f] || {}), ...(k[f] || {}), lift: k[f] && k[f].lift ? k[f].lift : 0 };
    if (k.lfree || prev.lfree) n.lfree = { ...(prev.lfree || {}), ...(k.lfree || {}) };
    n.stop = !!k.stop; n.hit = k.hit ? (k.hit === true ? 1.5 : k.hit) : 0; n.ease = k.ease || 'lin';
    out.push(n);
    prev = n;
  }
  return out;
}

/**
 * A foot's own track: the keys that name it, each entry merged over the foot's previous one (`hold: true` - where it
 * was), with its key's time and ease, settling into it (`stop`) unless it flows through (`flow: true`) or is struck
 * (`hit`: arrived at speed - a kick's extension - and stopped dead).
 */
function footTrack(keys, f) {
  const tr = [];
  let prev = null;
  for (const k of keys) {
    const e = k[f];
    if (!e) continue;
    const { hold, flow, lift, hit, ...rest } = e;
    const n = { ...(prev || {}), ...(hold ? {} : rest), lift: hold ? 0 : lift || 0, t: k.t, ease: k.ease || 'lin', stop: !flow && !hit,
      hit: hold || !hit ? 0 : hit === true ? 1.5 : hit };
    tr.push(n);
    prev = n;
  }
  return tr;
}

/**
 * The off hand's tracks: its weight on the handle (`lw`, from 1 at the start) and its free target (`lfree`), each
 * moving only between the keys that name it - a key naming nothing else is no pose key for the body or the blade.
 */
function handTracks(keys) {
  const lw = [{ t: keys[0].t, v: keys[0].lw ?? 1, ease: 'lin' }], lfree = [];
  let prev = null;
  for (const k of keys) {
    if (k.lw !== undefined && k !== keys[0]) lw.push({ t: k.t, v: k.lw, ease: k.ease || 'lin' });
    if (k.lfree) { prev = { ...(prev || {}), ...k.lfree, t: k.t, ease: k.ease || 'lin' }; lfree.push(prev); }
  }
  return { lw, lfree };
}

/** The channels a POSE key sets (a key naming none of them, and no stop or impact, only moves the feet or the off hand). */
const POSE_CH = ['hips', 'pelvis', 'chest', 'head', 'rpole', 'lclav', 'rclav', 'sword', 'autoEdge', 'ground', 'floor'];
const isPoseKey = (k, i, all) => i === 0 || i === all.length - 1 || k.stop || k.hit || POSE_CH.some((c) => k[c] !== undefined);

/** Hermite on arrays (Catmull-Rom tangents over real times; zero at stops; an impact's arrival at full speed). */
function hermite(keys, i, u, get, tShift = 0) {
  const n = keys.length, k1 = keys[i], k2 = keys[Math.min(n - 1, i + 1)];
  const p1 = get(k1), p2 = get(k2);
  if (!p1 || !p2) return p1 || p2;
  const h = k2.t - k1.t || 1;
  // the tangent at key j leaving it (out) or arriving at it (in): an impact (`hit`) is arrived at with the incoming
  // segment's own velocity times its gain and left at rest
  const tan = (j, side) => {
    const k = keys[j];
    if (k.hit && side === 'in' && j > 0) {
      const pa = get(keys[j - 1]), pj = get(k);
      if (!pa || !pj) return null;
      return pj.map((v, c) => ((v - pa[c]) / (k.t - keys[j - 1].t || 1)) * k.hit);
    }
    if (k.stop || k.hit || j === 0 || j === n - 1) return null;
    const a = keys[j - 1], b = keys[j + 1], pa = get(a), pb = get(b);
    if (!pa || !pb) return null;
    return pa.map((v, c) => (pb[c] - v) / (b.t - a.t || 1));
  };
  const m1 = tan(i, 'out'), m2 = i + 1 < n ? tan(i + 1, 'in') : null;
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return p1.map((v, c) => h00 * v + h10 * h * (m1 ? m1[c] : 0) + h01 * p2[c] + h11 * h * (m2 ? m2[c] : 0));
}

/**
 * A blade direction between keys, on the sphere: the keys' directions taken into the tangent plane at the segment's
 * first (each a vector toward it as long as the angle to it - the log map), interpolated there like any channel
 * (hermite), and wrapped back onto the sphere. The blade sweeps along the arc - a cut from behind him to in front
 * goes round his side at an even angular speed - where a per-component spline of nearly opposite directions passes
 * through zero and flips the blade within a frame.
 */
function slerpHermite(keys, i, u, get) {
  const n = keys.length, k1 = keys[i], k2 = keys[Math.min(n - 1, i + 1)];
  const a = get(k1);
  if (!a) return null;
  const vec = (v) => new THREE.Vector3().fromArray(v).normalize();
  const A = vec(a);
  const b = get(k2);
  if (!b || k2 === k1) return A.toArray();
  const B = vec(b);
  // the log map at P: the tangent vector at P toward V, as long as the angle between them
  const logAt = (P, V) => {
    const c = Math.max(-1, Math.min(1, P.dot(V)));
    const w = V.clone().addScaledVector(P, -c), l = w.length();
    return l < 1e-9 ? new THREE.Vector3() : w.multiplyScalar(Math.acos(c) / l);
  };
  // the angular velocity at key j, in ITS OWN tangent plane (its neighbours seen from it - a tangent taken from the
  // segment's first key instead is meaningless for a neighbour half a turn away from it: the slam's peak and impact)
  const tangentAt = (j, P, side) => {
    const k = keys[j];
    if (k.hit && side === 'in' && j > 0) {
      const pa = get(keys[j - 1]);
      return pa ? logAt(P, vec(pa)).multiplyScalar(-k.hit / (k.t - keys[j - 1].t || 1)) : null;
    }
    if (k.stop || k.hit || j === 0 || j === n - 1) return null;
    const pa = get(keys[j - 1]), pb = get(keys[j + 1]);
    if (!pa || !pb) return null;
    return logAt(P, vec(pb)).sub(logAt(P, vec(pa))).multiplyScalar(1 / (keys[j + 1].t - keys[j - 1].t || 1));
  };
  const h = k2.t - k1.t || 1;
  const chord = logAt(A, B), th = chord.length();
  const m1 = tangentAt(i, A, 'out'); // (the log map at A is the identity there)
  let m2 = i + 1 < n ? tangentAt(i + 1, B, 'in') : null;
  if (m2 && th > 1e-6) {
    // into A's log coordinates (the map's differential at B): along the great circle from A unchanged, across it
    // stretched by th / sin th
    const U = chord.clone().divideScalar(th), N = new THREE.Vector3().crossVectors(A, U);
    const rB = A.clone().multiplyScalar(-Math.sin(th)).addScaledVector(U, Math.cos(th));
    const al = m2.dot(rB), be = m2.dot(N);
    m2 = U.multiplyScalar(al).addScaledVector(N, be * Math.min(6, th / Math.max(1e-3, Math.sin(th))));
  }
  const u2 = u * u, u3 = u2 * u;
  const W = chord.clone().multiplyScalar(-2 * u3 + 3 * u2);
  if (m1) W.addScaledVector(m1, (u3 - 2 * u2 + u) * h);
  if (m2) W.addScaledVector(m2, (u3 - u2) * h);
  const tw = W.length();
  if (tw < 1e-9) return A.toArray();
  return A.clone().multiplyScalar(Math.cos(tw)).addScaledVector(W.multiplyScalar(1 / tw), Math.sin(tw)).normalize().toArray();
}

/** The segment holding time t and its eased local time. */
function segment(keys, t) {
  if (t <= keys[0].t) return { i: 0, u: 0 };
  const n = keys.length;
  if (t >= keys[n - 1].t) return { i: n - 1, u: 0 };
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const u = (t - keys[i].t) / Math.max(1e-6, keys[i + 1].t - keys[i].t);
  return { i, u: (EASE[keys[i + 1].ease] || EASE.lin)(u) };
}

/**
 * The pose parameters of a clip spec at time t (before the blade's edge is aligned).
 * @param {{keys:object[], lag?:object}} spec
 */
export function samplePose(spec, t) {
  const keys = spec._keys || (spec._keys = normalise(spec.keys.filter(isPoseKey)));
  const lag = spec.lag || {};
  const at = (ch) => segment(keys, t - (lag[ch] || 0));
  const p = {};
  for (const ch of CH_SMOOTH) {
    const { i, u } = at(ch);
    if (keys[i][ch]) p[ch] = hermite(keys, i, u, (k) => k[ch]);
  }
  // feet: each along its own track (the keys naming it), settling into each entry or flowing through it, lifted on a
  // step; a target in the world (`at`), or in the pelvis's frame (`loc`, `rotL`) by `fw`
  const feet = spec._feet || (spec._feet = { lfoot: footTrack(spec.keys, 'lfoot'), rfoot: footTrack(spec.keys, 'rfoot') });
  for (const f of ['lfoot', 'rfoot']) {
    const tr = feet[f];
    if (!tr.length) continue;
    const { i, u } = segment(tr, t - (lag[f] || 0));
    const a = tr[i], b = tr[Math.min(tr.length - 1, i + 1)];
    const e = u * u * (3 - 2 * u);
    const mix = (x, y) => (x && y ? x.map((v, c) => v + (y[c] - v) * e) : x || y);
    const at3 = hermite(tr, i, u, (k) => k.at), rot = hermite(tr, i, u, (k) => k.rot || [0, 0, 0]);
    const lift = b && b.lift && i < tr.length - 1 ? b.lift * Math.sin(Math.PI * u) : 0;
    const loc = a.loc || b.loc ? mix(a.loc || b.loc, b.loc || a.loc) : null;
    const rotL = a.rotL || b.rotL ? mix(a.rotL || b.rotL, b.rotL || a.rotL) : null;
    p[f] = { at: [at3[0], at3[1] + lift, at3[2]], rot, toe: (a.toe || 0) + ((b.toe || 0) - (a.toe || 0)) * e,
      loc, rotL, fw: (a.fw || 0) + ((b.fw || 0) - (a.fw || 0)) * e };
  }
  // the sword: the grip by Hermite, the aim along the sphere (slerpHermite), the roll keyed (its edge, or a roll)
  {
    const { i, u } = at('sword');
    const g = hermite(keys, i, u, (k) => k.sword && k.sword.grip);
    const a = slerpHermite(keys, i, u, (k) => k.sword && k.sword.aim);
    if (g && a) {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      const aim = a.map((v) => v / l);
      // the keyed roll: each key's (from its edge if given), interpolated the short way round
      const rollOf = (k) => (k.sword.edge ? rollForEdge(k.sword.aim, k.sword.edge) : k.sword.roll || 0);
      const k2 = keys[Math.min(keys.length - 1, i + 1)];
      const e = u * u * (3 - 2 * u);
      // the keys' whole orientations slerped (the least twist between them, whatever their roll numbers - which swing
      // with the aim near upright), then swung onto the spline's aim
      const qa = weaponQuat(new THREE.Vector3().fromArray(keys[i].sword.aim).normalize(), rollOf(keys[i]), new THREE.Quaternion());
      const qb = weaponQuat(new THREE.Vector3().fromArray(k2.sword.aim).normalize(), rollOf(k2), new THREE.Quaternion());
      const qs = qa.slerp(qb, e);
      const ys = new THREE.Vector3(0, 1, 0).applyQuaternion(qs);
      const roll = aimRollOf(new THREE.Quaternion().setFromUnitVectors(ys, new THREE.Vector3().fromArray(aim)).multiply(qs)).roll;
      p.sword = { grip: g, aim, roll };
      // held in the chest's frame (the roll): its local pose and weight
      const lg = hermite(keys, i, u, (k) => k.sword && k.sword.loc && k.sword.loc.grip);
      const la = slerpHermite(keys, i, u, (k) => k.sword && k.sword.loc && k.sword.loc.aim);
      if (lg && la) {
        const ll = Math.hypot(la[0], la[1], la[2]) || 1;
        const aimL = new THREE.Vector3(la[0] / ll, la[1] / ll, la[2] / ll);
        // the turn about the blade: the keys' whole orientations slerped (the shortest twist - a roll number is
        // meaningless near a blade along his spine), then swung onto the spline's aim
        // (a segment blending into the chest's frame from a key without a pose in it: the next key's pose throughout)
        const ka = keys[i].sword.loc || k2.sword.loc, kb = k2.sword.loc || ka;
        let roll = 0;
        if (ka) {
          const qa = weaponQuat(new THREE.Vector3().fromArray(ka.aim).normalize(), ka.roll || 0, new THREE.Quaternion());
          const qb = weaponQuat(new THREE.Vector3().fromArray(kb.aim).normalize(), kb.roll || 0, new THREE.Quaternion());
          const qs = qa.slerp(qb, e);
          const ys = new THREE.Vector3(0, 1, 0).applyQuaternion(qs);
          roll = aimRollOf(new THREE.Quaternion().setFromUnitVectors(ys, aimL).multiply(qs)).roll;
        }
        p.sword.loc = { grip: lg, aim: aimL.toArray(), roll };
        p.sword.sw = (keys[i].sword.sw || 0) + ((k2.sword.sw || 0) - (keys[i].sword.sw || 0)) * e;
      }
    }
  }
  // scalars (on the pose keys)
  {
    const { i, u } = at('sword');
    const e = u * u * (3 - 2 * u);
    const ae = keys[i].autoEdge ?? 0, be = keys[Math.min(keys.length - 1, i + 1)].autoEdge ?? ae;
    p.autoEdge = ae + (be - ae) * e;
    const ga = keys[i].ground ?? 0, gb = keys[Math.min(keys.length - 1, i + 1)].ground ?? ga;
    p.ground = ga + (gb - ga) * e;
    p.floor = !!(keys[i].floor || keys[Math.min(keys.length - 1, i + 1)].floor);
  }
  // the off hand: its weight on the handle and its free target, each along its own track (settling into each entry)
  {
    const H = spec._hand || (spec._hand = handTracks(spec.keys));
    const s = segment(H.lw, t);
    const a = H.lw[s.i], b = H.lw[Math.min(H.lw.length - 1, s.i + 1)];
    p.lw = a.v + (b.v - a.v) * s.u * s.u * (3 - 2 * s.u);
    if (H.lfree.length) {
      const f = segment(H.lfree, t);
      const fa = H.lfree[f.i], fb = H.lfree[Math.min(H.lfree.length - 1, f.i + 1)];
      const e = f.u * f.u * (3 - 2 * f.u);
      const mix = (x, y) => (x && y ? x.map((v, c) => v + (y[c] - v) * e) : x || y);
      p.lfree = { wrist: mix(fa.wrist, fb.wrist), pole: mix(fa.pole, fb.pole), hand: mix(fa.hand, fb.hand) };
    }
  }
  p.knee = spec.knee;
  return p;
}

/** The blade's mid point for a sword pose (weapon units along the aim from the lead grip). */
function bladeMid(sw, def, grip) {
  const s = ((def.blade[0] + def.blade[1]) / 2 - grip.primary) * (def.sizeFactor || 1);
  return [sw.grip[0] + sw.aim[0] * s, sw.grip[1] + sw.aim[1] * s, sw.grip[2] + sw.aim[2] * s];
}

const wrapPi = (x) => { while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };
/** weaponQuat's roll reference for a blade direction: square to the aim and the vertical. */
function rollRef(a) {
  const z = new THREE.Vector3().crossVectors(a, new THREE.Vector3(0, 1, 0));
  if (z.lengthSq() < 1e-8) z.set(1, 0, 0);
  return z.normalize();
}
/**
 * How far the roll reference swings between two blade directions (rad, about the second): the first's reference
 * carried onto the second aim by the least rotation, to the second's own. A blade that keeps its real orientation
 * through the move changes its roll number by minus this.
 */
export function refShift(a1, a2) {
  const A1 = new THREE.Vector3().fromArray(a1).normalize(), A2 = new THREE.Vector3().fromArray(a2).normalize();
  const zt = rollRef(A1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(A1, A2));
  const z2 = rollRef(A2);
  return Math.atan2(new THREE.Vector3().crossVectors(zt, z2).dot(A2), zt.dot(z2));
}
/** The blade's motion square to it at time t (rig units / s) and its speed. */
function bladeMotion(spec, solver, t) {
  const h = 1 / 120;
  const a = samplePose(spec, Math.max(0, t - h)).sword, b = samplePose(spec, Math.min(spec.duration, t + h)).sword, here = samplePose(spec, t).sword;
  const ma = bladeMid(a, solver.def, solver.grip), mb = bladeMid(b, solver.def, solver.grip);
  const v = new THREE.Vector3(mb[0] - ma[0], mb[1] - ma[1], mb[2] - ma[2]).multiplyScalar(1 / (2 * h));
  const aim = new THREE.Vector3().fromArray(here.aim);
  v.addScaledVector(aim, -v.dot(aim));
  return { v, speed: v.length() };
}

/**
 * THE BLADE'S ROLL OVER THE WHOLE CLIP, planned at once (dynamic programming over every frame and 36 rolls): each
 * frame's cost of each roll - the wrists bent past a natural grip, the hold having to move the sword, the flat sword
 * inside his body, and on a cut (`autoEdge`) an edge not leading the blade's motion (either edge: it is double-edged)
 * - plus the cost of turning the blade fast between frames (the wrists and forearms turn it: a smooth turn-over, never
 * a flip), the keys' own rolls a weak preference. Returns the roll per frame (continuous, lightly smoothed).
 */
function planRolls(solver, spec, fps, n, o) {
  const NB = 36, bins = Array.from({ length: NB }, (_, k) => -Math.PI + ((k + 0.5) * 2 * Math.PI) / NB);
  const deg = (x) => (Math.abs(wrapPi(x)) * 180) / Math.PI;
  const rows = [], aims = [];
  for (let f = 0; f <= n; f++) {
    const t = Math.min(spec.duration, f / fps);
    const p = samplePose(spec, t);
    aims.push(p.sword ? p.sword.aim : null);
    if (!p.sword) { rows.push(null); continue; }
    const keyed = p.sword.roll;
    let re = null, we = 0;
    if (p.autoEdge > 0.001) {
      const { v, speed } = bladeMotion(spec, solver, t);
      we = p.autoEdge * Math.min(1, Math.max(0, (speed - 0.4) / 1.6));
      if (we > 0.001) re = rollForEdge(p.sword.aim, v.toArray());
    }
    const row = new Float64Array(NB);
    const cand = [];
    for (let k = 0; k < NB; k++) {
      const m = solver.solve({ ...p, sword: { ...p.sword, roll: bins[k] } });
      let c = Math.max(0, m.bendR - 25) ** 2 / 100 + Math.max(0, m.bendL - 25) ** 2 / 100 + 40 * (m.shift || 0);
      c += 0.0005 * deg(bins[k] - keyed) ** 2;
      if (re !== null) { const d = Math.min(deg(bins[k] - re), deg(bins[k] - re - Math.PI)); c += we * 2 * d * d / 100; }
      row[k] = c;
      cand.push(k);
    }
    // the flat sword against his body for the most promising rolls (the rest keep their cost plus a margin)
    if (o.clear) {
      cand.sort((a, b) => row[a] - row[b]);
      for (let j = 0; j < cand.length; j++) {
        const k = cand[j];
        if (j >= 12) { row[k] += 5; continue; }
        solver.solve({ ...p, sword: { ...p.sword, roll: bins[k] } });
        const cl = o.clear();
        row[k] += Math.max(0, 0.02 - cl) * 400;
      }
    }
    rows.push(row);
  }
  // the roll is measured from a reference that swings with the blade's direction (weaponQuat: square to the aim and
  // the vertical) - fast near an upright blade, where the same hands mean a very different roll number. The turn
  // between two frames is the blade's real twist: the rolls' difference plus how far the reference itself swung
  // (dRef: the last frame's reference carried onto this frame's aim by the least rotation, to this frame's own)
  const dRef = aims.map((a, f) => (f > 0 && a && aims[f - 1] ? refShift(aims[f - 1], a) : 0));
  // Viterbi: the cheapest path through the rows with a cost on each frame-to-frame twist
  const lam = (o.rollTurn ?? 0.02) * (60 / fps) ** 2;
  const dpC = [], dpB = [];
  for (let f = 0; f <= n; f++) {
    const row = rows[f];
    if (!row) { dpC.push(null); dpB.push(null); continue; }
    const prev = dpC[f - 1];
    const C = new Float64Array(NB), Bk = new Int16Array(NB);
    for (let k = 0; k < NB; k++) {
      if (!prev) { C[k] = row[k]; Bk[k] = -1; continue; }
      let best = Infinity, bj = 0;
      for (let j = 0; j < NB; j++) { const c = prev[j] + lam * deg(bins[k] - bins[j] + dRef[f]) ** 2; if (c < best) { best = c; bj = j; } }
      C[k] = best + row[k]; Bk[k] = bj;
    }
    dpC.push(C); dpB.push(Bk);
  }
  const path = new Array(n + 1).fill(null);
  let k = -1, bestC = Infinity;
  if (dpC[n]) for (let j = 0; j < NB; j++) if (dpC[n][j] < bestC) { bestC = dpC[n][j]; k = j; }
  for (let f = n; f >= 0 && k >= 0; f--) { path[f] = bins[k]; k = dpB[f] ? dpB[f][k] : -1; }
  // continuous, then smoothed over +-2 frames (the bins are 10 degrees apart) - both in the blade's real twist (the
  // roll plus the reference's accumulated swing), then back to rolls
  const out = path.slice(), acc = new Array(n + 1).fill(0);
  for (let f = 1; f <= n; f++) acc[f] = acc[f - 1] + dRef[f];
  for (let f = 1; f <= n; f++) if (out[f] !== null && out[f - 1] !== null) out[f] = out[f - 1] - dRef[f] + wrapPi(out[f] - out[f - 1] + dRef[f]);
  const tw = out.map((r, f) => (r === null ? null : r + acc[f]));
  const sm = tw.map((r, f) => { if (r === null) return null; let s = 0, w = 0; for (let d = -2; d <= 2; d++) { const q = tw[f + d]; if (q === null || q === undefined) continue; const ww = 3 - Math.abs(d); s += q * ww; w += ww; } return s / w - acc[f]; });
  // the ends keep the keys' own rolls exactly (the stance's and the chain poses' - transitions meet)
  const keepEnds = (f) => { const p = samplePose(spec, Math.min(spec.duration, f / fps)); return p.sword ? p.sword.roll : null; };
  if (sm[0] !== null) { const k0 = keepEnds(0); const d = wrapPi(k0 - sm[0]); for (let f = 0; f <= n && sm[f] !== null; f++) sm[f] += d * Math.max(0, 1 - f / (fps * 0.06)); }
  if (sm[n] !== null) { const kn = keepEnds(n); const d = wrapPi(kn - sm[n]); for (let f = n; f >= 0 && sm[f] !== null; f--) sm[f] += d * Math.max(0, 1 - (n - f) / (fps * 0.06)); }
  return sm;
}

/**
 * Bake a clip: every frame (fps) sampled, its blade edge aligned with its motion where `autoEdge` asks, solved,
 * recorded. Returns the frames (local rotations + hips) and the solver's measurements per frame.
 * @param {ReturnType<import('./solver.mjs').createSolver>} solver
 * @param {{name:string, duration:number, fps?:number, keys:object[], lag?:object, loop?:boolean}} spec
 */
export function bakeClip(solver, spec, o = {}) {
  const fps = spec.fps || 60, n = Math.round(spec.duration * fps);
  const frames = [], metrics = [], blades = [], poses = [];
  let lastRoll = null;
  const planned = o.rollPlan !== false && spec.keys.some((k) => k.sword) ? planRolls(solver, spec, fps, n, o) : null;
  // DE-PENETRATION: frames whose sword enters his body get its grip pushed out along the contact (the pushes smoothed
  // over neighbouring frames so the path stays fluid), twice
  const push = new Array(n + 1).fill(null).map(() => [0, 0, 0]);
  if (o.contact && spec.keys.some((k) => k.sword)) {
    for (let pass = 0; pass < 3; pass++) {
      const raw = new Array(n + 1).fill(null).map(() => [0, 0, 0]);
      let any = false;
      for (let f = 0; f <= n; f++) {
        const p = samplePose(spec, Math.min(spec.duration, f / fps));
        if (!p.sword) continue;
        if (planned && planned[f] !== null) p.sword.roll = planned[f];
        p.sword.grip = p.sword.grip.map((v, c) => v + push[f][c]);
        solver.solve(p);
        const c = o.contact();
        const want = (o.margin ?? 0.025) - c.min;
        if (want > 0 && c.sp) {
          const d = [c.sp[0] - c.bp[0], c.sp[1] - c.bp[1], c.sp[2] - c.bp[2]], l = Math.hypot(...d) || 1;
          raw[f] = d.map((v) => (v / l) * want * 1.1);
          any = true;
        }
      }
      if (!any) break;
      for (let f = 0; f <= n; f++) {
        // a smooth bump around each pushed frame (+-6 frames), the largest push per axis kept
        for (let d = -6; d <= 6; d++) {
          const g = f + d;
          if (g < 0 || g > n) continue;
          const w = Math.cos((d / 7) * Math.PI / 2) ** 2;
          for (let c = 0; c < 3; c++) if (Math.abs(raw[f][c] * w) > Math.abs(push[g][c] - (push[g].base ? push[g].base[c] : 0))) push[g][c] += raw[f][c] * w * 0.6;
        }
      }
    }
  }
  for (let f = 0; f <= n; f++) {
    const t = Math.min(spec.duration, f / fps);
    const p = samplePose(spec, t);
    p.armSwing = {}; // (each arm's elbow swing recorded: the flip check below)
    if (planned && p.sword && planned[f] !== null) p.sword.roll = planned[f];
    if (p.sword && (push[f][0] || push[f][1] || push[f][2])) p.sword.grip = p.sword.grip.map((v, c) => v + push[f][c]);
    else if (p.sword && p.autoEdge > 0.001) {
      // the edge leads: the blade's middle point's motion, square to the blade
      const h = 1 / 120;
      const a = samplePose(spec, Math.max(0, t - h)).sword, b = samplePose(spec, Math.min(spec.duration, t + h)).sword;
      const ma = bladeMid(a, solver.def, solver.grip), mb = bladeMid(b, solver.def, solver.grip);
      const v = new THREE.Vector3(mb[0] - ma[0], mb[1] - ma[1], mb[2] - ma[2]).multiplyScalar(1 / (2 * h));
      const aim = new THREE.Vector3().fromArray(p.sword.aim);
      v.addScaledVector(aim, -v.dot(aim));
      const speed = v.length();
      const w = p.autoEdge * Math.min(1, Math.max(0, (speed - 0.4) / 1.6));
      if (w > 0.001) {
        // the blade is double-edged: whichever edge is nearer the keyed roll leads (the wrists turn the least)
        let r = rollForEdge(p.sword.aim, v.toArray());
        const k = p.sword.roll;
        while (r - k > Math.PI) r -= 2 * Math.PI;
        while (r - k < -Math.PI) r += 2 * Math.PI;
        if (Math.abs(r - k) > Math.PI / 2) r += r > k ? -Math.PI : Math.PI;
        p.sword.roll = k + (r - k) * w;
      }
    }
    if (p.sword && lastRoll !== null) {
      // no flips about the blade between frames
      while (p.sword.roll - lastRoll > Math.PI) p.sword.roll -= 2 * Math.PI;
      while (p.sword.roll - lastRoll < -Math.PI) p.sword.roll += 2 * Math.PI;
    }
    if (p.sword) lastRoll = p.sword.roll;
    const r = solveFrame(solver, p, o);
    frames.push({ t, ...r.frame });
    metrics.push({ t, ...r.m });
    blades.push(r.blade);
    poses.push(p);
  }
  // ELBOW CONTINUITY: the arm IK picks each frame's elbow swing (round the line from the shoulder to the wrist) for
  // the least twist and wrist bend - but two swings can cost nearly the same, and from one frame to the next its choice
  // may trade places for a frame or two (the elbow and the wrist flip and back: a pop) or switch to another branch at
  // once. Every such jump is repaired: across a short window round it the swing is eased from the IK's own choice
  // before it to its own choice after it, and those frames solved again with it - everywhere else the IK's choice.
  planOffRolls(solver, poses, frames, metrics, blades, o);
  repairSwings(solver, poses, frames, metrics, blades, o);
  return { name: spec.name, duration: spec.duration, fps, frames, metrics, blades, poses };
}

/**
 * THE OFF HAND'S GRIP ROUND THE HANDLE over a baked clip: the two-handed hold picks, each frame, the roll of the fist
 * about the handle (16 of them) for the straightest wrist - and from one frame to the next its pick can turn the fist
 * half round the handle (a pop). Planned over the whole clip instead: each frame solved with each of the 16 (the off
 * wrist's real bend, and the hold's move of the sword, its cost), a cost on the fist's turn between frames, the
 * cheapest path (dynamic programming), its 22.5-degree steps smoothed into a continuous turn - and every frame whose
 * roll changes solved again.
 */
function planOffRolls(solver, poses, frames, metrics, blades, o) {
  const n = poses.length, K = 16, lam = o.offRollTurn ?? 3;
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const phi = (k) => (k / K) * Math.PI * 2;
  const held = poses.map((p) => !!(p.armSwing && p.armSwing.offRoll !== undefined));
  if (!held.some(Boolean)) return;
  const rows = poses.map((p, f) => {
    if (!held[f]) return null;
    const row = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      const m = solver.solve({ ...p, armSwing: {}, armForce: { offRoll: phi(k) } });
      row[k] = (Math.max(0, (m.bendL ?? 0) - 30) / 40) ** 2 + 10 * (m.shift || 0);
    }
    return row;
  });
  const cost = new Array(n).fill(null), back = new Array(n).fill(null);
  let prev = null;
  for (let f = 0; f < n; f++) {
    const row = rows[f];
    if (!row) { prev = null; continue; } // (a run without the hold: planned apart)
    const D = new Float64Array(K), B = new Int16Array(K).fill(-1);
    for (let k = 0; k < K; k++) {
      if (!prev) { D[k] = row[k]; continue; }
      let best = Infinity, bj = 0;
      for (let j = 0; j < K; j++) { const c = prev[j] + lam * wrap(phi(k) - phi(j)) ** 2; if (c < best) { best = c; bj = j; } }
      D[k] = best + row[k]; B[k] = bj;
    }
    cost[f] = D; back[f] = B; prev = D;
  }
  const plan = new Array(n).fill(null);
  for (let f = n - 1; f >= 0; f--) {
    if (!cost[f]) continue;
    // the end of a run: its cheapest roll; then back along the run
    let k = 0;
    for (let j = 1; j < K; j++) if (cost[f][j] < cost[f][k]) k = j;
    let g = f;
    while (g >= 0 && cost[g] && k >= 0) { plan[g] = k; k = back[g][k]; g--; }
    f = g + 1;
  }
  // the path's steps (the 16 rolls are 22.5 degrees apart) smoothed into a continuous turn of the fist, within each run
  const run = new Array(n).fill(-1), ang = new Array(n).fill(null);
  for (let f = 0, r = 0; f < n; f++) {
    if (plan[f] === null) { r++; continue; }
    run[f] = r;
    ang[f] = phi(plan[f]);
    if (f > 0 && run[f - 1] === r) ang[f] = ang[f - 1] + wrap(ang[f] - ang[f - 1]);
  }
  const turn = ang.map((v, f) => {
    if (v === null) return null;
    let s = 0, w = 0;
    for (let d = -4; d <= 4; d++) {
      const g = f + d;
      if (g < 0 || g >= n || run[g] !== run[f]) continue;
      const ww = Math.exp(-(d * d) / (2 * 1.5 * 1.5));
      s += ang[g] * ww; w += ww;
    }
    return s / w;
  });
  for (let f = 0; f < n; f++) {
    if (plan[f] === null) continue;
    const p = poses[f], want = turn[f];
    if (Math.abs(wrap(want - p.armSwing.offRoll)) < 1e-3) continue;
    p.armSwing = {};
    p.armForce = { offRoll: want };
    const r = solveFrame(solver, p, o);
    p.armSwing.offRoll = want;
    frames[f] = { t: frames[f].t, ...r.frame };
    metrics[f] = { t: metrics[f].t, ...r.m };
    blades[f] = r.blade;
  }
}

/**
 * The elbows' swing jumps across a baked clip replaced (see bakeClip): round each jump, a short window whose ends keep
 * the IK's own choices; inside it, every frame's cost of each of a range of swings (the IK's own cost, every other
 * choice of the frame pinned) and the cheapest passage from one end to the other with a cost on each frame-to-frame
 * change (dynamic programming) - a flip and back disappears, a switch to another swing is spread over the window by
 * the least awkward way. The off hand's roll about the handle is recorded and pinned, never changed: its changes are
 * the hand regripping round the handle (the rolls between two good ones fold the wrist).
 */
function repairSwings(solver, poses, frames, metrics, blades, o) {
  const n = poses.length, W = o.swingWindow ?? 4, jump = o.swingJump ?? 0.5, lam = o.swingTurn ?? 1;
  const G = 37, lo = -1.52, hi = 1.52, grid = Array.from({ length: G }, (_, k) => lo + (k * (hi - lo)) / (G - 1));
  const names = [...new Set(poses.flatMap((p) => Object.keys(p.armSwing || {})))].filter((x) => x !== 'offRoll');
  const fixed = poses.map(() => ({}));
  for (const nm of names) {
    const s = poses.map((p) => (p.armSwing && p.armSwing[nm] !== undefined ? p.armSwing[nm] : null));
    const wins = [];
    for (let f = 1; f < n; f++) if (s[f] !== null && s[f - 1] !== null && Math.abs(s[f] - s[f - 1]) > jump) wins.push([Math.max(0, f - W - 1), Math.min(n - 1, f + W)]);
    const merged = [];
    for (const w of wins) { const last = merged[merged.length - 1]; if (last && w[0] <= last[1] + 1) last[1] = Math.max(last[1], w[1]); else merged.push(w); }
    for (const [a, b] of merged) {
      if (s[a] === null || s[b] === null) continue;
      const inner = [];
      for (let f = a + 1; f < b; f++) if (s[f] !== null) inner.push(f);
      if (!inner.length) continue;
      // each inner frame's cost of each swing
      const cost = inner.map((f) => {
        const row = new Float64Array(G);
        for (let k = 0; k < G; k++) {
          const p = { ...poses[f], armCost: {}, armSwing: {}, armForce: { ...(poses[f].armSwing || {}), ...fixed[f], [nm]: grid[k] } };
          solver.solve(p);
          row[k] = p.armCost[nm] ?? 0;
        }
        return row;
      });
      // the cheapest passage from s[a] to s[b]
      let prev = Float64Array.from(grid, (g) => lam * (g - s[a]) ** 2 + cost[0][grid.indexOf(g)]);
      const back = [new Int16Array(G).fill(-1)];
      for (let i = 1; i < inner.length; i++) {
        const D = new Float64Array(G), B = new Int16Array(G);
        for (let k = 0; k < G; k++) {
          let best = Infinity, bj = 0;
          for (let j = 0; j < G; j++) { const c = prev[j] + lam * (grid[k] - grid[j]) ** 2; if (c < best) { best = c; bj = j; } }
          D[k] = best + cost[i][k]; B[k] = bj;
        }
        prev = D; back.push(B);
      }
      let k = 0, bestEnd = Infinity;
      for (let j = 0; j < G; j++) { const c = prev[j] + lam * (s[b] - grid[j]) ** 2; if (c < bestEnd) { bestEnd = c; k = j; } }
      for (let i = inner.length - 1; i >= 0; i--) { fixed[inner[i]][nm] = grid[k]; k = back[i][k]; }
    }
  }
  for (let f = 0; f < n; f++) {
    if (!Object.keys(fixed[f]).length) continue;
    const p = poses[f];
    p.armForce = { ...(p.armSwing || {}), ...fixed[f] };
    const r = solveFrame(solver, p, o);
    frames[f] = { t: frames[f].t, ...r.frame };
    metrics[f] = { t: metrics[f].t, ...r.m, eased: true };
    blades[f] = r.blade;
  }
}

/** One frame solved (its body kept on - or pulled onto - the ground where asked): the rig's pose, measurements, blade. */
function solveFrame(solver, p, o) {
  let m = solver.solve(p);
  if ((p.ground > 0.001 || p.floor) && p.hips && o.groundSet) {
    // the lowest point of his body: pulled onto the ground by `ground` (a roll on his back), or lifted out of it
    const low = lowest(solver.rig, o.groundSet, o.groundPts);
    // (in the ground: always lifted fully out; above it: pulled down by the ground weight)
    const dy = low < -0.004 ? -low : -low * (p.ground > 0.001 ? p.ground : 0);
    if (Math.abs(dy) > 1e-4) { p.hips = [p.hips[0], p.hips[1] + dy, p.hips[2]]; m = solver.solve(p); }
    m.low = lowest(solver.rig, o.groundSet, o.groundPts);
  }
  return { m, frame: solver.capture(), blade: solver.blade() };
}

/** A baked clip as a THREE.AnimationClip (every bone's rotation, the hips' position) on the GLTFLoader's track names. */
export function toThreeClip(baked, rig) {
  const times = baked.frames.map((f) => f.t);
  const tracks = [];
  for (const b of rig.list) {
    const n = b.name.replace(/^mixamorig/, '');
    const vals = [];
    let prev = null;
    for (const f of baked.frames) {
      const q = f.q[n];
      // keep consecutive quaternions in the same hemisphere (no long-way slerps between frames)
      if (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0) { vals.push(-q[0], -q[1], -q[2], -q[3]); prev = [-q[0], -q[1], -q[2], -q[3]]; }
      else { vals.push(...q); prev = q; }
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, vals));
  }
  tracks.push(new THREE.VectorKeyframeTrack(`${rig.bones.Hips.name}.position`, times, baked.frames.flatMap((f) => f.hips)));
  return new THREE.AnimationClip(baked.name, baked.duration, tracks);
}

/** Summary of a baked clip's measurements (worst values). */
export function summarise(baked) {
  const M = baked.metrics.filter((m) => m.rightErr != null);
  const worst = (k, f = Math.max) => (M.length ? M.reduce((a, m) => (m[k] == null ? a : f(a, m[k])), f === Math.max ? -Infinity : Infinity) : null);
  return {
    clip: baked.name, frames: baked.frames.length,
    rightErr: +worst('rightErr').toFixed(4), leftErr: +(worst('leftErr') ?? 0).toFixed(4), shift: +worst('shift').toFixed(4),
    reachR: +worst('reachR').toFixed(3), reachL: +worst('reachL').toFixed(3),
    bendR: +worst('bendR').toFixed(1), bendL: +worst('bendL').toFixed(1),
    elbowRmax: +worst('elbowR').toFixed(1), elbowLmax: +worst('elbowL').toFixed(1),
    legReach: +Math.max(worst('reachLegL'), worst('reachLegR')).toFixed(3),
    bladeLow: +Math.min(...baked.blades.map((b) => Math.min(b.tip.y, b.pommel.y))).toFixed(3),
    // when the sword misses its authored path the most (the arm short of it: the sword follows the fist), and when
    // the wrists bend the most
    rightErrAt: +(M.reduce((a, m) => (m.rightErr > a.v ? { v: m.rightErr, t: m.t } : a), { v: -1, t: 0 }).t).toFixed(3),
    bendRat: +(M.reduce((a, m) => (m.bendR > a.v ? { v: m.bendR, t: m.t } : a), { v: -1, t: 0 }).t).toFixed(3),
    bendLat: +(M.reduce((a, m) => (m.bendL > a.v ? { v: m.bendL, t: m.t } : a), { v: -1, t: 0 }).t).toFixed(3),
  };
}
