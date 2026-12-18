#!/usr/bin/env node
/**
 * TOAKU'S NEW RIG, stage 1 of the character build (tools/toaku/build.mjs is stage 2).
 *
 * The supplied model (assets/source/toaku/toaku-1.glb: Tripo mesh, Mixamo-named skeleton of 54 joints, 4K colour and
 * normal maps) is put into the frame and units the game's Toaku has always had, so every gameplay number that is in
 * "source units" (config.js toaku: sourceHeight 1.7, attach points, energy-arm anchors, traversal metadata) keeps its
 * meaning:
 *
 *  - FRAME: the export stands under a node turned -90 degrees about Y and an armature node with a small offset. Both are
 *    folded into the hips, so the armature space is the character's own (Y up, facing +Z) and every ancestor is the
 *    identity - the frame of assets/models/toaku.glb 0.30.0.
 *  - UNITS: scaled uniformly so the bind-pose mesh is 1.70 units tall (0.30.0's rig: 0.00 .. 1.70), feet on y = 0, the
 *    hips over x = z = 0. Joint translations, vertex positions and the inverse bind matrices are rescaled together, so
 *    the skinned result is the same shape, only bigger: no bone carries a scale.
 *  - END BONES the game reads and the export lacks (unweighted leaves, children of the bones they finish):
 *    HeadTop_End (the ragdoll's head-to-top link, the portraits' head size), headfront (the portraits' face
 *    direction), the five finger tips of each hand (the ragdoll's hand tips). The export carries Mixamo's end sites
 *    as plain leaf nodes: those are made joints as they are (HeadTop_End moved up to the crown, see addEnd). A missing one is placed from the mesh: the head top at
 *    the highest vertex the Head bone carries; the face point in front of the Head bone by 0.30.0's head proportion;
 *    a finger tip along its last phalanx at the farthest vertex that phalanx carries.
 *  - SKIN: at most four influences per vertex (the export already has), weights renormalised to sum to 1.
 *
 *   node tools/toaku/rig.mjs [--src assets/source/toaku/toaku-1.glb] [--out build/toaku/toaku-rig.glb]
 *
 * The output is a development file (full-resolution mesh and textures), the input of tools/toaku/build.mjs.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as THREE from 'three';
import { gltfIO } from '../greatsword/rig.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SRC = opt('src', 'assets/source/toaku/toaku-1.glb');
const OUT = opt('out', 'build/toaku/toaku-rig.glb');
/** The height of 0.30.0's bind-pose mesh, in its rig units (config.js toaku.sourceHeight). */
export const SOURCE_HEIGHT = 1.7;
/** 0.30.0's face point: in front of the Head bone by this share of the Head -> HeadTop_End distance (0.077 / 0.225). */
const FACE = 0.34;

const M4 = (a) => new THREE.Matrix4().fromArray(a);
const io = await gltfIO();
const doc = await io.read(SRC);
const root = doc.getRoot();
for (const e of root.listExtensionsUsed()) if (['FB_ngon_encoding', 'KHR_materials_volume'].includes(e.extensionName)) e.dispose();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const jset = new Set(joints);
const hips = joints.find((j) => /Hips$/.test(j.getName()));
const meshNode = root.listNodes().find((n) => n.getMesh() && n.getSkin() === skin);
const prims = meshNode.getMesh().listPrimitives();

// ---- the bind: mesh space -> world, from the joints (W_j * IBM_j must agree for every joint)
const ibmAcc = skin.getInverseBindMatrices();
const ibm = joints.map((_, i) => M4(ibmAcc.getArray().slice(i * 16, i * 16 + 16)));
const world0 = joints.map((j) => M4(j.getWorldMatrix()));
const B = new THREE.Matrix4().multiplyMatrices(world0[0], ibm[0]);
let worst = 0;
for (let i = 1; i < joints.length; i++) {
  const Bi = new THREE.Matrix4().multiplyMatrices(world0[i], ibm[i]);
  for (let k = 0; k < 16; k++) worst = Math.max(worst, Math.abs(Bi.elements[k] - B.elements[k]));
}
if (worst > 1e-3) throw new Error(`the export's bind is not one transform for all joints (max diff ${worst})`);

// ---- bind-pose mesh in world space: its height and floor
const P = prims[0].getAttribute('POSITION');
const v = new THREE.Vector3(), e = [0, 0, 0];
let minY = Infinity, maxY = -Infinity;
for (const pr of prims) {
  const A = pr.getAttribute('POSITION');
  for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); v.fromArray(e).applyMatrix4(B); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); }
}
const s = SOURCE_HEIGHT / (maxY - minY);
const hipsW = new THREE.Vector3().setFromMatrixPosition(M4(hips.getWorldMatrix()));
// G: world -> new world (scale about the origin, then feet to y = 0 and hips over the origin)
const T = new THREE.Vector3(-hipsW.x * s, -minY * s, -hipsW.z * s);
const G = new THREE.Matrix4().makeTranslation(T.x, T.y, T.z).multiply(new THREE.Matrix4().makeScale(s, s, s));

// ---- fold every ancestor of the hips into the hips; scale every joint translation
const parentW = M4(hips.getParentNode().getWorldMatrix());
const hp = new THREE.Vector3(), hq = new THREE.Quaternion(), hs = new THREE.Vector3();
new THREE.Matrix4().multiplyMatrices(parentW, M4(hips.getMatrix())).decompose(hp, hq, hs);
for (let n = hips.getParentNode(); n; n = n.getParentNode()) n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
for (const j of joints) {
  if (j === hips) continue;
  const t = j.getTranslation();
  j.setTranslation([t[0] * s, t[1] * s, t[2] * s]);
}
hp.applyMatrix4(G);
hips.setTranslation(hp.toArray()).setRotation(hq.toArray()).setScale([1, 1, 1]);
// the mesh node and its ancestors: identity (three.js binds with the mesh node's world matrix)
for (let n = meshNode; n; n = n.getParentNode()) n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);

// ---- vertices into the new world (mesh space = world = rig space), normals turned with them
const GB = new THREE.Matrix4().multiplyMatrices(G, B);
const NB = new THREE.Matrix3().getNormalMatrix(B);
const n3 = new THREE.Vector3();
for (const pr of prims) {
  const A = pr.getAttribute('POSITION'), N = pr.getAttribute('NORMAL');
  const pa = new Float32Array(A.getCount() * 3);
  for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); v.fromArray(e).applyMatrix4(GB); pa.set([v.x, v.y, v.z], i * 3); }
  A.setArray(pa).setNormalized(false);
  if (N) {
    const na = new Float32Array(N.getCount() * 3);
    for (let i = 0; i < N.getCount(); i++) { N.getElement(i, e); n3.fromArray(e).applyMatrix3(NB).normalize(); na.set([n3.x, n3.y, n3.z], i * 3); }
    N.setArray(na).setNormalized(false);
  }
  // SKIN: four influences at most (as exported), weights renormalised
  const W = pr.getAttribute('WEIGHTS_0');
  const wa = new Float32Array(W.getCount() * 4), w = [0, 0, 0, 0];
  for (let i = 0; i < W.getCount(); i++) {
    W.getElement(i, w);
    const sum = w[0] + w[1] + w[2] + w[3] || 1;
    wa.set(w.map((x) => x / sum), i * 4);
  }
  W.setArray(wa).setNormalized(false);
}

// ---- end bones, placed from the mesh the bones carry
const short = (n) => n.replace(/^mixamorig:?/, '');
const byShort = new Map(joints.map((j) => [short(j.getName()), j]));
const jointIndex = new Map(joints.map((j, i) => [j, i]));
const prefix = hips.getName().replace(/Hips$/, '');
const worldOf = (j) => new THREE.Vector3().setFromMatrixPosition(M4(j.getWorldMatrix()));
/** The vertices a joint carries at least `min` of (world positions). */
function carried(j, min = 0.5) {
  const out = [], idx = jointIndex.get(j);
  for (const pr of prims) {
    const A = pr.getAttribute('POSITION'), J = pr.getAttribute('JOINTS_0'), W = pr.getAttribute('WEIGHTS_0');
    const jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
    for (let i = 0; i < A.getCount(); i++) {
      J.getElement(i, jj); W.getElement(i, ww);
      let wsum = 0;
      for (let k = 0; k < 4; k++) if (jj[k] === idx) wsum += ww[k];
      if (wsum >= min) { A.getElement(i, e); out.push(new THREE.Vector3().fromArray(e)); }
    }
  }
  return out;
}
const added = [];
function addEnd(parent, name, worldPos) {
  const pw = M4(parent.getWorldMatrix());
  // the export's own end site (Mixamo's leaf node, not a joint of the skin): made a joint as it is
  const own = parent.listChildren().find((c) => short(c.getName()) === name && !jset.has(c));
  if (own) {
    // HeadTop_End finishes the head at its crown (0.30.0's rig: the portraits measure the head by it); the export's
    // end site stops a few centimetres above the Head joint, so that leaf alone is moved (it carries no weight)
    if (name === 'HeadTop_End') own.setTranslation(worldPos.clone().applyMatrix4(pw.clone().invert()).toArray());
    skin.addJoint(own);
    added.push([name, worldOf(own).toArray().map((x) => +x.toFixed(4)), 'export end site']);
    return own;
  }
  const local = worldPos.clone().applyMatrix4(pw.clone().invert());
  const node = doc.createNode(prefix + name).setTranslation(local.toArray());
  parent.addChild(node);
  skin.addJoint(node);
  added.push([name, worldPos.toArray().map((x) => +x.toFixed(4))]);
  return node;
}
const head = byShort.get('Head');
const headP = worldOf(head);
const headVerts = carried(head);
const top = headVerts.reduce((a, b) => (b.y > a.y ? b : a));
const topPt = new THREE.Vector3(headP.x, top.y, headP.z);
if (!byShort.get('HeadTop_End')) addEnd(head, 'HeadTop_End', topPt);
if (!byShort.get('headfront')) {
  const n = doc.createNode('headfront').setTranslation([0, 0, 0]);
  const size = topPt.distanceTo(headP);
  const pw = M4(head.getWorldMatrix());
  n.setTranslation(new THREE.Vector3(headP.x, headP.y, headP.z + FACE * size).applyMatrix4(pw.clone().invert()).toArray());
  head.addChild(n); skin.addJoint(n);
  added.push(['headfront', [headP.x, headP.y, headP.z + FACE * size].map((x) => +x.toFixed(4))]);
}
for (const side of ['Left', 'Right']) {
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
    const j3 = byShort.get(`${side}Hand${f}3`), j2 = byShort.get(`${side}Hand${f}2`);
    if (!j3 || byShort.get(`${side}Hand${f}4`)) continue;
    const p3 = worldOf(j3), dir = p3.clone().sub(worldOf(j2)).normalize();
    // the farthest point the last phalanx carries along its direction (at least the previous phalanx's length)
    let reach = p3.distanceTo(worldOf(j2)) * 0.8;
    for (const q of carried(j3, 0.3)) reach = Math.max(reach, q.clone().sub(p3).dot(dir));
    addEnd(j3, `${side}Hand${f}4`, p3.clone().addScaledVector(dir, reach));
  }
}

// ---- inverse bind matrices from the new bind (mesh space = world)
const all = skin.listJoints();
const ibmNew = new Float32Array(all.length * 16);
all.forEach((j, i) => ibmNew.set(M4(j.getWorldMatrix()).invert().elements, i * 16));
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(ibmNew).setBuffer(root.listBuffers()[0]));
skin.setSkeleton(null);

mkdirSync(dirname(OUT), { recursive: true });
await io.write(OUT, doc);
console.log(JSON.stringify({ src: SRC, out: OUT, exportHeight: +(maxY - minY).toFixed(4), scale: +s.toFixed(5), joints: all.length, added, bindSpread: worst }, null, 1));
