/**
 * The pose solver of the greatsword animation pipeline: one full-body pose of DREADNOUGHT from a few intuitive
 * parameters, the arms and legs solved by inverse kinematics, the result read back as bone rotations to bake.
 *
 * A pose (all positions in his rig's frame, source units: +Y up, +Z ahead, +X his left; angles in degrees as
 * [pitch, yaw, roll]: pitch + leans forward, yaw + turns to his left, roll + tilts to his right):
 *   hips:  [x, y, z]                 the hips joint
 *   pelvis: [p, y, r]                the pelvis's turn
 *   chest: [p, y, r]                 where the chest faces (spread over Spine, Spine1, Spine2 from the pelvis)
 *   head:  [p, y, r]                 where the head faces (the neck takes part of it)
 *   lfoot / rfoot: { at: [x,y,z], rot: [p,y,r], toe?: deg }   the ankle target and the sole's turn (legs by IK)
 *   knee:  { l: [x,y,z], r: [x,y,z] } optional knee pole directions (default: over the toes)
 *   sword: { grip: [x,y,z], aim: [x,y,z], roll: rad }  the lead (right) fist's grip point, the blade's direction,
 *                                    its turn about the blade (weapons.js weaponQuat)
 *   rpole: [x,y,z]                   the right elbow's pole (default: down and out)
 *   lw: 0..1                         the left hand on the handle (1) or free (0); free: lfree { wrist, pole }
 *   lclav / rclav: [p, y, r]         extra turn of a clavicle (in the chest's frame) on top of the automatic shrug
 *
 * The right arm is placed by the game's own weapon IK (src/js/weapons.js poseArmForWeapon, armIk.js
 * naturalHandIK: the elbow a hinge, the least twist), the left hand by its two-handed hold (holdTwoHanded: the fist
 * wrapped round the secondary grip, rolled for the straightest wrist), both on the socket the game fits from his
 * closed fist at load (fitGrips) - so a baked hand sits on the handle exactly where the game puts the sword.
 */
import * as THREE from 'three';
import { CONFIG } from '../../src/js/config.js';
import { fitGrips, poseArmForWeapon, holdTwoHanded, Weapon, weaponQuat } from '../../src/js/weapons.js';
import { armRest, bindLocalQuaternion, solveArmIKPole } from '../../src/js/armIk.js';

const D = Math.PI / 180;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
const _e = new THREE.Euler();

/** A rotation in his frame from [pitch, yaw, roll] degrees (yaw applied last). */
export function charQuat(e, out = new THREE.Quaternion()) {
  if (!e) return out.identity();
  return out.setFromEuler(_e.set((e[0] || 0) * D, (e[1] || 0) * D, (e[2] || 0) * D, 'YXZ'));
}

/** The weapon's roll (weapons.js weaponQuat) that turns its edge (+X) toward `edge` (any vector; made square to the aim). */
export function rollForEdge(aim, edge) {
  const a = _x.fromArray(aim).normalize();
  const z0 = _y.crossVectors(a, _v.set(0, 1, 0));
  if (z0.lengthSq() < 1e-8) z0.set(1, 0, 0);
  z0.normalize();
  // weaponQuat: z = z0 turned by roll about the aim, x = aim x z; the edge x wanted -> z = x cross aim
  const e = _w.fromArray(edge).addScaledVector(a, -_w.fromArray(edge).dot(a));
  if (e.lengthSq() < 1e-10) return 0;
  e.normalize();
  const z = new THREE.Vector3().crossVectors(e, a).normalize();
  const s = new THREE.Vector3().crossVectors(z0, z).dot(a), c = z0.dot(z);
  return Math.atan2(s, c);
}

/** The (aim, roll) of a weapon's world rotation q (+Y the blade): the inverse of weapons.js weaponQuat. */
export function aimRollOf(q) {
  const aim = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
  const z0 = new THREE.Vector3().crossVectors(aim, new THREE.Vector3(0, 1, 0));
  if (z0.lengthSq() < 1e-8) z0.set(1, 0, 0);
  z0.normalize();
  const s = new THREE.Vector3().crossVectors(z0, z).dot(aim), c = z0.dot(z);
  return { aim: aim.toArray(), roll: Math.atan2(s, c) };
}

const FINGERS = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;

/**
 * @param {Awaited<ReturnType<import('./rig.mjs').loadRig>>} rig
 * @param {{grip?:string}} [o] the weapon grip the clips are baked in (the game must use the same one)
 */
export function createSolver(rig, o = {}) {
  const B = rig.bones, S = CONFIG.dreadnought.sword;
  // the weapon's definition; `o.grips` adds or overrides grips (authoring trials - the game's config must carry them)
  const def = o.grips ? { ...CONFIG.weapons.greatsword, grips: { ...CONFIG.weapons.greatsword.grips, ...o.grips } } : CONFIG.weapons.greatsword;
  const gripName = o.grip || 'default';
  // the sockets exactly as the game fits them at load (characterModel.js: fitGrips on the same clip frames)
  const grips = fitGrips(def, B, { SwordHeavy: (t) => rig.pose(rig.clips.Heavy_Hammer_Swing, t) });
  // the closed fists (both hands round a handle: the slam clip's frame the game's stances use) and the open hand
  rig.pose(rig.clips.Heavy_Hammer_Swing, 1.0);
  const fist = {};
  for (const n of Object.keys(B)) if (FINGERS.test(n)) fist[n] = B[n].quaternion.clone();
  rig.pose(rig.clips.Sit_to_standTransition_Female_2, 2.2);
  const open = {};
  for (const n of Object.keys(B)) if (FINGERS.test(n)) open[n] = B[n].quaternion.clone();
  rig.rest();
  const names = Object.keys(B);
  const restLocal = {}, restWorldQ = {};
  for (const n of names) { restLocal[n] = B[n].quaternion.clone(); restWorldQ[n] = B[n].getWorldQuaternion(new THREE.Quaternion()); }
  const restHips = B.Hips.position.clone();
  const fake = { skeleton: { bones: rig.list, boneInverses: rig.mesh.ibm } };
  const restR = armRest(fake, B.RightForeArm, B.RightHand, B.RightHandMiddle1);
  const restL = armRest(fake, B.LeftForeArm, B.LeftHand, B.LeftHandMiddle1);
  const weapon = new Weapon(def, new THREE.Object3D(), grips);
  weapon.attach({ bones: B, scale: 1 }, gripName, true);
  const hold = { comfort: o.comfort || S.hold.comfort, pole: S.hold.pole, neutral: bindLocalQuaternion(fake, B.LeftHand), restL, restR, savedL: [], savedR: [] };
  const grip = grips[gripName];
  const armLen = (side) => B[`${side}Arm`].getWorldPosition(_v).distanceTo(B[`${side}ForeArm`].getWorldPosition(_w)) + B[`${side}ForeArm`].getWorldPosition(_v).distanceTo(B[`${side}Hand`].getWorldPosition(_w));
  const lenR = armLen('Right'), lenL = armLen('Left');
  const legLen = B.LeftUpLeg.getWorldPosition(_v).distanceTo(B.LeftLeg.getWorldPosition(_w)) + B.LeftLeg.getWorldPosition(_v).distanceTo(B.LeftFoot.getWorldPosition(_w));
  const restAnkle = { l: B.LeftFoot.getWorldPosition(new THREE.Vector3()), r: B.RightFoot.getWorldPosition(new THREE.Vector3()) };

  /** Give `bone` the world rotation q (its parent's world rotation read live). */
  function setWorld(bone, q) {
    bone.parent.updateMatrixWorld(true);
    bone.parent.getWorldQuaternion(_q).invert();
    bone.quaternion.copy(_q.multiply(q)).normalize();
    bone.updateMatrixWorld(true);
  }

  /** A leg onto its ankle target, the knee toward `pole`, the sole turned by `rot` (his frame), the toes kept flat. */
  function leg(side, f, pole, pelvis) {
    const up = B[`${side}UpLeg`], lo = B[`${side}Leg`], ft = B[`${side}Foot`], toe = B[`${side}ToeBase`];
    // the target in the world, or in the pelvis's frame (a tucked leg in the roll), or between (fw)
    const fw = f.fw || 0;
    const target = _v.fromArray(f.at || [0, 0, 0]);
    let Dq = charQuat(f.rot, _q2);
    if (fw > 0 && f.loc && pelvis) {
      const loc = new THREE.Vector3().fromArray(f.loc).applyQuaternion(pelvis.q).add(pelvis.p);
      target.lerp(loc, fw);
      Dq = Dq.clone().slerp(pelvis.q.clone().multiply(charQuat(f.rotL || f.rot, new THREE.Quaternion())), fw);
    }
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(Dq);
    const p = pole ? new THREE.Vector3().fromArray(pole).normalize() : dir.clone().add(new THREE.Vector3(side === 'Left' ? 0.25 : -0.25, 0.1, 0)).normalize();
    const r = solveArmIKPole(up, lo, ft, target.clone(), p);
    setWorld(ft, _q3.copy(Dq).multiply(restWorldQ[`${side}Foot`]));
    // the toes stay flat on the ground (only the sole's yaw) unless a bend is asked for
    if (toe) {
      const tq = fw > 0 ? Dq.clone().multiply(charQuat([f.toe || 0, 0, 0], _q3)) : charQuat([f.toe || 0, f.rot ? f.rot[1] || 0 : 0, 0], _q3);
      setWorld(toe, tq.multiply(restWorldQ[`${side}ToeBase`]));
    }
    return r.reach;
  }

  /** A clavicle shrugged a share of the way toward where its hand must go (the big pauldrons move with it). */
  function shrug(side, target, extra, chestQ) {
    const sh = B[`${side}Shoulder`], arm = B[`${side}Arm`];
    if (!sh || !arm) return;
    sh.updateMatrixWorld(true);
    const S0 = sh.getWorldPosition(new THREE.Vector3()), A0 = arm.getWorldPosition(new THREE.Vector3());
    const v0 = A0.clone().sub(S0).normalize();
    const want = target.clone().sub(S0).normalize();
    const full = new THREE.Quaternion().setFromUnitVectors(v0, want);
    const k = 0.14, lim = 16 * D;
    const part = new THREE.Quaternion().slerp(full, k);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(part.w)));
    if (ang > lim) part.slerp(new THREE.Quaternion(), 1 - lim / ang);
    const ex = extra ? _q3.copy(chestQ).multiply(charQuat(extra, new THREE.Quaternion())).multiply(_q2.copy(chestQ).invert()) : _q3.identity();
    sh.getWorldQuaternion(_q2);
    setWorld(sh, ex.clone().multiply(part).multiply(_q2));
  }

  /**
   * Solve one pose. Returns the measurements the QA reads: the hands' distance from their grips, the arms' reach,
   * the wrists' bend off the forearms, the sword's shift by the hold (the authored path missed by that much).
   */
  function solve(p) {
    rig.rest();
    // trunk
    const Dp = charQuat(p.pelvis, new THREE.Quaternion());
    const Dc = charQuat(p.chest, new THREE.Quaternion());
    const Dh = charQuat(p.head || p.chest, new THREE.Quaternion());
    B.Hips.position.fromArray(p.hips || restHips.toArray());
    setWorld(B.Hips, new THREE.Quaternion().copy(Dp).multiply(restWorldQ.Hips));
    const delta = new THREE.Quaternion().copy(Dc).multiply(_q.copy(Dp).invert());
    const cum = { Spine: 0.3, Spine1: 0.65, Spine2: 1 };
    for (const n of ['Spine', 'Spine1', 'Spine2']) {
      const d = new THREE.Quaternion().slerp(delta, cum[n]).multiply(Dp);
      setWorld(B[n], d.multiply(restWorldQ[n]));
    }
    setWorld(B.Neck, new THREE.Quaternion().copy(Dc).slerp(Dh, 0.45).multiply(restWorldQ.Neck));
    setWorld(B.Head, new THREE.Quaternion().copy(Dh).multiply(restWorldQ.Head));
    // legs
    const pelvis = { p: B.Hips.getWorldPosition(new THREE.Vector3()), q: Dp };
    const reachLegL = p.lfoot ? leg('Left', p.lfoot, p.knee && p.knee.l, pelvis) : 0;
    const reachLegR = p.rfoot ? leg('Right', p.rfoot, p.knee && p.knee.r, pelvis) : 0;
    // fingers: fists on the handle (the left opens as it lets go)
    const lw = p.lw ?? 1;
    for (const n of Object.keys(fist)) {
      if (n.startsWith('Right')) B[n].quaternion.copy(fist[n]);
      else B[n].quaternion.copy(open[n]).slerp(fist[n], lw);
    }
    // the sword and the arms
    const out = { reachLegL, reachLegR };
    if (p.sword) {
      let sw = p.sword;
      // how far the sword is held in his chest's frame (the roll): the elbows' directions turn with him that much
      const inChest = sw.sw > 0 && sw.loc ? Math.min(1, sw.sw) : 0;
      if (sw.sw > 0 && sw.loc) {
        // the sword held in the chest's frame (it turns with him: the roll): its world grip, aim and roll
        const cp = B.Spine2.getWorldPosition(new THREE.Vector3());
        const gl = new THREE.Vector3().fromArray(sw.loc.grip).applyQuaternion(Dc).add(cp);
        const ql = Dc.clone().multiply(weaponQuat(new THREE.Vector3().fromArray(sw.loc.aim).normalize(), sw.loc.roll || 0, new THREE.Quaternion()));
        const qw = weaponQuat(new THREE.Vector3().fromArray(sw.aim).normalize(), sw.roll || 0, new THREE.Quaternion());
        const q = qw.slerp(ql, sw.sw);
        const ar = aimRollOf(q);
        sw = { grip: new THREE.Vector3().fromArray(sw.grip).lerp(gl, sw.sw).toArray(), aim: ar.aim, roll: ar.roll };
      }
      const gripW = new THREE.Vector3().fromArray(sw.grip);
      const aim = new THREE.Vector3().fromArray(sw.aim).normalize();
      // where the off hand will be: the secondary grip along the handle, below the lead fist
      const offW = gripW.clone().addScaledVector(aim, -(grip.primary - grip.secondary) * (def.sizeFactor || 1));
      shrug('Right', gripW, p.rclav, Dc);
      shrug('Left', lw > 0.5 ? offW : (p.lfree ? new THREE.Vector3().fromArray(p.lfree.wrist) : offW), p.lclav, Dc);
      rig.armature.updateMatrixWorld(true);
      let pole = p.rpole || [-0.8, -0.6, 0.2];
      if (inChest > 0) pole = new THREE.Vector3().fromArray(pole).lerp(new THREE.Vector3().fromArray(pole).applyQuaternion(Dc), inChest).normalize().toArray();
      // (a body turned over: the elbows hang along his own up, not the world's)
      // (a bake records each frame's elbow swings - p.armSwing - and eases out a jump between frames - p.armForce:
      // naturalHandIK)
      const ik = inChest > 0 || p.armSwing || p.armForce || p.armCost ? {
        ...(inChest > 0 ? { up: new THREE.Vector3(0, 1, 0).lerp(new THREE.Vector3(0, 1, 0).applyQuaternion(Dc), inChest).normalize() } : {}),
        ...(p.armSwing ? { swing: p.armSwing } : {}),
        ...(p.armForce ? { force: p.armForce } : {}),
        ...(p.armCost ? { swingCost: p.armCost } : {}),
      } : undefined;
      hold.ik = ik;
      poseArmForWeapon(B, { side: 'Right', palm: sw.grip, aim: sw.aim, roll: sw.roll || 0, pole, rest: restR, ik }, grip, rig.armature, 1, def.grip.inset);
      rig.armature.updateMatrixWorld(true);
      // the free left arm first (a balance pose), then the two-handed hold blended over it by lw
      if (p.lfree && lw < 0.999) {
        solveArmIKPole(B.LeftArm, B.LeftForeArm, B.LeftHand, new THREE.Vector3().fromArray(p.lfree.wrist), new THREE.Vector3().fromArray(p.lfree.pole || [1, -0.4, -0.2]).normalize());
        if (p.lfree.hand) setWorld(B.LeftHand, charQuat(p.lfree.hand, new THREE.Quaternion()).multiply(restWorldQ.LeftHand));
      }
      weapon.socket.updateMatrixWorld(true);
      const held = lw > 0.001 ? holdTwoHanded(weapon, B, lw, hold) : null;
      rig.armature.updateMatrixWorld(true);
      // measurements
      const pr = weapon.point(grip.primary, new THREE.Vector3());
      const sec = weapon.point(grip.secondary, new THREE.Vector3());
      const lfist = B.LeftHand.localToWorld(grip.off.centre.clone());
      out.rightErr = pr.distanceTo(gripW);
      out.leftErr = lw > 0.999 ? lfist.distanceTo(sec) : null;
      out.shift = held ? held.shift : 0;
      out.reachR = B.RightArm.getWorldPosition(_v).distanceTo(B.RightHand.getWorldPosition(_w)) / lenR;
      out.reachL = B.LeftArm.getWorldPosition(_v).distanceTo(B.LeftHand.getWorldPosition(_w)) / lenL;
      out.bendR = wristBend('Right', restR); out.bendL = wristBend('Left', restL);
      // the sword's world placement as authored (a chest-frame key's, converted)
      out.swordW = { grip: sw.grip.slice(), aim: sw.aim.slice(), roll: sw.roll || 0 };
      out.elbowR = elbow('Right'); out.elbowL = elbow('Left');
    }
    rig.armature.updateMatrixWorld(true);
    return out;
  }

  /** The wrist folded off the forearm's line (deg). */
  function wristBend(side, rest) {
    const f = B[`${side}Hand`].getWorldPosition(new THREE.Vector3()).sub(B[`${side}ForeArm`].getWorldPosition(new THREE.Vector3())).normalize();
    const h = rest.aH.clone().applyQuaternion(B[`${side}Hand`].getWorldQuaternion(_q)).normalize();
    return Math.acos(Math.max(-1, Math.min(1, f.dot(h)))) / D;
  }
  /** The elbow's interior angle (deg; 180 = straight). */
  function elbow(side) {
    const S0 = B[`${side}Arm`].getWorldPosition(new THREE.Vector3()), E = B[`${side}ForeArm`].getWorldPosition(new THREE.Vector3()), W = B[`${side}Hand`].getWorldPosition(new THREE.Vector3());
    return S0.sub(E).normalize().angleTo(W.sub(E).normalize()) / D;
  }

  /** The skeleton's current local rotations (every bone) and the hips' position: one baked frame. */
  function capture() {
    const q = {};
    for (const n of names) q[n] = B[n].quaternion.toArray();
    return { q, hips: B.Hips.position.toArray() };
  }

  /** The blade's base and tip and the handle's ends, in the world (rig) frame. */
  function blade() {
    weapon.socket.updateMatrixWorld(true);
    return {
      base: weapon.point(def.blade[0], new THREE.Vector3()), tip: weapon.point(def.blade[1], new THREE.Vector3()),
      pommel: weapon.point(0, new THREE.Vector3()), guard: weapon.point(def.guard, new THREE.Vector3()),
      quat: weapon.socket.getWorldQuaternion(new THREE.Quaternion()),
    };
  }

  return { rig, B, def, grips, grip, gripName, weapon, solve, capture, blade, restHips, restAnkle, restWorldQ, restLocal, names, lenR, lenL, legLen, weaponQuat,
    // (for the retargeter: the hold, the hands, the arms' rests, a bone's world rotation set)
    hold, fist, open, restR, restL, setWorld };
}
