// ARMOUR THAT FOLLOWS A LIMB: a rigid piece (a pauldron) on its own helper bone, hinged where it sits, that takes a
// share of a limb bone's swing away from its rest (the limb's twist about its own axis left out, so a turning arm does
// not spin the pad). The piece is skinned to that one bone only, so it never shears; driven here every frame, it follows
// every animation the fighter plays (his own clips, the traversal library, the live two-handed hold), not only clips
// that carry a track for it. Helper bones are built by tools/characters/rig_scratch.py ("extra").
// A piece can also be only SEATED on its parent (a horn in the shoulder's socket): it goes where the parent goes, but
// keeps the direction another bone above it gives (`as`: the chest). Its bone is made by tools/characters/horns.mjs.
import * as THREE from 'three';

const _d = new THREE.Quaternion(), _t = new THREE.Quaternion(), _I = new THREE.Quaternion();

/** The turning of a row of bones, from the first to the last. */
const turnOf = (way, q) => { q.identity(); for (const b of way) q.multiply(b.quaternion); return q; };

/**
 * Build the per-frame driver of a fighter's following armour.
 * @param {Object<string, THREE.Bone>} bones the fighter's bones by short name (inst.bones), read at their rest pose
 * @param {{bone: string, from?: string, k?: number, as?: string}[]} [specs] helper bone, the limb bone it follows and the
 *   share (0..1); or `as`, the bone further up whose turning it keeps (list it after the bones it hangs on)
 * @returns {(() => void) | null} call after every change to the limbs' pose; null when nothing applies
 */
export function armourFollowers(bones, specs) {
  const list = (specs || []).filter((s) => bones[s.bone] && bones[s.from]).map((s) => ({
    h: bones[s.bone], b: bones[s.from], k: s.k,
    restH: bones[s.bone].quaternion.clone(), restBi: bones[s.from].quaternion.clone().invert(),
  }));
  const seated = [];
  for (const s of specs || []) {
    if (!bones[s.bone] || !bones[s.as]) continue;
    const way = []; let b = bones[s.bone].parent; // the bones between: the ones whose turning is taken off again
    while (b && b !== bones[s.as]) { way.unshift(b); b = b.parent; }
    if (b) seated.push({ h: bones[s.bone], way, rest: turnOf(way, new THREE.Quaternion()).multiply(bones[s.bone].quaternion) });
  }
  if (!list.length && !seated.length) return null;
  return () => {
    for (const f of list) {
      _d.copy(f.restBi).multiply(f.b.quaternion);                 // the limb's turn from its rest (bone axis +Y)
      _t.set(0, _d.y, 0, _d.w).normalize().invert();
      _d.multiply(_t);                                            // its swing alone
      f.h.quaternion.copy(f.restH).multiply(_I.identity().slerp(_d, f.k));
    }
    for (const f of seated) f.h.quaternion.copy(turnOf(f.way, _d).invert()).multiply(f.rest);
  };
}
