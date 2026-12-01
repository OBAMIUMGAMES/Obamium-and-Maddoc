#!/usr/bin/env node
/**
 * DREADNOUGHT's greatsword moveset BAKED FROM THE GREAT SWORD PACK (Mixamo motion capture; which clip plays what, and
 * why: tools/greatsword/pack-clips.mjs). Every frame of every selected piece of a source clip is retargeted onto his
 * rig (tools/greatsword/retarget.mjs: the source's own keyframes, his bind turned into the source's posture bone by
 * bone, the hips' travel scaled by the legs' lengths) and only what his proportions change is corrected:
 *
 *  - THE GROUND: his boots are taller than the X Bot's feet: the hips are raised or lowered per frame (smoothed) so his
 *    lower ankle stands as high above his flat-foot height as the source's above its own (a jump still leaves it);
 *  - THE FEET: where the source plants a foot (low and still) his is locked there - flat, at his own ankle height - by
 *    leg IK (the knee kept where the clip bends it), eased in and out; locomotion played in place keeps only the height
 *    (the game moves him; the planted foot slides back under him at the clip's speed, as on the source);
 *  - THE HANDS: the right fist closed on the sword (the game's socket); the sword's handle along the direction the
 *    source's two hands give it (SWORD_AXIS); the off hand closed on the handle by the game's own holdTwoHanded on the
 *    frames the source holds it with both hands (palms within 0.27 m: weighed in and out over 0.27-0.36 m), the elbow
 *    bent the way the source bends it, the fist's roll about the handle smoothed over the clip; open and free where
 *    the source lets go;
 *  - PIECES JOINED (a move made of two takes): cross-faded over `blend` s, the second placed so that its planted foot
 *    (or its hips) continues where the first left it;
 *  - LOOPS: in place (the game moves him) and closed (the last frames eased onto the first);
 *  - every frame measured: wrists, reach (no arm stretched), elbows, the off fist on the handle, the blade against his
 *    skinned body and the ground, the feet; contact sheets; the blade's speed and path (the blows' timing); the carrier
 *    GLB tools/build-character.mjs merges into assets/models/dreadnought.glb.
 *
 *   node tools/greatsword/pack.mjs <pack_glb_dir> [--clips GS_Idle,..] [--out <carrier.glb>] [--sheets <dir>]
 *     [--frames <clip>|all] [--timing] [--report <json>]
 */
import * as THREE from 'three';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prune } from '@gltf-transform/functions';
import { loadRig, gltfIO, sanitize, shortName } from './rig.mjs';
import { createSolver } from './solver.mjs';
import { loadSource, createRetarget } from './retarget.mjs';
import { holdTwoHanded } from '../../src/js/weapons.js';
import { solveArmIKPole } from '../../src/js/armIk.js';
import { clearanceSet, skinSubset, swordClearance } from './optimize.mjs';
import { loadSwordMesh, bodyColours, bodyIndices, renderPose } from './preview.mjs';
import { contactSheet } from './raster.mjs';
import { PACK, SWORD_AXIS, PACK_GRIP } from './pack-clips.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt; };
const dir = args[0];
const only = opt('clips') ? opt('clips').split(',') : null;
const out = opt('out'), sheets = opt('sheets'), listFrames = opt('frames'), reportFile = opt('report');
if (sheets) mkdirSync(sheets, { recursive: true });

const SOURCE_RIG = 'assets/source/dreadnought/dreadnought-0.18.0.glb';
const rigFile = existsSync(SOURCE_RIG) ? SOURCE_RIG : 'assets/models/dreadnought.glb';
const rig = await loadRig(rigFile);
const solver = createSolver(rig, { grip: 'pack', grips: { pack: PACK_GRIP }, comfort: { lead: 0.95, off: +(opt('off') || 0.96) } });
const B = solver.B, D = Math.PI / 180, GAME = 5.2 / 1.89; // rig units -> game metres
const clearSet = clearanceSet(rig), clearPts = new Float32Array(clearSet.length * 3);
/** The bone a clearance-set vertex follows most. */
const boneOf = (j) => { const i = clearSet[j], { joints, weights } = rig.mesh; let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > bw) { bw = weights[i * 4 + k]; best = joints[i * 4 + k]; } return shortName(rig.list[best].name); };
const wp = (b, v = new THREE.Vector3()) => b.getWorldPosition(v);
const wq = (b, q = new THREE.Quaternion()) => b.getWorldQuaternion(q);
const smooth01 = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const FINGERS = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;
const fingerNames = Object.keys(B).filter((n) => FINGERS.test(n));
const ANKLE_Y = (solver.restAnkle.l.y + solver.restAnkle.r.y) / 2; // his ankle's height with the sole flat on the ground
const TWO = [0.27, 0.36]; // m between the source's palms: both hands on the handle .. one (a long handle: up to 0.25 m apart)

/** A sequence smoothed (Gaussian, sigma in frames). */
function smoothSeq(a, sigma) {
  if (sigma <= 0) return a.slice();
  const r = Math.ceil(sigma * 3);
  return a.map((_, i) => {
    let s = 0, w = 0;
    for (let d = -r; d <= r; d++) { const j = i + d; if (j < 0 || j >= a.length) continue; const ww = Math.exp(-(d * d) / (2 * sigma * sigma)); s += a[j] * ww; w += ww; }
    return s / w;
  });
}

/** The frames a source foot is planted (its toes low and its ankle still), short runs dropped, short gaps filled. */
function plants(toes, ankles, fps) {
  const n = toes.length, lo = Math.min(...toes.map((p) => p.y));
  const raw = toes.map((p, i) => {
    const a = ankles[Math.max(0, i - 1)], b = ankles[Math.min(n - 1, i + 1)];
    const v = (a.distanceTo(b) * fps) / Math.max(1, Math.min(n - 1, i + 1) - Math.max(0, i - 1));
    return p.y < lo + 0.04 && v < 0.5;
  });
  for (let i = 1; i < n - 1; i++) if (!raw[i] && raw[i - 1]) { let j = i; while (j < n && !raw[j] && j - i < 2) j++; if (j < n && raw[j]) for (let k = i; k < j; k++) raw[k] = true; }
  const res = raw.slice();
  for (let i = 0; i < n;) { let j = i; while (j < n && raw[j] === raw[i]) j++; if (raw[i] && j - i < Math.round(fps * 0.12)) for (let k = i; k < j; k++) res[k] = false; i = j; }
  return res;
}

/** A bone's world rotation turned about the vertical only (its sole flat): the yaw `q` gives it, over its bind. */
function flatOn(name, q) {
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(solver.restWorldQ[name].clone().invert()).applyQuaternion(q);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(f.x, f.z)).multiply(solver.restWorldQ[name]);
}

/** His skeleton set to a baked frame (local rotations; the hips in the armature's space - the identity here). */
function setFK(fr) {
  for (const k of Object.keys(B)) B[k].quaternion.copy(fr.q[k]);
  B.Hips.position.copy(fr.hips);
  rig.armature.updateMatrixWorld(true);
}
const cloneFrame = (fr) => ({ q: Object.fromEntries(Object.entries(fr.q).map(([k, v]) => [k, v.clone()])), hips: fr.hips.clone() });
/** Move a frame's hips by a world offset. */
function shiftFrame(fr, d) {
  const c = cloneFrame(fr);
  setFK(c);
  const p = wp(B.Hips).add(d);
  c.hips.copy(B.Hips.parent.worldToLocal(p));
  return c;
}

/** One piece of a source clip, retargeted frame by frame: his poses and the source's own measures. */
async function bakePiece(seg, fps) {
  const src = await loadSource(join(dir, `${seg.src}.glb`));
  const rt = createRetarget(src, solver, { swordAxis: SWORD_AXIS });
  src.rest();
  const srcAnkle0 = (wp(src.bones.LeftFoot).y + wp(src.bones.RightFoot).y) / 2; // the source's ankles, its feet flat (bind)
  const t0 = seg.from ?? 0, t1 = Math.min(seg.to ?? src.duration, src.duration);
  const n = Math.max(1, Math.round((t1 - t0) * fps));
  const fk = [], hd = [], low = [], lt = [], rtoe = [], la = [], ra = [];
  for (let f = 0; f <= n; f++) {
    const t = Math.min(t1, t0 + f / fps);
    rt.frame(t); // (poses the source at t as well)
    const b = src.bones;
    hd.push(wp(b.LeftHandMiddle1).distanceTo(wp(b.RightHandMiddle1)));
    lt.push(wp(b.LeftToeBase)); rtoe.push(wp(b.RightToeBase)); la.push(wp(b.LeftFoot)); ra.push(wp(b.RightFoot));
    low.push((Math.min(la[f].y, ra[f].y) - srcAnkle0) * rt.legScale);
    fk.push({ q: Object.fromEntries(Object.keys(B).map((k) => [k, B[k].quaternion.clone()])), hips: B.Hips.position.clone() });
  }
  return { fk, hd, low, plantL: plants(lt, la, fps), plantR: plants(rtoe, ra, fps), legScale: rt.legScale, n };
}

/** The pieces of a move joined: each cross-faded into the last over its `blend` s, continuing from its `align` point. */
function joinPieces(pieces, segs, fps) {
  const J = { fk: pieces[0].fk.slice(), hd: pieces[0].hd.slice(), low: pieces[0].low.slice(), plantL: pieces[0].plantL.slice(), plantR: pieces[0].plantR.slice() };
  for (let k = 1; k < pieces.length; k++) {
    const P = pieces[k], s = segs[k], m = Math.max(1, Math.round((s.blend ?? 0.1) * fps));
    const iA = J.fk.length - 1 - m;
    const point = (fr) => { setFK(fr); return s.align === 'hips' || !s.align ? wp(B.Hips) : wp(B[s.align]); };
    const d = point(J.fk[iA]).sub(point(P.fk[0])); d.y = 0;
    const fk = P.fk.map((fr) => shiftFrame(fr, d));
    for (let i = 0; i <= m; i++) {
      const w = smooth01(0, 1, i / m), a = J.fk[iA + i], b = fk[i];
      for (const q of Object.keys(a.q)) a.q[q].slerp(b.q[q], w);
      a.hips.lerp(b.hips, w);
      J.hd[iA + i] += (P.hd[i] - J.hd[iA + i]) * w;
      J.low[iA + i] += (P.low[i] - J.low[iA + i]) * w;
      if (w >= 0.5) { J.plantL[iA + i] = P.plantL[i]; J.plantR[iA + i] = P.plantR[i]; }
    }
    J.fk.push(...fk.slice(m + 1)); J.hd.push(...P.hd.slice(m + 1)); J.low.push(...P.low.slice(m + 1));
    J.plantL.push(...P.plantL.slice(m + 1)); J.plantR.push(...P.plantR.slice(m + 1));
  }
  return J;
}

/**
 * One move: its pieces retargeted and joined, then corrected (the ground, in place, the loop, the feet, the hands) and
 * measured, frame by frame.
 */
async function bakeEntry(e) {
  const fps = e.fps || 30;
  const pieces = [];
  for (const s of e.segs) pieces.push(await bakePiece(s, fps));
  const J = joinPieces(pieces, e.segs, fps);
  const fk = J.fk, n = fk.length - 1;

  // THE GROUND: his lower ankle as high above his flat-foot height as the source's above its own (smoothed)
  const dy = fk.map((fr, f) => { setFK(fr); return ANKLE_Y + J.low[f] - Math.min(wp(B.LeftFoot).y, wp(B.RightFoot).y); });
  const dys = smoothSeq(dy, 1.5);
  for (let f = 0; f <= n; f++) fk[f] = shiftFrame(fk[f], new THREE.Vector3(0, dys[f], 0));
  // IN PLACE: a locomotion loop's travel taken out (the game moves him), over his rest spot
  if (e.inPlace) {
    setFK(fk[0]); const p0 = wp(B.Hips);
    setFK(fk[n]); const pN = wp(B.Hips);
    for (let f = 0; f <= n; f++) {
      const d = pN.clone().sub(p0).multiplyScalar(f / n).add(p0).sub(solver.restHips).negate();
      d.y = 0;
      fk[f] = shiftFrame(fk[f], d);
    }
  }
  // A LOOP CLOSED: its last frames eased onto its first
  if (e.loop && (e.close ?? 0.25) > 0) {
    const K = Math.min(Math.round(fps * (e.close ?? 0.25)), Math.floor(n / 3));
    for (let i = 0; i < K; i++) {
      const f = n - K + 1 + i, w = smooth01(0, 1, (i + 1) / K);
      for (const k of Object.keys(B)) fk[f].q[k].slerp(fk[0].q[k], w);
      fk[f].hips.lerp(fk[0].hips, w);
    }
  }

  // BOTH HANDS ON THE HANDLE: where the source's palms are together (smoothed over ~0.07 s)
  const lw = smoothSeq(J.hd.map((d) => 1 - smooth01(TWO[0], TWO[1], d)), fps / 15).map((v) => (v < 0.002 ? 0 : Math.min(1, v)));
  if (e.loop) lw[n] = lw[0];

  // THE FEET: each planted run locked where the foot stands at its middle (flat, at his ankle height); in place: the
  // height only
  const anchors = { l: new Array(n + 1).fill(null), r: new Array(n + 1).fill(null) };
  const heightOnly = e.plant === 'height';
  for (const [side, plant] of [['l', J.plantL], ['r', J.plantR]]) {
    const foot = side === 'l' ? B.LeftFoot : B.RightFoot;
    for (let i = 0; i <= n;) {
      let j = i; while (j <= n && plant[j] === plant[i]) j++;
      if (plant[i]) {
        setFK(fk[Math.floor((i + j - 1) / 2)]);
        const at = wp(foot); at.y = ANKLE_Y;
        const ramp = Math.max(1, Math.round(fps * 0.1));
        for (let f = Math.max(0, i - ramp); f <= Math.min(n, j - 1 + ramp); f++) {
          const w = f < i ? smooth01(i - ramp - 1, i, f) : f > j - 1 ? 1 - smooth01(j - 1, j + ramp, f) : 1;
          if (!anchors[side][f] || anchors[side][f].w < w) anchors[side][f] = { at: heightOnly ? null : at.clone(), w };
        }
      }
      i = j;
    }
  }
  const legIK = (side, a) => {
    const S2 = side === 'l' ? 'Left' : 'Right';
    const up = B[`${S2}UpLeg`], lo = B[`${S2}Leg`], ft = B[`${S2}Foot`], toe = B[`${S2}ToeBase`];
    const footQ = wq(ft), toeQ = toe ? wq(toe) : null;
    const hip = wp(up), knee = wp(lo), ank = wp(ft);
    const mid = hip.clone().add(ank).multiplyScalar(0.5), pole = knee.clone().sub(mid);
    if (pole.lengthSq() < 1e-8) pole.set(0, 0, 1);
    const goal = a.at ? a.at.clone() : new THREE.Vector3(ank.x, ANKLE_Y, ank.z);
    solveArmIKPole(up, lo, ft, ank.clone().lerp(goal, a.w), pole.normalize());
    solver.setWorld(ft, footQ.clone().slerp(flatOn(`${S2}Foot`, footQ), a.w));
    if (toe) solver.setWorld(toe, toeQ.clone().slerp(flatOn(`${S2}ToeBase`, toeQ), a.w));
  };

  // EVERY FRAME: the feet, the fingers, the hold (twice: the off fist's roll about the handle smoothed between)
  const hold = solver.hold;
  const chestQ = new THREE.Quaternion();
  const solveFrame = (f, force, push) => {
    setFK(fk[f]);
    if (anchors.l[f]) legIK('l', anchors.l[f]);
    if (anchors.r[f]) legIK('r', anchors.r[f]);
    for (const k of fingerNames) B[k].quaternion.copy(k.startsWith('Right') ? solver.fist[k] : solver.open[k].clone().slerp(solver.fist[k], lw[f]));
    rig.armature.updateMatrixWorld(true);
    // the sword carried out of his armour (see CLEARANCE below)
    if (push && push.lengthSq() > 1e-12) carry(push);
    protract(f);
    return hold2(f, force);
  };
  /**
   * The off clavicle turned toward the handle (about its own joint, at most `PROTRACT` deg) until the arm reaches its
   * grip within comfort: reaching across his wide chest the shoulder comes forward, as anyone's does - else the hold
   * would pull the sword in against his body.
   */
  const PROTRACT = +(opt('protract') || 24) * D;
  const protract = (f) => {
    const sh = B.LeftShoulder, arm = B.LeftArm;
    if (!sh || !arm || lw[f] < 0.001) return;
    solver.weapon.socket.updateMatrixWorld(true);
    const target = solver.weapon.point(solver.weapon.grip.secondary, new THREE.Vector3());
    let used = 0;
    for (let it = 0; it < 4; it++) {
      const S0 = wp(arm), C0 = wp(sh);
      if (S0.distanceTo(target) / solver.lenL <= 0.9 || used >= PROTRACT - 1e-4) break;
      const full = new THREE.Quaternion().setFromUnitVectors(S0.clone().sub(C0).normalize(), target.clone().sub(C0).normalize());
      const a = 2 * Math.acos(Math.min(1, Math.abs(full.w))), step = Math.min(a, PROTRACT - used, 8 * D);
      if (step < 1e-4) break;
      solver.setWorld(sh, new THREE.Quaternion().slerp(full, (step / a) * lw[f]).multiply(wq(sh)));
      used += step;
      rig.armature.updateMatrixWorld(true);
    }
  };
  /** The off hand onto the handle (the source's elbow, a forced roll or the most natural one). */
  const hold2 = (f, force) => {
    let held = null;
    const rec = {};
    if (lw[f] > 0.001) {
      // the off elbow bent the way the source bends it (the pole in the chest's frame, as holdTwoHanded takes it)
      const S0 = wp(B.LeftArm), E = wp(B.LeftForeArm), W = wp(B.LeftHand);
      const line = W.clone().sub(S0), u = line.lengthSq() > 1e-9 ? line.clone().normalize() : new THREE.Vector3(0, -1, 0);
      const pole = E.clone().sub(S0).sub(u.clone().multiplyScalar(E.clone().sub(S0).dot(u)));
      const savedPole = hold.pole, savedComfort = hold.comfort;
      if (pole.lengthSq() > 1e-6) hold.pole = pole.normalize().applyQuaternion(wq(B.Spine2 || B.Spine1, chestQ).invert()).toArray();
      // a hand letting go of the handle (or taking it) never drags the sword after it: its reach grows as it lets go
      hold.comfort = { lead: savedComfort.lead, off: savedComfort.off + (1 - lw[f]) * 0.8 };
      hold.ik = { swing: rec, ...(force ? { force } : {}) };
      solver.weapon.socket.updateMatrixWorld(true);
      held = holdTwoHanded(solver.weapon, B, lw[f], hold);
      hold.ik = undefined; hold.pole = savedPole; hold.comfort = savedComfort;
    }
    rig.armature.updateMatrixWorld(true);
    return { held, rec };
  };
  // CLEARANCE: his armour is far bulkier than the X Bot (the thighs, the pauldrons): where the sword (pommel, guard,
  // blade) would pass into his body, both hands carry it out of the armour along the surface it meets - the lead hand
  // moved by arm IK (its rotation kept: the swing's angle is the clip's), the off hand re-gripping - until it is
  // `MARGIN` clear; the offsets are spread over their neighbours and smoothed (no jerk)
  const MARGIN = +(opt('margin') || 0.012), PUSH_MAX = +(opt('pushMax') || 0.035), pushes = new Array(n + 1).fill(null);
  const childOf = new Map(rig.list.map((b, i) => [i, b.children.find((c) => c.isBone) || null]));
  const boneIndex = (j) => { const i = clearSet[j], { joints, weights } = rig.mesh; let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (weights[i * 4 + k] > bw) { bw = weights[i * 4 + k]; best = joints[i * 4 + k]; } return best; };
  /** The way out of his body at a clearance contact: away from the axis of the bone the body point follows. */
  const outward = (c) => {
    const bp = new THREE.Vector3().fromArray(c.bp), bi = boneIndex(c.bj), b0 = wp(rig.list[bi]), ch = childOf.get(bi);
    const b1 = ch ? wp(ch) : b0.clone();
    const ab = b1.clone().sub(b0), t = ab.lengthSq() > 1e-9 ? Math.max(0, Math.min(1, bp.clone().sub(b0).dot(ab) / ab.lengthSq())) : 0;
    const nrm = bp.clone().sub(b0.addScaledVector(ab, t));
    if (nrm.lengthSq() < 1e-8 && c.sp) nrm.copy(new THREE.Vector3().fromArray(c.sp).sub(bp));
    return nrm.lengthSq() > 1e-10 ? nrm.normalize() : new THREE.Vector3(0, 0, 1);
  };
  /** Carry the sword by `d` (world): the lead hand moved by arm IK with its rotation kept. */
  const carry = (d) => {
    const hq = wq(B.RightHand), S0 = wp(B.RightArm), E = wp(B.RightForeArm), W = wp(B.RightHand);
    const line = W.clone().sub(S0).normalize(), pole = E.clone().sub(S0); pole.addScaledVector(line, -pole.dot(line));
    solveArmIKPole(B.RightArm, B.RightForeArm, B.RightHand, W.add(d), pole.lengthSq() > 1e-8 ? pole.normalize() : new THREE.Vector3(0, -1, 0));
    solver.setWorld(B.RightHand, hq);
    rig.armature.updateMatrixWorld(true);
  };
  const rolls = [];
  for (let f = 0; f <= n; f++) rolls.push(solveFrame(f).rec.offRoll ?? null);
  // the off fist's roll about the handle, unwrapped along each two-handed run and smoothed (no flip between frames)
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const un = rolls.slice();
  for (let f = 1; f <= n; f++) if (un[f] != null && un[f - 1] != null) un[f] = un[f - 1] + wrap(un[f] - un[f - 1]);
  const sm = un.map((v, f) => {
    if (v == null) return null;
    let s = 0, w = 0;
    for (let d = -4; d <= 4; d++) { const g = f + d; if (g < 0 || g > n || un[g] == null) continue; const ww = Math.exp(-(d * d) / (2 * 1.5 * 1.5)); s += un[g] * ww; w += ww; }
    return s / w;
  });
  const forceAt = (f) => (sm[f] != null ? { offRoll: sm[f] } : null);
  if (!opt('noClear')) {
    for (let f = 0; f <= n; f++) {
      solveFrame(f, forceAt(f));
      skinSubset(rig, clearSet, clearPts); // (the body: the clearance set has no arms - only the sword moves below)
      let c = swordClearance(solver, clearPts, clearSet.length);
      if (c.min >= MARGIN) continue;
      const total = new THREE.Vector3();
      for (let it = 0; it < 4 && c.min < MARGIN; it++) {
        const d = outward(c).multiplyScalar((MARGIN - c.min) * 1.15 + 0.002);
        total.add(d);
        if (total.length() > PUSH_MAX) total.setLength(PUSH_MAX); // (a graze is cleared; the clip's hands stay the clip's)
        solveFrame(f, forceAt(f), total);
        c = swordClearance(solver, clearPts, clearSet.length);
      }
      pushes[f] = total;
    }
  }
  // spread (each frame takes the largest push within +-2 frames) and smoothed (sigma 1.5 frames)
  const spread = pushes.map((_, f) => { let b = null; for (let d = -2; d <= 2; d++) { const v = pushes[f + d]; if (v && (!b || v.length() > b.length())) b = v; } return b; });
  const pushS = spread.map((_, f) => {
    const acc = new THREE.Vector3(); let w = 0, any = false;
    for (let d = -4; d <= 4; d++) {
      const g = f + d; if (g < 0 || g > n) continue;
      const ww = Math.exp(-(d * d) / (2 * 1.5 * 1.5)); w += ww;
      if (spread[g]) { acc.addScaledVector(spread[g], ww); any = true; }
    }
    return any ? acc.divideScalar(w) : null;
  });

  const frames = [], metrics = [], blades = [], feet = [];
  const wrist = (side, rest) => {
    const fdir = wp(B[`${side}Hand`]).sub(wp(B[`${side}ForeArm`])).normalize();
    const h = rest.aH.clone().applyQuaternion(wq(B[`${side}Hand`])).normalize();
    return Math.acos(Math.max(-1, Math.min(1, fdir.dot(h)))) / D;
  };
  const elbow = (side) => wp(B[`${side}Arm`]).sub(wp(B[`${side}ForeArm`])).normalize().angleTo(wp(B[`${side}Hand`]).sub(wp(B[`${side}ForeArm`])).normalize()) / D;
  for (let f = 0; f <= n; f++) {
    const { held } = solveFrame(f, forceAt(f), pushS[f]);
    const q = {};
    for (const k of solver.names) q[k] = B[k].quaternion.toArray();
    frames.push({ t: f / fps, q, hips: B.Hips.position.toArray() });
    skinSubset(rig, clearSet, clearPts);
    const c = swordClearance(solver, clearPts, clearSet.length);
    const bl = solver.blade();
    const sec = solver.weapon.point(solver.grip.secondary, new THREE.Vector3());
    metrics.push({
      t: f / fps, lw: lw[f], shift: held ? held.shift : 0, push: pushS[f] ? pushS[f].length() : 0,
      reachR: wp(B.RightArm).distanceTo(wp(B.RightHand)) / solver.lenR, reachL: wp(B.LeftArm).distanceTo(wp(B.LeftHand)) / solver.lenL,
      bendR: wrist('Right', solver.restR), bendL: wrist('Left', solver.restL), elbowR: elbow('Right'), elbowL: elbow('Left'),
      offGrip: lw[f] > 0.999 ? B.LeftHand.localToWorld(solver.grip.off.centre.clone()).distanceTo(sec) : null,
      clear: c.min, part: `${c.part}/${boneOf(c.bj)}`, bladeLow: Math.min(bl.tip.y, bl.pommel.y),
      ankleL: wp(B.LeftFoot).y, ankleR: wp(B.RightFoot).y, plantL: !!anchors.l[f], plantR: !!anchors.r[f],
      slideL: anchors.l[f] && anchors.l[f].at && anchors.l[f].w > 0.999 ? wp(B.LeftFoot).distanceTo(anchors.l[f].at) : 0,
      slideR: anchors.r[f] && anchors.r[f].at && anchors.r[f].w > 0.999 ? wp(B.RightFoot).distanceTo(anchors.r[f].at) : 0,
    });
    blades.push({ tip: bl.tip.clone(), base: bl.base.clone(), hips: wp(B.Hips) });
    feet.push({ l: wp(B.LeftToeBase || B.LeftFoot), r: wp(B.RightToeBase || B.RightFoot) });
  }
  return { name: e.name, fps, duration: n / fps, frames, metrics, blades, feet, entry: e, legScale: pieces[0].legScale };
}

/** The worst of each measurement over a baked clip. */
function summarise(b) {
  const M = b.metrics, mx = (k) => Math.max(...M.map((m) => m[k] ?? -Infinity)), mn = (k) => Math.min(...M.map((m) => m[k] ?? Infinity));
  const at = (k, f) => M.reduce((a, m) => (f(m[k], a.v) ? { v: m[k], t: m.t } : a), { v: M[0][k], t: 0 }).t;
  return {
    frames: M.length, twoHanded: +(M.filter((m) => m.lw > 0.5).length / M.length).toFixed(2),
    bendR: +mx('bendR').toFixed(0), bendL: +Math.max(0, ...M.filter((m) => m.lw > 0.5).map((m) => m.bendL)).toFixed(0),
    reachR: +mx('reachR').toFixed(3), reachL: +mx('reachL').toFixed(3),
    offGrip: +Math.max(0, ...M.map((m) => m.offGrip ?? 0)).toFixed(3), shift: +mx('shift').toFixed(3),
    clear: +mn('clear').toFixed(3), clearAt: +at('clear', (v, a) => v < a).toFixed(2), bladeLow: +mn('bladeLow').toFixed(3),
    ankleLow: +Math.min(mn('ankleL'), mn('ankleR')).toFixed(3), slide: +Math.max(mx('slideL'), mx('slideR')).toFixed(3),
    push: +mx('push').toFixed(3),
  };
}

/** The blows' timing in game units: the blade tip's speed and where it is (his root frame), the feet's reach. */
function timing(b) {
  const rows = [], k = GAME, hz = b.blades[0].hips;
  for (let f = 1; f < b.blades.length; f++) {
    const v = b.blades[f].tip.distanceTo(b.blades[f - 1].tip) * b.fps * k;
    const tp = b.blades[f].tip, ft = b.feet[f];
    rows.push({ t: +b.frames[f].t.toFixed(3), v: +v.toFixed(1), tip: [(tp.x - hz.x) * k, tp.y * k, (tp.z - hz.z) * k].map((x) => +x.toFixed(2)),
      footR: [(ft.r.x - hz.x) * k, ft.r.y * k, (ft.r.z - hz.z) * k].map((x) => +x.toFixed(2)), footL: [(ft.l.x - hz.x) * k, ft.l.y * k, (ft.l.z - hz.z) * k].map((x) => +x.toFixed(2)),
      hips: [(b.blades[f].hips.x - hz.x) * k, (b.blades[f].hips.z - hz.z) * k].map((x) => +x.toFixed(2)) });
  }
  return rows;
}

/**
 * A transition's ends matched to the clips it joins (`match: [from, to]`, clip names): its hips eased linearly over the
 * clip so that its first frame stands where `from` begins and its last where `to` begins (the takes differ by a few
 * cm; nothing slides when they cross-fade). Both must be baked earlier in the list.
 */
function matchEnds(b, byName) {
  const [a, z] = b.entry.match.map((n) => byName[n]);
  if (!a || !z) throw new Error(`${b.name}: match ${b.entry.match} needs those clips baked first`);
  const n = b.frames.length - 1, h0 = b.frames[0].hips, h1 = b.frames[n].hips, s0 = a.frames[0].hips, s1 = z.frames[0].hips;
  b.frames.forEach((f, i) => {
    const w = n ? i / n : 0;
    f.hips[0] += (s0[0] - h0[0]) * (1 - w) + (s1[0] - h1[0]) * w;
    f.hips[2] += (s0[2] - h0[2]) * (1 - w) + (s1[2] - h1[2]) * w;
  });
}

const entries = PACK.filter((e) => !only || only.includes(e.name) || PACK.some((o) => o.match && only.includes(o.name) && o.match.includes(e.name)));
const byName = {};
const sword = sheets ? await loadSwordMesh() : null;
const colours = sheets ? bodyColours(rig) : null, indices = sheets ? bodyIndices(rig) : null;
const baked = [], report = {};
for (const e of entries) {
  const b = await bakeEntry(e);
  byName[b.name] = b;
  if (e.match) matchEnds(b, byName);
  if (only && !only.includes(e.name)) continue; // (baked only as another clip's reference)
  baked.push(b);
  const sum = summarise(b);
  report[b.name] = { duration: +b.duration.toFixed(3), ...sum, timing: timing(b) };
  console.log(`${b.name} (${b.duration.toFixed(2)} s, ${b.frames.length} frames @${b.fps}): ${JSON.stringify(sum)}`);
  if (listFrames === b.name || listFrames === 'all') {
    for (const m of b.metrics) console.log(`   ${m.t.toFixed(3)} lw ${m.lw.toFixed(2)} bend ${m.bendR.toFixed(0).padStart(3)} ${m.bendL.toFixed(0).padStart(3)} reach ${m.reachR.toFixed(2)} ${m.reachL.toFixed(2)} elb ${m.elbowR.toFixed(0)}/${m.elbowL.toFixed(0)} grip ${m.offGrip == null ? '  -  ' : m.offGrip.toFixed(3)} shift ${m.shift.toFixed(3)} push ${m.push.toFixed(3)} clear ${m.clear.toFixed(3)} ${m.part} blade-low ${m.bladeLow.toFixed(2)} ankles ${m.ankleL.toFixed(3)} ${m.ankleR.toFixed(3)}${m.plantL ? ' L' : ''}${m.plantR ? ' R' : ''}`);
  }
  if (args.includes('--timing')) for (const r of report[b.name].timing) console.log(`   T ${b.name} ${r.t.toFixed(3)} tip ${String(r.v).padStart(5)} m/s at ${r.tip} | foot R ${r.footR} L ${r.footL} | hips ${r.hips}`);
  if (sheets) {
    const nT = +(opt('cells') || 8), size = +(opt('size') || 210), dist = +(opt('dist') || 6.4);
    const times = opt('at') ? opt('at').split(',').map(Number) : e.sheet || Array.from({ length: nT }, (_, i) => (b.duration * i) / (nT - 1));
    const views = (opt('views') || '3q,left,front').split(',');
    const cells = [];
    for (const v of views) {
      for (const t of times) {
        const fr = b.frames[Math.min(b.frames.length - 1, Math.round(t * b.fps))];
        for (const k of solver.names) B[k].quaternion.fromArray(fr.q[k]);
        B.Hips.position.fromArray(fr.hips);
        rig.armature.updateMatrixWorld(true);
        const hx = wp(B.Hips);
        cells.push({ img: renderPose({ rig, solver, sword, colours, indices, view: v, size, dist, centre: [hx.x, 1.05, hx.z + 0.2] }), label: `${t.toFixed(2)}s ${v}` });
      }
    }
    await contactSheet(cells, times.length, `${sheets}/${b.name}${opt('suffix') || ''}.jpg`, { title: `${b.name} (${b.duration.toFixed(2)} s) <- ${e.segs.map((s) => `${s.src} [${s.from ?? 0}-${s.to ?? 'end'}]`).join(' + ')}` });
  }
}
if (reportFile) writeFileSync(reportFile, JSON.stringify(report, null, 1));

// THE CARRIER: his rig (mesh, skin, rest pose - the file the clips were baked on) with only the baked clips
if (out) {
  const io = await gltfIO();
  const doc = await io.read(rigFile);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  const buffer = root.listBuffers()[0];
  const nodes = new Map(root.listNodes().map((nd) => [shortName(sanitize(nd.getName())), nd]));
  for (const b of baked) {
    const anim = doc.createAnimation(b.name);
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(b.frames.map((f) => f.t))).setBuffer(buffer);
    const channel = (node, path, vals, size) => {
      const output = doc.createAccessor().setType(size === 4 ? 'VEC4' : 'VEC3').setArray(vals).setBuffer(buffer);
      const smp = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
    };
    for (const nm of solver.names) {
      const node = nodes.get(nm);
      if (!node) throw new Error(`no node for bone ${nm}`);
      const vals = new Float32Array(b.frames.length * 4);
      let prev = null;
      b.frames.forEach((f, i) => {
        let q = f.q[nm];
        if (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0) q = q.map((v) => -v);
        vals.set(q, i * 4);
        prev = q;
      });
      channel(node, 'rotation', vals, 4);
    }
    channel(nodes.get('Hips'), 'translation', new Float32Array(b.frames.flatMap((f) => f.hips)), 3);
  }
  for (const ext of root.listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.dispose();
  await doc.transform(prune());
  await io.write(out, doc);
  console.log(`carrier ${out}: ${baked.map((b) => `${b.name} (${b.duration.toFixed(2)}s)`).join(', ')}`);
}
