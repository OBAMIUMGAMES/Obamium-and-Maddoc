#!/usr/bin/env node
/**
 * Retarget one animation clip from a Mixamo-rigged GLB onto another Mixamo-rigged model whose bones
 * have the same names but different rest rotations and proportions (e.g. DREADNOUGHT's Spartan
 * Kick from his previous model onto the new one).
 *
 *   node tools/retarget-clip.mjs <source.glb> <target-rig.glb> <out.glb> [clipName] [--align | --align-limbs] [--corr <json>]
 *
 * For every bone and key: the world rotation the source clip gives the bone, relative to the
 * source's rest pose (a world-space delta), is applied on top of the target's own rest pose, then
 * turned back into a local rotation under the target's animated parent. Bone lengths stay the
 * target's; the hips' translation is scaled by the ratio of the two hip heights. Both rigs must be
 * bound in the same posture (both A-poses here) - or, with --align, each target bone is first swung
 * (in world space) from the direction it points at its own bind to the direction its source bone
 * points at the source's bind (a new model bound with its arms closer to the body plays the clip
 * with the source's arm angles, not that many degrees further in). --align-limbs aligns the arms and legs only:
 * the hips, spine, neck and head keep their own rest (a rig whose neck joint leans back where the source's leans
 * forward would otherwise have its head pitched down into the chest by that difference, though both heads look
 * straight ahead at their binds). --corr '{"LeftArm":[p,y,r]}'
 * adds a fixed turn in the character's frame (degrees: pitch, yaw, roll), at the bone's rest, that
 * moves with the bone (a bulky arm held a little further from an armoured torso). The output is the target rig file (mesh, skin,
 * textures) carrying only the retargeted clip, so tools/build-character.mjs can add it like any
 * other export of the target model.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';

const argv = process.argv.slice(2);
const flag = (f) => { const i = argv.indexOf(f); if (i < 0) return null; const [, v] = argv.splice(i, 2); return v ?? true; };
const alignLimbs = argv.includes('--align-limbs') && argv.splice(argv.indexOf('--align-limbs'), 1).length > 0;
const alignRest = alignLimbs || (argv.includes('--align') && argv.splice(argv.indexOf('--align'), 1).length > 0);
const AXIAL = /^(Hips|Spine\d?|Neck\d?|Head|HeadTop_End|headfront)$/;
const corrSpec = flag('--corr');
const [src, dst, out, wanted] = argv;
if (!out) { console.error('usage: node tools/retarget-clip.mjs <source.glb> <target-rig.glb> <out.glb> [clipName]'); process.exit(1); }
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder });

const S = await io.read(src), T = await io.read(dst);
const sAnim = wanted ? S.getRoot().listAnimations().find((a) => a.getName() === wanted) : S.getRoot().listAnimations()[0];
if (!sAnim) throw new Error(`no clip ${wanted || ''} in ${src}`);

/** Joints by name with their parent joint (or null) and rest local rotation / translation. */
function rig(doc) {
  // (a Mixamo clip downloaded "without skin" is a skeleton alone: its bones, by their names, in their bind pose)
  const skin = doc.getRoot().listSkins()[0];
  const joints = skin ? skin.listJoints() : doc.getRoot().listNodes().filter((n) => /^mixamorig:/.test(n.getName()));
  const set = new Set(joints);
  const parentOf = new Map();
  for (const j of joints) for (const c of j.listChildren()) if (set.has(c)) parentOf.set(c, j);
  const byName = new Map(joints.map((j) => [j.getName(), j]));
  // the armature above the root joint(s): its world rotation applies to the whole skeleton
  const top = joints.filter((j) => !parentOf.has(j));
  const armature = doc.getRoot().listNodes().find((n) => top.some((t) => n.listChildren().includes(t)));
  const armQ = new THREE.Quaternion(...(armature ? armature.getRotation() : [0, 0, 0, 1]));
  return { joints, parentOf, byName, armQ };
}
const sr = rig(S), tr = rig(T);
// a bone only one rig has: the source's is left out (a helper the old model's skin needed), the target's keeps its
// bind under its animated parent (an end or a marker the source never had)
const onlySource = [...sr.byName.keys()].filter((n) => !tr.byName.has(n));
if (onlySource.length) console.log(`  source bones the target has not (left out): ${onlySource.join(', ')}`);
if (!['mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:LeftArm', 'mixamorig:RightUpLeg'].every((n) => tr.byName.has(n) && sr.byName.has(n))) throw new Error('the rigs share no Mixamo skeleton');

/** Sample a channel's output at time t (linear / slerp), or null. */
function sampler(anim) {
  const map = new Map();
  for (const ch of anim.listChannels()) map.set(`${ch.getTargetNode().getName()}.${ch.getTargetPath()}`, ch.getSampler());
  return (node, path, t) => {
    const s = map.get(`${node}.${path}`);
    if (!s) return null;
    const inp = s.getInput(), outp = s.getOutput(), n = inp.getCount();
    const tt = [], a = [], b = [];
    let i = 0;
    while (i < n - 1 && inp.getElement(i + 1, tt)[0] <= t) i++;
    const t0 = inp.getElement(i, tt)[0], t1 = i < n - 1 ? inp.getElement(i + 1, tt)[0] : t0;
    const k = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
    outp.getElement(i, a); outp.getElement(Math.min(n - 1, i + 1), b);
    if (path === 'rotation') return new THREE.Quaternion(...a).slerp(new THREE.Quaternion(...b), k);
    return a.map((v, j) => v + (b[j] - v) * k);
  };
}
const sample = sampler(sAnim);

/** World rotations of every joint for local rotations given by `local(joint)`. Parents first. */
function worldRot(r, local) {
  const out = new Map();
  const visit = (j) => {
    if (out.has(j)) return out.get(j);
    const p = r.parentOf.get(j);
    const pw = p ? visit(p) : r.armQ;
    const w = pw.clone().multiply(local(j));
    out.set(j, w);
    return w;
  };
  for (const j of r.joints) visit(j);
  return out;
}
const restLocal = (j) => new THREE.Quaternion(...j.getRotation());
const sRestW = worldRot(sr, restLocal), tRestW = worldRot(tr, restLocal);

/** World positions of every joint at rest (the armature's rotation and scale applied). */
function restPos(r) {
  const out = new Map();
  const visit = (j) => {
    if (out.has(j)) return out.get(j);
    const p = r.parentOf.get(j);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...j.getTranslation()), restLocal(j), new THREE.Vector3(...j.getScale()));
    const pm = p ? visit(p) : new THREE.Matrix4().compose(new THREE.Vector3(), r.armQ, new THREE.Vector3(1, 1, 1));
    const w = pm.clone().multiply(m);
    out.set(j, w);
    return w;
  };
  for (const j of r.joints) visit(j);
  return new Map([...out].map(([j, m]) => [j, new THREE.Vector3().setFromMatrixPosition(m)]));
}
// REST POSES RECONCILED (--align): per bone, the turn taking its bind direction (towards its primary child) onto
// its source's; a bone with no child of its own (an end, a marker) takes its parent's
const CHILD = {
  Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', LeftHand: 'LeftHandMiddle1',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand', RightHand: 'RightHandMiddle1',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', LeftToeBase: 'LeftToe_End',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase', RightToeBase: 'RightToe_End',
};
const shortName = (n) => n.replace(/^mixamorig:?/, '');
const childOf = (n) => { const k = shortName(n); const c = CHILD[k] || (/(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(k) ? k.replace(/(\d)$/, (d) => String(+d + 1)) : null); return c && n.replace(k, c); };
const align = new Map(), corr = new Map();
{
  const sP = restPos(sr), tP = restPos(tr);
  const depth = (j) => { let d = 0; for (let p = tr.parentOf.get(j); p; p = tr.parentOf.get(p)) d++; return d; };
  for (const j of [...tr.joints].sort((a, b) => depth(a) - depth(b))) {
    const n = j.getName(), c = childOf(n), s = sr.byName.get(n);
    const tc = c && tr.byName.get(c), sc = s && c && sr.byName.get(c);
    let q = null;
    if (alignRest && tc && sc && !(alignLimbs && AXIAL.test(shortName(n)))) {
      const dt = tP.get(tc).clone().sub(tP.get(j)), ds = sP.get(sc).clone().sub(sP.get(s));
      if (dt.lengthSq() > 1e-12 && ds.lengthSq() > 1e-12) q = new THREE.Quaternion().setFromUnitVectors(dt.normalize(), ds.normalize());
    }
    const p = tr.parentOf.get(j);
    align.set(j, q || (alignRest && p && !(alignLimbs && AXIAL.test(shortName(n))) ? align.get(p).clone() : new THREE.Quaternion()));
  }
  // a turn in the character's frame: x pitch forward, y yaw, z roll - the armature's frame (glTF: y up, z forward)
  const D = Math.PI / 180;
  for (const [n, e] of Object.entries(corrSpec ? JSON.parse(corrSpec) : {})) {
    const j = tr.byName.get(n) || tr.byName.get('mixamorig:' + n);
    if (!j) throw new Error(`--corr: no bone ${n}`);
    corr.set(j, new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D, e[1] * D, e[2] * D, 'YXZ')));
  }
}

// key times: the source clip's densest channel (Mixamo exports are uniformly keyed; constant
// channels carry only their first and last key)
const times = [];
{
  const acc = sAnim.listChannels().map((c) => c.getSampler().getInput()).reduce((m, x) => (x.getCount() > m.getCount() ? x : m));
  for (let i = 0; i < acc.getCount(); i++) times.push(acc.getElement(i, [])[0]);
}
const sHips = sr.byName.get('mixamorig:Hips'), tHips = tr.byName.get('mixamorig:Hips');
const sHip0 = sHips.getTranslation(), tHip0 = tHips.getTranslation();
// (heights and travel as they stand in the world: a Mixamo skeleton lies on its back under an armature that turns it up)
const upright = (r, v) => new THREE.Vector3(...v).applyQuaternion(r.armQ), hipScale = upright(tr, tHip0).y / upright(sr, sHip0).y;

const rot = new Map(tr.joints.map((j) => [j, []]));
const hipPos = [];
for (const t of times) {
  const sW = worldRot(sr, (j) => sample(j.getName(), 'rotation', t) || restLocal(j));
  // target world = (source world * source rest world^-1) * target rest world, per bone
  const tW = new Map();
  const visitT = (j) => {
    if (tW.has(j)) return tW.get(j);
    const s = sr.byName.get(j.getName());
    if (!s) { const p = tr.parentOf.get(j); const w = (p ? visitT(p) : tr.armQ).clone().multiply(restLocal(j)); tW.set(j, w); return w; }
    const w = sW.get(s).clone().multiply(sRestW.get(s).clone().invert());
    if (corr.has(j)) w.multiply(corr.get(j));
    tW.set(j, w.multiply(align.get(j)).multiply(tRestW.get(j)));
    return tW.get(j);
  };
  for (const j of tr.joints) visitT(j);
  for (const j of tr.joints) {
    const p = tr.parentOf.get(j);
    const pw = p ? tW.get(p) : tr.armQ;
    const l = pw.clone().invert().multiply(tW.get(j)).normalize();
    rot.get(j).push(l.x, l.y, l.z, l.w);
  }
  const sp = sample(sHips.getName(), 'translation', t) || sHip0;
  const by = upright(sr, sp.map((x, k) => x - sHip0[k])).multiplyScalar(hipScale).applyQuaternion(tr.armQ.clone().invert()).toArray();
  hipPos.push(...tHip0.map((v, k) => v + by[k]));
}

// write: the target file with its clips replaced by the retargeted one
const root = T.getRoot(), buf = root.listBuffers()[0];
for (const a of root.listAnimations()) a.dispose();
const anim = T.createAnimation(sAnim.getName());
const input = T.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buf);
const add = (node, path, values, type) => {
  const output = T.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(buf);
  const smp = T.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
  anim.addSampler(smp).addChannel(T.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
};
for (const j of tr.joints) add(j, 'rotation', rot.get(j), 'VEC4');
add(tHips, 'translation', hipPos, 'VEC3');
for (const e of root.listExtensionsUsed()) if (e.extensionName === 'KHR_draco_mesh_compression') e.dispose();
await io.write(out, T);
console.log(`retargeted "${sAnim.getName()}" (${times.length} keys, ${tr.joints.length} joints, hips x${hipScale.toFixed(3)}${alignLimbs ? ', limbs\' rest poses aligned' : alignRest ? ', rest poses aligned' : ''}${corr.size ? `, ${corr.size} corrections` : ''}) -> ${out}`);
