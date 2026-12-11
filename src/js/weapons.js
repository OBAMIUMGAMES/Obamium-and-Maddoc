/**
 * WEAPONS — a reusable, data-driven weapon and moveset framework (design/weapons.md). A weapon is a
 * rigid prop (its own model) that rides on a fighter's hand bone in a SOCKET: a position and
 * orientation in the bone's frame, so it inherits every animation. Nothing here is specific to a
 * character or to the greatsword: a weapon is a definition in CONFIG.weapons.<id> and the fighter's
 * own armed moveset (e.g. Dreadnought's `sword` block, src/js/dreadnought.js) decides what it does.
 *
 *  - handFrame()        a hand's own axes from its finger bones (along the fingers, toward the thumb, the
 *                       palm's normal) and its grip point (the fist's knuckle centre, a little inset)
 *  - fitFist()          the handle from the closed fist itself: the fingers curl around it, so their curl
 *                       planes' normal is its axis (blade toward the thumb) and the circle they wrap is its
 *                       centre - measured on the holder's own sword clips. ONE socket for every grip; the
 *                       grips differ only in where along the handle the hands hold (fitGrips)
 *  - socketFromFist()   the socket transform: the weapon's primary grip point at the fist's centre, its
 *                       handle along the fist's axis, its edge along the knuckles
 *  - Weapon             the prop in a socket: attach / detach, grips eased into (no snaps), the blade's
 *                       points in the world (hit detection, the trail), the secondary grip for the off hand
 *  - secondaryHand()    the off hand's IK onto the secondary grip (arm IK, src/js/armIk.js), blended
 *  - sweep hits         swept blade segments against enemy capsules: one hit per enemy per swing, height-
 *                       aware (the blade's band must overlap the enemy's body: a sweep over its head misses),
 *                       substepped so a fast tip never tunnels
 *  - BladeTrail         a curved energy ribbon drawn along the blade's recent positions (Catmull-Rom)
 *  - DroppedWeapon      the weapon let go of by a knocked-out holder, falling flat onto the sand
 *  - WeaponPickup       the weapon standing in the ground as a collectable, and where it may appear
 *  - attractEnemies() / areaStrike()  foundations for cinematic weapon specials (enemy attraction, area damage)
 */
import * as THREE from 'three';
import { solveHandIK, placeHandIK, naturalHandIK, saveArmPose, blendArmPose, nearestInTwoBalls } from './armIk.js';
import { perFrame } from './timestep.js';

/** The arm chain of each hand: shoulder joint, elbow joint, wrist. */
export const ARM_BONES = { Right: ['RightArm', 'RightForeArm', 'RightHand'], Left: ['LeftArm', 'LeftForeArm', 'LeftHand'] };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _e = new THREE.Euler();

// ---------------------------------------------------------------------------- hand frames and sockets
/**
 * A hand's own frame, from its finger bones' rest positions (local to the hand bone, so any pose will
 * do): `along` (wrist to the middle knuckle), `thumb` (toward the thumb, across the palm), `palmN` (out
 * of the back of the hand), and `palm`: the grip point of the fist (the knuckles' centre, `inset` toward
 * the palm). A rig without finger bones gets the Mixamo convention (+Y along the fingers).
 * @param {Object<string,THREE.Object3D>} bones short bone names
 * @param {'Right'|'Left'} side
 * @param {number} [inset] source units the grip point sits inside the fist (default 0.015)
 */
export function handFrame(bones, side = 'Right', inset = 0.015) {
  const hand = bones[`${side}Hand`];
  const k = ['Index1', 'Middle1', 'Ring1', 'Pinky1'].map((f) => bones[`${side}Hand${f}`]).filter(Boolean);
  const thumbB = bones[`${side}HandThumb1`];
  const along = new THREE.Vector3(0, 1, 0), thumb = new THREE.Vector3(side === 'Right' ? -1 : 1, 0, 0);
  const palm = new THREE.Vector3(0, 0.1, 0);
  if (hand && k.length) {
    palm.set(0, 0, 0);
    for (const b of k) palm.add(b.position);
    palm.multiplyScalar(1 / k.length);
    const mid = bones[`${side}HandMiddle1`] || k[0];
    along.copy(mid.position).normalize();
    if (thumbB) thumb.copy(thumbB.position);
  }
  thumb.sub(_v.copy(along).multiplyScalar(thumb.dot(along)));
  if (thumb.lengthSq() < 1e-8) thumb.set(side === 'Right' ? -1 : 1, 0, 0);
  thumb.normalize();
  const palmN = new THREE.Vector3().crossVectors(along, thumb).normalize();
  palm.add(_v.copy(palmN).multiplyScalar(-inset));
  return { along, thumb, palmN, palm, hand };
}

/**
 * Measure a two-handed grip the old way: over the frames `times` of a clip (`pose(t)` poses the rig), the
 * trailing hand's grip point in the leading hand's frame. Returns the mean offset, the handle's axis (unit,
 * leading hand toward trailing hand), the hands' spacing `gap`, and how consistent the frames were
 * (`spread`). Kept for measurement tools; the sockets come from the closed fist (fitFist) since the clips
 * do not stack the hands along a handle.
 */
export function fitGrip(bones, pose, times, lead = 'Right', trail = 'Left', inset) {
  const L = handFrame(bones, lead, inset), T = handFrame(bones, trail, inset);
  const sum = new THREE.Vector3(), samples = [];
  for (const t of times) {
    pose(t);
    L.hand.updateMatrixWorld(true); T.hand.updateMatrixWorld(true);
    const tp = T.hand.localToWorld(_v.copy(T.palm));
    const off = L.hand.worldToLocal(_w.copy(tp)).sub(L.palm);
    samples.push(off.clone());
    sum.add(off);
  }
  const mean = sum.multiplyScalar(1 / Math.max(1, samples.length));
  const spread = samples.reduce((s, o) => s + o.distanceTo(mean), 0) / Math.max(1, samples.length);
  return { offset: mean, axis: mean.clone().normalize(), gap: mean.length(), spread, n: samples.length, frame: L };
}

/**
 * The handle from the CLOSED FIST itself: over the frames `times` of a clip (`pose(t)` poses the rig; no
 * clip: the rig as it stands), every finger's curl planes (Index1 -> 2 -> 3, 2 -> 3 -> 4, ...) have normals,
 * and the fingers curl AROUND the handle, so their mean normal - taken toward the thumb's side, where the
 * blade comes out - is the handle's axis, and the point the finger joints circle about (a circle fit in the
 * plane perpendicular to the axis) is the handle's centre: both in the hand bone's own frame, so any pose
 * will do. A rig without finger bones (or with straight fingers: `curl` under 0.5 rad) falls back to the
 * hand frame's convention: the axis the thumb's way across the palm, the centre the knuckles' centre
 * inset into the palm.
 * @returns {{axis:THREE.Vector3, centre:THREE.Vector3, radius:number, curl:number, frame:object, fitted:boolean}}
 */
export function fitFist(bones, pose, times = [0], side = 'Right', inset = 0.015) {
  const F = handFrame(bones, side, inset);
  const hand = F.hand;
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => [1, 2, 3, 4].map((i) => bones[`${side}Hand${f}${i}`])).filter((f) => f.every(Boolean));
  const fallback = () => ({ axis: F.thumb.clone(), centre: F.palm.clone(), radius: 0, curl: 0, frame: F, fitted: false });
  if (!hand || !fingers.length) return fallback();
  const axis = new THREE.Vector3(), pts = [];
  let curl = 0, n = 0;
  for (const t of times) {
    if (pose) pose(t);
    hand.updateMatrixWorld(true);
    for (const f of fingers) {
      const p = f.map((b) => hand.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
      for (let i = 0; i < 2; i++) {
        const a = _a.subVectors(p[i + 1], p[i]), b = _b.subVectors(p[i + 2], p[i + 1]);
        curl += a.angleTo(b); n++;
        const c = new THREE.Vector3().crossVectors(a, b);
        if (c.lengthSq() < 1e-12) continue;
        c.normalize();
        if (axis.lengthSq() > 0 && c.dot(axis) < 0) c.negate();
        axis.add(c);
      }
      pts.push(...p);
    }
  }
  curl = n ? curl / n * 2 : 0; // mean bend of a finger over its two joints
  if (axis.lengthSq() < 1e-8 || curl < 0.5) return fallback();
  axis.normalize();
  if (axis.dot(F.thumb) < 0) axis.negate(); // + toward the thumb's side: the blade's way
  // a circle fit (Kasa) of the finger joints in the plane perpendicular to the axis: the handle's centre
  const u = new THREE.Vector3().crossVectors(axis, F.along).normalize(), v = new THREE.Vector3().crossVectors(axis, u).normalize();
  let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxr = 0, Syr = 0, Sr = 0, Sa = 0;
  for (const p of pts) { const x = p.dot(u), y = p.dot(v), r = x * x + y * y; Sx += x; Sy += y; Sxx += x * x; Syy += y * y; Sxy += x * y; Sxr += x * r; Syr += y * r; Sr += r; Sa += p.dot(axis); }
  const m = pts.length;
  const M = new THREE.Matrix3().set(Sxx, Sxy, Sx, Sxy, Syy, Sy, Sx, Sy, m);
  const det = M.determinant();
  if (Math.abs(det) < 1e-12) return fallback();
  const sol = new THREE.Vector3(-Sxr, -Syr, -Sr).applyMatrix3(M.invert());
  const cx = -sol.x / 2, cy = -sol.y / 2;
  const radius = Math.sqrt(Math.max(0, cx * cx + cy * cy - sol.z));
  const centre = u.clone().multiplyScalar(cx).add(v.clone().multiplyScalar(cy)).add(axis.clone().multiplyScalar(Sa / m));
  return { axis, centre, radius, curl, frame: F, fitted: true };
}

/**
 * A socket (hand space) from a fitted fist: the weapon's +Y (handle toward the blade) along the fist's
 * axis, its +X (the edge) along the knuckles (`frame.along`, less its part along the handle, mirrored by
 * `edgeSign`), the point `primary` along its handle (weapon units, x sizeFactor) at the fist's centre.
 * `tweak` [pitch, yaw, roll] turns the weapon in the hand about the socket's own axes. The socket carries
 * the fist's `centre` (the IK point every hand must bring to its grip) and `axis`.
 */
export function socketFromFist(def, fist, primary = def.grip.primary, tweak = null) {
  const y = _a.copy(fist.axis).normalize();
  const x = _b.copy(fist.frame.along).sub(_c.copy(y).multiplyScalar(fist.frame.along.dot(y)));
  if (x.lengthSq() < 1e-6) x.copy(fist.frame.palmN).sub(_c.copy(y).multiplyScalar(fist.frame.palmN.dot(y)));
  x.normalize().multiplyScalar(def.edgeSign ?? 1);
  const z = _c.crossVectors(x, y).normalize();
  _m.makeBasis(x, y, z);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(_m);
  if (tweak && (tweak[0] || tweak[1] || tweak[2])) quaternion.multiply(_q.setFromEuler(_e.set(tweak[0], tweak[1], tweak[2], 'YXZ')));
  const position = fist.centre.clone().sub(_v.set(0, primary * (def.sizeFactor || 1), 0).applyQuaternion(quaternion));
  return { position, quaternion, centre: fist.centre.clone(), axis: fist.axis.clone(), radius: fist.radius || 0 };
}

/**
 * Fit a weapon's grips on a rig. ONE attachment transform: the socket from the leading hand's closed fist
 * on `def.fist` ({ clip, from, to, frames }: the frames of that clip, posed by `clips[clip](t)`; no clip:
 * the rig as it stands), and the trailing hand's own fist (`def.offFist`, default the same clip) for the
 * off hand's alignment on the handle (`off`: its socket relation and fist centre). Every grip named in
 * `def.grips` (name -> { primary?, secondary?, tweak? }) shares that orientation and differs only in where
 * along the handle the hands hold (so easing between grips slides the handle through the fists, never
 * re-seats the blade). Returns name -> { position, quaternion, centre, axis, primary, secondary, off }.
 */
export function fitGrips(def, bones, clips = {}) {
  const lead = def.hand || 'Right', trail = def.offHand || 'Left';
  const inset = def.grip.inset;
  const frames = (spec) => {
    if (!spec || !spec.clip || !clips[spec.clip]) return { pose: null, times: [0] };
    const n = spec.frames || 8, t0 = spec.from || 0, t1 = spec.to ?? t0 + 1;
    return { pose: clips[spec.clip], times: Array.from({ length: n }, (_, i) => t0 + ((t1 - t0) * i) / Math.max(1, n - 1)) };
  };
  const lf = frames(def.fist), of = frames(def.offFist || def.fist);
  const fist = fitFist(bones, lf.pose, lf.times, lead, inset);
  const offFist = fitFist(bones, of.pose, of.times, trail, inset);
  const off = { ...socketFromFist({ ...def, edgeSign: def.offEdgeSign ?? def.edgeSign ?? 1 }, offFist, def.grip.secondary, def.offTweak), fitted: offFist.fitted };
  const out = {};
  for (const [name, g] of Object.entries(def.grips || { default: {} })) {
    const base = typeof g.from === 'string' && def.grips[g.from] ? def.grips[g.from] : {};
    const primary = g.primary ?? base.primary ?? def.grip.primary, secondary = g.secondary ?? base.secondary ?? def.grip.secondary;
    out[name] = { ...socketFromFist(def, fist, primary, g.tweak || base.tweak), primary, secondary, off, fitted: fist.fitted, curl: fist.curl };
  }
  return out;
}

const _hA = new THREE.Vector3(), _hB = new THREE.Vector3(), _hC = new THREE.Vector3(), _hD = new THREE.Vector3(), _hE = new THREE.Vector3(), _hF = new THREE.Vector3(), _hG = new THREE.Vector3();
const _hq = new THREE.Quaternion(), _wz = new THREE.Vector3(), _wx = new THREE.Vector3(), _wy = new THREE.Vector3(), _wq = new THREE.Quaternion(), _wm = new THREE.Matrix4();
/** A weapon's world rotation from its blade's direction `aim` (unit) and its roll about it: +Y the aim, the flat's normal (+Z) horizontal, then rolled. */
export function weaponQuat(aim, roll, out = new THREE.Quaternion()) {
  _wz.crossVectors(aim, _wy.set(0, 1, 0));
  if (_wz.lengthSq() < 1e-6) _wz.set(1, 0, 0);
  _wz.normalize().applyQuaternion(_wq.setFromAxisAngle(aim, roll || 0));
  _wx.crossVectors(aim, _wz).normalize();
  return out.setFromRotationMatrix(_wm.makeBasis(_wx, _wy.copy(aim), _wz));
}

/**
 * Pose an arm so the fist holds a weapon a given way, on a rig (a pose being baked, or a live fighter):
 * the hand's grip point to `spec.palm` (the rig's own frame, its units) by arm IK, then the hand turned so
 * the weapon in `socket` points its +Y (the blade) along `spec.aim`, its flat side rolled by `spec.roll`
 * (rad about the blade); three passes, since the fist's offset turns with the hand. `spec.pole`: the
 * direction the elbow bends toward. `w` blends the result over the rig's current pose. `spec.ik`: options for the
 * natural hand IK (armIk.js naturalHandIK - e.g. elbowUp 0 for a body turned over, where "up" is not his up).
 * @param {Object<string,THREE.Object3D>} bones short names
 * @param {{side?:string, palm:number[], aim:number[], roll?:number, pole?:number[], ik?:object}} spec
 * @param {{position:THREE.Vector3, quaternion:THREE.Quaternion}} socket the grip's socket (hand space)
 * @param {THREE.Object3D} [root] the rig's root (its frame is the spec's); default: the hips' ancestor
 * @param {number} [w]
 * @param {number} [inset]
 */
export function poseArmForWeapon(bones, spec, socket, root = null, w = 1, inset = 0.015) {
  const side = spec.side || 'Right';
  const arm = ARM_BONES[side].map((n) => bones[n]);
  if (arm.some((b) => !b) || !socket) return false;
  const F = handFrame(bones, side, inset);
  const frame = root || (() => { let o = bones.Hips; while (o && o.parent && !o.parent.isScene) o = o.parent; return o; })();
  frame.updateMatrixWorld(true);
  const target = _a.fromArray(spec.palm).applyMatrix4(frame.matrixWorld);
  const aim = _b.fromArray(spec.aim).transformDirection(frame.matrixWorld).normalize();
  const pole = spec.pole ? _c.fromArray(spec.pole).transformDirection(frame.matrixWorld) : null;
  const hand = arm[2];
  const point = socket.centre || F.palm; // the handle's centre in the fist
  // AUTO-ROLL (spec.autoRoll, with the arm's rest): the blade turned about its own axis in the fist for the straightest
  // wrist - every roll holds the same blade line, but only some let the hand lie along the forearm (scored with the
  // elbow where a solve in the pole's plane puts it) - pulled toward the asked roll (`prefer`, per rad) and toward last
  // frame's (`keep`, per rad: the blade never flips in the hand)
  let roll = spec.roll || 0;
  if (spec.autoRoll && spec.rest && pole) {
    const AR = spec.autoRoll, S = arm[0].getWorldPosition(_hA), E = arm[1].getWorldPosition(_hB), H = hand.getWorldPosition(_hC);
    const a = S.distanceTo(E), b = E.distanceTo(H), sc = hand.getWorldScale(_hD);
    const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    let bestCost = Infinity, best = roll;
    for (let k = -12; k < 12; k++) {
      const r = roll + (k / 12) * Math.PI;
      const qH = weaponQuat(aim, r, _hq).multiply(_q.copy(socket.quaternion).invert());
      const W = _hE.copy(point).multiply(sc).applyQuaternion(qH).negate().add(target); // the wrist
      const d = Math.min((a + b) * 0.999, S.distanceTo(W)), u = _hF.copy(W).sub(S).normalize();
      const v = _hG.copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
      const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
      const El = _hB.copy(S).addScaledVector(u, a * cosA).addScaledVector(v, a * Math.sqrt(1 - cosA * cosA));
      const f = W.sub(El).normalize(), h = _hF.copy(spec.rest.aH).applyQuaternion(qH);
      const cost = Math.acos(Math.max(-1, Math.min(1, h.dot(f)))) + (AR.prefer ?? 0.15) * Math.abs(wrap(r - roll))
        + (AR.last != null ? (AR.keep ?? 0.6) * Math.abs(wrap(r - AR.last)) : 0);
      if (cost < bestCost) { bestCost = cost; best = r; }
    }
    roll = AR.last = best;
  }
  const qWeapon = weaponQuat(aim, roll, new THREE.Quaternion());
  const qHand = qWeapon.multiply(_q.copy(socket.quaternion).invert()); // weapon = hand * socket
  const saved = w < 1 ? saveArmPose(arm) : null;
  // with the arm's rest (spec.rest, armRest): the elbow's swing and the forearm's roll chosen for the least wrist twist
  if (spec.rest && pole) naturalHandIK(arm[0], arm[1], hand, point, target, qHand, pole, spec.rest, spec.ik);
  else placeHandIK(arm[0], arm[1], hand, point, target, qHand, pole);
  if (saved) blendArmPose(arm, saved, w);
  if (spec.offHand && socket.off && spec.def) offHandToGrip(bones, hand, socket, socket.secondary ?? spec.def.grip.secondary, spec.def, w, [], spec.def.offHand);
  return true;
}

// ---------------------------------------------------------------------------- the weapon in the hand
export class Weapon {
  /**
   * @param {object} def CONFIG.weapons.<id>
   * @param {THREE.Object3D} prop the weapon's model (source units, +Y along the handle toward the blade)
   * @param {Object<string,{position:THREE.Vector3, quaternion:THREE.Quaternion}>} grips sockets by name (fitGrips)
   */
  constructor(def, prop, grips) {
    this.def = def;
    this.prop = prop;
    this.grips = grips;
    this.socket = new THREE.Group();
    this.socket.name = `${def.id}-socket`;
    this.socket.add(prop);
    prop.position.set(0, 0, 0); prop.quaternion.identity();
    prop.scale.setScalar(def.sizeFactor || 1);
    this.holder = null;
    this.hand = null;
    this.grip = null;      // the grip the socket is easing toward
    this.gripT = 1;        // 0..1 progress of the ease (1: there)
    this.from = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    this.scale = 1;
    this.hold = false;     // a scripted scene drives the grip's progress itself (setGripProgress)
    this.trail = null;     // a BladeTrail, when the mode gave it one
  }

  /** Is it in a hand? */
  get attached() { return !!this.holder; }

  /**
   * Put the weapon in `inst`'s hand (the definition's), in grip `name` at once (`immediate`) or easing
   * into it from the socket's current transform.
   */
  attach(inst, name = 'default', immediate = true) {
    const hand = inst.bones[`${this.def.hand || 'Right'}Hand`];
    if (!hand) return false;
    if (this.socket.parent !== hand) hand.add(this.socket);
    this.holder = inst;
    this.hand = hand;
    this.scale = inst.scale || 1;
    this.setGrip(name, immediate);
    return true;
  }

  /** The prop back in the socket after it was shown elsewhere (a planted sword): its own units again. */
  reclaimProp() {
    const p = this.prop;
    this.socket.add(p);
    p.position.set(0, 0, 0); p.quaternion.identity(); p.scale.setScalar(this.def.sizeFactor || 1);
    return this;
  }

  /** Out of the hand (the prop is handed back for the caller to place or dispose). */
  detach() {
    this.socket.removeFromParent();
    this.holder = null; this.hand = null;
    return this.prop;
  }

  /** Ease (or jump) into grip `name`. Unknown grips fall back to 'default'. */
  setGrip(name, immediate = false) {
    const g = this.grips[name] || this.grips.default;
    if (!g) return;
    if (this.grip === g && !immediate) return;
    this.grip = g;
    if (immediate) { this.socket.position.copy(g.position); this.socket.quaternion.copy(g.quaternion); this.gripT = 1; return; }
    this.from.position.copy(this.socket.position); this.from.quaternion.copy(this.socket.quaternion);
    this.gripT = 0;
  }

  /**
   * Make the socket match the prop's current WORLD transform under the hand (seamless re-parenting: the
   * weapon stays exactly where it is as it is taken), then ease toward grip `name` over the next updates.
   */
  captureFromWorld(propWorldMatrix, name = 'default') {
    this.hand.updateMatrixWorld(true);
    _m.copy(this.hand.matrixWorld).invert().multiply(propWorldMatrix);
    _m.decompose(this.socket.position, this.socket.quaternion, _v); // the prop's own scale stays on the prop
    this.grip = this.grips[name] || this.grips.default;
    this.from.position.copy(this.socket.position); this.from.quaternion.copy(this.socket.quaternion);
    this.gripT = 0;
  }

  /** Per frame: the socket's ease between grips (`def.gripBlend` /s, smoothstepped). */
  update(dt) {
    if (this.gripT >= 1 || !this.grip || this.hold) return;
    this.setGripProgress(this.gripT + dt * (this.def.gripBlend || 6));
  }
  /** The ease toward the current grip at progress k (0: where it started, 1: in the grip). */
  setGripProgress(k) {
    if (!this.grip) return;
    this.gripT = Math.max(0, Math.min(1, k));
    const e = this.gripT * this.gripT * (3 - 2 * this.gripT);
    this.socket.position.lerpVectors(this.from.position, this.grip.position, e);
    this.socket.quaternion.slerpQuaternions(this.from.quaternion, this.grip.quaternion, e);
  }

  /** World position of the point `y` along the handle (weapon units) — the socket's frame, scaled. */
  point(y, out = new THREE.Vector3()) {
    out.set(0, y * (this.def.sizeFactor || 1), 0);
    return this.socket.localToWorld(out);
  }
  /** The blade's base (the guard) and tip in the world. */
  bladePoints(out0, out1) { this.point(this.def.blade[0], out0); this.point(this.def.blade[1], out1); return [out0, out1]; }
  /** Where the off hand holds the handle (world) in the current grip. */
  secondaryGrip(out = new THREE.Vector3()) { return this.point((this.grip && this.grip.secondary) ?? this.def.grip.secondary, out); }
  /** Where the leading hand holds it (world) in the current grip. */
  primaryGrip(out = new THREE.Vector3()) { return this.point((this.grip && this.grip.primary) ?? this.def.grip.primary, out); }
  /** The handle's direction in the world (pommel toward the blade). */
  handleAxis(out = new THREE.Vector3()) { return out.set(0, 1, 0).applyQuaternion(this.socket.getWorldQuaternion(_q)).normalize(); }
  /** The blade's length in game metres. */
  get bladeLength() { return (this.def.blade[1] - this.def.blade[0]) * (this.def.sizeFactor || 1) * this.scale; }

  dispose() { this.detach(); if (this.trail) { this.trail.dispose(); this.trail = null; } }
}

/**
 * The off hand onto the weapon's secondary grip: its fist's centre to the grip point by arm IK and the
 * hand turned so its own fist wraps the handle (the grip's `off` socket relation: the weapon's world
 * rotation less the off hand's socket), two passes since the fist's centre moves with the turn; blended in
 * by `w` (0: the animation's own pose). `saved` is scratch for the blend. Returns the IK reach (> 1: the
 * handle was out of the arm's length; it straightened toward it).
 */
export function secondaryHand(weapon, bones, w, saved, side) {
  if (w <= 0.001 || !weapon.attached) return 0;
  const grip = weapon.grip || weapon.grips.default;
  return offHandToGrip(bones, weapon.hand, grip, (grip && grip.secondary) ?? weapon.def.grip.secondary, weapon.def, w, saved, side);
}

/**
 * The off hand onto the secondary grip of a socket `grip` (position / quaternion in the lead hand `hand`'s
 * frame, with `off`: the off hand's own socket relation and fist centre): the fist's centre to the point
 * `secondary` along the handle by arm IK, the hand turned to wrap the handle, two passes; blended by `w`.
 * Used live (secondaryHand) and when a two-handed pose is baked. Returns the IK reach.
 */
export function offHandToGrip(bones, hand, grip, secondary, def, w = 1, saved = [], side = null) {
  const s = side || def.offHand || 'Left';
  const arm = ARM_BONES[s].map((n) => bones[n]);
  if (arm.some((b) => !b) || !hand || !grip) return 0;
  const F = handFrame(bones, s, def.grip.inset);
  const off = grip.off || null;
  const point = off ? off.centre : F.palm;
  saveArmPose(arm, saved);
  hand.updateMatrixWorld(true);
  // the grip point in the world, from the lead hand and its socket (positions scale with the rig: the grip's
  // offsets are in the hand's own units)
  _m.compose(grip.position, grip.quaternion, _c.set(1, 1, 1));
  _m2.multiplyMatrices(hand.matrixWorld, _m);
  const target = _a.set(0, secondary * (def.sizeFactor || 1), 0).applyMatrix4(_m2);
  // the weapon's rotation in the world: the lead hand's (decomposed: free of the rig's scale) times the grip's.
  // Never read off the scaled matrix - a rotation taken from it is not a rotation (0.17.0: the off hand's
  // quaternion came out ~2x unit length and the hand grew six times its size)
  const qWeapon = hand.getWorldQuaternion(_q3).multiply(grip.quaternion).normalize();
  // the elbow bends away from the body: a pole on the hand's side, a little down
  const pole = _b.set(s === 'Left' ? 1 : -1, -0.6, 0.2);
  pole.applyQuaternion((bones.Hips || hand).getWorldQuaternion(_q));
  const offHand = arm[2];
  let r;
  if (off) {
    // the hand wraps the handle: weapon = hand x offSocket  ->  hand(world) = weapon x offSocket^-1; known
    // before the solve, so the fist's centre lands on the grip exactly
    _q.copy(qWeapon).multiply(_q4.copy(off.quaternion).invert());
    r = placeHandIK(arm[0], arm[1], offHand, point, target, _q, pole);
  } else r = solveHandIK(arm[0], arm[1], offHand, point, target, pole);
  blendArmPose(arm, saved, w);
  return r.reach;
}

const _hv = Array.from({ length: 16 }, () => new THREE.Vector3());
const _hq1 = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _hq3 = new THREE.Quaternion(), _hq4 = new THREE.Quaternion(), _hq5 = new THREE.Quaternion();
const _ZERO = new THREE.Vector3(), _UPY = new THREE.Vector3(0, 1, 0), rollCand = new Float32Array(16);

/** Shoulder, elbow, wrist of an arm in the world and the wrist's world scale; returns the arm's length. */
function armGeom(arm, S, E, H, scale) {
  arm[0].getWorldPosition(S); arm[1].getWorldPosition(E); arm[2].getWorldPosition(H);
  arm[2].getWorldScale(scale);
  return S.distanceTo(E) + E.distanceTo(H);
}

/**
 * BOTH HANDS ON THE WEAPON, every frame it is held two-handed (the spin, the slam, the kick, the block, the
 * guard, the carry while walking and running). The weapon keeps the rotation its lead hand gives it (the
 * animation's swing, untouched); its position moves as little as needed (nearestInTwoBalls) for BOTH wrists
 * to sit within `comfort` of their arm's length - the elbows stay bent, no arm ever straightens toward a
 * handle it cannot reach, and nothing stretches. The lead arm carries the weapon there with its hand's
 * rotation kept; the off hand closes on the secondary grip, its fist wrapped around the handle and rolled
 * about it for the most natural wrist (the least twist from its rest rotation `st.neutral`), its elbow bending
 * down and out (`st.pole`, in the chest's frame). Blended over the animation by `w` (0..1): the off hand is
 * seen travelling to the handle and back.
 * @param {Weapon} weapon attached to its holder's lead hand
 * @param {Object<string,THREE.Object3D>} bones short names
 * @param {number} w 0..1
 * @param {{savedL?:THREE.Quaternion[], savedR?:THREE.Quaternion[], neutral?:THREE.Quaternion|null,
 *   comfort?:{lead:number, off:number}, pole?:number[], ik?:object}} [st] scratch and settings (kept by the holder);
 *   `ik`: naturalHandIK's options for the off arm - an offline bake's `swing` records, besides each arm's elbow swing,
 *   the fist's roll about the handle chosen here (`offRoll`), and its `force` imposes them (frame-to-frame continuity)
 * @returns {{shift:number, reachL:number, reachR:number}|null} the weapon's move (world m) and the arms' reach
 */
export function holdTwoHanded(weapon, bones, w, st = {}) {
  if (w <= 0.001 || !weapon || !weapon.attached) return null;
  const def = weapon.def, grip = weapon.grip || weapon.grips.default;
  const armR = ARM_BONES[def.hand || 'Right'].map((n) => bones[n]), armL = ARM_BONES[def.offHand || 'Left'].map((n) => bones[n]);
  if (!grip || !grip.off || armR.some((b) => !b) || armL.some((b) => !b)) return null;
  const off = grip.off, C = st.comfort || { lead: 0.95, off: 0.9 };
  const savedR = saveArmPose(armR, st.savedR || (st.savedR = []));
  const savedL = saveArmPose(armL, st.savedL || (st.savedL = []));
  const [P2, axis, pole, SL, EL, HL, scL, WL, SR, ER, HR, scR, cA, cB, t, tgt] = _hv;
  weapon.socket.updateMatrixWorld(true);
  // the weapon as the animation holds it: its rotation, its axis, the off hand's grip point
  const qW = weapon.socket.getWorldQuaternion(_hq1);
  weapon.point(grip.secondary ?? def.grip.secondary, P2);
  axis.set(0, 1, 0).applyQuaternion(qW).normalize();
  // the off hand's rotation: the fist around the handle (weapon x offSocket^-1); its elbow down and out of the chest
  const qL = _hq2.copy(qW).multiply(_hq3.copy(off.quaternion).invert()).normalize();
  const chest = bones.Spine2 || bones.Spine1 || bones.Spine || armL[0].parent;
  pole.fromArray(st.pole || [0.75, -1, -0.15]).applyQuaternion(chest.getWorldQuaternion(_hq4)).normalize();
  // rolled about the handle so the wrist sits on the shoulder's side of it, straight with the forearm: every roll keeps
  // the fist round the handle, but only some let the forearm come to the wrist without folding it back (scored with
  // the elbow placed as the solve will place it - in the plane of the pole - against the hand's own axis)
  const forcedRoll = st.ik && st.ik.force ? st.ik.force.offRoll : undefined;
  if (st.roll !== false && forcedRoll !== undefined) {
    qL.premultiply(_hq5.setFromAxisAngle(axis, forcedRoll)).normalize();
    if (st.ik.swing) st.ik.swing.offRoll = forcedRoll;
  } else if (st.roll !== false) {
    const aH = st.restL ? st.restL.aH : _UPY;
    const len = armGeom(armL, SL, EL, HL, scL), a = SL.distanceTo(EL), b = EL.distanceTo(HL);
    let best = 0, bestCost = Infinity;
    for (let k = 0; k < 16; k++) {
      const phi = (k / 16) * Math.PI * 2;
      const q = _hq4.setFromAxisAngle(axis, phi).multiply(qL);
      WL.copy(off.centre).multiply(scL).applyQuaternion(q).negate().add(P2); // the wrist for this roll
      const dW = Math.min(len * 0.999, SL.distanceTo(WL));
      cA.copy(WL).sub(SL).normalize();
      cB.copy(pole).addScaledVector(cA, -pole.dot(cA)).normalize();
      const cosA = Math.min(1, Math.max(-1, (a * a + dW * dW - b * b) / (2 * a * dW)));
      EL.copy(SL).addScaledVector(cA, a * cosA).addScaledVector(cB, a * Math.sqrt(1 - cosA * cosA)); // the elbow
      const fore = t.copy(WL).sub(EL).normalize();
      const hand = tgt.copy(aH).applyQuaternion(q).normalize();
      const bend = Math.acos(Math.max(-1, Math.min(1, fore.dot(hand)))); // the wrist folded off the forearm's line
      const cost = bend + (SL.distanceTo(WL) > len ? 2 : 0) + 0.15 * Math.min(phi, Math.PI * 2 - phi); // reachable, near the fit
      rollCand[k] = cost;
      if (cost < bestCost) { bestCost = cost; best = phi; }
    }
    // the estimate's elbow is not the solve's: with the arm's rest known, the best three rolls are solved for real and the
    // straightest wrist kept (the sword has not moved yet, so the grip point is P2 here)
    if (st.restL) {
      const order = Array.from(rollCand, (c, k) => [c, k]).sort((x, y) => x[0] - y[0]).slice(0, 3);
      let realBest = Infinity;
      for (const [, k] of order) {
        const phi = (k / 16) * Math.PI * 2;
        const q = _hq4.setFromAxisAngle(axis, phi).multiply(qL);
        const r = naturalHandIK(armL[0], armL[1], armL[2], off.centre, P2, _hq3.copy(q), pole, st.restL, st.ik);
        const fore = t.copy(armL[2].getWorldPosition(WL)).sub(armL[1].getWorldPosition(EL)).normalize();
        const bend = Math.acos(Math.max(-1, Math.min(1, fore.dot(tgt.copy(aH).applyQuaternion(q).normalize()))));
        const cost = Math.max(0, bend - 0.8) * 2 + Math.max(...r.twist.map(Math.abs)) * 0.5 + 0.15 * Math.min(phi, Math.PI * 2 - phi);
        if (cost < realBest) { realBest = cost; best = phi; }
        for (let i = 0; i < 3; i++) armL[i].quaternion.copy(savedL[i]);
        armL[0].updateMatrixWorld(true);
      }
    }
    qL.premultiply(_hq5.setFromAxisAngle(axis, best)).normalize();
    if (st.ik && st.ik.swing) st.ik.swing.offRoll = best;
  }
  // the reach: each wrist within comfort of its shoulder; the smallest move of the weapon that gives both
  const lenL = armGeom(armL, SL, EL, HL, scL);
  WL.copy(off.centre).multiply(scL).applyQuaternion(qL).negate().add(P2); // where the off wrist must be
  const lenR = armGeom(armR, SR, ER, HR, scR);
  cA.copy(SL).sub(WL); cB.copy(SR).sub(HR);
  nearestInTwoBalls(cA, C.off * lenL, cB, C.lead * lenR, t);
  // the lead arm carries the weapon by t (its hand's rotation kept: the swing's angle is the animation's); with the
  // arm's rest known its elbow keeps near the animation's swing but turns for the least wrist twist
  if (t.lengthSq() > 1e-10) {
    const qR = armR[2].getWorldQuaternion(_hq4);
    tgt.copy(HR).add(t);
    if (st.restR) {
      cA.copy(ER).sub(SR); cB.copy(tgt).sub(SR).normalize(); cA.addScaledVector(cB, -cA.dot(cB)); // the animated swing
      if (cA.lengthSq() < 1e-8) cA.set(0, -1, 0);
      naturalHandIK(armR[0], armR[1], armR[2], _ZERO, tgt, _hq5.copy(qR), cA.normalize(), st.restR, { range: 0.8 });
    } else placeHandIK(armR[0], armR[1], armR[2], _ZERO, tgt, qR, null);
  }
  const rR = armR[0].getWorldPosition(ER).distanceTo(armR[2].getWorldPosition(HR)) / lenR;
  // the off hand on its grip where the weapon now actually is (its elbow down and out; with its rest known, swung and
  // rolled for the least twist)
  weapon.socket.updateMatrixWorld(true);
  weapon.point(grip.secondary ?? def.grip.secondary, tgt);
  const rL = (st.restL ? naturalHandIK(armL[0], armL[1], armL[2], off.centre, tgt, qL, pole, st.restL, st.ik && { swing: st.ik.swing, force: st.ik.force, swingCost: st.ik.swingCost }) : placeHandIK(armL[0], armL[1], armL[2], off.centre, tgt, qL, pole, true)).reach;
  blendArmPose(armR, savedR, w);
  blendArmPose(armL, savedL, w);
  return { shift: t.length(), reachL: rL, reachR: rR };
}

// ---------------------------------------------------------------------------- swept blade hits
/** Squared distance in the XZ plane from point p to segment ab, and the segment parameter t of the closest point. */
function segDist2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t - px, cz = az + dz * t - pz;
  return { d: Math.hypot(cx, cz), t };
}

/**
 * Whether a blade segment sweeping from (p0 -> p1) last frame to (c0 -> c1) this frame passes through an
 * enemy: substepped between the two (a fast tip never tunnels), the enemy's body a circle of its radius
 * (+ `pad`, the blade's own thickness) on the ground plane, and in height: the blade's band (its lowest
 * point less `bottom` to its highest plus `top`) must overlap the enemy's body (its feet to its height) -
 * a blade passing over an enemy's head, or under a flying one, misses.
 * @param {{x:number,y:number,z:number}} p0 blade base last frame  @param p1 tip last frame
 * @param c0 base now  @param c1 tip now
 * @param {{pos:{x,y,z}, radius:number, height:number}} e the enemy
 * @param {{pad?:number, bottom?:number, top?:number, steps?:number}} o
 */
export function bladeSweepHits(p0, p1, c0, c1, e, o) {
  const steps = o.steps || 3, pad = o.pad ?? 0.3, below = o.bottom ?? 0.4, above = o.top ?? 0.5;
  const eLow = e.pos.y, eHigh = e.pos.y + (e.height || 1);
  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    const ax = p0.x + (c0.x - p0.x) * s, az = p0.z + (c0.z - p0.z) * s, ay = p0.y + (c0.y - p0.y) * s;
    const bx = p1.x + (c1.x - p1.x) * s, bz = p1.z + (c1.z - p1.z) * s, by = p1.y + (c1.y - p1.y) * s;
    const { d } = segDist2D(e.pos.x, e.pos.z, ax, az, bx, bz);
    if (d > e.radius + pad) continue;
    const low = Math.min(ay, by) - below, high = Math.max(ay, by) + above;
    if (eHigh < low || eLow > high) continue;
    return true;
  }
  return false;
}

/**
 * Whether blow `h` strikes at clip time `t`: inside its `active` window and, when it lists `live` parts ([from, to]
 * windows inside it: the parts of the swing that really pass through bodies), inside one of them. Between them the
 * blade is only followed - a swing circling overhead strikes nobody under it.
 * @param {{active?:number[], live?:number[][]}} h
 * @param {number} t
 */
export function swingLive(h, t) {
  if (!h.active || t < h.active[0] || t > h.active[1]) return false;
  return !h.live || h.live.some(([a, b]) => t >= a && t <= b);
}

/**
 * One swing's hit state: call step() every frame of the active window with the blade's current points;
 * every enemy in the sweep is struck once (`hit` set), knocked outward from the attacker.
 */
export class SweepStrike {
  constructor() { this.hit = new Set(); this.prev = null; this.p0 = new THREE.Vector3(); this.p1 = new THREE.Vector3(); this.c0 = new THREE.Vector3(); this.c1 = new THREE.Vector3(); }
  /** A new swing: nothing struck yet, no previous blade position. */
  begin() { this.hit.clear(); this.prev = null; return this; }
  /**
   * Keep the blade's place without striking (the frames before a blow's window): the window's first frame then
   * sweeps from it, so a long frame (a slow device) loses no part of the window.
   */
  prime(weapon) { weapon.bladePoints(this.p0, this.p1); this.prev = true; return this; }
  /**
   * @param {object} self the attacker (pos, facing, dmgMul)
   * @param {Weapon} weapon
   * @param {object} world enemies, map, hitEnemy
   * @param {{damage:number, knockback:number, lift:number, pad?:number, bottom?:number, top?:number}} h
   * @param {boolean} heavy
   * @param {(e:object)=>boolean} [filter] extra target filter
   * @returns {number} enemies struck this frame
   */
  step(self, weapon, world, h, heavy, filter = null) {
    weapon.bladePoints(this.c0, this.c1);
    let hits = 0;
    // a blade that has not moved sweeps nothing: only motion strikes (standing against an enemy with the
    // blade out, or holding it still, never hurts)
    const moved = !this.prev || this.c0.distanceToSquared(this.p0) > 1e-4 || this.c1.distanceToSquared(this.p1) > 1e-4;
    if (this.prev && moved) {
      const o = { pad: h.pad ?? 0.3, bottom: h.bottom ?? 0.4, top: h.topMargin ?? 0.5, steps: h.steps || 3 };
      for (const e of world.enemies) {
        if (!e.alive || !e.targetable || this.hit.has(e) || (filter && !filter(e))) continue;
        if (world.map && world.map.sameLevel && !world.map.sameLevel(self.pos, e.pos)) continue;
        if (!bladeSweepHits(this.p0, this.p1, this.c0, this.c1, e, o)) continue;
        this.hit.add(e);
        let dx = e.pos.x - self.pos.x, dz = e.pos.z - self.pos.z;
        const l = Math.hypot(dx, dz);
        if (l < 0.05) { dx = Math.sin(self.facing); dz = Math.cos(self.facing); } else { dx /= l; dz /= l; }
        const mul = self.dmgMul ?? 1;
        // (the swing gives its own hit-stop, shake and sound: the world adds none - `ownFeedback`)
        world.hitEnemy(e, Math.round(h.damage * mul), dx, dz, h.knockback, h.lift, heavy ? 0.6 : 0.4, heavy, { forceLaunch: !!h.forceLaunch, ownFeedback: true });
        hits++;
      }
    }
    this.p0.copy(this.c0); this.p1.copy(this.c1);
    this.prev = true;
    return hits;
  }
}

// ---------------------------------------------------------------------------- the blade trail
const TRAIL_VERT = `attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TRAIL_FRAG = `uniform vec3 uColor; uniform vec3 uCore; varying float vA; void main(){ float a = vA; vec3 c = mix(uColor, uCore, a * a * 0.8); gl_FragColor = vec4(c, a); }`;
const _t0 = new THREE.Vector3(), _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _t3 = new THREE.Vector3();
/** Catmull-Rom between p1 and p2 (p0, p3 the neighbours) at k, into out. */
function catmull(p0, p1, p2, p3, k, out) {
  const k2 = k * k, k3 = k2 * k;
  return out.set(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * k + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * k2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * k3),
    0.5 * ((2 * p1.y) + (-p0.y + p2.y) * k + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * k2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * k3),
    0.5 * ((2 * p1.z) + (-p0.z + p2.z) * k + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * k2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * k3));
}

/**
 * A curved energy ribbon the blade leaves behind: its base and tip are recorded every frame, the curve
 * between the records is Catmull-Rom interpolated (`sub` steps each) so a fast swing draws a smooth arc,
 * not a fan of flat polygons; across the blade the ribbon runs from near the guard (faint) to the tip
 * (bright) over `cols` columns, and every row fades with its age (`life` s) and its strength `w`. Additive,
 * no depth write: it glows over the arena and never hides the fighter under a solid shape. Hidden (no draw
 * call) while empty.
 */
export class BladeTrail {
  /**
   * @param {THREE.Scene} scene
   * @param {{color?:number, core?:number, samples?:number, life?:number, sub?:number, cols?:number, from?:number}} [o]
   *   from: where along the blade (0 base .. 1 tip) the ribbon starts
   */
  constructor(scene, o = {}) {
    this.n = o.samples || 20;
    this.life = o.life || 0.2;
    this.sub = o.sub || 3;
    this.cols = o.cols || 4;
    this.from = o.from ?? 0.15;
    this.samples = []; // { t (age), a (base), b (tip), w }
    const rows = (this.n - 1) * this.sub + 1;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(rows * this.cols * 3);
    this.alpha = new Float32Array(rows * this.cols);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const idx = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < this.cols - 1; c++) {
      const a = r * this.cols + c, b = a + this.cols;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(o.color ?? 0xa64dff) }, uCore: { value: new THREE.Color(o.core ?? 0xf2dcff) } },
      vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.scene = scene;
    if (scene) scene.add(this.mesh);
    this.rows = rows;
  }
  /** Record the blade now (world points), with strength w (0..1). */
  push(base, tip, w = 1) {
    this.samples.push({ t: 0, a: base.clone(), b: tip.clone(), w });
    if (this.samples.length > this.n) this.samples.shift();
  }
  /** Age the samples and rebuild the ribbon. */
  update(dt) {
    for (const s of this.samples) s.t += dt;
    while (this.samples.length && this.samples[0].t > this.life) this.samples.shift();
    const S = this.samples, m = S.length, cols = this.cols;
    if (m < 2) { this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); return; }
    let r = 0;
    const put = (a, b, age, w) => {
      const f = Math.max(0, 1 - age / this.life) * w;
      for (let c = 0; c < cols; c++) {
        const k = this.from + (1 - this.from) * (c / (cols - 1)); // along the blade
        const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
        const i = (r * cols + c) * 3;
        this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z;
        // faint near the guard, brightest toward the tip, feathered at the very tip
        const across = c === cols - 1 ? 0.55 : 0.2 + 0.8 * (c / (cols - 1));
        this.alpha[r * cols + c] = f * f * across * 1.15;
      }
      r++;
    };
    for (let i = 0; i < m - 1; i++) {
      const p0 = S[Math.max(0, i - 1)], p1 = S[i], p2 = S[i + 1], p3 = S[Math.min(m - 1, i + 2)];
      for (let k = 0; k < this.sub; k++) {
        const u = k / this.sub;
        catmull(p0.a, p1.a, p2.a, p3.a, u, _t0);
        catmull(p0.b, p1.b, p2.b, p3.b, u, _t1);
        put(_t0, _t1, p1.t + (p2.t - p1.t) * u, p1.w + (p2.w - p1.w) * u);
      }
    }
    put(S[m - 1].a, S[m - 1].b, S[m - 1].t, S[m - 1].w);
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    g.setDrawRange(0, (r - 1) * (cols - 1) * 6);
    this.mesh.visible = true;
  }
  clear() { this.samples.length = 0; this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}

/**
 * A weapon let go of (its holder knocked out): the prop, taken out of the hand where it was, falls flat
 * onto the sand over `fall` s - the blade along its own heading, its flat down - and lies there. No
 * physics: it never pushes anything, and the ragdoll never feels it.
 */
export class DroppedWeapon {
  /**
   * @param {object} def
   * @param {THREE.Object3D} prop the weapon's model, still carrying the socket's world transform
   * @param {THREE.Object3D} parent the scene (or group) it lies in
   * @param {number} groundY
   * @param {{fall?:number, scale?:number}} [o]
   */
  constructor(def, prop, parent, groundY, o = {}) {
    this.def = def; this.prop = prop; this.t = 0; this.fall = o.fall ?? 0.45; this.done = false;
    prop.updateMatrixWorld(true);
    const m = prop.matrixWorld.clone();
    parent.add(prop);
    m.decompose(prop.position, prop.quaternion, prop.scale);
    this.from = { p: prop.position.clone(), q: prop.quaternion.clone() };
    // where it lies: the blade along its heading on the ground, the flat down, the handle near where it was
    const y = _a.set(0, 1, 0).applyQuaternion(prop.quaternion); y.y = 0;
    if (y.lengthSq() < 1e-4) y.set(Math.sin(o.heading || 0), 0, Math.cos(o.heading || 0));
    y.normalize();
    const z = _b.set(0, 1, 0), x = _c.crossVectors(y, z).normalize();
    _m.makeBasis(x, y, z);
    this.to = { p: new THREE.Vector3(prop.position.x, groundY + 0.07 * (o.scale || 1), prop.position.z), q: new THREE.Quaternion().setFromRotationMatrix(_m) };
  }
  update(dt) {
    if (this.done) return;
    this.t += dt;
    const k = Math.min(1, this.t / this.fall), e = k * k * (3 - 2 * k);
    this.prop.position.lerpVectors(this.from.p, this.to.p, e);
    this.prop.quaternion.slerpQuaternions(this.from.q, this.to.q, e);
    if (k >= 1) this.done = true;
  }
  dispose() { this.prop.removeFromParent(); }
}

// ---------------------------------------------------------------------------- the weapon in the world
/**
 * A weapon standing in the ground, waiting to be collected: its model tilted, the blade embedded; a
 * glow and rising embers mark it. Scaled like the fighter who will hold it.
 */
export class WeaponPickup {
  /**
   * @param {object} def CONFIG.weapons.<id>
   * @param {THREE.Object3D} prop the weapon's model
   * @param {number} scale the holder's model scale (the weapon's size in the world = source x scale x sizeFactor)
   * @param {{glow?:THREE.Object3D}} [extras] a glow sprite to carry
   */
  constructor(def, prop, scale, extras = {}) {
    this.def = def;
    this.prop = prop;
    this.scale = scale * (def.sizeFactor || 1);
    this.root = new THREE.Group();
    this.root.name = `${def.id}-pickup`;
    this.root.add(prop);
    prop.position.set(0, 0, 0);
    prop.scale.setScalar(this.scale);
    this.glow = extras.glow || null;
    if (this.glow) this.root.add(this.glow);
    this.pos = new THREE.Vector3();
    this.taken = false;
    this.t = 0;
  }
  /**
   * Stand it at (x, groundY, z): the blade points down, tilted by `def.pickup.tilt` rad toward `yaw`,
   * and its tip is `def.pickup.embed` x the blade's length under the ground.
   */
  place(x, groundY, z, yaw = 0) {
    const P = this.def.pickup, tip = this.def.blade[1], embed = (P.embed ?? 0.5) * (this.def.blade[1] - this.def.blade[0]);
    // +Y (the blade) turned to point down, then tilted
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), P.tilt || 0);
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (P.spin || 0));
    this.prop.quaternion.copy(spin).multiply(tilt).multiply(flip);
    // the tip, in the prop's frame, lands `embed` under the ground: the prop's origin rises by that much
    const t = _v.set(0, tip * this.scale, 0).applyQuaternion(this.prop.quaternion);
    this.prop.position.set(-t.x, 0, -t.z); // the tip straight over the spot
    this.pos.set(x, groundY, z);
    this.root.position.set(x, groundY - embed * this.scale - t.y, z);
    this.root.updateMatrixWorld(true);
    return this;
  }
  /** The leading hand's grip point on the standing weapon (world; the prop's own units, its scale applied by its matrix). */
  gripWorld(out = new THREE.Vector3()) {
    out.set(0, this.def.grip.primary, 0);
    return this.prop.localToWorld(out);
  }
  /** The handle's direction (world, pommel toward the blade). */
  handleAxis(out = new THREE.Vector3()) { return out.set(0, 1, 0).applyQuaternion(this.prop.getWorldQuaternion(_q)).normalize(); }
  /** Whether `f` stands close enough to take it (body to the weapon's spot). */
  near(f) {
    return !this.taken && Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - (f.radius || 0) <= (this.def.pickup.radius || 3) && Math.abs(f.pos.y - this.pos.y) < 1.5;
  }
  /** Embers and a pulsing glow (needs the fx system; cheap: a few particles a second). */
  update(dt, fx) {
    this.t += dt;
    if (this.glow) { const s = 1 + Math.sin(this.t * 3.2) * 0.18; this.glow.scale.set(s * (this.def.pickup.glowSize || 3), s * (this.def.pickup.glowSize || 3), 1); }
    if (fx && fx.emit && Math.random() < dt * (this.def.pickup.embers || 6)) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.2 * this.scale;
      fx.emit({ x: this.pos.x + Math.cos(a) * r, y: this.pos.y + 0.2, z: this.pos.z + Math.sin(a) * r, vx: 0, vy: 1.5 + Math.random() * 1.5, vz: 0, g: -0.5, s: 0.25 + Math.random() * 0.25, max: 0.9 + Math.random() * 0.6, r: 0.7, gC: 0.35, b: 1, drag: 1 });
    }
  }
  /** Taken: out of the world (the prop is handed back). */
  take() { this.taken = true; this.root.removeFromParent(); this.prop.removeFromParent(); return this.prop; }
  remove() { this.taken = true; this.root.removeFromParent(); }
}

/**
 * A random valid spot for a weapon to appear on: `minD`..`maxD` m from the player, inside the arena, on the
 * player's level and reachable (the map's navigation goes straight there), clear of walls and obstacles
 * (a body of `radius` fits), and not under anyone (`clear` m from every actor). Returns null when no spot
 * passes in `tries` draws.
 * @param {object} map the map interface (groundHeight, resolve, sameLevel, waypoint, spawnPoint)
 * @param {{pos:{x,y,z}, radius:number}} player
 * @param {{pos:{x,z}, radius:number, alive?:boolean}[]} actors everyone on the field (the player included)
 * @param {{minD?:number, maxD?:number, radius?:number, clear?:number, tries?:number}} [o]
 * @param {() => number} [rnd]
 */
export function pickManifestSpot(map, player, actors, o = {}, rnd = Math.random) {
  const minD = o.minD ?? 8, maxD = o.maxD ?? 16, radius = o.radius ?? 1.2, clear = o.clear ?? 2.5, tries = o.tries ?? 40;
  for (let i = 0; i < tries; i++) {
    const a = rnd() * Math.PI * 2, d = minD + rnd() * (maxD - minD);
    const x = player.pos.x + Math.sin(a) * d, z = player.pos.z + Math.cos(a) * d;
    const y = map.groundHeight(x, z);
    if (!Number.isFinite(y)) continue;
    if (map.sameLevel && !map.sameLevel(player.pos, { x, z })) continue;
    const [rx, rz] = map.resolve ? map.resolve(x, z, x, z, radius, y, y) : [x, z];
    if (Math.hypot(rx - x, rz - z) > 0.05) continue; // a wall, an obstacle or the arena's edge is in the way
    if (map.waypoint) { const w = map.waypoint(player.pos, { x, z }); if (Math.hypot(w.x - x, w.z - z) > 0.05) continue; } // not a straight walk
    if (actors.some((e) => e && e.alive !== false && Math.hypot(e.pos.x - x, e.pos.z - z) < (e.radius || 0.5) + radius + clear)) continue;
    return { x, y, z };
  }
  return null;
}

// ---------------------------------------------------------------------------- foundations for weapon specials
/**
 * Drag every enemy within `radius` toward `centre` (a gravitational pull): their velocity gains `pull`
 * m/s^2 toward it, capped at `maxSpeed`, bodies heavier than `maxMass`-ish (bosses: `heavy`) at
 * `heavyShare`. Bodies already within `hold` m are held there. Returns how many were pulled.
 */
export function attractEnemies(world, centre, dt, o = {}) {
  const radius = o.radius ?? 30, pull = o.pull ?? 40, maxSpeed = o.maxSpeed ?? 14, hold = o.hold ?? 2.5, heavyShare = o.heavyShare ?? 0.25;
  let n = 0;
  for (const e of world.enemies) {
    if (!e.alive || !e.targetable || e.state === 'grabbed' || e.state === 'thrown') continue;
    const dx = centre.x - e.pos.x, dz = centre.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d > radius) continue;
    n++;
    if (d <= hold) { { const d = perFrame(0.5, dt); e.vel.x *= d; e.vel.z *= d; } continue; }
    const k = (e.heavy ? heavyShare : 1) * pull * dt;
    e.vel.x += (dx / d) * k; e.vel.z += (dz / d) * k;
    const s = Math.hypot(e.vel.x, e.vel.z);
    if (s > maxSpeed) { e.vel.x *= maxSpeed / s; e.vel.z *= maxSpeed / s; }
    if (o.lift && e.onGround) e.vel.y = Math.max(e.vel.y, o.lift);
  }
  return n;
}

/**
 * Strike everything within `radius` of `centre` (on the attacker's level), outward from it: `h` is a hit
 * description (damage, knockback, lift), damage x the attacker's multiplier. Returns the enemies struck.
 */
export function areaStrike(world, self, centre, radius, h, heavy = true, except = null) {
  let hits = 0;
  for (const e of world.enemies) {
    if (!e.alive || !e.targetable || (except && except.has(e))) continue;
    if (world.map && world.map.sameLevel && !world.map.sameLevel(self.pos, e.pos)) continue;
    const dx = e.pos.x - centre.x, dz = e.pos.z - centre.z, d = Math.hypot(dx, dz);
    if (d > radius + (e.radius || 0)) continue;
    const l = d || 1;
    world.hitEnemy(e, Math.round(h.damage * (self.dmgMul ?? 1)), d ? dx / l : Math.sin(self.facing), d ? dz / l : Math.cos(self.facing), h.knockback, h.lift, 0.8, heavy);
    if (except) except.add(e);
    hits++;
  }
  return hits;
}
