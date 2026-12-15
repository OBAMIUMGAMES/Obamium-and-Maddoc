/**
 * Key-pose optimiser of the greatsword pipeline. An animator's key says what the sword should do (roughly where the
 * lead fist is, which way the blade points, which way its edge faces); with DREADNOUGHT's short arms, wide shoulders
 * and bulky armour most such guesses bend a wrist too far, straighten an arm or put the blade through a pauldron. This
 * searches close to the intent - the blade's direction within a cone, the grip within a small box, the roll free or
 * near the edge's intent - for the placement where both hands hold the handle most naturally and nothing intersects:
 *   cost = wrists bent past a natural grip + arms straightened or cramped + the hold having to move the sword +
 *          the blade, guard or pommel inside his torso / pauldrons / head / horns + straying from the intent.
 * Deterministic (seeded); used on key poses only - the frames between them are interpolated and measured.
 */
import * as THREE from 'three';
import { rollForEdge } from './solver.mjs';

const D = Math.PI / 180;

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Vertex subset of his body the sword must stay clear of: everything but the arms, hands and fingers. */
export function clearanceSet(rig, stride = 5) {
  const { joints, weights, count } = rig.mesh, names = rig.list.map((b) => b.name);
  const keep = [];
  for (let i = 0; i < count; i += stride) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > bw) { bw = weights[i * 4 + k]; best = joints[i * 4 + k]; }
    if (/(Arm|ForeArm|Hand)/.test(names[best]) && !/Shoulder/.test(names[best])) continue;
    keep.push(i);
  }
  return Int32Array.from(keep);
}

/** Skin only a subset of vertices (rig space) into out. */
export function skinSubset(rig, idx, out) {
  const { raw, joints, weights } = rig.mesh, list = rig.list;
  rig.armature.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(rig.armature.matrixWorld).invert();
  const mats = list.map((b, k) => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).multiply(rig.mesh.ibm[k]).elements);
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j], x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) {
      const w = weights[i * 4 + k];
      if (w <= 0) continue;
      const m = mats[joints[i * 4 + k]];
      ox += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); oy += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); oz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
    out[j * 3] = ox; out[j * 3 + 1] = oy; out[j * 3 + 2] = oz;
  }
  return out;
}

/** The greatsword's half-width along its length (weapon units, measured on its mesh): pommel, handle, guard, blade. */
const WIDTH = [[0, 0.05], [0.05, 0.075], [0.15, 0.075], [0.25, 0.06], [0.3, 0.02], [0.5, 0.02], [0.55, 0.14], [0.6, 0.185],
  [0.66, 0.188], [0.7, 0.14], [0.8, 0.14], [0.95, 0.113], [1.0, 0.1], [1.2, 0.09], [1.3, 0.126], [1.45, 0.104], [1.6, 0.07], [1.7, 0.02]];
const halfWidth = (y) => { for (let i = 1; i < WIDTH.length; i++) if (y <= WIDTH[i][0]) { const [y0, w0] = WIDTH[i - 1], [y1, w1] = WIDTH[i]; return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0); } return 0.02; };

/**
 * The sword's clearance from his body (rig units, < 0: inside): the flat sword sampled across its real width (the
 * guard's crossbar, the blade's edges and centre line, the pommel) every 0.05 along it, less its thickness - except
 * the stretch of handle inside and just beside his fists - against the body subset. Returns { min, part }.
 */
export function swordClearance(solver, pts, n) {
  const W = solver.weapon, g = solver.grip;
  W.socket.updateMatrixWorld(true);
  const m = W.socket.matrixWorld.elements, sf = solver.def.sizeFactor || 1;
  const samples = [];
  for (let y = 0; y <= 1.7001; y += 0.05) {
    if (y > g.secondary - 0.07 && y < g.primary + 0.07) continue; // inside the fists
    const w = halfWidth(y);
    for (const x of [-w, 0, w]) {
      const lx = x * sf, ly = y * sf;
      samples.push([m[0] * lx + m[4] * ly + m[12], m[1] * lx + m[5] * ly + m[13], m[2] * lx + m[6] * ly + m[14], y]);
    }
  }
  let min = Infinity, at = 0, sp = null, bj = 0;
  for (const smp of samples) {
    const [sx, sy, sz, y] = smp;
    for (let j = 0; j < n; j++) {
      const dx = pts[j * 3] - sx, dy = pts[j * 3 + 1] - sy, dz = pts[j * 3 + 2] - sz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < min) { min = d2; at = y; sp = smp; bj = j; }
    }
  }
  const part = at < g.secondary ? 'pommel' : at < solver.def.guard - 0.08 ? 'handle' : at < solver.def.blade[0] ? 'guard' : 'blade';
  // the nearest pair: the sword's point and his body's (to push the sword out along)
  return { min: Math.sqrt(min) - 0.03, part, sp: sp ? [sp[0], sp[1], sp[2]] : null, bp: [pts[bj * 3], pts[bj * 3 + 1], pts[bj * 3 + 2]], bj };
}

/**
 * Optimise a key's sword placement for a body pose.
 * @param {ReturnType<import('./solver.mjs').createSolver>} solver
 * @param {object} pose the key's pose (its body); pose.sword the intent { grip, aim, roll? , edge? }
 * @param {{cone?:number, box?:number, rollFree?:boolean, rollRange?:number, iters?:number, seed?:number,
 *   minClear?:number, groundMin?:number, weights?:object}} o cone: deg the aim may turn; box: units the grip may move;
 *   rollFree: any roll (else within rollRange deg of the intent's); groundMin: the blade's ends kept that high
 *   (groundRel: above his body's lowest point); groundAt: the blade's lowest end met at that height
 *   (a key in his chest's frame - sword.sw 1 with sword.loc - is optimised in that frame)
 * @returns {{sword:{grip:number[],aim:number[],roll:number}, frame:'world'|'loc', cost:number, m:object, clear:object}}
 */
export function optimiseKey(solver, pose, o = {}) {
  // a double-edged blade: either edge may face the intent's way - both searched, the better kept
  if (o.edgeEither && pose.sword.edge && !pose.sword.loc) {
    const a = optimiseKey(solver, pose, { ...o, edgeEither: false });
    const flip = { ...pose, sword: { ...pose.sword, edge: pose.sword.edge.map((v) => -v) } };
    const b = optimiseKey(solver, flip, { ...o, edgeEither: false, seed: (o.seed || 7) + 1000 });
    if (a.cost <= b.cost) { solver.solve({ ...pose, sword: a.sword }); return a; }
    return b;
  }
  const rig = solver.rig;
  const set = o.set || (optimiseKey._set ||= clearanceSet(rig));
  const pts = o.pts || (optimiseKey._pts ||= new Float32Array(set.length * 3));
  const R = rng(o.seed || 7);
  const cone = (o.cone ?? 14) * D, box = o.box ?? 0.05, iters = o.iters ?? 260;
  const minClear = o.minClear ?? 0.03;
  const W = { wrist: 1, reach: 6, cramp: 2, shift: 60, clear: 40, aim: 0.6, grip: 25, roll: 0.25, ground: 40, ...(o.weights || {}) };
  // a key that holds the sword in his chest's frame (sw 1: the roll) is optimised in that frame
  const inLoc = !!(pose.sword.loc && (pose.sword.sw ?? 0) > 0.999);
  const intent = inLoc ? pose.sword.loc : pose.sword;
  // one hand on the handle (lw < 0.5): the free left hand's wrist and reach are no part of the hold
  const oneHand = (pose.lw ?? 1) < 0.5;
  // the blade kept out of the ground (its lowest end above groundMin), where asked
  const groundMin = o.groundMin ?? null;
  // or met at a height (groundAt: the blade's lowest end there - a strike into the ground)
  const groundAt = o.groundAt ?? null;
  const aim0 = new THREE.Vector3().fromArray(intent.aim).normalize();
  const grip0 = new THREE.Vector3().fromArray(intent.grip);
  const roll0 = intent.edge ? null : intent.roll ?? 0;
  const rollIntent = intent.edge ? rollForEdge(intent.aim, intent.edge) : roll0;
  const evalCand = (grip, aim, roll) => {
    const sw = { grip: grip.toArray(), aim: aim.toArray(), roll };
    const m = solver.solve({ ...pose, sword: inLoc ? { ...pose.sword, loc: sw } : sw });
    skinSubset(rig, set, pts);
    const c = swordClearance(solver, pts, set.length);
    const wr = Math.max(0, m.bendR - 22) ** 2 / 100 + (oneHand ? 0 : Math.max(0, m.bendL - 22) ** 2 / 100);
    const reach = Math.max(0, m.reachR - 0.88) * 10 + (oneHand ? 0 : Math.max(0, (m.reachL ?? 0) - 0.86) * 10);
    const cramp = Math.max(0, 0.42 - m.reachR) * 10 + (oneHand ? 0 : Math.max(0, 0.4 - (m.reachL ?? 1)) * 10);
    const clr = Math.max(0, minClear - c.min) * 10;
    let gnd = 0;
    if (groundMin !== null) {
      // (groundRel: above his body's own lowest point - a key the bake will set on the ground)
      let base = 0;
      if (o.groundRel && o.groundSet) { skinSubset(rig, o.groundSet, o.groundPts); base = Infinity; for (let j = 1; j < o.groundPts.length; j += 3) if (o.groundPts[j] < base) base = o.groundPts[j]; }
      const b = solver.blade();
      gnd = Math.max(0, groundMin - (Math.min(b.tip.y, b.pommel.y) - base)) * 10;
    }
    if (groundAt !== null) { const b = solver.blade(); gnd += Math.abs(Math.min(b.tip.y, b.pommel.y) - groundAt) * 10; }
    let dr = roll - rollIntent; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI;
    const cost = W.wrist * wr + W.reach * reach + W.cramp * cramp + W.shift * (m.shift || 0) + W.clear * clr + W.ground * gnd
      + W.aim * (aim.angleTo(aim0) / D) ** 2 / 25 + W.grip * grip.distanceToSquared(grip0) * 100 + (o.rollFree ? 0 : W.roll * Math.abs(dr) / D / 10);
    return { cost, m, c };
  };
  const randAim = (base, ang) => {
    const axis = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).cross(base).normalize();
    return base.clone().applyAxisAngle(axis, ang * Math.sqrt(R())).normalize();
  };
  let best = { grip: grip0.clone(), aim: aim0.clone(), roll: rollIntent };
  let bestE = evalCand(best.grip, best.aim, best.roll);
  const rollSpan = o.rollFree ? Math.PI : (o.rollRange ?? 45) * D;
  // a coarse scatter, then a shrinking local search around the best
  for (let k = 0; k < iters; k++) {
    const local = k > iters * 0.4, s = local ? 0.35 * (1 - (k - iters * 0.4) / (iters * 0.6)) + 0.05 : 1;
    const base = local ? best : { grip: grip0, aim: aim0, roll: rollIntent };
    const g = base.grip.clone().add(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2 * box * s));
    if (g.distanceTo(grip0) > box * 1.6) continue;
    const a = randAim(base.aim, cone * s);
    if (a.angleTo(aim0) > cone) continue;
    let r = base.roll + (R() - 0.5) * 2 * rollSpan * s;
    if (!o.rollFree) { let dr = r - rollIntent; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; if (Math.abs(dr) > rollSpan) continue; }
    const e = evalCand(g, a, r);
    if (e.cost < bestE.cost) { best = { grip: g, aim: a, roll: r }; bestE = e; }
  }
  // leave the solver posed at the result
  const fin = evalCand(best.grip, best.aim, best.roll);
  return { sword: { grip: best.grip.toArray().map((v) => +v.toFixed(4)), aim: best.aim.toArray().map((v) => +v.toFixed(4)), roll: +best.roll.toFixed(4) }, frame: inLoc ? 'loc' : 'world', cost: fin.cost, m: fin.m, clear: fin.c };
}
