/**
 * Body helpers the game modes' ultimate hosts share (src/js/ultimate/, design/ultimates.md): posing a body
 * without its AI or physics (scripted / animated-only characters), cinematic hit reactions (a pose, and a flinch
 * of torso, head and shoulders per blow on top of it), bone and weapon points for camera framing. DOM-free; they work on the fighters (ClipFighter and its kin) and the horde's
 * enemies (Bohrok, Sidorak: an `inst.mixer`).
 */
import * as THREE from 'three';

const NO_WORLD = { player: null };

// ---------------------------------------------------------------- the flinch layer
/**
 * Every blow a scripted body takes jolts its torso, head and shoulders on top of whatever pose it shows: a small
 * rotation of each bone, driven like a spring (it snaps away from the blow, wobbles, settles). Where the blow lands
 * shapes it - a high blow throws the head back, a low one folds the chest, one on a side twists the torso away and
 * drops that shoulder - with a little variation of its own per blow, so a barrage never repeats a pose.
 * Bones by role (the fighters' Mixamo names, SIDORAK's and the Bohrok's own); `lift` [low, middle, high blow]: how
 * high above the bone the blow pushes (negative: below - it folds forward); `lat`: how much a side blow turns it.
 */
const FLINCH = [
  { names: ['Spine', 'spine'], gain: 0.55, lift: [-0.2, 0.6, 0.9], lat: 0.5, max: 0.12 },
  { names: ['Spine2', 'Spine1'], gain: 0.6, lift: [-0.5, 0.45, 0.8], lat: 0.6, max: 0.16 },
  { names: ['Neck', 'neck'], gain: 0.55, lift: [-0.2, 0.3, 0.9], lat: 0.4, max: 0.18 },
  { names: ['Head', 'head'], gain: 0.95, lift: [-0.3, 0.35, 1.1], lat: 0.7, max: 0.3 },
  { names: ['LeftShoulder', 'shoulder_L', 'arm_L'], gain: 0.8, lift: [0.1, 0.4, 0.6], lat: 0.9, max: 0.22, side: 1 },
  { names: ['RightShoulder', 'shoulder_R', 'arm_R'], gain: 0.8, lift: [0.1, 0.4, 0.6], lat: 0.9, max: 0.22, side: -1 },
];
const SPRING = 170, DAMP = 15;
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _iq = new THREE.Quaternion(), _ax = new THREE.Vector3();
const _F = new THREE.Vector3(), _L = new THREE.Vector3(), _lev = new THREE.Vector3(), _w = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
const hash = (i) => { let x = (Math.imul(i + 1, 2654435761) >>> 0) || 1; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };

/** A body's flinch layer (made on its first blow; null when it has none of the bones). */
function flinchOf(f) {
  if (f.flinch !== undefined) return f.flinch;
  const B = f.inst && f.inst.bones;
  const bones = [];
  if (B) {
    for (const R of FLINCH) {
      const n = R.names.find((x) => B[x] || B['mixamorig' + x]);
      if (n) bones.push({ b: B[n] || B['mixamorig' + n], R, w: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), on: false });
    }
  }
  if (!bones.length) { f.flinch = null; return null; }
  const F = {
    bones,
    /** Take back what was applied (before the body's animation poses it again). */
    undo() { for (const e of bones) if (e.on) { e.b.quaternion.premultiply(_iq.copy(e.q).invert()); e.on = false; } },
    /** Back to rest, nothing applied (the cinematic is over). */
    clear() { F.undo(); for (const e of bones) { e.w.set(0, 0, 0); e.v.set(0, 0, 0); } },
  };
  f.flinch = F;
  return F;
}

/**
 * A blow's jolt into the flinch layer. `hit` {attacker, i, side, height, heavy}: the attacker's side it comes from
 * (+1 his left .. -1 his right) and its height (-1 low .. +1 high), as a schedule describes its arms.
 */
export function flinch(f, hit = {}) {
  const F = flinchOf(f);
  if (!F) return false;
  const a = hit.attacker, r = hash((hit.i ?? 0) * 7 + (hit.heavy ? 3 : 0));
  // the blow's push: from the attacker through the body, level; his left as a direction (where the blow's side lies)
  if (a && a.pos) _F.set(f.pos.x - a.pos.x, 0, f.pos.z - a.pos.z); else _F.set(Math.sin(f.facing || 0), 0, Math.cos(f.facing || 0)).negate();
  if (_F.lengthSq() < 1e-9) _F.set(0, 0, 1);
  _F.normalize();
  const fa = a && typeof a.facing === 'number' ? a.facing : Math.atan2(_F.x, _F.z);
  _L.set(Math.cos(fa), 0, -Math.sin(fa));
  const side = (hit.side ?? 0) + (r() - 0.5) * 0.5, height = Math.max(-1, Math.min(1, (hit.height ?? 0) + (r() - 0.5) * 0.6));
  const hk = height < 0 ? 0 : height > 0 ? 2 : 1, hu = Math.abs(height);
  const strength = (hit.heavy ? 1.7 : 0.55 + 0.35 * r()) * (f.height ? Math.min(1.4, Math.max(0.6, 3 / f.height)) : 1);
  for (const e of F.bones) {
    const R = e.R;
    const lift = R.lift[1] + (R.lift[hk] - R.lift[1]) * hu;
    // the lever from the bone to where the blow lands, crossed with its push: the way the bone is turned
    _lev.copy(UPV).multiplyScalar(lift).addScaledVector(_L, side * R.lat);
    if (R.side) _lev.addScaledVector(UPV, (side * R.side > 0 ? 0.35 : -0.1));
    _w.crossVectors(_lev, _F).multiplyScalar(R.gain * strength * 9);
    _w.x += (r() - 0.5) * 0.6; _w.y += (r() - 0.5) * 0.6; _w.z += (r() - 0.5) * 0.6;
    e.v.add(_w);
  }
  return true;
}

/** Advance the flinch springs `dt` and apply them on top of the pose the body's animation just set. */
function applyFlinch(f, dt) {
  const F = f.flinch;
  if (!F) return;
  let moving = false;
  for (const e of F.bones) {
    // spring-damper toward rest (sub-stepped: a long frame never explodes it)
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(left, 1 / 120);
      e.v.addScaledVector(e.w, -SPRING * h).multiplyScalar(Math.max(0, 1 - DAMP * h));
      e.w.addScaledVector(e.v, h);
      left -= h;
    }
    const ang = e.w.length();
    if (ang > e.R.max) e.w.multiplyScalar(e.R.max / ang);
    if (ang > 1e-4 || e.v.lengthSq() > 1e-6) moving = true;
  }
  if (!moving) return;
  if (f.root) f.root.updateMatrixWorld(true);
  for (const e of F.bones) {
    const ang = e.w.length();
    if (ang < 1e-5 || !e.b.parent) continue;
    // the world-space turn, expressed in the bone's own parent frame and put before its local rotation
    _q.setFromAxisAngle(_ax.copy(e.w).divideScalar(ang), ang);
    e.b.parent.getWorldQuaternion(_pq);
    e.q.copy(_pq).invert().multiply(_q).multiply(_pq);
    e.b.quaternion.premultiply(e.q);
    e.on = true;
  }
}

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
  if (f.flinch) f.flinch.undo();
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
  if (f.flinch) applyFlinch(f, dt);
}

/**
 * A cinematic hit reaction: the pose a body shows while a script moves it ('hurt' | 'stagger' | 'launch' |
 * 'knockdown'), and - given the blow (`hit`: attacker, index, side, height, heavy) - its jolt through the flinch
 * layer. Purely visual - the damage comes from the ultimate's damage events.
 */
export function react(f, kind = 'hurt', hit = null) {
  if (!f || f.alive === false) return false;
  if (hit && kind !== 'launch' && kind !== 'knockdown') flinch(f, hit);
  if (typeof f.animTargets !== 'function') {
    // a target-weight animator: its hurt clip if it has one (or its stagger: a boss reels), each blow showing
    // another reeling frame of it, picked by where the blow lands (a clip the game drives by hand holds the frame
    // it is given); the flinch layer moves it on top
    const A = f.inst && f.inst.actions;
    const ch = A && ['hurt', 'hit', 'stagger', 'stumble'].find((n) => A[n]);
    if (ch) {
      f.cineT = { [ch]: 1 };
      const a = A[ch], d = a.getClip ? a.getClip().duration : 1;
      f.cineFlip = !f.cineFlip;
      const k = hit && !hit.heavy ? 0.24 + 0.04 * (hit.height ?? 0) + (f.cineFlip ? 0.03 : -0.03) : (f.cineFlip ? 0.2 : 0.34);
      a.time = d * k;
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
