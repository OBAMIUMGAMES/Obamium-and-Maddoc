#!/usr/bin/env node
/**
 * THE TRAVERSAL BAKE: every clip of the catalogue (tools/traversal/catalogue.mjs) retargeted onto one playable fighter
 * through its bone map (tools/traversal/bonemaps/<id>.json, tools/traversal/retarget.mjs), lined up with the ground,
 * the ledge or the wall it was captured against, and written into the runtime asset assets/models/traversal/<id>.glb -
 * the clips alone (no mesh, no skin, no texture: they play on the fighter's own model), with their metadata.
 *
 *   node tools/traversal/bake.mjs <id> --src <converted_dir> [--out assets/models/traversal/<id>.glb]
 *     [--sheets <dir>] [--clips TR_Walk,TR_Hang] [--report <file.json>] [--frames 8]
 *
 * <converted_dir>: tools/traversal/convert.py's output (one GLB per FBX of assets/source/traversal/animations.zip).
 *
 * Per clip and per frame:
 *  1. RETARGET: rotations only (no bone moved along or scaled), the hips' travel scaled by the legs' ratio;
 *  2. ALIGN, by what the body rests on (the catalogue's `root`):
 *     - GROUND: the fighter's lowest skinned vertex put as high above the floor as the source's sole is above its own
 *       (the source's sole: heel, ball and toe points carried by its foot bones; hands, knees, elbows, hips, back
 *       and head as spheres) times the legs' ratio - the feet meet the floor whatever the armour's shape;
 *     - LEDGE / WALL: the fighter's wrists put where the source's are (mapped into the fighter's frame): the hands on
 *       the ledge or the holds, the body hanging below them by its own proportions;
 *     - a clip from one to the other (jumping up to a ledge, pulling up over it, letting go) is blended between the
 *       two by the body's progress;
 *  3. ROOT: the character's position under the body (on the floor, at the lowest point in the air, under a hanging
 *     body, at the water's surface) - in place for loops (the controller moves the character; the travel per second
 *     is stored as the clip's speed), a stored curve for one-shots (root motion the controller adapts or ignores);
 *  4. LOOPS closed (the last frames eased onto the first), HELD POSES breathing.
 *
 * The metadata (glTF root extras -> GLTFLoader's gltf.userData.traversal): per clip its duration, events (takeoff,
 * land, grab, release ...), air interval, root curve, speed, and where the ledge, the wall or the water's surface lie
 * in the clip's frame - the runtime lines each clip up with the real geometry from these. Rig units (the model's own:
 * the runtime multiplies by the fighter's scale, cfg.height / cfg.sourceHeight).
 */
import * as THREE from 'three';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resample, dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { loadRig, gltfIO, sanitize, shortName } from '../greatsword/rig.mjs';
import { loadSource } from '../greatsword/retarget.mjs';
import { skinSubset } from '../greatsword/optimize.mjs';
import { bodyColours, bodyIndices } from '../greatsword/preview.mjs';
import { render, contactSheet } from '../greatsword/raster.mjs';
import { createRetarget } from './retarget.mjs';
import { CLIPS } from './catalogue.mjs';

const args = process.argv.slice(2);
const opt = (name, d = null) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : d; };
const id = args[0];
const srcDir = opt('src');
if (!id || !srcDir) { console.error('usage: node tools/traversal/bake.mjs <id> --src <converted_dir> [--out <glb>] [--sheets <dir>] [--clips a,b] [--report <json>]'); process.exit(1); }
const out = opt('out'), sheets = opt('sheets'), reportFile = opt('report');
const only = opt('clips') ? opt('clips').split(',') : null;
const nFrames = +(opt('frames') || 8);
if (sheets) mkdirSync(sheets, { recursive: true });

const map = JSON.parse(readFileSync(`tools/traversal/bonemaps/${id}.json`, 'utf8'));
const rig = await loadRig(map.rig);
const B = rig.bones;
if (B.Hips.parent !== rig.armature) throw new Error(`${id}: the hips are not the skeleton's root`);

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const wp = (b, o = new THREE.Vector3()) => b.getWorldPosition(o);
const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion());
const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
const r4 = (v) => Math.round(v * 1e4) / 1e4;

// the fighter's body for the ground check (every 2nd vertex) and its lower body (the wall check)
const dominant = (i) => { let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (rig.mesh.weights[i * 4 + k] > bw) { bw = rig.mesh.weights[i * 4 + k]; best = rig.mesh.joints[i * 4 + k]; } return rig.list[best].name; };
const bodySet = Int32Array.from({ length: Math.floor(rig.mesh.count / 2) }, (_, i) => i * 2);
const bodyPts = new Float32Array(bodySet.length * 3);
const legSet = Int32Array.from([...bodySet].filter((i) => /(UpLeg|Leg|Foot|Toe)/.test(dominant(i))));
const legPts = new Float32Array(legSet.length * 3);
const handSet = Int32Array.from([...bodySet].filter((i) => /(Hand)/.test(dominant(i))));
const handPts = new Float32Array(handSet.length * 3);
const lowest = () => { skinSubset(rig, bodySet, bodyPts); let lo = Infinity; for (let i = 1; i < bodyPts.length; i += 3) if (bodyPts[i] < lo) lo = bodyPts[i]; return lo; };
rig.rest();
const bindLow = lowest(), bindHigh = (() => { let hi = -Infinity; for (let i = 1; i < bodyPts.length; i += 3) hi = Math.max(hi, bodyPts[i]); return hi; })();

// --- the source: posing, its sole, its hands -----------------------------------------------------------------------
const sources = {};
async function source(name) {
  if (!sources[name]) {
    const src = await loadSource(`${srcDir}/${name}.glb`);
    const rt = createRetarget(src, rig, map);
    sources[name] = { src, rt, sole: solePoints(src) };
  }
  return sources[name];
}

/**
 * Points of the source's body that can touch the floor, carried by its bones (measured at its bind, standing on
 * y 0): each foot's heel, ankle, ball and toe tip on the sole; the hands, knees, elbows, shoulders, hips, back and head
 * as spheres of the Y Bot's girth.
 */
function solePoints(src) {
  src.rest();
  const S = src.bones, pts = [];
  const add = (bone, world, r = 0) => { const b = S[bone]; if (!b) return; pts.push({ b, local: world.clone().applyMatrix4(b.matrixWorld.clone().invert()), r }); };
  for (const side of ['Left', 'Right']) {
    const ank = wp(S[`${side}Foot`]), ball = wp(S[`${side}ToeBase`]), tip = wp(S[`${side}Toe_End`]);
    add(`${side}Foot`, new THREE.Vector3(ank.x, 0, ank.z - 0.055));
    add(`${side}Foot`, new THREE.Vector3(ank.x, 0, ank.z));
    add(`${side}ToeBase`, new THREE.Vector3(ball.x, 0, ball.z));
    add(`${side}ToeBase`, new THREE.Vector3(tip.x, 0, tip.z + 0.015));
    add(`${side}Hand`, wp(S[`${side}Hand`]), 0.035);
    add(`${side}HandMiddle2`, wp(S[`${side}HandMiddle2`]), 0.015);
    add(`${side}Leg`, wp(S[`${side}Leg`]), 0.06);
    add(`${side}ForeArm`, wp(S[`${side}ForeArm`]), 0.045);
    add(`${side}Arm`, wp(S[`${side}Arm`]), 0.06);
  }
  add('Hips', wp(S.Hips), 0.11); add('Spine1', wp(S.Spine1), 0.12); add('Spine2', wp(S.Spine2), 0.12);
  add('Head', wp(S.Head), 0.1); add('HeadTop_End', wp(S.HeadTop_End), 0.03);
  return pts;
}
const soleLow = (pts) => { let lo = Infinity; for (const p of pts) lo = Math.min(lo, _v.copy(p.local).applyMatrix4(p.b.matrixWorld).y - p.r); return lo; };

/** Gaussian smoothing of a numeric sequence (sigma in samples; wrap for loops, clamped ends otherwise). */
function smooth(a, sigma, wrap = false) {
  if (sigma <= 0) return a.slice();
  const n = a.length, R = Math.ceil(sigma * 3), w = [];
  for (let k = -R; k <= R; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  return a.map((_, i) => {
    let s = 0, ws = 0;
    for (let k = -R; k <= R; k++) {
      let j = i + k;
      if (wrap) j = ((j % (n - 1)) + (n - 1)) % (n - 1); else j = Math.min(n - 1, Math.max(0, j));
      s += a[j] * w[k + R]; ws += w[k + R];
    }
    return s / ws;
  });
}
const smoothVec = (arr, sigma, wrap) => { const xs = smooth(arr.map((v) => v.x), sigma, wrap), ys = smooth(arr.map((v) => v.y), sigma, wrap), zs = smooth(arr.map((v) => v.z), sigma, wrap); return arr.map((_, i) => new THREE.Vector3(xs[i], ys[i], zs[i])); };
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const s01 = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

const WALL = new Set(['hang', 'climb']);

/** Bake one catalogue entry: frames (local rotations, hips relative to the root), the root curve, the metadata. */
async function bakeClip(name, e) {
  const { src, rt, sole } = await source(e.src);
  const L = rt.legScale;
  // THE MAPPING of the source's scene into the fighter's: scaled by the legs' ratio about the floor, the hips' bind
  // over the hips' bind
  src.rest();
  const sh = wp(src.bones.Hips), th = rt.restHips;
  const M = (p, mirror) => new THREE.Vector3((mirror ? -p.x : p.x) * L + (th.x - sh.x * L), p.y * L, p.z * L + (th.z - sh.z * L));
  const from = e.from ?? 0, to = e.to ?? src.duration;
  const pose = e.mode === 'pose';
  const fps = pose ? 10 : e.fps;
  const n = e.handsOnly ? 1 : pose ? Math.max(2, Math.round(e.period * fps)) : Math.max(2, Math.round((to - from) * fps));
  const dur = n / fps;
  const srcT = (f) => (pose ? e.at : e.reverse ? to - ((to - from) * f) / n : from + ((to - from) * f) / n);
  const clipT = (ts) => (e.reverse ? (to - ts) / (to - from) : (ts - from) / (to - from)) * dur;
  const mirror = !!e.mirror;

  // 1. RETARGET, and what the alignment needs
  const fr = [];
  for (let f = 0; f <= n; f++) {
    rt.frame(Math.min(Math.max(srcT(f), 0), src.duration), mirror);
    const S = src.bones;
    const q = {};
    for (const b of rt.driven) q[b] = B[b].quaternion.clone();
    const sLow = soleLow(sole);
    fr.push({
      q, hips: wp(B.Hips), low: lowest(),
      wrist: mid(wp(B.LeftHand), wp(B.RightHand)),
      sLow,
      sWrist: M(mid(wp(S.LeftHand), wp(S.RightHand)), mirror),
      sKnuck: M(mid(wp(S.LeftHandMiddle1), wp(S.RightHandMiddle1)), mirror),
      sToeZ: Math.max(M(wp(S.LeftToe_End), mirror).z, M(wp(S.RightToe_End), mirror).z),
      sHips: M(wp(S.Hips), mirror),
      sWater: e.waterline ? M(wp(S[e.waterline.bone]), mirror).y + e.waterline.above * L : 0,
    });
  }
  if (pose) for (let f = 1; f <= n; f++) Object.assign(fr[f], fr[0], { q: fr[0].q });
  if (e.handsOnly) return { name, e, meta: { src: e.src, mode: 'pose', duration: r4(dur), fps, use: e.use, adapted: e.adapted, handsOnly: true }, frames: fr, root: fr.map(() => new THREE.Vector3()), n, fps, dur, qa: {}, rt, src, srcT, mirror, wallW: [] };

  // the air interval in clip time
  const airIn = e.air ? [clipT(e.air[0]), e.air[1] === null ? Infinity : clipT(e.air[1])].sort((a, b) => a - b) : null;
  const openAir = e.air && e.air[1] === null;
  const inAir = (f) => airIn && f / fps >= airIn[0] - 1e-6 && f / fps <= airIn[1] + 1e-6;

  // the wall families' weight per frame (1: hanging or climbing; 0: on the ground) - a transition's by the body's progress
  const fam = Array.isArray(e.root) ? e.root : [e.root, e.root];
  // a transition's progress from its first family to its second: the source's hips along their whole displacement
  // (never back), eased
  let prog = fr.map(() => 0);
  if (fam[0] !== fam[1]) {
    const d = fr[n].sHips.clone().sub(fr[0].sHips), dd = d.lengthSq();
    let run = 0;
    prog = fr.map((x) => s01(run = Math.max(run, Math.min(1, Math.max(0, x.sHips.clone().sub(fr[0].sHips).dot(d) / dd)))));
  }
  const wallW = fr.map((_, f) => (fam[0] === fam[1] ? (WALL.has(fam[0]) ? 1 : 0) : WALL.has(fam[0]) ? 1 - prog[f] : prog[f]));

  // 2. ALIGN
  const sig = 0.05 * fps;
  const dG = smooth(fr.map((x, f) => ((openAir && inAir(f)) ? x.sLow : Math.max(0, x.sLow)) * L - x.low), pose ? 0 : sig, e.mode === 'loop');
  let dH = fr.map((x) => new THREE.Vector3(0, x.sWrist.y - x.wrist.y, x.sWrist.z - x.wrist.z));
  if (e.mode === 'loop') { const m = new THREE.Vector3(0, mean(dH.map((v) => v.y)), mean(dH.map((v) => v.z))); dH = dH.map(() => m.clone()); }
  else if (!pose) dH = smoothVec(dH, 0.1 * fps, false);
  for (let f = 0; f <= n; f++) {
    const x = fr[f];
    const c = new THREE.Vector3(0, dG[f], 0).lerp(dH[f], wallW[f]);
    x.corr = c;
    x.hipsC = x.hips.clone().add(c);
    x.lowC = x.low + c.y;
    x.wristC = x.wrist.clone().add(c);
  }

  // 3. ROOT
  const loop = e.mode === 'loop', inPlace = e.inPlace || '';
  const H = fr.map((x) => x.hipsC);
  const drift = (axis, f) => H[0][axis] + ((H[n][axis] - H[0][axis]) * f) / n;
  const Hs = loop || pose ? H : smoothVec(H, 0.12 * fps, false);
  const lowS = smooth(fr.map((x) => x.lowC), pose ? 0 : 0.1 * fps, loop);
  // the floor a transition stands on at its ground end (the ledge's top after pulling up over it)
  const floorY = fam[0] === fam[1] ? 0 : fam[1] === 'ground' ? fr[n].lowC : fr[0].lowC;
  const rootY = (family, f) => {
    if (family === 'ground') return inAir(f) ? fr[f].lowC : floorY;
    if (family === 'air') return mean(fr.map((x) => x.lowC));
    if (family === 'water') return mean(fr.map((x) => x.sWater));
    // hang / climb: under the hanging body, at its lowest point
    if (loop && inPlace.includes('y')) { const k = mean(fr.map((x, g) => drift('y', g) - x.lowC)); return drift('y', f) - k; }
    if (loop) return mean(fr.map((x) => x.lowC));
    return lowS[f];
  };
  const root = fr.map((x, f) => {
    const p = new THREE.Vector3();
    for (const a of ['x', 'z']) p[a] = loop ? (inPlace.includes(a) ? drift(a, f) : mean(H.map((v) => v[a]))) : Hs[f][a];
    p.y = fam[0] === fam[1] ? rootY(fam[0], f) : rootY(fam[0], f) * (1 - prog[f]) + rootY(fam[1], f) * prog[f];
    return p;
  });
  // PULLED UP ONTO THE LEDGE IT HELD: the feet end on the ledge's top (the knuckles' height on it), not a few
  // centimetres in or above it - the difference eased in over the climb
  if (fam[0] === 'hang' && fam[1] === 'ground' && e.hangFrames && e.events && e.events.top !== undefined) {
    const hf = fr.filter((_, f) => srcT(f) <= e.hangFrames[1] + 1e-6);
    const ledge = mean(hf.map((x) => x.sKnuck.y)) + 0.02 * L, err = ledge - fr[n].lowC;
    for (let f = 0; f <= n; f++) { const k = err * prog[f]; fr[f].hipsC.y += k; fr[f].lowC += k; root[f].y += k; }
  }
  for (let f = 0; f <= n; f++) fr[f].rel = fr[f].hipsC.clone().sub(root[f]);

  // 4. A LOOP CLOSED: its last frames eased onto its first; A HELD POSE breathing (and a slide's shake)
  if (loop) {
    const K = Math.min(Math.round(fps * 0.2), Math.floor(n / 3));
    for (let i = 0; i < K; i++) {
      const f = n - K + 1 + i, w = s01((i + 1) / K);
      for (const b of rt.driven) fr[f].q[b] = fr[f].q[b].clone().slerp(fr[0].q[b], w);
      fr[f].rel = fr[f].rel.clone().lerp(fr[0].rel, w);
    }
  }
  if (pose) {
    for (let f = 0; f <= n; f++) {
      const ph = (2 * Math.PI * f) / n;
      fr[f] = { ...fr[f], q: { ...fr[0].q } };
      const breathe = [['Spine1', 0.006], ['Spine2', 0.009], ['Neck', -0.006]];
      if (e.jitter) breathe.push(['Hips', 0.01 * Math.sin(ph * 5)], ['Spine', 0.008 * Math.sin(ph * 7 + 1)]);
      for (const [b, amp] of breathe) {
        if (!fr[0].q[b]) continue;
        const a = e.jitter && (b === 'Hips' || b === 'Spine') ? amp : amp * Math.sin(ph);
        fr[f].q[b] = fr[0].q[b].clone().multiply(_q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a));
      }
      fr[f].rel = fr[0].rel.clone().add(new THREE.Vector3(0, (e.jitter ? 0.004 * Math.sin(ph * 6) : 0.003 * Math.sin(ph)) * L, 0));
    }
  }

  // FINGERS: the capture's tremor smoothed out (they curl and open as the source's do, without the noise)
  if (!pose) {
    for (const bn of rt.driven.filter((b) => /Hand(Thumb|Index|Middle|Ring|Pinky)/.test(b))) {
      const cs = [0, 1, 2, 3].map((k) => smooth(fr.map((x) => x.q[bn].toArray()[k]), 0.08 * fps, loop));
      fr.forEach((x, f) => { x.q[bn] = new THREE.Quaternion(cs[0][f], cs[1][f], cs[2][f], cs[3][f]).normalize(); });
    }
  }

  // THE METADATA
  const events = {};
  for (const [k, ts] of Object.entries(e.events || {})) events[k] = r4(clipT(ts));
  const meta = { src: e.src, range: [from, r4(to)], mode: e.mode, root: e.root, duration: r4(dur), fps, events };
  if (e.reverse) meta.reverse = true;
  if (mirror) meta.mirror = true;
  if (airIn) meta.air = [r4(airIn[0]), Number.isFinite(airIn[1]) ? r4(airIn[1]) : null];
  if (loop && e.speedAxis) { const a = e.speedAxis; meta.speed = r4(Math.abs(H[n][a] - H[0][a]) / dur); meta.axis = a; if (a === 'x') meta.dir = Math.sign(H[n][a] - H[0][a]); if (a === 'y') meta.dir = Math.sign(H[n][a] - H[0][a]); }
  if (e.mode === 'once') {
    const step = Math.max(1, Math.round(fps / 15)), p = [], t = [];
    for (let f = 0; f <= n; f += step) { t.push(r4(f / fps)); p.push(r4(root[f].x), r4(root[f].y), r4(root[f].z)); }
    if ((n % step) !== 0) { t.push(r4(n / fps)); p.push(r4(root[n].x), r4(root[n].y), r4(root[n].z)); }
    meta.rootCurve = { t, p };
  } else meta.rootAt = [r4(root[0].x), r4(root[0].y), r4(root[0].z)];
  if (e.waterline) meta.waterline = r4(root[0].y);
  // the ledge and the wall in the clip's frame (where the source's were: its knuckles on the ledge, its toes on the wall)
  const hangF = e.hangFrames ? fr.filter((_, f) => { const ts = srcT(f); return ts >= e.hangFrames[0] - 1e-6 && ts <= e.hangFrames[1] + 1e-6; })
    : (WALL.has(fam[0]) ? fr : []);
  const qa = {};
  if (hangF.length) {
    const climb = fam.includes('climb');
    meta.wall = r4(Math.max(...hangF.map((x) => x.sToeZ)));
    if (!climb) meta.ledge = r4(mean(hangF.map((x) => x.sKnuck.y)) + 0.02 * L);
    qa.knuckleZ = r4(mean(hangF.map((x) => x.sKnuck.z)));
    qa.handsToSource = r4(Math.max(...hangF.map((x) => x.wristC.clone().sub(x.sWrist).length())));
  }
  if (e.use) meta.use = e.use;
  if (e.adapted) meta.adapted = e.adapted;

  // QA: the feet on the floor where the source's are, the hands where the source's are, the feet clear of the wall
  const ground = fr.filter((x, f) => fam.includes('ground') && !inAir(f) && wallW[f] < 0.01 && (fam[0] === fam[1] || (fam[1] === 'ground' ? f >= n * 0.9 : f <= n * 0.1)));
  if (ground.length) { qa.floorMin = r4(Math.min(...ground.map((x) => x.lowC))); qa.floorMax = r4(Math.max(...ground.map((x, i) => x.lowC - Math.max(0, x.sLow) * L))); }
  if (fam[0] !== fam[1]) { qa.startLow = r4(fr[0].lowC); qa.endLow = r4(fr[n].lowC); }
  qa.L = r4(L);
  return { name, e, meta, frames: fr, root, n, fps, dur, qa, rt, src, srcT, mirror, wallW };
}

// --- bake every clip -------------------------------------------------------------------------------------------------
const names = Object.keys(CLIPS).filter((k) => !only || only.includes(k));
const baked = [];
const FINGER_BONE = /Hand(Thumb|Index|Middle|Ring|Pinky)/;
for (const name of names) {
  // a rig without fingers (Super Tahu) has no use for the fingers' rest pose: no clip, no metadata
  if (CLIPS[name].handsOnly && !Object.keys(map.bones).some((t) => FINGER_BONE.test(map.bones[t]))) { console.log(`${name.padEnd(13)} skipped: the rig has no fingers`); continue; }
  const b = await bakeClip(name, CLIPS[name]);
  baked.push(b);
  console.log(`${name.padEnd(13)} ${b.dur.toFixed(2)} s ${String(b.n + 1).padStart(3)} fr  ${JSON.stringify(b.meta.events)}${b.meta.speed ? ` speed ${b.meta.speed} ${b.meta.axis}` : ''}${b.meta.ledge !== undefined ? ` ledge ${b.meta.ledge}` : ''}${b.meta.wall !== undefined ? ` wall ${b.meta.wall}` : ''}${b.meta.waterline !== undefined ? ` water ${b.meta.waterline}` : ''}  qa ${JSON.stringify(b.qa)}`);
}

// --- contact sheets: the clip as the runtime plays it (the body at its root's place in the clip's frame) -------------
if (sheets) {
  const colours = bodyColours(rig), indices = bodyIndices(rig);
  const box = (x0, x1, y0, y1, z0, z1, c) => {
    const P = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
    const I = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2];
    return { positions: new Float32Array(P), indices: new Uint32Array(I), color: c };
  };
  for (const b of baked.filter((x) => !x.e.handsOnly)) {
    const cells = [];
    const N = Math.min(nFrames, b.n + 1);
    for (let i = 0; i < N; i++) {
      const f = Math.round((b.n * i) / Math.max(1, N - 1));
      const x = b.frames[f];
      rig.rest();
      for (const [bn, q] of Object.entries(x.q)) B[bn].quaternion.copy(q);
      B.Hips.position.copy(x.rel.clone().add(b.root[f]));
      rig.armature.updateMatrixWorld(true);
      const verts = rig.skinned();
      const meshes = [{ positions: verts, indices, color: colours, perVertex: true }];
      const m = b.meta;
      if (m.wall !== undefined) {
        const top = m.ledge !== undefined ? m.ledge : b.root[f].y + bindHigh * 1.6;
        meshes.push(box(-1.2, 1.2, -0.02, top, m.wall, m.wall + 0.6, [0.42, 0.40, 0.36]));
      }
      if (b.name === 'TR_Vault') meshes.push(box(-0.6, 0.6, 0, 0.8 * b.qa.L, 1.75 * b.qa.L, 2.25 * b.qa.L, [0.42, 0.40, 0.36]));
      if (b.name === 'TR_Dive') meshes.push(box(-1.5, 1.5, -0.03 * b.qa.L, -0.01, 2.9 * b.qa.L, 6 * b.qa.L, [0.25, 0.45, 0.7]));
      const hp = wp(B.Hips), c = [hp.x, hp.y * 0.6 + 0.35, hp.z], d = bindHigh * 2.9;
      const marks = [{ p: [b.root[f].x, b.root[f].y, b.root[f].z], c: [1, 0.85, 0.2], r: 3 }];
      const img = render(meshes, { eye: [c[0] + d, c[1] + 0.25, c[2]], target: c, fov: 34 }, { width: 200, height: 240, grid: true, gridY: 0, marks });
      cells.push({ img, label: `${(f / b.fps).toFixed(2)}s` });
    }
    await contactSheet(cells, N, `${sheets}/${id}-${b.name}.jpg`, { title: `${id} ${b.name} <- ${b.e.src}${b.e.reverse ? ' (reversed)' : ''}${b.e.mirror ? ' (mirrored)' : ''} ${b.dur.toFixed(2)} s` });
  }
  console.log('sheets ->', sheets);
}

// --- the runtime asset ------------------------------------------------------------------------------------------------
if (out) {
  await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('traversal');
  // the fighter's own joint names (as its GLB has them), so the tracks bind to its bones by name
  const original = {};
  for (const j of rig.doc.getRoot().listSkins()[0].listJoints()) original[shortName(sanitize(j.getName()))] = j.getName();
  const used = new Set(['Hips', ...baked[0].rt.driven]);
  const nodes = {};
  for (const s of used) { nodes[s] = doc.createNode(original[s]); scene.addChild(nodes[s]); }
  for (const b of baked) {
    const anim = doc.createAnimation(b.name);
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(b.frames.map((_, f) => f / b.fps))).setBuffer(buffer);
    const channel = (node, path, vals, size) => {
      const output = doc.createAccessor().setType(size === 4 ? 'VEC4' : 'VEC3').setArray(vals).setBuffer(buffer);
      const smp = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
    };
    const finger = (bn) => /Hand(Thumb|Index|Middle|Ring|Pinky)/.test(bn);
    for (const bn of b.rt.driven) {
      if (b.e.handsOnly ? !finger(bn) : finger(bn) && !b.e.fingers) continue;
      const vals = new Float32Array(b.frames.length * 4);
      let prev = null;
      b.frames.forEach((x, f) => {
        let q = x.q[bn].toArray();
        if (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0) q = q.map((v) => -v);
        vals.set(q, f * 4); prev = q;
      });
      channel(nodes[bn], 'rotation', vals, 4);
    }
    // the hips relative to the root (the armature is the scene root: rig space is the hips' parent space)
    if (!b.e.handsOnly) channel(nodes.Hips, 'translation', new Float32Array(b.frames.flatMap((x) => [x.rel.x, x.rel.y, x.rel.z])), 3);
  }
  doc.getRoot().setExtras({
    traversal: {
      version: 1, id, rig: map.rig, legScale: r4(baked[0].rt.legScale), height: r4(bindHigh - bindLow),
      clips: Object.fromEntries(baked.map((b) => [b.name, b.meta])),
    },
  });
  await doc.transform(...(process.env.NORESAMPLE ? [] : [resample({ tolerance: 4e-4 })]), dedup(), prune({ keepLeaves: true }));
  // rotations stored as normalised 16-bit integers (0.004 deg steps: GLTFLoader dequantises them), which meshopt's
  // quaternion filter then packs: a third of the float data
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      if (ch.getTargetPath() !== 'rotation') continue;
      const acc = ch.getSampler().getOutput(), a = acc.getArray();
      if (!(a instanceof Float32Array)) continue;
      acc.setArray(Int16Array.from(a, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))).setNormalized(true);
    }
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
  await io.write(out, doc);
  const size = readFileSync(out).length;
  console.log(`wrote ${out}: ${baked.length} clips, ${(size / 1024).toFixed(0)} KB`);
}

if (reportFile) writeFileSync(reportFile, JSON.stringify({ id, legScale: baked[0] && baked[0].rt.legScale, clips: Object.fromEntries(baked.map((b) => [b.name, { ...b.meta, qa: b.qa }])) }, null, 1));
