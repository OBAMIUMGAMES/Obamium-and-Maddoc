/**
 * DREADNOUGHT's rig in Node, without a browser - the foundation of the greatsword animation pipeline
 * (tools/greatsword/): his skeleton as THREE.Bones under the armature (GLTFLoader's sanitised names, so clip
 * tracks bind exactly as in the game), his clips as THREE.AnimationClips, and his skinned mesh's rest vertices,
 * joints and weights for CPU skinning (clearance checks between the blade and his own body).
 *
 *   const rig = await loadRig('assets/models/dreadnought.glb');
 *   rig.pose(rig.clips.Heavy_Hammer_Swing, 1.0);   // pose the skeleton at a clip time (world matrices updated)
 *   rig.rest();                                     // back to the bind pose
 *   rig.skinned(out)                                // the deformed vertices (Float32Array, rig space)
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { poseFromClip } from '../../src/js/clipUtils.js';

let ioP = null;
/** One NodeIO with the decoders the project's assets need (Draco sources, meshopt builds). */
export async function gltfIO() {
  if (!ioP) {
    ioP = (async () => {
      await MeshoptDecoder.ready;
      return new NodeIO().registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder });
    })();
  }
  return ioP;
}

/** GLTFLoader's node-name sanitising (PropertyBinding.sanitizeNodeName): 'mixamorig:Hips' -> 'mixamorigHips'. */
export const sanitize = (name) => THREE.PropertyBinding.sanitizeNodeName(name);
/** The short bone name the game uses (inst.bones): 'mixamorigLeftForeArm' -> 'LeftForeArm'. */
export const shortName = (name) => name.replace(/^mixamorig:?/, '');

/** An animation of the document as a THREE.AnimationClip (tracks on the sanitised node names, LINEAR / STEP kept). */
function toClip(anim) {
  const tracks = [];
  for (const ch of anim.listChannels()) {
    const s = ch.getSampler(), node = ch.getTargetNode(), path = ch.getTargetPath();
    const times = Array.from(s.getInput().getArray()), out = s.getOutput();
    const n = out.getCount(), size = out.getElementSize(), v = [], vals = new Array(n * size);
    for (let i = 0; i < n; i++) { out.getElement(i, v); for (let k = 0; k < size; k++) vals[i * size + k] = v[k]; }
    const name = `${sanitize(node.getName())}.${path === 'rotation' ? 'quaternion' : path === 'translation' ? 'position' : 'scale'}`;
    const T = path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    const tr = new T(name, times, vals);
    if (s.getInterpolation() === 'STEP') tr.setInterpolation(THREE.InterpolateDiscrete);
    tracks.push(tr);
  }
  return new THREE.AnimationClip(anim.getName(), -1, tracks);
}

/**
 * Load a Mixamo-rigged GLB (DREADNOUGHT's): the skeleton, the clips, the mesh's skin data.
 * @returns {Promise<object>} { doc, armature, bones (short name -> Bone), list (Bones in joint order), clips,
 *   mesh: { rest: Float32Array (rig space), joints: Uint16Array, weights: Float32Array, count, ibm: Matrix4[] },
 *   pose(clip, t), rest(), skinned(out?) }
 */
export async function loadRig(file, opts = {}) {
  const io = await gltfIO();
  const doc = await io.read(file);
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  if (!skin) throw new Error(`${file}: no skin`);
  const joints = skin.listJoints();
  const jointSet = new Set(joints);
  // the armature: the (non-joint) node above the root joint, whose transform the skeleton lives in
  const armNode = root.listNodes().find((n) => !jointSet.has(n) && n.listChildren().some((c) => jointSet.has(c))) || null;
  const armature = new THREE.Group();
  armature.name = armNode ? sanitize(armNode.getName()) : 'Armature';
  if (armNode) { armature.position.fromArray(armNode.getTranslation()); armature.quaternion.fromArray(armNode.getRotation()); armature.scale.fromArray(armNode.getScale()); }
  const byNode = new Map();
  const make = (node) => {
    const b = new THREE.Bone();
    b.name = sanitize(node.getName());
    b.position.fromArray(node.getTranslation()); b.quaternion.fromArray(node.getRotation()); b.scale.fromArray(node.getScale());
    byNode.set(node, b);
    for (const c of node.listChildren()) if (jointSet.has(c)) b.add(make(c));
    return b;
  };
  for (const j of joints) if (!jointSet.has(parentJoint(j, jointSet))) { if (!byNode.has(j)) armature.add(make(j)); }
  const list = joints.map((j) => byNode.get(j));
  const bones = {};
  for (const b of list) bones[shortName(b.name)] = b;
  const restPose = list.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  armature.updateMatrixWorld(true);

  // the skinned mesh: rest positions in rig space (the bind matrices undo the mesh quantisation)
  const ibmArr = skin.getInverseBindMatrices().getArray();
  const ibm = list.map((_, i) => new THREE.Matrix4().fromArray(ibmArr, i * 16));
  const meshes = root.listMeshes();
  const prim = ((opts.mesh && meshes.find((m) => m.getName() === opts.mesh)) || meshes[0]).listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
  const count = P.getCount();
  const raw = new Float32Array(count * 3), jt = new Uint16Array(count * 4), wt = new Float32Array(count * 4);
  const e = [0, 0, 0, 0];
  for (let i = 0; i < count; i++) {
    P.getElement(i, e); raw[i * 3] = e[0]; raw[i * 3 + 1] = e[1]; raw[i * 3 + 2] = e[2];
    J.getElement(i, e); for (let k = 0; k < 4; k++) jt[i * 4 + k] = e[k];
    W.getElement(i, e); let s = 0; for (let k = 0; k < 4; k++) s += e[k]; for (let k = 0; k < 4; k++) wt[i * 4 + k] = s > 0 ? e[k] / s : 0;
  }
  const skinMats = list.map(() => new THREE.Matrix4());
  const invArm = new THREE.Matrix4();
  const skinned = (out = new Float32Array(count * 3), src = raw) => {
    armature.updateMatrixWorld(true);
    invArm.copy(armature.matrixWorld).invert();
    for (let k = 0; k < list.length; k++) skinMats[k].multiplyMatrices(invArm, list[k].matrixWorld).multiply(ibm[k]);
    for (let i = 0; i < count; i++) {
      const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2];
      let ox = 0, oy = 0, oz = 0;
      for (let k = 0; k < 4; k++) {
        const w = wt[i * 4 + k];
        if (w <= 0) continue;
        const m = skinMats[jt[i * 4 + k]].elements;
        ox += w * (m[0] * x + m[4] * y + m[8] * z + m[12]);
        oy += w * (m[1] * x + m[5] * y + m[9] * z + m[13]);
        oz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
      out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
    }
    return out;
  };
  const rest = () => {
    list.forEach((b, i) => { b.position.copy(restPose[i].p); b.quaternion.copy(restPose[i].q); b.scale.copy(restPose[i].s); });
    armature.updateMatrixWorld(true);
  };
  const restVerts = skinned(new Float32Array(count * 3));

  const clips = {};
  for (const a of root.listAnimations()) clips[a.getName()] = toClip(a);
  /**
   * Pose the skeleton at time t of `clip` (bones a clip does not animate keep their rest transform) - the game's own
   * poseFromClip (src/js/clipUtils.js: the tracks sampled directly; a mixer would restore the bind pose when its action
   * stops, and writes only values that changed).
   */
  const pose = (clip, t) => {
    rest();
    poseFromClip(armature, clip, t);
    armature.updateMatrixWorld(true);
    return armature;
  };
  return { doc, armature, bones, list, restPose, clips, mesh: { rest: restVerts, raw, joints: jt, weights: wt, count, ibm, prim }, pose, rest, skinned };
}

function parentJoint(node, set) {
  for (const n of set) if (n.listChildren().includes(node)) return n;
  return null;
}
