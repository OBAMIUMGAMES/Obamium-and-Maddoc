/**
 * Previews for the greatsword animation pipeline: a pose of DREADNOUGHT (CPU-skinned) with the greatsword in his
 * hand (the real prop's triangles placed by the socket), rendered from named views by tools/greatsword/raster.mjs.
 * Body parts are tinted by side (his left bluish, his right reddish) so crossed arms and legs read at a glance.
 */
import * as THREE from 'three';
import { gltfIO } from './rig.mjs';
import { render } from './raster.mjs';

/** The greatsword's triangles in its own units (+Y pommel -> tip), from assets/models/greatsword.glb. */
export async function loadSwordMesh(file = 'assets/models/greatsword.glb') {
  const io = await gltfIO();
  const doc = await io.read(file);
  const node = doc.getRoot().listNodes().find((n) => n.getMesh());
  const prim = node.getMesh().listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), I = prim.getIndices();
  const m = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(node.getTranslation()), new THREE.Quaternion().fromArray(node.getRotation()), new THREE.Vector3().fromArray(node.getScale()));
  const n = P.getCount(), pos = new Float32Array(n * 3), e = [0, 0, 0], v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { P.getElement(i, e); v.fromArray(e).applyMatrix4(m); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  return { pos, indices: Uint32Array.from(I.getArray()) };
}

/** Per-vertex tints by the dominant joint's side. */
export function bodyColours(rig) {
  const { joints, weights, count } = rig.mesh, names = rig.list.map((b) => b.name);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > bw) { bw = weights[i * 4 + k]; best = joints[i * 4 + k]; }
    const nm = names[best];
    const c = /Left/.test(nm) ? [0.55, 0.66, 0.95] : /Right/.test(nm) ? [0.95, 0.62, 0.55] : [0.82, 0.8, 0.74];
    col.set(c, i * 3);
  }
  return col;
}

/** Index buffer of his mesh (the first primitive). */
export function bodyIndices(rig) {
  const prim = rig.mesh.prim || rig.doc.getRoot().listMeshes()[0].listPrimitives()[0];
  return Uint32Array.from(prim.getIndices().getArray());
}

export const VIEWS = {
  front: [0, 0], back: [180, 0], left: [90, 0], right: [-90, 0], '3q': [-38, 8], '3qL': [38, 8], '3qb': [145, 8], top: [-20, 55],
};

/**
 * Render the rig's current pose with the sword (if `solver`), from view `name`.
 * @param {{rig, solver?, sword, colours, indices, view:string, centre?:number[], dist?:number, size?:number, marks?:object[]}} o
 */
export function renderPose(o) {
  const { rig, solver, sword } = o;
  const verts = rig.skinned(o.scratch);
  const meshes = [{ positions: verts, indices: o.indices, color: o.colours, perVertex: true }];
  if (solver && sword) {
    const sock = solver.weapon.socket;
    sock.updateMatrixWorld(true);
    const m = sock.matrixWorld, sp = new Float32Array(sword.pos.length), v = new THREE.Vector3();
    for (let i = 0; i < sword.pos.length; i += 3) { v.set(sword.pos[i], sword.pos[i + 1], sword.pos[i + 2]).applyMatrix4(m); sp[i] = v.x; sp[i + 1] = v.y; sp[i + 2] = v.z; }
    meshes.push({ positions: sp, indices: sword.indices, color: [1.0, 0.82, 0.38] });
  }
  const [yawDeg, pitchDeg] = VIEWS[o.view] || [0, 0];
  const c = o.centre || [0, 1.05, 0.1], d = o.dist || 5.2;
  const yaw = (yawDeg * Math.PI) / 180, pitch = (pitchDeg * Math.PI) / 180;
  const eye = [c[0] + Math.sin(yaw) * Math.cos(pitch) * d, c[1] + Math.sin(pitch) * d, c[2] + Math.cos(yaw) * Math.cos(pitch) * d];
  return render(meshes, { eye, target: c, fov: o.fov || 32 }, { width: o.size || 300, height: o.size || 300, marks: o.marks });
}
