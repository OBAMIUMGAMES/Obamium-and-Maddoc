/**
 * The parkour clips of the game: cut from library.py's bakes (<dir>/<fighter>.json, .bin) and put into the fighter's
 * traversal library (assets/models/traversal/<fighter>.glb) beside the clips tools/traversal/bake.mjs made, in place
 * of the ones they replace.
 *   node tools/parkour/library.mjs <dir> [toaku tahu dreadnought tonua]
 * Order: tools/traversal/bake.mjs first (it writes the whole file), then this.
 * Three captured moves of the pack, as bake.mjs laid them on the fighter (--pack=<dir> takes them from other libraries), carry
 * the climbing. "Climbing Up Wall" (TR_ClimbUp) is PK_Climb: it starts at the right hand's new hold, what holds keeps its
 * place on the wall, and PK_ClimbOn ends in its first frame. "Braced Hang To Crouch" (TR_Mantle) is how he comes over every
 * edge, from the pull (PK_Ledge) or from his hands on it (PK_Mantle); getting up out of its crouch is made here. "Falling To
 * Landing" (TR_Land) is PK_Land; the big one has its arms in the air and comes down on his knee.
 *
 * Each clip keeps the body's own motion about a ROOT the controller moves: the root's travel (metadata `rootCurve`: rig
 * units, clip seconds, z = 0 the obstacle's near face or the wall, y = 0 the ground he comes from; `yaw` where he turns
 * round) is left out of the hips' track. `contacts`: which hand or foot is planted when, and where; `steps`: how the
 * feet stand to each other through the run in and out (to join it to the run on the right foot); `events`: the moments
 * the controller needs. src/js/traversal/parkour.js plays them.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { LimbIk } from '../../src/js/traversal/limbIk.js';

const [dir, ...who] = process.argv.slice(2).filter((v) => !v.startsWith('--')), packDir = (process.argv.find((v) => v.startsWith('--pack=')) || '').slice(7);
const FPS = 20;
/** What the parkour clips replace. */
/** How fast each comes over an edge (1: as captured). */
const PACE = { tonua: 1.18, toaku: 0.95, tahu: 0.9, dreadnought: 0.68 };
const GONE = ['TR_Vault', 'TR_Land', 'TR_LandHard', 'TR_LandRoll', 'TR_HangJump', 'TR_Mantle', 'TR_Drop', 'TR_ClimbUp', 'TR_ClimbDown', 'TR_ClimbIdle', 'TR_SlideIn', 'TR_Slide', 'TR_SlideOut', 'TR_Hang', 'TR_ShimmyR', 'TR_ShimmyL'];
const r3 = (v) => Math.round(v * 1e3) / 1e3, r4 = (v) => Math.round(v * 1e4) / 1e4;
const clamp01 = (v) => Math.max(0, Math.min(1, v)), ss = (a, b, t) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)|headfront|_End$/;

/** Each clip: its events from the bake's marks, the span kept, how its root goes. */
const CUT = {
  PK_Hurdle: vault, PK_Speed: vault, PK_Step: vault, PK_StepUp: vault, PK_Long: vault, PK_Longer: vault,
  PK_Mantle: (c, m, big, pace) => { const e = { push: m('last push'), hands: m('hands on'), foot: m('foot on') }, over = { join: e.hands + 0.04, blend: 0.2, from: 0.21, rate: pace * 1.3 }; return { e, a: e.push - 0.5, b: over.join + 1.51 / over.rate + 0.25, y: 'onto', over }; },
  PK_ClimbOn: (c, m, big) => { const e = { push: m('last step'), wall: m('foot on the wall') }; return { e, a: e.push - (big ? 0.7 : 0.5), b: c.contacts.find((k) => k.limb === 'hR').t0 + (big ? 0.24 : 0.14), y: 'up' }; },
  PK_Ledge: (c, m, big, pace) => { const e = { jump: m('jump'), catch: m('catch'), pull: m('pull'), press: m('press'), foot: m('foot up') }, over = { join: e.pull + 0.1, blend: 0.28, from: 0.1, rate: pace }; return { e, a: m('gather') - 0.1, b: over.join + 1.62 / pace + 0.3, y: 'onto', over }; },
  PK_Down: (c, m, big) => { const e = { turn: m('turns'), hands: m('hands on the edge'), hang: m('hangs'), release: m('lets go'), land: m('lands') }; e.recovered = e.land + (big ? 0.9 : 0.5); return { e, a: e.turn - 0.35, b: e.land + (big ? 1.1 : 0.7), y: 'down', turn: [e.turn - 0.05, e.hands, 0, 1] }; },
  PK_Slide: (c, m, big) => { const e = { hip: m('on the hip'), up: m('foot under him') }; return { e, a: e.hip - (big ? 0.7 : 0.5), b: e.up + (big ? 1.0 : 0.65), y: 'flat' }; },
  PK_Dive: (c, m, big) => { const e = air(m, big ? 'throws himself out' : 'off the edge', big); return { e, a: e.takeoff - 0.2, b: e.up + (big ? 0.95 : 0.4), y: 'air' }; },
  PK_WallDive: (c, m, big) => { const e = air(m, 'throws himself out', big); e.wall = m('foot on the wall'); return { e, a: e.wall, b: e.up + (big ? 0.95 : 0.4), y: 'air', turn: [e.wall, e.takeoff + 0.05, 1, 0] }; },
  PK_Land: (c, m, big) => { const e = air(m, 'off the edge', big); if (!big) { e.up = e.land + 0.45; e.recovered = e.land + 0.62; } return { e, a: Math.max(e.takeoff, e.land - 0.7), b: big ? e.up + 1.0 : e.land + 0.82, y: 'air', fall: true }; },
  PK_Roll: (c, m, big) => { const e = air(m, 'off the edge', big); return { e, a: Math.max(e.takeoff, e.land - 0.6), b: e.up + (big ? 0.95 : 0.4), y: 'air' }; },
  // (out of a long fall, on the spot: at the bake's own rate, the ground meets him in two or three of its frames)
  PK_Hero: (c, m) => { const e = { land: m('touches down'), hit: m('fist and knee'), up: m('pushes up') }; e.recovered = (c.n - 1) / 30 - 0.1; return { e: { takeoff: 0, ...e }, a: 0, b: 99, y: 'air', fps: 30 }; },
};
function vault(c, m, big) { const e = { push: m('last push'), land: m('land and run') }; return { e, a: e.push - (big ? 0.85 : 0.65), b: e.land + (big ? 0.6 : 0.42), y: 'over' }; }
const SHOW = /^PK_(\w+[BC]|Flip\w+|WallFlip)$/;
for (const k of ['Hurdle', 'Speed', 'Long', 'Longer']) for (const v of 'BC') CUT[`PK_${k}${v}`] = vault;
for (const k of ['Side', 'Gainer', 'Webster', 'Cork', 'Double']) CUT[`PK_Flip${k}`] = CUT.PK_Dive;
CUT.PK_WallFlip = (c, m, big) => { const e = air(m, 'off the edge', big); e.wall = m('foot on the wall'); return { e, a: e.wall, b: e.up + 0.4, y: 'air', turn: [e.wall + 0.08, e.takeoff, 1, 0] }; };
/** Flight events: off the ground, first touch, back in a run or on his feet. */
function air(m, off, big) {
  const e = { takeoff: m(off), land: m('touches down') ?? m('hands down') ?? m('crashes down') };
  if (big) { e.knee = m('knee and fist'); e.up = m('pushes up'); e.recovered = e.up + 0.85; } else { e.up = m('up and running') ?? e.land + 0.45; e.recovered = m('up and running') ?? e.land + 0.85; }
  return e;
}
const gauss = (v, sigma) => {                                             // (its ends carried on as they go)
  const n = v.length, w = Math.ceil(sigma * 3), out = new Float64Array(n);
  const at = (i) => (i < 0 ? v[0] + (v[0] - v[Math.min(n - 1, -i)]) : i >= n ? v[n - 1] + (v[n - 1] - v[Math.max(0, 2 * (n - 1) - i)]) : v[i]);
  for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = -w; j <= w; j++) { const g = Math.exp(-0.5 * (j / sigma) ** 2); s += g * at(i + j); k += g; } out[i] = s / k; }
  return out;
};

async function build(id) {
  const J = JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8')), bin = readFileSync(`${dir}/${id}.bin`), B = J.bones.length, F = J.frames;
  const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), Q = new Int16Array(buf, 0, F * B * 4), P = new Float32Array(buf, F * B * 8, F * 3);
  const src = 1 / J.scale, big = id === 'dreadnought', stand = J.stand;      // shares of his height -> rig units
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  // his skeleton at rest, for where his feet and hands are
  const model = await io.read(existsSync(`${dir}/../${id}.glb`) && id === 'tonua' ? `${dir}/../${id}.glb` : `assets/models/${id}.glb`);
  const rest = new Map(), up = new Map();
  for (const n of model.getRoot().listSkins()[0].listJoints()) rest.set(short(n.getName()), n);
  for (const [k, n] of rest) { const p = n.getParentNode(); up.set(k, p && rest.has(short(p.getName())) ? short(p.getName()) : null); }
  const bone = (f, k, out) => { const i = (f * B + k) * 4; return out.set(Q[i] / 32767, Q[i + 1] / 32767, Q[i + 2] / 32767, Q[i + 3] / 32767).normalize(); };
  const qa = new THREE.Quaternion(), va = new THREE.Vector3();
  const end = (q, hips, name) => {                                         // (rig units, the clip's frame)
    const chain = []; for (let k = name; k; k = up.get(k)) chain.unshift(k);
    const at = new THREE.Vector3(), rot = new THREE.Quaternion();
    for (const k of chain) { if (k === 'Hips') at.copy(hips); else at.add(va.fromArray(rest.get(k).getTranslation()).applyQuaternion(rot)); rot.multiply(q.get(k) || qa.identity()); }
    return at;
  };

  const file = id === 'tonua' ? `${dir}/../traversal/tonua.glb` : `assets/models/traversal/${id}.glb`;   // (he is no playable fighter: his stays with the course)
  const doc = existsSync(file) ? await io.read(file) : new Document();
  const root = doc.getRoot(), buffer = root.listBuffers()[0] || doc.createBuffer(), scene = root.listScenes()[0] || doc.createScene('traversal');
  const meta = root.getExtras().traversal || { version: 1, id, legScale: r4(J.stand / 0.53), height: r4(src), clips: {} };
  const keep = J.bones.map((n, k) => [n, k]).filter(([n]) => !FINGER.test(n));
  const pack = (packDir ? await io.read(`${packDir}/${id}.glb`) : doc).getRoot(), climb = climbing(), over = captured('TR_Mantle'), falls = captured('TR_Land');
  for (const a of root.listAnimations()) if (/^PK_/.test(a.getName()) || GONE.includes(a.getName())) { delete meta.clips[a.getName()]; for (const c of a.listChannels()) c.dispose(); for (const q of a.listSamplers()) q.dispose(); a.dispose(); }
  const nodes = new Map(root.listNodes().map((n) => [short(n.getName()), n]));
  const node = (k) => { if (!nodes.has(k)) { const n = doc.createNode(rest.get(k).getName()); scene.addChild(n); nodes.set(k, n); } return nodes.get(k); };

  /** A clip of the pack: { M, T, at(t) } - his pose (rotations by bone, the hips in the clip's frame, its root's travel in them) at t. */
  function captured(name) {
    const X = pack.getExtras().traversal.clips, M = X[name], anim = pack.listAnimations().find((a) => a.getName() === name);
    if (!anim) throw new Error(`${id}: no ${name} (run tools/traversal/bake.mjs first, or --pack=<dir>)`);
    const tr = new Map(), R = M.rootCurve, T = M.duration;
    for (const c of anim.listChannels()) tr.set(short(c.getTargetNode().getName()) + (c.getTargetPath() === 'rotation' ? '' : '.at'), c.getSampler());
    const val = (k, t, out) => {
      const s = tr.get(k), I = s.getInput(), O = s.getOutput(), N = I.getCount(); let i = 0; while (i < N - 2 && I.getElement(i + 1, [])[0] <= t) i++;
      const t0 = I.getElement(i, [])[0], j = Math.min(N - 1, i + 1), t1 = I.getElement(j, [])[0], u = t1 > t0 ? clamp01((t - t0) / (t1 - t0)) : 0, A = O.getElement(i, []), B = O.getElement(j, []);
      return O.getElementSize() === 4 ? out.fromArray(A).normalize().slerp(new THREE.Quaternion().fromArray(B).normalize(), u) : out.fromArray(A).lerp(new THREE.Vector3().fromArray(B), u);
    };
    const at = (t) => {
      const q = new Map(), hip = val('Hips.at', t, new THREE.Vector3());
      for (const [k] of keep) if (rest.has(k)) q.set(k, tr.has(k) ? val(k, t, new THREE.Quaternion()) : new THREE.Quaternion().fromArray(rest.get(k).getRotation()));
      if (R) { let i = 0; while (i < R.t.length - 2 && R.t[i + 1] < t) i++; const u = clamp01((t - R.t[i]) / (R.t[i + 1] - R.t[i])), c = (j) => R.p[i * 3 + j] + (R.p[i * 3 + 3 + j] - R.p[i * 3 + j]) * u; hip.y += c(1); hip.z += c(2); }
      return { q, hip };
    };
    return { M, T, at };
  }
  const bodyOf = () => { const top = new THREE.Object3D(), bones = {}; for (const [k, nd] of rest) { const o = bones[k] = new THREE.Object3D(); o.position.fromArray(nd.getTranslation()); o.quaternion.fromArray(nd.getRotation()); } for (const [k, p] of up) (p ? bones[p] : top).add(bones[k]); return { bones, ik: new LimbIk({ bones }) }; };

  let body0 = null;
  // (each knee over its own hip and the feet apart: the one who was filmed swings a knee out and brings his feet together on
  // one line, which on their long legs reads as a leg folded across; the elbows a little nearer his sides)
  const V3 = () => new THREE.Vector3(), basis = (d, n) => { const y = V3().crossVectors(n, d).normalize(); return new THREE.Matrix4().makeBasis(d, y, V3().crossVectors(d, y)); };
  const bend = (bones, p, [A, B, E], side, wide, out, to, elbow) => {
    const a = bones[A].getWorldPosition(V3()), b = bones[B].getWorldPosition(V3()), e = bones[E].getWorldPosition(V3()), l1 = a.distanceTo(b), l2 = b.distanceTo(e);
    const e1 = to ? to(a, e.clone(), l1 + l2) : e.clone(); if (wide) { const x = side * e.x / src, m = wide, q = 0.05; e1.x = side * src * (x > m + q ? x : x < m - q ? m : m + (x - m + q) ** 2 / (4 * q)); }
    const w = e1.clone().sub(a), D = Math.min(w.length(), (l1 + l2) * 0.999), u = w.normalize(); e1.copy(a).addScaledVector(u, D);
    const pole = b.clone().sub(a).addScaledVector(e.clone().sub(a).normalize(), -b.clone().sub(a).dot(e.clone().sub(a).normalize())), len = pole.length(); if (len < 1e-3) return;
    if (elbow) pole.copy(elbow); else pole.x = pole.x * out + side * 0.06 * len; pole.addScaledVector(u, -pole.dot(u)).normalize();
    const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), k = a.clone().addScaledVector(u, l1 * c).addScaledVector(pole, l1 * Math.sqrt(Math.max(0, 1 - c * c)));
    const n0 = V3().crossVectors(b.clone().sub(a), e.clone().sub(b)).normalize(), n1 = V3().crossVectors(k.clone().sub(a), e1.clone().sub(k)).normalize(); if (!(n0.lengthSq() > 0.5) || !(n1.lengthSq() > 0.5)) return;
    const W = [A, B, E].map((x) => bones[x].getWorldQuaternion(new THREE.Quaternion()));
    const turn = (d0, d1) => new THREE.Quaternion().setFromRotationMatrix(basis(d1.normalize(), n1).multiply(basis(d0.normalize(), n0).transpose()));
    const q1 = turn(b.clone().sub(a), k.clone().sub(a)).multiply(W[0]), q2 = turn(e.clone().sub(b), e1.clone().sub(k)).multiply(W[1]), up0 = bones[A].parent.getWorldQuaternion(new THREE.Quaternion());
    p.q.set(A, up0.invert().multiply(q1)); p.q.set(B, q1.clone().invert().multiply(q2)); p.q.set(E, q2.clone().invert().multiply(W[2]));
  };
  /** Neither elbow nor hand above its shoulder: that arm brought down and opened out to its own side. */
  const low = (q, hip) => {
    const { bones, ik } = body0 ||= bodyOf(), p = { q, hip }; for (const [k, r] of q) bones[k].quaternion.copy(r); bones.Hips.position.copy(hip); ik.refresh();
    const at = (k) => bones[k].getWorldPosition(V3()), across = at('LeftArm').sub(at('RightArm')).setY(0).normalize(), on = V3().set(-across.z, 0, across.x);
    for (const [sd, n] of [['Left', 1], ['Right', -1]]) {
      const a = at(`${sd}Arm`), b = at(`${sd}ForeArm`), e = at(`${sd}Hand`), l1 = a.distanceTo(b), L = l1 + b.distanceTo(e);
      const w = Math.max(ss(-0.45, 0.2, (b.y - a.y) / l1), ss(-0.35, 0.25, (e.y - a.y) / L)); if (w <= 0) continue;
      const d = e.clone().sub(a), D = d.length(), to = V3().copy(across).multiplyScalar(n * 0.8).addScaledVector(on, 0.32).setY(-0.5).normalize();
      const out = d.normalize().lerp(to, w).normalize(), r = D + (0.8 * L - D) * w;
      bend(bones, p, [`${sd}Arm`, `${sd}ForeArm`, `${sd}Hand`], n, 0, 0.8, (o) => o.clone().addScaledVector(out, r), b.clone().sub(a).normalize().lerp(V3().copy(on).multiplyScalar(-1).setY(-0.5), w));
    }
  };
  /** In the air: squarely over his feet instead of twisted, a knee over each hip, the elbows bent and his hands out before him. */
  const falling = (p, w) => {
    if (w <= 0) return; const { bones, ik } = body0 ||= bodyOf(), put = () => { for (const [k, q] of p.q) bones[k].quaternion.copy(q); bones.Hips.position.copy(p.hip); ik.refresh(); };
    const f = V3().set(0, 0, 1).applyQuaternion(p.q.get('Hips')), y = Math.atan2(f.x, f.z); p.q.get('Hips').premultiply(qa.setFromAxisAngle(va.set(0, 1, 0), -0.75 * y * w)); put();
    const was = new Map([...p.q].map(([k, q]) => [k, q.clone()]));
    for (const [sd, n] of [['Left', 1], ['Right', -1]]) {
      bend(bones, p, [`${sd}UpLeg`, `${sd}Leg`, `${sd}Foot`], n, 0.07, 0.3);
      bend(bones, p, [`${sd}Arm`, `${sd}ForeArm`, `${sd}Hand`], n, 0, 0.8, (a, e, l) => e.sub(a).normalize().lerp(V3().set(n * 0.8, -0.16, 0.5).normalize(), 0.85).normalize().multiplyScalar(l * 0.78).add(a), V3().set(n * 0.35, -1, -0.45));
    }
    if (w < 1) for (const [k, q] of was) p.q.set(k, q.slerp(p.q.get(k), w));
  };

  /**
   * FALLING, made for each body (what cliff jumpers, stunt falls and good games have in common): the trunk nearly upright and a
   * little ahead, the eyes on where he will come down, the arms out to the sides working for balance, one leg ahead of the
   * other. A long fall tips him further, opens him up, and the arms and legs work more. `reach` (0..1): the ground is near -
   * both legs down for it, the arms coming in. ph: how far through the loop; k: 0 a short fall, 1 a long one.
   */
  const FALL = {
    //            how long a loop is, s: short, long    arms: deg over the level, how far they swing, forward   the trunk's lean, deg
    tonua: { T: [0.8, 0.8], up: [16, 30], swing: [20, 34], on: [10, 0], lean: [10, 30], leg: [16, 30], bend: [0.80, 0.78], arm: 0.86 },
    toaku: { T: [1.05, 1.05], up: [0, 20], swing: [17, 28], on: [20, 6], lean: [11, 28], leg: [12, 25], bend: [0.84, 0.81], arm: 0.85 },
    tahu: { T: [1.1, 1.1], up: [-4, 14], swing: [16, 25], on: [20, 8], lean: [11, 26], leg: [12, 24], bend: [0.85, 0.82], arm: 0.85 },
    dreadnought: { T: [1.6, 1.6], up: [-30, -16], swing: [8, 14], on: [22, 14], lean: [8, 18], leg: [8, 15], bend: [0.87, 0.85], arm: 0.84 },
  }[id];
  const RAD = Math.PI / 180, SIN = (v) => Math.sin(2 * Math.PI * v), restW = new Map();
  const worldRest = (k) => { if (!restW.has(k)) { const p = up.get(k), l = new THREE.Quaternion().fromArray(rest.get(k).getRotation()); restW.set(k, p ? worldRest(p).clone().multiply(l) : l); } return restW.get(k); };
  const fallPose = (ph, k, reach = 0) => {
    const { bones, ik } = body0 ||= bodyOf(), L = (a) => a[0] + (a[1] - a[0]) * k, Z = standing, p = { q: new Map([...Z.q].map(([n, q]) => [n, q.clone()])), hip: new THREE.Vector3(0, stand * src, 0) };
    const put = () => { for (const [n, q] of p.q) bones[n].quaternion.copy(q); bones.Hips.position.copy(p.hip); ik.refresh(); };
    // (a bone turned about an axis of the world, what hangs on it carried along)
    const turn = (n, x, y, z) => { if (!p.q.has(n)) return; put(); const par = bones[n].parent.getWorldQuaternion(new THREE.Quaternion()), d = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD)); p.q.get(n).premultiply(par).premultiply(d).premultiply(par.clone().invert()); };
    const calm = 1 - 0.8 * reach, lean = L(FALL.lean) * (1 - 0.45 * reach), one = !rest.has('Spine1');
    turn('Hips', lean, 4 * SIN(ph) * calm, 3 * SIN(ph + 0.25) * calm);
    // the chest lifted out of the lean and turned against the hips, the eyes down to the ground
    for (const [n, w] of one ? [['Spine', 1]] : [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]]) turn(n, -lean * 0.35 * w, -7 * SIN(ph) * calm * w, -4 * SIN(ph + 0.25) * calm * w);
    turn(p.q.has('Neck') ? 'Neck' : 'Head', 8 - lean * 0.25 + 8 * reach, 0, 0);
    // knees and elbows given a clear bend their own way first, so that bend() knows which way they go
    for (const sd of ['Left', 'Right']) { turn(`${sd}Leg`, 35, 0, 0); turn(`${sd}ForeArm`, -35, 0, 0); turn(`${sd}Shoulder`, 0, 0, (sd === 'Left' ? 1 : -1) * Math.max(0, L(FALL.up) + 12) * 0.35 * calm); }
    put(); const tilt = bones.Hips.getWorldQuaternion(new THREE.Quaternion()).multiply(standHip), chest = bones[one ? 'Spine' : 'Spine2'].getWorldQuaternion(new THREE.Quaternion()).multiply(worldRest(one ? 'Spine' : 'Spine2').clone().invert());
    for (const [sd, n] of [['Left', 1], ['Right', -1]]) {
      // the legs: one ahead with its knee up, the other trailing; pedalling slowly, more on a long fall
      const u = ph + (n > 0 ? 0 : 0.5), lead = n > 0 ? 1 : -1, stay = 1 - k;
      const th = (5 + 19 * lead * stay + L(FALL.leg) * SIN(u) * calm - 6 * k) * (1 - reach) + (8 + 4 * lead) * reach, r = (L(FALL.bend) - 0.075 * lead * stay + (0.05 + 0.03 * k) * SIN(u + 0.25)) * (1 - reach) + 0.955 * reach, wide = 0.09 + 0.05 * k;
      const d = V3().set(n * wide, -Math.cos(th * RAD), Math.sin(th * RAD)).normalize().applyQuaternion(tilt), pole = V3().set(n * 0.16, 0.12, 1).applyQuaternion(tilt);
      bend(bones, p, [`${sd}UpLeg`, `${sd}Leg`, `${sd}Foot`], n, 0, 1, (a, e, l) => a.clone().addScaledVector(d, l * r), pole);
      p.q.get(`${sd}Foot`).copy(Z.q.get(`${sd}Foot`)); put(); turn(`${sd}Foot`, 24 * (1 - reach) - 6 * reach, 0, 0);
      // the arms: out, and round in small circles, not together; the elbows soft and low
      const v = ph + (n > 0 ? 0.1 : 0.47), e = ((L(FALL.up) - 9 * n * stay + L(FALL.swing) * SIN(v)) * (1 - reach) + (id === 'dreadnought' ? -34 : -20) * reach) * RAD, f = ((L(FALL.on) - 10 * n * stay + L(FALL.swing) * 1.1 * SIN(v + 0.25)) * (1 - reach) + 30 * reach) * RAD;
      const g = V3().set(n * Math.cos(e) * Math.cos(f), Math.sin(e), Math.cos(e) * Math.sin(f)).applyQuaternion(chest), el = V3().set(0, -0.8, -0.8).applyQuaternion(chest);
      put(); bend(bones, p, [`${sd}Arm`, `${sd}ForeArm`, `${sd}Hand`], n, 0, 1, (a, q, l) => a.clone().addScaledVector(g, l * (FALL.arm + 0.06 * SIN(v + 0.3))), el);
      p.q.get(`${sd}Hand`).copy(Z.q.get(`${sd}Hand`)); put();
      if (rest.has(`${sd}Pauldron`)) {                                     // (his pad after the arm, as limbs.py has it)
        const D = (b) => bones[b].getWorldQuaternion(new THREE.Quaternion()).multiply(worldRest(b).clone().invert()), w = D(`${sd}Shoulder`).slerp(D(`${sd}Arm`), 0.42).multiply(worldRest(`${sd}Pauldron`));
        p.q.set(`${sd}Pauldron`, bones[up.get(`${sd}Pauldron`)].getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w));
      }
    }
    p.hip.y += 0.008 * src * SIN(2 * ph) * calm; return p;
  };

  /**
   * Over an edge the captured way: from `join` (clip time) he is in "Braced Hang To Crouch" at `from`, played at `rate`; out of its
   * crouch he gets up a foot at a time, going on. Fills the frames of F (hx, hy, hz in shares of his height, rot); h: the edge.
   */
  function overEdge(F, t, { join, blend, from, rate, h, stand: Z }) {
    const M = over.M, SHIFT = 0.22, C = 0.95, Dr = 0.72 / rate, tc = join + (C - from) / rate, { bones, ik } = bodyOf();
    // (his chest and his eyes up, more than the one who was filmed: the way he is going, not the floor)
    const lookUp = (p, w) => {
      for (const [k, deg] of rest.has('Spine1') ? [['Spine1', 9], ['Spine2', 7], ['Neck', 8], ['Head', 12]] : [['Spine', 42], ['Head', 6]]) {      // (a trunk in one piece: all of it there)
        if (!p.q.has(k)) continue; const chain = new THREE.Quaternion(), way = []; for (let b = up.get(k); b; b = up.get(b)) way.unshift(b); for (const b of way) chain.multiply(p.q.get(b) || qa.identity());
        const inv = chain.clone().invert(); p.q.get(k).premultiply(chain).premultiply(qa.setFromAxisAngle(va.set(1, 0, 0), -deg * w * Math.PI / 180)).premultiply(inv);
      }
    };
    const put = (p) => { for (const [k, q] of p.q) bones[k].quaternion.copy(q); bones.Hips.position.copy(p.hip); ik.refresh(); };
    const square = (p) => { put(p); for (const [sd, n] of [['Left', 1], ['Right', -1]]) { bend(bones, p, [`${sd}UpLeg`, `${sd}Leg`, `${sd}Foot`], n, 0.075, 0.25); bend(bones, p, [`${sd}Arm`, `${sd}ForeArm`, `${sd}Hand`], n, 0, 0.6); } return p; };
    const cap = (u) => { const p = square(over.at(Math.min(C, u))); p.hip.set(p.hip.x, (p.hip.y - M.ledge) + h * src, p.hip.z - M.wall + SHIFT * src * ss(0.62, 0.95, u)); lookUp(p, ss(0.35, 0.8, u)); return p; };
    const feet = (o) => { for (const k of ['fL', 'fR']) o[k] = { p: ik.limbs[k].end.clone(), q: bones[k === 'fL' ? 'LeftFoot' : 'RightFoot'].getWorldQuaternion(new THREE.Quaternion()) }; };
    const A = {}, B = {}, cr = cap(C); put(cr); feet(A);
    // stood up: a step on with each foot, the body over them
    const st = { q: Z.q, hip: Z.hip.clone() }; put(st); feet(B);
    const dz = A.fR.p.z + 0.15 * src - B.fR.p.z; st.hip.z += dz; st.hip.y = h * src + stand * src * 0.985; for (const k of ['fL', 'fR']) { B[k].p.z += dz; B[k].p.y = h * src + ankle * src; A[k].p.y = Math.max(A[k].p.y, h * src + ankle * src); }
    const step = { fR: [0.0, 0.46], fL: [0.36, 0.86] };
    for (let i = 0; i < t.length; i++) {
      if (t[i] < join - blend) continue;
      const u = from + (t[i] - join) * rate; let P;
      if (u <= C) P = cap(Math.max(0, u));
      else {
        const k = clamp01((t[i] - tc) / Dr), legs = ss(0, 0.85, k), back = ss(0.1, 1, k); P = { q: new Map(), hip: cr.hip.clone().lerp(st.hip, legs) };
        P.hip.z = cr.hip.z + (st.hip.z - cr.hip.z) * (0.55 * k + 0.45 * ss(0, 1, k));
        for (const [nm] of keep) if (cr.q.has(nm)) P.q.set(nm, cr.q.get(nm).clone().slerp(st.q.get(nm) || cr.q.get(nm), /Head|Neck/.test(nm) ? ss(0, 0.6, k) : /Leg|Foot|Toe|Hips/.test(nm) ? legs : back));
        put(P);
        for (const f of ['fL', 'fR']) {
          const w = ss(step[f][0], step[f][1], k), g = A[f].p.clone().lerp(B[f].p, w), nm = f === 'fL' ? 'LeftFoot' : 'RightFoot'; g.y += 0.05 * src * Math.sin(Math.PI * w);
          ik.solve(f, g.x, g.y, g.z); ik.refresh();
          bones[nm].quaternion.copy(bones[nm].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(A[f].q.clone().slerp(B[f].q, w)));
          for (const b of f === 'fL' ? ['LeftUpLeg', 'LeftLeg', 'LeftFoot'] : ['RightUpLeg', 'RightLeg', 'RightFoot']) P.q.set(b, bones[b].quaternion.clone());
        }
      }
      mix(F, i, P, ss(join - blend, join, t[i]));
    }
    const foot = join + (0.94 - from) / rate, T0 = (f, a) => tc + step[f][a] * Dr, at = (p) => [p.x / src, h, p.z / src + 0.075];
    return {
      press: join + (0.45 - from) / rate, foot, up: tc + 0.18 / rate, end: tc + Dr,
      contacts: [['hL', join, join + (0.60 - from) / rate, 0.15, h, 0.03], ['hR', join, join + (0.56 - from) / rate, -0.15, h, 0.03],
        ...['fL', 'fR'].flatMap((f) => [[f, foot + (f === 'fL' ? 0.03 : 0), T0(f, 0), ...at(A[f].p)], [f, T0(f, 1), 99, ...at(B[f].p)]])],
    };
  }
  /** Frame i of F turned into pose P (rig units) by w. */
  function mix(F, i, P, w) {
    F.hx[i] += (P.hip.x / src - F.hx[i]) * w; F.hy[i] += (P.hip.y / src - F.hy[i]) * w; F.hz[i] += (P.hip.z / src - F.hz[i]) * w;
    for (const [nm] of keep) if (P.q.has(nm)) { const q = P.q.get(nm).clone(), p = F.rot[i].get(nm); if (q.dot(p) < 0) q.set(-q.x, -q.y, -q.z, -q.w); p.slerp(q, w); }
  }

  /** The climb's cycle: { n, T, gain, out, rot: [Map], hip: [Vector3], contacts } in rig units, the hips counted from the root. */
  function climbing() {
    const { M, T, at } = captured('TR_ClimbUp'), n = Math.round(T * FPS) + 1, pose = (t) => at(((t % T) + T) % T);
    const v = M.speed, gain = v * T, own = M.wall - M.rootAt[2], N = 120, dt = T / N, LIMB = { hL: 'LeftHand', hR: 'RightHand', fL: 'LeftFoot', fR: 'RightFoot' };
    // when each hand and foot holds: all but still on the wall, the longest such while in the cycle
    const holds = {};
    for (const [k, bn] of Object.entries(LIMB)) {
      const P = Array.from({ length: N }, (_, i) => { const p = pose(i * dt); return end(p.q, p.hip, bn); });
      const still = P.map((p, i) => { const a = P[(i + 1) % N], b = P[(i + N - 1) % N]; return Math.abs((a.y - b.y) / (2 * dt) + v) < 1.15 * v && Math.hypot(a.x - b.x, a.z - b.z) / (2 * dt) < 1.9 * v; });
      let best = [0, 0]; for (let i = 0; i < N; i++) { if (still[(i + N - 1) % N]) continue; let j = 0, gap = 0; for (let q = 0; q < N && gap < 5; q++) { if (still[(i + q) % N]) { j = q + 1; gap = 0; } else gap++; } if (still[i] && j > best[1]) best = [i, j]; }
      const [i0, len] = best, at = new THREE.Vector3(); for (let q = 0; q < len; q++) { const p = P[(i0 + q) % N]; at.x += p.x / len; at.y += (p.y + v * (i0 + q) * dt) / len; at.z += p.z / len; }
      if (k[0] === 'f') { const sd = k === 'fL' ? 1 : -1; at.x = sd * Math.max(sd * at.x, 0.075 * src); }     // (his feet apart on the wall, not on one line)
      holds[k] = { t0: i0 * dt, t1: (i0 + len - 1) * dt, at };
    }
    // (the heavy one's shoulders are as wide as the rock lets him near: held off it by more of his arms' length)
    const out = big ? Math.max(own, 0.269 * src) : own, off = out - own;
    const wall = { h: (holds.hL.at.z + holds.hR.at.z) / 2 + off, f: (holds.fL.at.z + holds.fR.at.z) / 2 + off }, start = holds.hR.t0;
    const top = new THREE.Object3D(), bones = {};
    for (const [k, nd] of rest) { const o = bones[k] = new THREE.Object3D(); o.position.fromArray(nd.getTranslation()); }
    for (const [k, p] of up) (p ? bones[p] : top).add(bones[k]);
    const ik = new LimbIk({ bones }), rot = [], hip = [], SOFT = 0.12;
    for (let i = 0; i < n; i++) {
      const t = start + i * T / (n - 1), p = pose(t); for (const [k, q] of p.q) bones[k].quaternion.copy(q); bones.Hips.position.copy(p.hip); ik.refresh();
      for (const [k, H] of Object.entries(holds)) {
        let w = 0, y = 0; for (const c of [-1, 0, 1, 2]) { const a = H.t0 + c * T, b = H.t1 + c * T, u = Math.min(ss(a - SOFT, a + 0.02, t), 1 - ss(b - 0.02, b + SOFT, t)); if (u > w) { w = u; y = H.at.y + c * gain - v * t; } }
        if (!w) continue; const e = ik.limbs[k].end; ik.solve(k, e.x + (H.at.x - e.x) * w, e.y + (y - e.y) * w, e.z + (wall[k[0]] - e.z) * w * 0.8);
      }
      rot.push(new Map(keep.filter(([k]) => bones[k]).map(([k]) => [k, bones[k].quaternion.clone()]))); hip.push(p.hip);
    }
    for (const [k] of keep) rot[n - 1].set(k, rot[0].get(k).clone());
    hip[n - 1].copy(hip[0]);
    const contacts = [];
    for (const [k, H] of Object.entries(holds)) for (const c of [-1, 0, 1]) {
      const a = H.t0 + c * T - start, b = H.t1 + c * T - start; if (b < 0.02 || a > T - 0.02) continue;
      contacts.push([k, r3(Math.max(0, a)), r3(Math.min(T, b)), r4(H.at.x), r4(H.at.y + c * gain - v * start), 0]);
    }
    console.log(`${id}: climbs ${r3(gain / src)} H in ${T} s; ${contacts.map((c) => c.slice(0, 3).join(' ')).join(', ')}`);
    return { n, T, gain, out, rot, hip, contacts, wall };
  }

  /**
   * Hanging still and along the ledge, out of the pull-up's own hang (between the catch and the pull), so that nothing
   * jumps from the one to the other: the same body, breathing; and hand over hand, the free hand and the far foot
   * going ahead together while the others hold, the body's weight swinging after them.
   */
  function hanging(L, rot, hip, at, dt) {
    const i = Math.round((L.events.catch * 0.45 + L.events.pull * 0.55) / dt), hung = new THREE.Vector3().fromArray(hip, i * 3), made = from(rot[i], hung, at[i], L.ledge), { write, bones, home, roll } = made, H = src;
    const wave = (p) => Math.sin(2 * Math.PI * p), Tb = big ? 3.4 : 2.6;
    write('TR_Hang', 25, Tb, (p) => { bones.Hips.position.y += 0.004 * H * wave(p); bones.Hips.position.x += 0.005 * H * wave(p + 0.2); roll('Hips', 0, 0, 0.012 * wave(p + 0.2)); return home; }, { mode: 'pose' });
    // along it, the recorded shimmy: his hands on the edge he hangs from
    sideways(made, ['TR_ShimmyR', 'TR_ShimmyL'], { h: (home.hL.z + home.hR.z) / 2, f: (home.fL.z + home.fR.z) / 2, y: (home.hL.y + home.hR.y) / 2, hip: hung });
  }
  /**
   * Across a wall: the same recorded shimmy, his hands and feet flat on its face, as far from it as he climbs.
   */
  function across() {
    sideways(from(climb.rot[0], climb.hip[0], [0, -climb.out], 0), ['PK_SideR', 'PK_SideL'], { h: climb.wall.h, f: climb.wall.f, hip: climb.hip[0] });
  }
  /** A pose to make clips out of: its bones, where its hands and feet are (`home`), and `write`, which makes one (root at [ry, rz]). */
  function from(q, hip, [ry, rz], ledge) {
    const top = new THREE.Object3D(), bones = {};
    for (const [k, n] of rest) { const o = bones[k] = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); if (q.has(k)) o.quaternion.copy(q.get(k)); }
    for (const [k, p] of up) (p ? bones[p] : top).add(bones[k]);
    bones.Hips.position.copy(hip);
    const ik = new LimbIk({ bones }), limbs = ['hL', 'hR', 'fL', 'fR'], home = {}, q0 = keep.map(([k]) => bones[k].quaternion.clone()), h0 = bones.Hips.position.clone();
    ik.refresh(); for (const k of limbs) home[k] = ik.limbs[k].end.clone();
    const write = (name, n, T, pose, extra) => {
      const anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, j) => j * T / (n - 1))).setBuffer(buffer);
      const put = (k, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(k)).setTargetPath(path).setSampler(s)); };
      const hp = new Float32Array(n * 3), qs = keep.map(() => new Float32Array(n * 4));
      for (let j = 0; j < n; j++) {
        keep.forEach(([k], b) => bones[k].quaternion.copy(q0[b])); bones.Hips.position.copy(h0);
        const to = pose(j / (n - 1));                                      // (the body moved; where hands and feet are)
        ik.refresh(); for (const k of limbs) ik.solve(k, to[k].x, to[k].y, to[k].z);
        bones.Hips.position.toArray(hp, j * 3); keep.forEach(([k], b) => bones[k].quaternion.toArray(qs[b], j * 4));
      }
      put('Hips', 'translation', hp, 'VEC3'); keep.forEach(([k], b) => put(k, 'rotation', qs[b], 'VEC4'));
      meta.clips[name] = { duration: r4(T), events: {}, rootAt: [0, r4(ry), r4(rz)], wall: 0, ledge: r4(ledge), ...extra };
    };
    const E = new THREE.Euler(), Q = new THREE.Quaternion(), roll = (k, x, y, z) => bones[k].quaternion.premultiply(Q.setFromEuler(E.set(x, y, z)));
    return { write, bones, home, roll, ik };
  }
  /**
   * Sideways, his recorded braced shimmy (the pack's TR_ShimmyR, TR_ShimmyL): the whole motion is his, only what holds is put
   * where the holds are. `to`: { h, f: how far ahead hands and feet hold, y: the hands' height (none: as recorded), hip: his hips' middle }.
   */
  function sideways(made, names, to) {
    for (const [name, from] of [[names[0], 'TR_ShimmyR'], [names[1], 'TR_ShimmyL']]) {
      const { M, T, at } = captured(from), { write, bones } = made, N = 48, mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
      const P = Array.from({ length: N }, (_, i) => at(i * T / N)), ends = Object.fromEntries([['hL', 'LeftHand'], ['hR', 'RightHand'], ['fL', 'LeftFoot'], ['fR', 'RightFoot']].map(([k, bn]) => [k, P.map((p) => end(p.q, p.hip, bn))]));
      // where each holds in the recording: the half of the cycle it is nearest the wall
      const near = Object.fromEntries(Object.entries(ends).map(([k, E]) => { const Z = E.map((e) => e.z).sort((x, y) => y - x); return [k, { z: Z[N >> 2], y: mid(E.map((e) => e.y)) }]; }));
      const hip = new THREE.Vector3(); for (const p of P) hip.addScaledVector(p.hip, 1 / N);
      const high = (near.hL.y + near.hR.y) / 2 - hip.y, goal = to.hip.clone();
      goal.z = to.z ?? (to.h - ((near.hL.z + near.hR.z) / 2 - hip.z)); if (to.y !== undefined) goal.y += 0.45 * (to.y - high - goal.y);
      write(name, Math.round(T * 24) + 1, T, (u) => {
        const p = at((u % 1) * T), out = {}, ik = made.ik; for (const [k, q] of p.q) if (bones[k]) bones[k].quaternion.copy(q);
        bones.Hips.position.copy(p.hip).sub(hip).add(goal); ik.refresh();
        for (const k of ['hL', 'hR', 'fL', 'fR']) { const e = out[k] = ik.limbs[k].end.clone(), h = near[k]; e.z += to[k[0]] - (h.z - hip.z + goal.z); if (k[0] === 'h' && to.y !== undefined) e.y += to.y - (h.y - hip.y + goal.y); }
        return out;
      }, { mode: 'loop', src: M.src, speed: M.speed, axis: 'x', dir: M.dir });
    }
  }

  // stood at ease (as PK_Ledge was made to end): his pose, and how high his ankles are then
  const last = (() => {
    const c = J.clips.find((k) => k.name === 'PK_Ledge');
    for (let g = c.at + c.n - 1; ; g--) {                                    // (the last moment both his feet are flat)
      const q = new Map(); for (const [nm, bi] of keep) q.set(nm, bone(g, bi, new THREE.Quaternion()));
      const hip = new THREE.Vector3().fromArray(P, g * 3).multiplyScalar(src), l = end(q, hip, 'LeftFoot').y / src, r = end(q, hip, 'RightFoot').y / src, y = Math.min(l, r);
      if (Math.abs(l - r) < 0.004 || g < c.at + c.n * 0.7) return { q, hip, h: c.boxes[0].y[1], y };
    }
  })();
  const standing = last, ankle = last.y - last.h, standHip = worldRest('Hips').clone().invert();


  for (const [name, fn] of Object.entries(CUT)) {
    const c = J.clips.find((k) => k.name === (name === 'PK_ClimbOn' ? 'PK_Climb' : name));
    if (!c && name === 'PK_Hero') continue;                                 // (the small one rolls out of every fall)
    if (!c && SHOW.test(name)) continue;                                  // (only the one who shows off)
    if (!c) throw new Error(`${id}: no ${name}`);
    const m = (w) => { const k = c.marks.find((x) => x[1] === w || (w === 'last step' && x[1] === 'last push')); return k ? k[0] : undefined; };
    const S = fn(c, m, big, PACE[id]), T = (c.n - 1) / 30, a = Math.max(0, S.a), b = S.over || S.fall ? S.b : Math.min(T, S.b);
    const n = Math.max(2, Math.round((b - a) * (S.fps || FPS)) + 1), dt = (b - a) / (n - 1), box = c.boxes[0], h = box ? box.y[1] : 0;
    // the frames at the clip's rate
    const hx = [], hy = [], hz = [], rot = [];
    for (let i = 0; i < n; i++) {
      const u = Math.min(c.n - 1, (a + i * dt) * 30), f = Math.min(c.n - 2, Math.floor(u)), k = u - f, g = c.at + f, A = (j) => P[g * 3 + j] + (P[(g + 1) * 3 + j] - P[g * 3 + j]) * k;
      hx.push(A(0)); hy.push(A(1)); hz.push(A(2));
      const q = new Map(); for (const [nm, bi] of keep) q.set(nm, bone(g, bi, new THREE.Quaternion()).slerp(bone(g + 1, bi, qa), k)); rot.push(q);
    }
    // over the edge, and down out of the air, the captured way
    const F = { hx, hy, hz, rot }, tt = hx.map((_, i) => a + i * dt); let marks = c.contacts.map((k) => [k.limb, k.t0, k.t1, ...k.at]);
    if (S.over) {
      const O = overEdge(F, tt, { ...S.over, h, stand: standing }); S.e.press = S.e.press && O.press; S.e.foot = S.top = O.foot; S.e.go = O.up;
      marks = [...marks.filter((k) => k[1] < S.over.join - 0.02 && k[2] < S.over.join + (k[0][0] === 'h' ? 0 : 0.1)), ...O.contacts];
    }
    if (S.fall !== undefined) for (let i = 0; i < n; i++) {
      const u = tt[i] - S.e.land + falls.M.events.land, P = falls.at(Math.max(0, Math.min(falls.T, u))), w = big ? 1 - ss(S.e.land - 0.16, S.e.land + 0.05, tt[i]) : 1; if (w <= 0 && tt[i] > S.e.land + 0.05) continue;
      if (big) {                                                           // (his own hips and legs, only a little of the curl of a man half his weight)
        P.hip.set(hx[i] * src, hy[i] * src, hz[i] * src);
        for (const [nm, q] of P.q) { const own = rot[i].get(nm); if (own && !/Arm|Hand|Shoulder/.test(nm)) q.slerp(own, /Spine|Neck|Head/.test(nm) ? 0.75 : 1); }
      } else if (u < 0) P.hip.y += -u * 1.7 * src;
      falling(P, 1 - ss(-0.20, 0.0, tt[i] - S.e.land));
      // until just before the ground he is falling as he fell, his legs then reaching down for it
      const v = tt[i] - S.e.land, air = 1 - ss(-0.13, 0.04, v);
      if (air > 0) { const A = fallPose(0.25 + v / FALL.T[0], 0, ss(-0.42, -0.1, v)); for (const [nm, q] of P.q) if (A.q.has(nm)) q.slerp(A.q.get(nm), air); }
      mix(F, i, P, big ? Math.max(w, air) : w);
    }
    if (S.fall && !big) marks = [['fL', S.e.land, 99, 0.09, 0, 0.13], ['fR', S.e.land + 0.05, 99, -0.03, 0, -0.1]];
    // (the heavy one's free arm, out for his balance: no higher than his shoulder, or its forearm hooks over his head)
    if (big && S.y === 'over') for (let i = 0; i < n; i++) low(rot[i], V3().set(hx[i], hy[i], hz[i]).multiplyScalar(src));
    // the root
    const e = {}; for (const [k, v] of Object.entries(S.e)) if (v !== undefined) e[k] = r3(Math.max(0, Math.min(b, v) - a));
    const at = (i) => a + i * dt, touch = (t) => { const i = Math.max(0, Math.min(n - 1, Math.round((t - a) / dt))); return hy[i]; };
    let rz = Array.from(gauss(hz, 0.10 / dt)), ry;
    if (S.y === 'flat') ry = hy.map(() => 0);
    else if (S.y === 'over') ry = Array.from(gauss(hy.map((y) => Math.max(0, y - stand)), 0.05 / dt)).map((y) => Math.max(0, y));
    else if (S.y === 'up') {
      ry = Array.from(gauss(hy.map((y) => Math.max(0, y - stand)), 0.05 / dt));
      // into the cycle: its root's even climb, the right hand on the hold it has just taken, and his body turning into the cycle's
      const w = S.e.wall - 0.04, R = end(rot[n - 1], va.set(hx[n - 1], hy[n - 1], hz[n - 1]).multiplyScalar(src).clone(), 'RightHand').y / src, F = climb.rot[0], H0 = climb.hip[0].clone().divideScalar(src);
      const y1 = R - end(F, climb.hip[0].clone(), 'RightHand').y / src, v = climb.gain / climb.T / src, z1 = -climb.out / src;
      for (let i = 0; i < n; i++) {
        const k = ss(w, b, at(i)), g = y1 - v * (b - at(i)); if (k <= 0) continue;
        ry[i] = Math.max(0, ry[i] * (1 - k) + g * k); rz[i] = rz[i] * (1 - k) + z1 * k;
        hx[i] = hx[i] * (1 - k) + H0.x * k; hy[i] = hy[i] * (1 - k) + (g + H0.y) * k; hz[i] = hz[i] * (1 - k) + (z1 + H0.z) * k;
        for (const [nm] of keep) if (F.has(nm)) { const q = F.get(nm).clone(), p = rot[i].get(nm); if (q.dot(p) < 0) q.set(-q.x, -q.y, -q.z, -q.w); p.slerp(q, k); }
      }
    } else if (S.y === 'onto') ry = Array.from(gauss(hy.map((y, i) => { const k = ss(S.top - 0.1, S.top + 0.35, at(i)), v = Math.min(h, Math.max(0, y - stand)); return v + (h - v) * k; }), 0.04 / dt));
    else if (S.y === 'down') ry = Array.from(gauss(hy.map((y, i) => { const v = Math.min(h, y - stand), k = ss(S.e.hands - 0.1, S.e.hands + 0.25, at(i)), q = ss(S.e.release, S.e.land, at(i)); return Math.max(0, h + (v - h) * k) * (1 - q) + Math.max(0, v) * q * (at(i) < S.e.land ? 1 : 0); }), 0.03 / dt));
    else {                                                                 // (in the air: the hips' height eased to what it is as he touches down)
      const y0 = touch(S.e.takeoff) - Math.max(0, touch(S.e.takeoff) - stand), y1 = touch(S.e.land), g0 = h && !/^PK_Wall/.test(name) ? h : touch(S.e.takeoff) - stand;
      ry = hy.map((y, i) => (at(i) <= S.e.takeoff ? g0 : at(i) >= S.e.land ? 0 : y - (y0 + (y1 - y0) * ss(S.e.takeoff, S.e.land, at(i)))));
    }
    // the way he faces, where he turns round (the way his hips do)
    let yaw = null;
    if (S.turn) {
      const [t0, t1, k0, k1] = S.turn, i = Math.max(0, Math.min(n - 1, Math.round(((t0 + t1) / 2 - a) / dt)));
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(rot[i].get('Hips')), g = Math.atan2(f.x, f.z) >= 0 ? 1 : -1;
      yaw = hy.map((_, j) => g * Math.PI * (k0 + (k1 - k0) * ss(t0, t1, at(j))));
    }
    // the tracks
    const anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, i) => i * dt)).setBuffer(buffer);
    const put = (k, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(k)).setTargetPath(path).setSampler(s)); };
    const hip = new Float32Array(n * 3), turn = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    const steps = [];
    for (let i = 0; i < n; i++) {
      va.set(hx[i], hy[i] - ry[i], hz[i] - rz[i]).multiplyScalar(src);
      if (yaw) { turn.setFromAxisAngle(Y, -yaw[i]); va.applyQuaternion(turn); rot[i].get('Hips').premultiply(turn); }
      hip.set([va.x, va.y, va.z], i * 3);
      const H0 = va.clone(), l = end(rot[i], H0, 'LeftFoot'), r = end(rot[i], H0, 'RightFoot');
      steps.push(r3(l.z - r.z), r3(l.y - r.y));
    }
    put('Hips', 'translation', hip, 'VEC3');
    for (const [nm] of keep) {
      const v = new Float32Array(n * 4); let prev = null;
      for (let i = 0; i < n; i++) { const q = rot[i].get(nm); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); v.set([q.x, q.y, q.z, q.w], i * 4); prev = q; }
      put(nm, 'rotation', v, 'VEC4');
    }
    const M = { mode: 'once', duration: r4(b - a), events: e, rootCurve: { t: hy.map((_, i) => r3(i * dt)), p: hy.flatMap((_, i) => [0, r4(ry[i] * src), r4(rz[i] * src)]) } };
    M.contacts = marks.filter((k) => k[2] > a + 0.01 && k[1] < b - 0.01).map((k) => [k[0], r3(Math.max(0, k[1] - a)), r3(Math.min(b, k[2]) - a), ...k.slice(3).map((v) => r4(v * src))]);
    if (yaw) M.yaw = yaw.map(r3);
    if (box) M.box = [r4(box.z[0] * src), r4(box.z[1] * src), r4(h * src)];
    if (/over|onto|up|flat/.test(S.y) ) M.steps = steps;
    if (/up|onto|down/.test(S.y)) { M.ledge = r4(h * src); M.wall = 0; }                // (where the edge and the wall stand in the clip)
    meta.clips[name] = M;
    if (name === 'PK_Ledge') hanging(M, rot, hip, hy.map((_, i) => [ry[i] * src, rz[i] * src]), dt);
  }
  // falling: made for each body, a short fall - and free fall out of a long one: the owner's Falling_1, as bake.mjs laid it on him
  // (--pack holds it; the small one's comes with his library, from Toaku's)
  const SKY = pack.getExtras().traversal.clips.TR_SkyFall?.src ? captured('TR_SkyFall') : null;
  for (const [name, k] of [['TR_Fall', 0], ['TR_SkyFall', 1]]) {
    if (k && !SKY && id === 'tonua') continue;
    for (const a of root.listAnimations()) if (a.getName() === name) { for (const c of a.listChannels()) c.dispose(); for (const q of a.listSamplers()) q.dispose(); a.dispose(); }
    const own = k && SKY, T = own ? SKY.T : FALL.T[k], n = Math.round(T * 16) + 1, anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, i) => i * T / (n - 1))).setBuffer(buffer);
    const F = Array.from({ length: n }, (_, i) => (own ? SKY.at(i * T / (n - 1)) : fallPose((i % (n - 1)) / (n - 1), k)));
    const put = (b, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(b)).setTargetPath(path).setSampler(s)); };
    put('Hips', 'translation', new Float32Array(F.flatMap((p) => p.hip.toArray())), 'VEC3');
    for (const [nm] of keep) if (F[0].q.has(nm)) { let prev = null; put(nm, 'rotation', new Float32Array(F.flatMap((p) => { const q = p.q.get(nm).clone(); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev = q; return q.toArray(); })), 'VEC4'); }
    meta.clips[name] = { mode: 'loop', root: 'air', duration: r4(T), events: {}, rootAt: own ? SKY.M.rootAt : [0, 0, 0], use: k ? 'a long free fall' : 'falling', ...(own && { src: SKY.M.src, adapted: SKY.M.adapted }) };
  }
  {                                                                        // the cycle itself
    const { n, T } = climb, anim = doc.createAnimation('PK_Climb'), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, i) => i * T / (n - 1))).setBuffer(buffer);
    const put = (k, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(k)).setTargetPath(path).setSampler(s)); };
    put('Hips', 'translation', new Float32Array(climb.hip.flatMap((p) => p.toArray())), 'VEC3');
    for (const [nm] of keep) if (climb.rot[0].has(nm)) { let prev = null; put(nm, 'rotation', new Float32Array(climb.rot.flatMap((m) => { const q = m.get(nm).clone(); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev = q; return q.toArray(); })), 'VEC4'); }
    meta.clips.PK_Climb = { mode: 'loop', src: 'Climbing Up Wall', duration: r4(T), events: {}, rootCurve: { t: [0, r4(T)], p: [0, 0, r4(-climb.out), 0, r4(climb.gain), r4(-climb.out)] }, contacts: climb.contacts, gain: r4(climb.gain), grip: [r4(climb.out - climb.wall.h), r4(climb.out - climb.wall.f)], ledge: 0, wall: 0 };
    across();
  }
  root.setExtras({ ...root.getExtras(), traversal: meta });
  for (const n of [...nodes.values()]) if (!n.getParentNode() && !scene.listChildren().includes(n)) scene.addChild(n);
  await doc.transform(resample({ tolerance: 1e-3 }), dedup(), prune({ keepLeaves: true }));
  for (const anim of root.listAnimations()) for (const ch of anim.listChannels()) {
    if (ch.getTargetPath() !== 'rotation') continue;
    const acc = ch.getSampler().getOutput(), v = acc.getArray();
    if (v instanceof Float32Array) acc.setArray(Int16Array.from(v, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))).setNormalized(true);
  }
  const old = existsSync(file) ? readFileSync(file).length : 0;
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  console.log(`${file}: ${root.listAnimations().length} clips, ${(old / 1024).toFixed(0)} -> ${(readFileSync(file).length / 1024).toFixed(0)} KB`);
}
function short(n) { return n.replace(/^mixamorig[:_]?/, ''); }

for (const id of who.length ? who : ['toaku', 'tahu', 'dreadnought']) await build(id);
if (process.env.META) for (const id of who.length ? who : ['toaku']) { const b = readFileSync(`assets/models/traversal/${id}.glb`); writeFileSync(process.env.META, b.subarray(20, 20 + b.readUInt32LE(12))); }
