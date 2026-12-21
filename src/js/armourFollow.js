// ARMOUR THAT FOLLOWS A LIMB: a rigid piece (a pauldron) on its own helper bone, hinged where it sits, that takes a
// share of a limb bone's swing away from its rest (the limb's twist about its own axis left out, so a turning arm does
// not spin the pad). The piece is skinned to that one bone only, so it never shears; driven here every frame, it follows
// every animation the fighter plays (his own clips, the traversal library, the live two-handed hold), not only clips
// that carry a track for it. Helper bones are built by tools/characters/rig_scratch.py ("extra").
import * as THREE from 'three';

const _d = new THREE.Quaternion(), _t = new THREE.Quaternion(), _I = new THREE.Quaternion();

/**
 * Build the per-frame driver of a fighter's following armour.
 * @param {Object<string, THREE.Bone>} bones the fighter's bones by short name (inst.bones), read at their rest pose
 * @param {{bone: string, from: string, k: number}[]} [specs] helper bone, the limb bone it follows, the share (0..1)
 * @returns {(() => void) | null} call after every change to the limbs' pose; null when nothing applies
 */
export function armourFollowers(bones, specs) {
  const list = (specs || []).filter((s) => bones[s.bone] && bones[s.from]).map((s) => ({
    h: bones[s.bone], b: bones[s.from], k: s.k,
    restH: bones[s.bone].quaternion.clone(), restBi: bones[s.from].quaternion.clone().invert(),
  }));
  if (!list.length) return null;
  return () => {
    for (const f of list) {
      _d.copy(f.restBi).multiply(f.b.quaternion);                 // the limb's turn from its rest (bone axis +Y)
      _t.set(0, _d.y, 0, _d.w).normalize().invert();
      _d.multiply(_t);                                            // its swing alone
      f.h.quaternion.copy(f.restH).multiply(_I.identity().slerp(_d, f.k));
    }
  };
}
