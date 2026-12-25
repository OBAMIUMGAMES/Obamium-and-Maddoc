/**
 * What Tonua needs besides his parkour clips to run the course: standing, walking, running, jumping and falling, taken
 * from Toaku's clips and laid on his own 15 joints and proportions. Course only (he is no playable fighter of the game).
 *   node tools/parkour/course/tonua_base.mjs <tonua.glb of export_tonua.mjs> <out dir> <dir of the library that holds TR_ClimbUp, TR_Mantle, TR_Land>
 * writes <out>/tonua.glb (his model, with Stand and Run) and <out>/traversal/tonua.glb (the TR_ clips; library.mjs
 * adds the rest) and <out>/pack/tonua.glb (for library.mjs's --pack).
 */
import { mkdirSync } from 'node:fs';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';

const TALL = 1.75;   // his model's height in its own units
const [src, out, pack] = process.argv.slice(2), Q = THREE.Quaternion, V = THREE.Vector3;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready; mkdirSync(`${out}/traversal`, { recursive: true });
const short = (n) => n.replace(/^mixamorig[:_]?/, '');
const me = await io.read(src), him = await io.read('assets/models/toaku.glb'), lib = await io.read('assets/models/traversal/toaku.glb');

/** A skeleton: parents, rest translations, and every joint's rest turn and place in the model. */
function rig(doc) {
  const J = new Map(doc.getRoot().listSkins()[0].listJoints().map((n) => [short(n.getName()), n])), R = new Map();
  const get = (k) => {
    if (R.has(k)) return R.get(k);
    const n = J.get(k), p = n.getParentNode() && J.has(short(n.getParentNode().getName())) ? short(n.getParentNode().getName()) : null, up = p && get(p);
    const l = new Q().fromArray(n.getRotation()), t = new V().fromArray(n.getTranslation());
    const o = { up: p, t, l, w: up ? up.w.clone().multiply(l) : l.clone(), at: up ? t.clone().applyQuaternion(up.w).add(up.at) : t.clone() };
    R.set(k, o); return o;
  };
  for (const k of J.keys()) get(k);
  return { J, R };
}
const T = rig(him), N = rig(me), leg = (r) => r.R.get('Hips').at.y - r.R.get('LeftFoot').at.y, k = leg(N) / leg(T);
// the way each limb's bone points at rest: his arms hang, Toaku's are held out
const NEXT = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }, turn = new Map();
for (const s of ['Left', 'Right']) for (const [a, b] of Object.entries(NEXT)) {
  const d = (r) => r.R.get(s + b).at.clone().sub(r.R.get(s + a).at).normalize();
  turn.set(s + a, new Q().setFromUnitVectors(d(N), d(T)));
}
for (const s of ['Left', 'Right']) turn.set(`${s}Hand`, turn.get(`${s}ForeArm`));
const LIKE = { Spine: 'Spine2' };

/** (up: rad his stiff trunk is held straighter than the chest of the one it is taken from; sway: how much of the chest's tipping to the side his trunk keeps) */
function clip(from, name, doc, to = name, up = 0, sway = 1) {
  const anim = from.getRoot().listAnimations().find((a) => a.getName() === name); if (!anim) throw new Error(`no ${name}`);
  const tr = new Map(); let dur = 0;
  for (const c of anim.listChannels()) {
    const s = c.getSampler(), t = s.getInput().getArray(), n = s.getOutput(), q = c.getTargetPath() === 'rotation';
    const vals = []; for (let i = 0; i < t.length; i++) vals.push(n.getElement(i, []));
    tr.set(`${short(c.getTargetNode().getName())}.${q ? 'q' : c.getTargetPath()}`, { t, vals }); dur = Math.max(dur, t[t.length - 1]);
  }
  const at = (key, u, d) => { const c = tr.get(key); if (!c) return d; const { t, vals } = c; let i = 0; while (i < t.length - 2 && t[i + 1] < u) i++; const f = t.length < 2 ? 0 : Math.max(0, Math.min(1, (u - t[i]) / (t[i + 1] - t[i]))), a = vals[i], b = vals[Math.min(i + 1, vals.length - 1)]; return a.length === 4 ? new Q().fromArray(a).slerp(new Q().fromArray(b), f) : new V().fromArray(a).lerp(new V().fromArray(b), f); };
  const n = Math.max(2, Math.round(dur * 24) + 1), times = new Float32Array(n).map((_, i) => i * dur / (n - 1)), names = [...N.R.keys()], rot = names.map(() => new Float32Array(n * 4)), hip = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const W = new Map(), world = (b) => { if (!W.has(b)) { const r = T.R.get(b), l = at(`${b}.q`, times[i], r.l); W.set(b, r.up ? world(r.up).clone().multiply(l) : l.clone()); } return W.get(b); };
    const own = new Map();
    names.forEach((b, j) => {
      const s = LIKE[b] || b, w = world(s).clone().multiply(T.R.get(s).w.clone().invert()); if (turn.has(b)) w.multiply(turn.get(b)); w.multiply(N.R.get(b).w);
      if (up && b === 'Spine') w.premultiply(new Q().setFromAxisAngle(new V(1, 0, 0), -up));
      if (sway < 1 && b === 'Spine') { const y = new V(0, 1, 0).applyQuaternion(w); w.premultiply(new Q().setFromAxisAngle(new V(0, 0, 1), Math.atan2(y.x, Math.hypot(y.y, y.z)) * (1 - sway))); }
      own.set(b, w); const p = N.R.get(b).up, l = p ? own.get(p).clone().invert().multiply(w) : w; l.toArray(rot[j], i * 4);
    });
    at('Hips.translation', times[i], T.R.get('Hips').t).clone().multiplyScalar(k).toArray(hip, i * 3);
  }
  const buf = doc.getRoot().listBuffers()[0] || doc.createBuffer(), A = doc.createAnimation(to), ti = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
  const put = (b, path, arr, type) => { const sm = doc.createAnimationSampler().setInput(ti).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)).setInterpolation('LINEAR'); A.addSampler(sm).addChannel(doc.createAnimationChannel().setTargetNode(node(doc, b)).setTargetPath(path).setSampler(sm)); };
  put('Hips', 'translation', hip, 'VEC3'); names.forEach((b, j) => put(b, 'rotation', rot[j], 'VEC4'));
}
const node = (doc, b) => { const nm = N.J.get(b).getName(); let n = doc.getRoot().listNodes().find((x) => x.getName() === nm); if (!n) { n = doc.createNode(nm); (doc.getRoot().listScenes()[0] || doc.createScene('traversal')).addChild(n); } return n; };

clip(lib, 'TR_Idle', me, 'Stand'); clip(him, 'run_fast_7_inplace', me, 'Run', 0.17);
await io.write(`${out}/tonua.glb`, me);
// (his climb, his pull-up and his landing: the same recordings the others climb by, kept by the packing step's --pack)
const old = await io.read(`${pack}/toaku.glb`), kept = old.getRoot().getExtras().traversal, bits = new Document(), mine = { ...kept, id: 'tonua', clips: {}, height: TALL };
const doc = new Document(), from = lib.getRoot().getExtras().traversal, meta = { ...from, id: 'tonua', clips: {} }, len = (v) => (Array.isArray(v) ? v.map((x) => x * k) : v * k);
meta.height = TALL;
const scaled = (m) => {
  const c = structuredClone(m);
  for (const f of ['speed', 'rootAt', 'gain', 'ledge', 'wall']) if (c[f] !== undefined) c[f] = len(c[f]);
  if (c.rootCurve) c.rootCurve.p = len(c.rootCurve.p);
  return c;
};
for (const [name, m] of Object.entries(from.clips)) if (/^TR_(Idle|Walk|Sprint|JumpStand|Leap|Fall|SkyFall)$/.test(name)) {
  clip(lib, name, doc, name, name === 'TR_Sprint' ? 0.17 : 0); meta.clips[name] = scaled(m);
}
for (const name of ['TR_ClimbUp', 'TR_Mantle', 'TR_Land', 'TR_ShimmyR', 'TR_ShimmyL']) { clip(old, name, bits, name, 0, /ClimbUp|Shimmy/.test(name) ? 0.45 : 1); mine.clips[name] = scaled(kept.clips[name]); }
bits.getRoot().setExtras({ traversal: mine }); mkdirSync(`${out}/pack`, { recursive: true });
await io.write(`${out}/pack/tonua.glb`, bits);
doc.getRoot().setExtras({ traversal: meta });
await io.write(`${out}/traversal/tonua.glb`, doc);
console.log(`Tonua: ${doc.getRoot().listAnimations().length} clips from Toaku's, legs ${k.toFixed(3)} of his`);
