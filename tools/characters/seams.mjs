#!/usr/bin/env node
/**
 * SEAMS THAT HOLD: a body whose skin is cut into rigid parts, one bone each, opens where two parts meet as soon as one turns
 * against the other: gaps across Dreadnought's back when he leans, his arms loose at the shoulder when he lifts them, and
 * Super Tahu's shoulders open front and back. Here
 * the parts of a family of bones that meet along a seam share it: along the seam the skin goes half with each, and less and
 * less with the other away from it (the weights spread over the welded surface, a few edges far). What lies away from a
 * seam stays as rigid as it was, and so do the hands, knees, head and horns, which are not in a family.
 *
 * And under each of Dreadnought's shoulders goes what the model leaves out: the joint itself, a short ribbed sleeve from the
 * chest's side into the arm (180 triangles a side, in the black of his own horns), hidden while the arm hangs.
 *
 *   node tools/characters/seams.mjs <fighter.glb> <out.glb> [--limbs]
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/** Which bones share their seams, and how far (rounds of spreading). */
const FAMILIES = [
  { bones: ['Hips', 'Spine', 'Spine1', 'Spine2'], rounds: 10 },
  { bones: ['Spine2', 'LeftShoulder', 'LeftPauldron', 'LeftArm'], rounds: 7 },
  { bones: ['Spine2', 'RightShoulder', 'RightPauldron', 'RightArm'], rounds: 7 },
];
/** Super Tahu's limbs too: his picture-made plates cross the elbows, hips and knees, and came off there in shards. */
const LIMBS = ['Left', 'Right'].flatMap((s) => [
  { bones: [`${s}Arm`, `${s}ForeArm`], rounds: 5 }, { bones: ['Hips', `${s}UpLeg`], rounds: 5 }, { bones: [`${s}UpLeg`, `${s}Leg`], rounds: 5 }, { bones: [`${s}Leg`, `${s}Foot`], rounds: 3 }, { bones: [`${s}ForeArm`, `${s}Hand`], rounds: 4 },
]).concat([{ bones: ['Spine2', 'Neck', 'Head'], rounds: 4, hold: 'Head' }]);
/** Dreadnought's (0.62.5), on the model as FAMILIES left it: `--limbs`. Both thighs meet between the legs, so they share the hips with him. */
// (`whole`: the pointed plate between his legs, front and back, which hung half on each thigh and came apart at every stride:
// the hips' alone; his head whole as well)
const LIMBS_D = [{ bones: ['Hips', 'LeftUpLeg', 'RightUpLeg'], rounds: 7, hold: 'Hips', whole: (p) => Math.abs(p[0]) < 0.055 && p[1] > -0.24 },
  { bones: ['Spine1', 'Spine2', 'LeftShoulder', 'LeftPauldron'], rounds: 5 }, { bones: ['Spine1', 'Spine2', 'RightShoulder', 'RightPauldron'], rounds: 5 }, { bones: ['Spine2', 'Neck', 'Head'], rounds: 6, hold: 'Head' },   ...['Left', 'Right'].flatMap((s) => [
  { bones: [`${s}UpLeg`, `${s}Leg`], rounds: 7 }, { bones: [`${s}Leg`, `${s}Foot`], rounds: 4 }, { bones: [`${s}Arm`, `${s}ForeArm`], rounds: 5 }, { bones: [`${s}ForeArm`, `${s}Hand`], rounds: 4 }])];
const LEAST = 0.05, REACH = 0.03;   // (a share under this is dropped; edges longer than about this carry little)

const limbs = process.argv.includes('--limbs'), [src, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!src || !out) { console.error('usage: seams.mjs <fighter.glb> <out.glb>'); process.exit(1); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), body = doc.getRoot().listNodes().find((n) => n.getMesh() && n.getSkin());
const joints = body.getSkin().listJoints(), at = Object.fromEntries(joints.map((j, i) => [j.getName().replace(/^mixamorig[:_]?/, ''), i]));
const families = limbs ? LIMBS_D : at.LeftPauldron !== undefined && at.LeftHorn === undefined ? [...FAMILIES, ...LIMBS] : FAMILIES;
let soft = 0, all = 0;
for (const prim of body.getMesh().listPrimitives()) {
  const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), I = prim.getIndices().getArray(), N = P.getCount();
  // one point for all the corners that lie on one another
  const key = new Map(), w = new Int32Array(N), X = [];
  for (let i = 0; i < N; i++) { const p = P.getElement(i, []), k = p.map((v) => Math.round(v * 1e4)).join(); if (!key.has(k)) { key.set(k, X.length); X.push(p); } w[i] = key.get(k); }
  const M = X.length, share = Array.from({ length: M }, () => new Map()), near = Array.from({ length: M }, () => new Map());
  for (let i = 0; i < N; i++) { const j = J.getElement(i, []), v = W.getElement(i, []); for (let k = 0; k < 4; k++) if (v[k] > 0) share[w[i]].set(j[k], (share[w[i]].get(j[k]) || 0) + v[k]); }
  const full = (m) => { let s = 0; for (const v of m.values()) s += v; for (const [k, v] of m) m.set(k, v / s); return m; };
  share.forEach(full);
  for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const p = w[I[t + a]], q = w[I[t + b]]; if (p === q) continue;
    const d = Math.hypot(...X[p].map((v, k) => v - X[q][k])), g = Math.exp(-d / REACH); near[p].set(q, g); near[q].set(p, g);
  }
  const touched = new Set();
  for (const F of families) {
    const own = new Set(F.bones.map((b) => at[b]).filter((v) => v !== undefined)); if (own.size < 2) continue;
    // (`hold`: that part itself stays whole, the mask on his head; only its neighbours give)
    if (F.whole) share.forEach((m, i) => { if ([...m.keys()].every((k) => own.has(k)) && F.whole(X[i])) share[i] = new Map([[at[F.hold], 1]]); });
    const held = new Set([...Array(M).keys()].filter((i) => F.hold && (share[i].get(at[F.hold]) || 0) > 0.5 && (!F.whole || F.whole(X[i]))));
    const inside = [...Array(M).keys()].filter((i) => [...share[i].keys()].every((k) => own.has(k))), is = new Set(inside);
    // (points another family or a rigid part has a share in stay as they are, and hold)
    for (let r = 0; r < F.rounds; r++) {
      const next = new Map();
      for (const i of inside) {
        if (held.has(i)) continue;
        const m = new Map(share[i]); let s = 1; for (const [k, v] of m) m.set(k, v);
        for (const [q, g] of near[i]) if (is.has(q)) { s += g; for (const [k, v] of share[q]) m.set(k, (m.get(k) || 0) + v * g); }
        for (const [k, v] of m) m.set(k, v / s); next.set(i, m);
      }
      for (const [i, m] of next) share[i] = m;
    }
    for (const i of inside) { if (Math.max(...share[i].values()) < 0.999 || (F.whole && F.whole(X[i]))) touched.add(i); }
  }
  for (const i of touched) {
    const top = [...share[i]].filter(([, v]) => v >= LEAST).sort((a, b) => b[1] - a[1]).slice(0, 4); share[i] = full(new Map(top));
  }
  // written back in quarters of a hundredth, their sum one
  for (let i = 0; i < N; i++) {
    all++; if (!touched.has(w[i])) continue; const e = [...share[w[i]]]; if (e.length > 1) soft++;
    const v = [0, 0, 0, 0], j = [0, 0, 0, 0]; e.forEach(([k, s], q) => { j[q] = k; v[q] = Math.round(s * 51) / 51; }); v[0] += 1 - v.reduce((a, b) => a + b, 0);
    J.setElement(i, j); W.setElement(i, v);
  }
}
// the sleeves: rings from the chest to the arm's joint (mesh units), on a plain black patch of his picture
const DARK = { u: [0.441, 0.458], v: [0.673, 0.690] }, RINGS = 10, SIDES = 10;
if (at.LeftHorn !== undefined && !limbs) {
  const prim = body.getMesh().listPrimitives()[0], add = { POSITION: [], NORMAL: [], TEXCOORD_0: [], JOINTS_0: [], WEIGHTS_0: [] }, tri = [], N = prim.getAttribute('POSITION').getCount();
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const a = [0.20 * s, 0.512, -0.012], b = [0.372 * s, 0.502, -0.060], d = b.map((v, k) => v - a[k]), l = Math.hypot(...d), z = d.map((v) => v / l);
    const x0 = [0, 1, 0], c = x0.reduce((q, v, k) => q + v * z[k], 0), x1 = x0.map((v, k) => v - z[k] * c), xl = Math.hypot(...x1), x = x1.map((v) => v / xl);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], base = N + add.POSITION.length / 3;
    for (let r = 0; r < RINGS; r++) for (let q = 0; q <= SIDES; q++) {
      const t = r / (RINGS - 1), f = q / SIDES * 2 * Math.PI, R = 0.082 * (r % 2 ? 1 : 0.86), m = x.map((v, k) => v * Math.cos(f) + y[k] * Math.sin(f)), w = t * t * (3 - 2 * t);
      add.POSITION.push(...a.map((v, k) => v + d[k] * t + m[k] * R)); add.NORMAL.push(...m);
      add.TEXCOORD_0.push(DARK.u[0] + (DARK.u[1] - DARK.u[0]) * Math.abs(2 * q / SIDES - 1), DARK.v[0] + (DARK.v[1] - DARK.v[0]) * t);
      const e = Math.round(w * 51) / 51; add.JOINTS_0.push(at[side + 'Shoulder'], at[side + 'Arm'], 0, 0); add.WEIGHTS_0.push(1 - e, e, 0, 0);
      if (r && q) { const i = base + r * (SIDES + 1) + q, j = i - SIDES - 1; tri.push(j - 1, j, i, j - 1, i, i - 1); }
    }
  }
  for (const [name, v] of Object.entries(add)) {
    const A = prim.getAttribute(name), old = A.getArray(), full = !A.getNormalized() || old instanceof Float32Array ? 1 : { Int16Array: 32767, Uint16Array: 65535, Uint8Array: 255, Int8Array: 127 }[old.constructor.name];
    const next = new old.constructor(old.length + v.length); next.set(old); v.forEach((q, i) => { next[old.length + i] = full === 1 ? q : Math.round(q * full); }); A.setArray(next);
  }
  const I = prim.getIndices(), old = I.getArray(), next = new old.constructor(old.length + tri.length); next.set(old); next.set(tri, old.length); I.setArray(next);
}
console.log(`${src}: ${soft} of ${all} corners shared between bones`);
await io.write(out, doc);
