/**
 * TWO-BONE IK for a fighter's arms and legs, laid over whatever pose the clips made (src/js/traversal/parkour.js says
 * where a hand or a foot must be). The elbow or knee bends about the axis it is already bent about - it never swaps
 * sides - the whole limb is then turned to its target the shortest way, and the hand or foot keeps the way it was held.
 * A target out of reach is reached for, never stretched to. Nothing is allocated in a frame.
 */
import * as THREE from 'three';

const LIMBS = {
  hL: ['LeftArm', 'LeftForeArm', 'LeftHand'], hR: ['RightArm', 'RightForeArm', 'RightHand'],
  fL: ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], fR: ['RightUpLeg', 'RightLeg', 'RightFoot'],
};
/** The limbs' names. */
export const LIMB_KEYS = Object.keys(LIMBS);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pw = new THREE.Quaternion(), _uw = new THREE.Quaternion(), _fw = new THREE.Quaternion(), _hw = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _s = new THREE.Vector3();

/** A matrix's rotation, whatever its (uniform) scale. */
function rotationOf(mat, out) {
  _s.setFromMatrixColumn(mat, 0);
  const k = 1 / (_s.length() || 1);
  _m.copy(mat).scale(_s.set(k, k, k));
  return out.setFromRotationMatrix(_m);
}

export class LimbIk {
  /** @param {{bones:Object<string, THREE.Object3D>}} inst a fighter's instance (src/js/characterModel.js) */
  constructor(inst) {
    const B = inst.bones;
    this.limbs = {};
    /** Every bone from the hips to the hands and feet, parents first: what a frame's world matrices are made of. */
    this.chain = [];
    const seen = new Set();
    const add = (o) => { if (!o || seen.has(o) || o === B.Hips.parent) return; add(o.parent); seen.add(o); this.chain.push(o); };
    if (!B || !B.Hips) return;
    for (const [k, names] of Object.entries(LIMBS)) {
      const bones = names.map((n) => B[n]);
      if (bones.some((b) => !b)) continue;
      add(bones[2]);
      this.limbs[k] = { bones, len: 0, axis: new THREE.Vector3(), has: false, arm: k[0] === 'h', left: k[1] === 'L', end: new THREE.Vector3(), root: new THREE.Vector3() };
    }
    this.hips = B.Hips;
  }

  /** The world matrices of the bones as they are posed now; every limb's `end`, `root` (world) and `len`gth (m) read from them. */
  refresh() {
    if (!this.hips) return;
    this.hips.parent.updateWorldMatrix(true, false);
    for (const o of this.chain) { o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); }
    for (const k in this.limbs) { const L = this.limbs[k]; L.end.setFromMatrixPosition(L.bones[2].matrixWorld); L.root.setFromMatrixPosition(L.bones[0].matrixWorld); if (!L.len) { const k = _s.setFromMatrixColumn(L.bones[0].matrixWorld, 0).length(); L.len = (L.bones[1].position.length() + L.bones[2].position.length()) * k; } }
  }

  /**
   * Bring limb `key`'s end to (x, y, z) (world), having called refresh() since the pose was made.
   * @returns {number} m it falls short (out of its reach)
   */
  solve(key, x, y, z) {
    const L = this.limbs[key];
    if (!L) return 0;
    const [U, F, H] = L.bones;
    _a.setFromMatrixPosition(U.matrixWorld); _b.setFromMatrixPosition(F.matrixWorld); _c.setFromMatrixPosition(H.matrixWorld);
    _t.set(x, y, z);
    if (_c.distanceToSquared(_t) < 1e-8) return 0;
    const la = _a.distanceTo(_b), lb = _b.distanceTo(_c), want = _a.distanceTo(_t);
    const d = Math.max(Math.abs(la - lb) * 1.02 + 1e-4, Math.min((la + lb) * 0.998, want));
    rotationOf(U.parent.matrixWorld, _pw); rotationOf(U.matrixWorld, _uw); rotationOf(F.matrixWorld, _fw); rotationOf(H.matrixWorld, _hw);
    // the bend's axis: as it is bent; nearly straight, the one it was last bent about (kept in the upper bone's frame)
    _u.subVectors(_b, _a).divideScalar(la); _v.subVectors(_c, _b).divideScalar(lb);
    _n.crossVectors(_u, _v);
    const sin = _n.length();
    // (a knee or an elbow the clip has a little past straight still bends its own way)
    if (L.has && sin > 0.08 && sin < 0.5 && _n.dot(_d.copy(L.axis).applyQuaternion(_uw)) < 0) _n.copy(_d);
    else if (sin > 0.08) { _n.divideScalar(sin); L.axis.copy(_n).applyQuaternion(_q1.copy(_uw).invert()); L.has = true; } else if (L.has) _n.copy(L.axis).applyQuaternion(_uw);
    else {
      // never bent yet: a knee's shin goes back, an elbow's forearm forward (his own left is the axis)
      rotationOf(this.hips.parent.matrixWorld, _q1);
      _n.set(L.arm ? -1 : 1, 0, 0).applyQuaternion(_q1);
      _n.addScaledVector(_u, -_n.dot(_u)); if (_n.lengthSq() < 1e-6) return 0; _n.normalize();
    }
    const now = Math.atan2(_n.dot(_d.crossVectors(_u, _v)), _u.dot(_v));
    const to = Math.PI - Math.acos(Math.max(-1, Math.min(1, (la * la + lb * lb - d * d) / (2 * la * lb))));
    _q2.setFromAxisAngle(_n, to - now);                                   // (the forearm about the elbow)
    _v.applyQuaternion(_q2).multiplyScalar(lb).add(_b).sub(_a).normalize();
    _d.subVectors(_t, _a).normalize();
    _q1.setFromUnitVectors(_v, _d);                                       // (the whole limb onto its target)
    _uw.premultiply(_q1); _fw.premultiply(_q2).premultiply(_q1);
    U.quaternion.copy(_pw.invert().multiply(_uw));
    F.quaternion.copy(_q2.copy(_uw).invert().multiply(_fw));
    H.quaternion.copy(_q2.copy(_fw).invert().multiply(_hw));
    // (the limb's own matrices, for what reads them after: its hand's children, a second pass)
    for (const o of L.bones) { o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); }
    L.end.setFromMatrixPosition(H.matrixWorld);
    return Math.max(0, want - d);
  }
}
