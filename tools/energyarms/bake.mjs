/**
 * SUPER GALAXY MACHINEGUN IMPACT's energy arms are TOAKU's own arms in green energy (design/super-galaxy-mgi.md,
 * "The energy arms"). This bakes them out of his model: the triangles of his real shoulder armour, upper arm,
 * forearm and hand - left and right - from assets/models/toaku.glb, with his fingers closed into the fist he punches
 * with, into assets/models/energy-arms.glb. Nothing is modelled or redrawn: every triangle is his.
 *
 * Each vertex keeps his own skin weights, summed into the four groups the game drives along an energy arm's solved
 * chain (src/js/energyArms.js): the shoulder (his clavicle and torso weights: the pauldron, which rides his back),
 * the upper arm, the forearm and the hand (palm and fingers). The reference pose is his bind pose (arms hanging,
 * elbows slightly bent, wrists straight) with the finger joints of his most tightly closed fist in his clips.
 *
 *   node tools/energyarms/bake.mjs           -> assets/models/energy-arms.glb
 *
 * Per side the mesh carries POSITION / NORMAL (rig space, metres of the 1.70 m source; his normals, hard facets kept),
 * _RIM (smooth normals across his facets, for the energy's outline), _GROUPS (shoulder, upper,
 * fore, hand weights), _FX (x: 0 at the shoulder joint .. 1 at the knuckles, along the arm; y: 1, fading to 0 toward
 * the edges where the bake cut his skin: where the arm grows out of his back, the armpit), _EDGE (his armour's
 * creases, drawn as glowing seams: see seams()) - one vertex per triangle corner - and its reference joints in the
 * mesh's extras.
 */
import * as THREE from 'three';
import { Document } from '@gltf-transform/core';
import { loadRig, gltfIO } from '../greatsword/rig.mjs';
import { bodyIndices } from '../greatsword/preview.mjs';

export const SRC = 'assets/models/toaku.glb';
export const OUT = 'assets/models/energy-arms.glb';
/** The frame of each side's most tightly closed fist in his clips (finger curl measured over every frame). */
export const FIST = { Left: ['Rising_Flying_Kick', 0.333], Right: ['run_fast_7_inplace', 0.3] };
/**
 * The pauldron: the shoulder-bone vertices around the shoulder joint, from the joint out (rig units). Vertices closer
 * to the body's midline than `inner` (from the joint, toward the neck) belong to his collar and chest, and those more
 * than `below` under it to his armpit and chest: not the shoulder.
 */
export const PAD = { radius: 0.15, inner: 0.06, below: 0.035 };
/**
 * The band (rig units) over which the energy fades out toward every edge where the bake cut his skin - the pauldron's
 * inner edge, where the arm grows out of his back, and the armpit - so it ends softly, never on a jagged line.
 */
export const EDGE_FADE = 0.045;
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

/**
 * Bake one side: the selected triangles (compacted), their reference positions, normals, group weights and fx.
 * @param {object} rig loadRig(SRC), posed in the reference pose
 * @param {'Left'|'Right'} side
 * @param {Float32Array} verts @param {Float32Array} normals his mesh in the reference pose
 * @param {Uint32Array} indices his triangles
 * @param {{weld:Int32Array, edges:Map}} skin his vertices welded by position, and how many triangles use each edge
 */
export function bakeSide(rig, side, verts, normals, indices, skin) {
  const names = rig.list.map((b) => b.name.replace(/^mixamorig:?/, ''));
  const { count, joints: J, weights: W } = rig.mesh;
  const P = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const S0 = P(`${side}Arm`), E0 = P(`${side}ForeArm`), W0 = P(`${side}Hand`);
  const group = names.map((n) => (n === `${side}Arm` ? 1 : n === `${side}ForeArm` ? 2 : n === `${side}Hand` || FINGERS.some((f) => n.startsWith(`${side}Hand${f}`)) ? 3 : 0));
  const shoulderBone = names.indexOf(`${side}Shoulder`);
  const mid = Math.sign(S0.x); // his left is +x: the midline lies toward -x of the left shoulder
  const g4 = new Float32Array(count * 4), pick = new Uint8Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    let dom = -1, dw = -1;
    for (let k = 0; k < 4; k++) {
      const w = W[i * 4 + k];
      if (w <= 0) continue;
      g4[i * 4 + group[J[i * 4 + k]]] += w;
      if (w > dw) { dw = w; dom = J[i * 4 + k]; }
    }
    const arm = g4[i * 4 + 1] + g4[i * 4 + 2] + g4[i * 4 + 3];
    v.fromArray(verts, i * 3);
    if (arm >= 0.5) { pick[i] = 1; continue; }
    if (dom !== shoulderBone) continue;
    // the pauldron: near the joint, not on the collar side of it, not down on the chest
    const dx = (v.x - S0.x) * mid, dy = v.y - S0.y;
    if (v.distanceTo(S0) > PAD.radius || dx < -PAD.inner || dy < -PAD.below) continue;
    pick[i] = 1;
  }
  // triangles whose three corners are all picked
  const tris = [];
  for (let t = 0; t < indices.length; t += 3) if (pick[indices[t]] && pick[indices[t + 1]] && pick[indices[t + 2]]) tris.push(indices[t], indices[t + 1], indices[t + 2]);
  const remap = new Int32Array(count).fill(-1);
  let n = 0;
  for (const i of tris) if (remap[i] < 0) remap[i] = n++;
  const weldOf = new Int32Array(n);
  for (let i = 0; i < count; i++) if (remap[i] >= 0) weldOf[remap[i]] = skin.weld[i];
  // the cut: edges of the selection that are not open edges of his model; the fade toward the nearest of their ends
  const cut = new Set();
  for (const [key, c] of edgeUse(tris, skin.weld)) if (c === 1 && skin.edges.get(key) > 1) { cut.add(Math.floor(key / EDGE_KEY)); cut.add(key % EDGE_KEY); }
  const cutPos = [];
  for (let i = 0; i < count; i++) if (remap[i] >= 0 && cut.has(skin.weld[i])) cutPos.push(new THREE.Vector3().fromArray(verts, i * 3));
  const edgeFade = (p) => { let d = Infinity; for (const c of cutPos) d = Math.min(d, c.distanceTo(p)); const k = Math.min(1, d / EDGE_FADE); return k * k * (3 - 2 * k); };
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), grp = new Float32Array(n * 4), fx = new Float32Array(n * 2);
  // along the arm: the closest point on shoulder -> elbow -> wrist -> knuckles, as a share of that length
  const fore = W0.clone().sub(E0).normalize();
  let knuckle = 0;
  for (let i = 0; i < count; i++) if (remap[i] >= 0 && g4[i * 4 + 3] > 0.5) knuckle = Math.max(knuckle, v.fromArray(verts, i * 3).sub(W0).dot(fore));
  const K0 = W0.clone().addScaledVector(fore, knuckle);
  const chain = [S0, E0, W0, K0], lens = [S0.distanceTo(E0), E0.distanceTo(W0), W0.distanceTo(K0)], total = lens[0] + lens[1] + lens[2];
  const seg = new THREE.Line3(), cp = new THREE.Vector3();
  // the fist's centre: the mean of its (hand-group) vertices
  const X0 = new THREE.Vector3(); let nx = 0;
  for (let i = 0; i < count; i++) {
    const o = remap[i];
    if (o < 0) continue;
    v.fromArray(verts, i * 3);
    pos.set([v.x, v.y, v.z], o * 3);
    nrm.set([normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]], o * 3);
    const s = g4[i * 4] + g4[i * 4 + 1] + g4[i * 4 + 2] + g4[i * 4 + 3] || 1;
    for (let k = 0; k < 4; k++) grp[o * 4 + k] = g4[i * 4 + k] / s;
    if (g4[i * 4 + 3] / s > 0.5) { X0.add(v); nx++; }
    let best = Infinity, at = 0, acc = 0;
    for (let k = 0; k < 3; k++) {
      seg.set(chain[k], chain[k + 1]);
      const u = seg.closestPointToPointParameter(v, true);
      seg.at(u, cp);
      const d = cp.distanceTo(v);
      if (d < best) { best = d; at = acc + u * lens[k]; }
      acc += lens[k];
    }
    fx[o * 2] = at / total;
    fx[o * 2 + 1] = edgeFade(v);
  }
  X0.divideScalar(Math.max(1, nx));
  const idx = Uint16Array.from(tris, (i) => remap[i]);
  // smooth normals for the energy's glowing outline: the faces around each point of his skin, area-weighted (his own
  // normals stay on NORMAL: they keep his armour's hard facets)
  const acc = new Map(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]].map((i) => new THREE.Vector3().fromArray(verts, i * 3));
    fn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); // length = twice the area
    for (let k = 0; k < 3; k++) { const w = skin.weld[tris[t + k]]; if (!acc.has(w)) acc.set(w, new THREE.Vector3()); acc.get(w).add(fn); }
  }
  const rim = new Float32Array(n * 3);
  for (let i = 0; i < count; i++) {
    const o = remap[i];
    if (o < 0) continue;
    const a = acc.get(skin.weld[i]).clone().normalize();
    rim.set([a.x, a.y, a.z], o * 3);
  }
  const corners = seams(pos, idx, weldOf);
  // the elbow's outward side: off the shoulder -> wrist line, toward the elbow (his olecranon)
  const axis = W0.clone().sub(S0).normalize();
  const out = E0.clone().sub(S0); out.addScaledVector(axis, -out.dot(axis)).normalize();
  const r3 = (p) => p.toArray().map((x) => +x.toFixed(5));
  // one corner per triangle corner (the seams need each face's own barycentrics): every attribute copied out
  const N3 = idx.length, flat = (src, k) => { const o = new Float32Array(N3 * k); for (let c = 0; c < N3; c++) for (let j = 0; j < k; j++) o[c * k + j] = src[idx[c] * k + j]; return o; };
  return {
    pos: flat(pos, 3), nrm: flat(nrm, 3), rim: flat(rim, 3), grp: flat(grp, 4), fx: flat(fx, 2), edge: corners.edge, seams: corners.count,
    idx: Uint16Array.from({ length: N3 }, (_, c) => c), cut: cutPos.length,
    ref: { side, S: r3(S0), E: r3(E0), W: r3(W0), K: r3(K0), X: r3(X0), out: r3(out), centre: +X0.clone().sub(W0).dot(fore).toFixed(5), knuckles: +knuckle.toFixed(5) },
  };
}

/** The reference pose: his bind pose with each hand's finger joints taken from that side's closest fist (FIST). */
export function referencePose(rig) {
  const curl = {};
  for (const side of ['Left', 'Right']) {
    const [clip, t] = FIST[side];
    rig.pose(rig.clips[clip], t);
    for (const b of rig.list) {
      const n = b.name.replace(/^mixamorig:?/, '');
      if (FINGERS.some((f) => n.startsWith(`${side}Hand${f}`))) curl[n] = b.quaternion.clone();
    }
  }
  rig.rest();
  for (const [n, q] of Object.entries(curl)) rig.bones[n].quaternion.copy(q);
  rig.armature.updateMatrixWorld(true);
}

/** His mesh's normals in the reference pose (the skinning applied to a point a hair along each rest normal). */
function referenceNormals(rig, verts) {
  const prim = rig.doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const N = prim.getAttribute('NORMAL'), raw = rig.mesh.raw, count = rig.mesh.count, e = [0, 0, 0];
  // the raw positions are quantised: step along the normal in raw units (the bind matrices undo the scale)
  let span = 0;
  for (let i = 0; i < raw.length; i++) span = Math.max(span, Math.abs(raw[i]));
  const eps = span * 1e-3, nudged = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { N.getElement(i, e); for (let k = 0; k < 3; k++) nudged[i * 3 + k] = raw[i * 3 + k] + e[k] * eps; }
  const moved = rig.skinned(new Float32Array(count * 3), nudged), out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = moved[i * 3] - verts[i * 3], y = moved[i * 3 + 1] - verts[i * 3 + 1], z = moved[i * 3 + 2] - verts[i * 3 + 2];
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  return out;
}

/** His armour's creases (radians): faces meeting at more than CREASE[0] start to draw a seam, full at CREASE[1]. */
export const CREASE = [1.1, 1.6];

/**
 * The seams: for each triangle corner, _EDGE = its one-hot barycentric plus (1 - crease) of each of the face's edges
 * (component k: the edge opposite corner k), so across the face only a crease edge's component reaches 0 - the shader
 * draws a line there, at a constant width on screen. A crease is an edge whose two faces meet at a sharp angle.
 * @returns {{edge: Float32Array, count: number}} per corner (3 per triangle), and how many edges are seams
 */
function seams(pos, idx, weldOf) {
  const T = idx.length / 3, fn = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < T; t++) {
    a.fromArray(pos, idx[t * 3] * 3); b.fromArray(pos, idx[t * 3 + 1] * 3); c.fromArray(pos, idx[t * 3 + 2] * 3);
    fn.push(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize());
  }
  const key = (u, v) => { const p = weldOf[u], q = weldOf[v]; return p < q ? p * EDGE_KEY + q : q * EDGE_KEY + p; };
  const faces = new Map();
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const e = key(idx[t * 3 + (k + 1) % 3], idx[t * 3 + (k + 2) % 3]); if (!faces.has(e)) faces.set(e, []); faces.get(e).push(t); }
  const edge = new Float32Array(T * 9);
  const seen = new Set();
  for (let t = 0; t < T; t++) {
    const crease = [0, 1, 2].map((k) => {
      const e = key(idx[t * 3 + (k + 1) % 3], idx[t * 3 + (k + 2) % 3]), f = faces.get(e);
      if (f.length !== 2) return 0; // the cut, or an open edge of his model: it fades, it is not a seam
      const ang = Math.acos(Math.max(-1, Math.min(1, fn[f[0]].dot(fn[f[1]]))));
      const x = Math.min(1, Math.max(0, (ang - CREASE[0]) / (CREASE[1] - CREASE[0])));
      if (x > 0) seen.add(e);
      return x * x * (3 - 2 * x);
    });
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) edge[(t * 3 + j) * 3 + k] = (j === k ? 1 : 0) + (1 - crease[k]);
  }
  return { edge, count: seen.size };
}

const EDGE_KEY = 2 ** 20;
/** How many of `tris` use each edge, by welded vertex ids (key: lo * EDGE_KEY + hi). */
function edgeUse(tris, weld) {
  const m = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = weld[tris[t + k]], b = weld[tris[t + (k + 1) % 3]];
      if (a === b) continue;
      const key = a < b ? a * EDGE_KEY + b : b * EDGE_KEY + a;
      m.set(key, (m.get(key) || 0) + 1);
    }
  }
  return m;
}

/** His vertices welded by position (his mesh splits them along normal and texture seams). */
function weldByPosition(verts, count) {
  const ids = new Int32Array(count), seen = new Map();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(verts[i * 3] * 1e5)},${Math.round(verts[i * 3 + 1] * 1e5)},${Math.round(verts[i * 3 + 2] * 1e5)}`;
    if (!seen.has(key)) seen.set(key, seen.size);
    ids[i] = seen.get(key);
  }
  return ids;
}

/**
 * The level of detail his arms are baked from when the model carries LOD meshes (tools/toaku/build.mjs): the
 * middle level keeps every armour plate's silhouette at a quarter of the near level's triangles - four arms are drawn
 * twice (depth and energy pass) for the length of the ultimate.
 */
export const MESH = 'Toaku_LOD1';

/** Load his rig, bake both sides. */
export async function bake(src = SRC) {
  const rig = await loadRig(src, { mesh: MESH });
  // the cut is found on his bind pose (welding there: the reference pose curls the fingers, which never merges points)
  rig.rest();
  const weld = weldByPosition(rig.skinned(new Float32Array(rig.mesh.count * 3)), rig.mesh.count);
  referencePose(rig);
  const verts = rig.skinned(new Float32Array(rig.mesh.count * 3));
  const normals = referenceNormals(rig, verts);
  const indices = bodyIndices(rig);
  const skin = { weld, edges: edgeUse(indices, weld) };
  return { rig, sides: { L: bakeSide(rig, 'Left', verts, normals, indices, skin), R: bakeSide(rig, 'Right', verts, normals, indices, skin) } };
}

/** Write the baked sides as a GLB (one node + mesh per side; the reference joints in the mesh's extras). */
export async function write(sides, file = OUT) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene('EnergyArms');
  for (const [k, s] of Object.entries(sides)) {
    const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', s.pos))
      .setAttribute('NORMAL', acc('VEC3', s.nrm))
      .setAttribute('_RIM', acc('VEC3', s.rim))
      .setAttribute('_GROUPS', acc('VEC4', s.grp))
      .setAttribute('_FX', acc('VEC2', s.fx))
      .setAttribute('_EDGE', acc('VEC3', s.edge))
      .setIndices(acc('SCALAR', s.idx));
    const mesh = doc.createMesh(`EnergyArm${k}`).addPrimitive(prim).setExtras({ ...s.ref, source: SRC, sourceHeight: 1.7 });
    scene.addChild(doc.createNode(`EnergyArm${k}`).setMesh(mesh));
  }
  const io = await gltfIO();
  await io.write(file, doc);
  return file;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { sides } = await bake();
  for (const [k, s] of Object.entries(sides)) console.log(`${k}: ${s.idx.length / 3} triangles, ${s.seams} seams, ${s.cut} points on the cut`, JSON.stringify(s.ref));
  console.log('wrote', await write(sides));
}
