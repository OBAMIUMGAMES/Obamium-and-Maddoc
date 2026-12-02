/**
 * Body helpers the game modes' ultimate hosts share (src/js/ultimate/, design/ultimates.md): posing a body
 * without its AI or physics (scripted / animated-only characters), cinematic hit reactions, bone and weapon
 * points for camera framing. DOM-free; they work on the fighters (ClipFighter and its kin) and the horde's
 * enemies (Bohrok, Sidorak: an `inst.mixer`).
 */
import * as THREE from 'three';

const NO_WORLD = { player: null };

/** The clip a target-weight animator (Bohrok, Sidorak) is mostly showing now: held while it is scripted. */
function dominant(f) {
  let best = null, bw = -1;
  for (const [n, w] of Object.entries(f.weights || {})) if (w > bw) { bw = w; best = n; }
  return best ? { [best]: 1 } : {};
}

/**
 * Pose a body for `dt` without thinking or moving it (a scripted / animated-only body):
 *   a fighter (ClipFighter: `animTargets`) blends toward its current state's clip through its own `animate`;
 *   a target-weight animator (the Bohrok, Sidorak: `animate(dt, T, world)`) keeps the clip it shows, or the one
 *     a cinematic reaction gave it (`cineT`);
 *   anything else just advances its mixer.
 * Its position is whatever a script set (or where it stood).
 */
export function animateOnly(f, dt) {
  if (!f) return;
  if (typeof f.animTargets === 'function' && typeof f.animate === 'function') {
    f.stateT = (f.stateT || 0) + dt;
    if (f.launchT !== undefined && (f.state === 'launched' || f.state === 'thrown' || f.state === 'dead')) f.launchT += dt;
    f.animate(dt);
  } else if (typeof f.animate === 'function' && f.weights && f.inst && f.inst.actions) {
    if (!f.cineT) f.cineT = dominant(f);
    f.animate(dt, f.cineT, NO_WORLD);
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
  if (!f || f.alive === false) return false;
  if (typeof f.animTargets !== 'function') {
    // a target-weight animator: its hurt clip if it has one (or its stagger: a boss reels), each blow showing
    // another reeling frame of it (a clip the game drives by hand holds the frame it is given)
    const A = f.inst && f.inst.actions;
    const ch = A && ['hurt', 'hit', 'stagger', 'stumble'].find((n) => A[n]);
    if (ch) {
      f.cineT = { [ch]: 1 };
      const a = A[ch], d = a.getClip ? a.getClip().duration : 1;
      f.cineFlip = !f.cineFlip;
      a.time = d * (f.cineFlip ? 0.2 : 0.34);
    }
    return !!ch;
  }
  if (typeof f.setState !== 'function') return false;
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
