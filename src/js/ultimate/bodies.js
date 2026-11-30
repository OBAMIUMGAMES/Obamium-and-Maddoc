/**
 * Body helpers the game modes' ultimate hosts share (src/js/ultimate/, design/ultimates.md): posing a body
 * without its AI or physics (scripted / animated-only characters), cinematic hit reactions, bone and weapon
 * points for camera framing. DOM-free; they work on the fighters (ClipFighter and its kin) and the horde's
 * enemies (Bohrok, Sidorak: an `inst.mixer`).
 */
import * as THREE from 'three';

/**
 * Pose a body for `dt` without thinking or moving it: a fighter blends toward its current state's clip, an
 * enemy's mixer advances. Its position is whatever a script set (or where it stood).
 */
export function animateOnly(f, dt) {
  if (!f) return;
  if (typeof f.animate === 'function' && f.inst && f.inst.actions) {
    f.stateT = (f.stateT || 0) + dt;
    if (f.launchT !== undefined && (f.state === 'launched' || f.state === 'thrown' || f.state === 'dead')) f.launchT += dt;
    f.animate(dt);
  } else if (f.inst && f.inst.mixer) {
    f.inst.mixer.update(dt);
  }
  if (typeof f.sync === 'function') f.sync();
}

/**
 * A cinematic hit reaction: the pose a body shows while a script moves it ('hurt' | 'stagger' | 'launch' |
 * 'knockdown'). Purely visual - the damage comes from the ultimate's damage events.
 */
export function react(f, kind = 'hurt') {
  if (!f || f.alive === false || typeof f.setState !== 'function') return false;
  if (kind === 'launch' || kind === 'knockdown') {
    if (f.ragdoll !== undefined && f.inst && f.inst.actions && f.inst.actions.Launch) { f.setState('launched'); f.launchT = 0; return true; }
    f.setState('hurt');
    return true;
  }
  f.setState('hurt');
  if ('hurtDur' in f) f.hurtDur = 0.6;
  return true;
}

/** World position of a named bone of a body (Mixamo names with or without the 'mixamorig' prefix). */
export function boneOf(f, name, out = new THREE.Vector3()) {
  const B = f && f.inst && f.inst.bones;
  const b = B && (B[name] || B['mixamorig' + name]);
  if (!b) return false;
  if (f.root) f.root.updateMatrixWorld(true);
  b.getWorldPosition(out);
  return true;
}

/** World position of the middle of a body's weapon (its blade), if it holds one. */
export function weaponOf(f, out = new THREE.Vector3()) {
  const W = f && f.weapon;
  if (!W || typeof W.point !== 'function' || !W.def || !W.def.blade) return false;
  if (f.root) f.root.updateMatrixWorld(true);
  W.point((W.def.blade[0] + W.def.blade[1]) / 2, out);
  return true;
}
