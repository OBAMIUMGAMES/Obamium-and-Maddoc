#!/usr/bin/env node
/**
 * Build DREADNOUGHT's greatsword clips: optimise the stance and the marked keys, bake every clip
 * (tools/greatsword/bake.mjs), print the QA measurements, render contact sheets (several moments x several views,
 * tools/greatsword/raster.mjs) and, with --out, write the clips into a carrier GLB that tools/build-character.mjs
 * merges into assets/models/dreadnought.glb.
 *
 *   node tools/greatsword/build.mjs [--clips GS_Idle,GS_Light1] [--sheets <dir>] [--out <carrier.glb>] [--rig <glb>]
 *     [--views front,left,3q,back] [--at t1,t2] [--frames <clip> [--all]] [--grip 0.44,0.18] [--comfort lead,off]
 *     [--depenetrate]
 *   --frames: the clip's per-frame measurements (`all`: every clip's; every 2nd frame, every frame with --all); --at: sheet times
 *
 *   then: node tools/build-character.mjs assets/models/dreadnought.glb --keep-textures --replace <base.glb> <carrier.glb>
 */
import * as THREE from 'three';
import { loadRig, gltfIO, sanitize, shortName } from './rig.mjs';
import { prune } from '@gltf-transform/functions';
import { createSolver, rollForEdge } from './solver.mjs';
import { optimiseKey, clearanceSet, skinSubset, swordClearance } from './optimize.mjs';
import { bakeClip, summarise, samplePose } from './bake.mjs';
import { loadSwordMesh, bodyColours, bodyIndices, renderPose } from './preview.mjs';
import { contactSheet } from './raster.mjs';
import * as C from './clips.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt; };
// the rig the moveset is baked on: the source model it was authored on (assets/models/dreadnought.glb is re-encoded on
// every merge, its bind data quantized again - baking on it would drift between builds)
const SOURCE_RIG = 'assets/source/dreadnought/dreadnought-0.18.0.glb';
const rigFile = opt('rig', (await import('node:fs')).existsSync(SOURCE_RIG) ? SOURCE_RIG : 'assets/models/dreadnought.glb');
const sheets = opt('sheets');
if (sheets) (await import('node:fs')).mkdirSync(sheets, { recursive: true });
const out = opt('out');
const only = opt('clips') ? opt('clips').split(',') : null;
const views = (opt('views', 'front,left,3q,back')).split(',');

const gripArg = (opt('grip', '0.44,0.18')).split(',').map(Number);
export const GRIP = { name: 'moveset', primary: gripArg[0], secondary: gripArg[1] };

const rig = await loadRig(rigFile);
const comfort = opt('comfort') ? (([a, b]) => ({ lead: a, off: b }))(opt('comfort').split(',').map(Number)) : null;
const solver = createSolver(rig, { grip: GRIP.name, grips: { [GRIP.name]: { primary: GRIP.primary, secondary: GRIP.secondary } }, comfort });
const clearSet = clearanceSet(rig), clearPts = new Float32Array(clearSet.length * 3);
// a sparser body set for the roll planner (it checks a dozen rolls on every frame)
const clearSetDP = clearanceSet(rig, 11), clearPtsDP = new Float32Array(clearSetDP.length * 3);
// the ground check: every 9th vertex of the whole body
const groundSet = Int32Array.from({ length: Math.floor(rig.mesh.count / 9) }, (_, i) => i * 9);
const groundPts = new Float32Array(groundSet.length * 3);

/**
 * A key's full pose (the clip's keys normalised: every channel carried forward; the feet where their own tracks have
 * them at the key's time - a foot may be mid-step there).
 */
function keyPose(spec, i) {
  const keys = spec.keys;
  let p = {};
  for (let j = 0; j <= i; j++) {
    const k = keys[j];
    p = { ...p, ...k, sword: { ...(p.sword || {}), ...(k.sword || {}) } };
  }
  const s = samplePose(spec, keys[i].t);
  for (const f of ['lfoot', 'rfoot']) if (s[f]) p[f] = s[f]; else delete p[f];
  // (the off hand as its own tracks have it then)
  p.lw = s.lw;
  if (s.lfree) p.lfree = s.lfree; else delete p.lfree;
  return p;
}

/** Optimise the sword of every key marked `opt` (in place), then align the strike keys' edges with their motion. */
function optimiseClip(spec, log) {
  spec.keys.forEach((k, i) => {
    if (!k.opt || !k.sword) return;
    const pose = keyPose(spec, i);
    const r = optimiseKey(solver, pose, { ...k.opt, set: clearSet, pts: clearPts, groundSet, groundPts, seed: 11 + i });
    if (r.frame === 'loc') k.sword = { ...k.sword, loc: { ...pose.sword.loc, ...r.sword } };
    else k.sword = { ...k.sword, ...r.sword };
    delete k.sword.edge;
    log.push(`  ${spec.name} key ${i} (t ${k.t}): cost ${r.cost.toFixed(2)} bend ${r.m.bendR.toFixed(0)}/${r.m.bendL.toFixed(0)} reach ${r.m.reachR.toFixed(2)}/${(r.m.reachL ?? 0).toFixed(2)} clear ${r.clear.min.toFixed(3)} (${r.clear.part}) ${r.frame} ${JSON.stringify(r.sword)}`);
  });
  delete spec._keys;
  // STRIKE KEYS (autoEdge): the blade's motion through the key (the spline's own), the edge that leads it - either edge
  // (double-edged), the one nearer the roll the neighbours give - then grip and aim refined with the roll held near it
  const strikes = [];
  spec.keys.forEach((k, i) => {
    if (!(k.autoEdge > 0.5) || !k.sword) return;
    const h = 1 / 120, a = samplePose(spec, k.t - h).sword, b = samplePose(spec, k.t + h).sword, here = samplePose(spec, k.t).sword;
    const s = ((solver.def.blade[0] + solver.def.blade[1]) / 2 - solver.grip.primary);
    const mid = (sw) => new THREE.Vector3().fromArray(sw.grip).addScaledVector(new THREE.Vector3().fromArray(sw.aim), s);
    const v = mid(b).sub(mid(a));
    const aim = new THREE.Vector3().fromArray(here.aim);
    v.addScaledVector(aim, -v.dot(aim));
    let r = rollForEdge(here.aim, v.toArray());
    const near = here.roll;
    while (r - near > Math.PI) r -= 2 * Math.PI;
    while (r - near < -Math.PI) r += 2 * Math.PI;
    if (Math.abs(r - near) > Math.PI / 2) r += r > near ? -Math.PI : Math.PI;
    strikes.push([i, { grip: here.grip, aim: here.aim, roll: r }]);
  });
  for (const [i, sw] of strikes) {
    const k = spec.keys[i];
    const pose = { ...keyPose(spec, i), sword: sw };
    const r = optimiseKey(solver, pose, { cone: 20, box: 0.1, rollRange: 35, iters: 450, set: clearSet, pts: clearPts, seed: 31 + i, ...(k.strikeOpt || {}) });
    k.sword = { ...k.sword, ...r.sword };
    k.autoEdge = 0;
    log.push(`  ${spec.name} strike ${i} (t ${k.t}): cost ${r.cost.toFixed(2)} bend ${r.m.bendR.toFixed(0)}/${r.m.bendL.toFixed(0)} reach ${r.m.reachR.toFixed(2)}/${(r.m.reachL ?? 0).toFixed(2)} clear ${r.clear.min.toFixed(3)} (${r.clear.part})`);
  }
  delete spec._keys;
  // keys holding the sword in his chest's frame (sw 1): their world placement set to where that frame puts it, so a
  // blend back out of the chest's frame starts from where the sword really is
  spec.keys.forEach((k, i) => {
    if (!k.sword || !((k.sword.sw ?? 0) > 0.999)) return;
    const pose = keyPose(spec, i);
    if (!pose.sword.loc) return;
    const w = solver.solve(pose).swordW;
    k.sword = { ...k.sword, grip: w.grip.map((v) => +v.toFixed(4)), aim: w.aim.map((v) => +v.toFixed(4)), roll: +w.roll.toFixed(4) };
  });
  delete spec._keys;
}

// the stance's sword, optimised once (every clip starts and ends in it)
const S = structuredClone(C.STANCE);
{
  const r = optimiseKey(solver, S, { rollFree: true, cone: 8, box: 0.05, iters: 500, set: clearSet, pts: clearPts, seed: 3 });
  S.sword = r.sword;
  console.log(`STANCE: cost ${r.cost.toFixed(2)} bend ${r.m.bendR.toFixed(0)}/${r.m.bendL.toFixed(0)} reach ${r.m.reachR.toFixed(2)}/${r.m.reachL.toFixed(2)} clear ${r.clear.min.toFixed(3)} (${r.clear.part}) sword ${JSON.stringify(r.sword)}`);
}

// the combo chains: each hit starts from the previous one's follow-through (its keys optimised first)
const prepLog = {};
const prep = (spec) => { prepLog[spec.name] = []; optimiseClip(spec, prepLog[spec.name]); spec.prepared = true; return spec; };
const L1 = prep(C.light1(S));
const L2 = prep(C.light2(S, C.keyAt(L1, 0.33)));
const L3 = prep(C.light3(S, C.keyAt(L2, 0.36)));
const specs = [C.idleClip(S), L1, L2, L3, C.slam(S), C.roll(S), C.kick(S)].filter((s) => !only || only.includes(s.name));
const listFrames = opt('frames');
const sword = sheets ? await loadSwordMesh() : null;
const colours = sheets ? bodyColours(rig) : null, indices = sheets ? bodyIndices(rig) : null;
const baked = [];
for (const spec of specs) {
  const log = spec.prepared ? prepLog[spec.name] : [];
  if (!spec.prepared) optimiseClip(spec, log);
  if (log.length) console.log(log.join('\n'));
  const clear = () => { skinSubset(rig, clearSetDP, clearPtsDP); return swordClearance(solver, clearPtsDP, clearSetDP.length).min; };
  const contact = () => { skinSubset(rig, clearSet, clearPts); return swordClearance(solver, clearPts, clearSet.length); };
  const b = bakeClip(solver, spec, { groundSet, groundPts, clear, contact: args.includes('--depenetrate') ? contact : null });
  baked.push(b);
  // per-frame clearance of the sword from his body (the bake's own frames)
  let worstClear = { min: Infinity, t: 0, part: '' };
  for (let f = 0; f < b.frames.length; f += ((listFrames === spec.name || listFrames === "all") && args.includes("--all") ? 1 : 2)) {
    solver.solve(samplePoseAt(spec, b, f));
    skinSubset(rig, clearSet, clearPts);
    const c = swordClearance(solver, clearPts, clearSet.length);
    if (c.min < worstClear.min) {
      // which part of him: the dominant joint of the touched vertex
      const vi = clearSet[c.bj], J = rig.mesh.joints, Wt = rig.mesh.weights;
      let bw = -1, bjn = 0; for (let k = 0; k < 4; k++) if (Wt[vi * 4 + k] > bw) { bw = Wt[vi * 4 + k]; bjn = J[vi * 4 + k]; }
      worstClear = { min: c.min, t: b.frames[f].t, part: `${c.part} on ${rig.list[bjn].name.replace('mixamorig', '')}` };
    }
    if (listFrames === spec.name || listFrames === "all") {
      const m = b.metrics[f];
      const bl = b.blades[f];
      console.log(`   ${b.frames[f].t.toFixed(3)} bend ${m.bendR.toFixed(0).padStart(3)} ${m.bendL.toFixed(0).padStart(3)} reach ${m.reachR.toFixed(2)} ${(m.reachL ?? 0).toFixed(2)} legs ${m.reachLegL.toFixed(2)} ${m.reachLegR.toFixed(2)} shift ${(m.shift || 0).toFixed(3)} err ${(m.rightErr || 0).toFixed(3)} elb ${(m.elbowR || 0).toFixed(0)}/${(m.elbowL || 0).toFixed(0)} roll ${b.poses[f].sword.roll.toFixed(2)} clear ${c.min.toFixed(3)} ${c.part} blade-low ${Math.min(bl.tip.y, bl.pommel.y).toFixed(3)}${m.low !== undefined ? ' body-low ' + m.low.toFixed(3) : ''} swing ${Object.entries({ ...(b.poses[f].armSwing || {}), ...(b.poses[f].armForce || {}) }).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k.replace(/^mixamorig/, '').replace(/Arm$/, '')}=${v.toFixed(2)}`).join(' ')}`);
    }
  }
  if (args.includes('--timing')) {
    // the clip's events for the game's frame data: the blade's tip speed (game m/s at his 2.75 scale) and the feet's
    // reach ahead (game m), frame by frame
    const k = 5.2 / 1.89, rows = [];
    let footMax = { z: -Infinity, t: 0 };
    for (let f = 0; f < b.frames.length; f++) {
      const t = b.frames[f].t;
      const tip = b.blades[f].tip, prev = b.blades[Math.max(0, f - 1)].tip;
      const v = f ? tip.distanceTo(prev) * b.fps * k : 0;
      solver.solve(b.poses[f]);
      const rf = solver.B.RightFoot.getWorldPosition(new THREE.Vector3()), lf = solver.B.LeftFoot.getWorldPosition(new THREE.Vector3());
      const hz = b.frames[f].hips[2];
      const ahead = Math.max(rf.z, lf.z) - hz;
      if (ahead > footMax.z) footMax = { z: ahead, t, y: rf.y };
      rows.push(`${t.toFixed(3)} tip ${v.toFixed(1).padStart(5)} m/s at (${(tip.x * k).toFixed(2)},${(tip.y * k).toFixed(2)},${((tip.z - hz) * k).toFixed(2)}) foot-ahead ${(ahead * k).toFixed(2)} rfoot-y ${(rf.y * k).toFixed(2)}`);
    }
    console.log(`TIMING ${spec.name}\n${rows.filter((_, i) => i % 2 === 0).join('\n')}\n  foot furthest ahead ${(footMax.z * k).toFixed(2)} m at ${footMax.t.toFixed(3)} s`);
  }
  const s = summarise(b);
  console.log(`${spec.name}: ${JSON.stringify(s)} clearance ${worstClear.min.toFixed(3)} at ${worstClear.t.toFixed(3)} s (${worstClear.part})`);
  if (sheets) {
    const times = opt('at') ? opt('at').split(',').map(Number) : spec.sheet || sampleTimes(spec);
    const cells = [];
    for (const t of times) {
      const f = Math.min(b.frames.length - 1, Math.round(t * b.fps));
      solver.solve(samplePoseAt(spec, b, f));
      const hx = b.frames[f].hips[0], hz = b.frames[f].hips[2];
      for (const v of views) cells.push({ img: renderPose({ rig, solver, sword, colours, indices, view: v, size: 230, dist: 6.2, centre: [hx, 1.1, hz + 0.25] }), label: `${t.toFixed(2)}s ${v}` });
    }
    const file = `${sheets}/${spec.name}.jpg`;
    await contactSheet(cells, views.length, file, { title: `${spec.name}  (${spec.duration}s)` });
    console.log(`  sheet ${file}`);
  }
}

// THE CARRIER: his rig (mesh, skin, rest pose - the file the clips were baked on) with only the baked clips, every
// bone's rotation and the hips' position per frame; tools/build-character.mjs merges it into the game's model (its
// rig check passes only for this same skeleton and rest pose)
if (out) {
  const io = await gltfIO();
  const doc = await io.read(rigFile);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  const buffer = root.listBuffers()[0];
  const nodes = new Map(root.listNodes().map((n) => [shortName(sanitize(n.getName())), n]));
  for (const b of baked) {
    const anim = doc.createAnimation(b.name);
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(b.frames.map((f) => f.t))).setBuffer(buffer);
    const channel = (node, path, vals, size) => {
      const output = doc.createAccessor().setType(size === 4 ? 'VEC4' : 'VEC3').setArray(vals).setBuffer(buffer);
      const smp = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
    };
    for (const n of solver.names) {
      const node = nodes.get(n);
      if (!node) throw new Error(`no node for bone ${n}`);
      const vals = new Float32Array(b.frames.length * 4);
      let prev = null;
      b.frames.forEach((f, i) => {
        let q = f.q[n];
        // consecutive rotations in the same hemisphere (no long-way interpolation between frames)
        if (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0) q = q.map((v) => -v);
        vals.set(q, i * 4);
        prev = q;
      });
      channel(node, 'rotation', vals, 4);
    }
    channel(nodes.get('Hips'), 'translation', new Float32Array(b.frames.flatMap((f) => f.hips)), 3);
  }
  // written plain (the merge re-compresses)
  for (const e of root.listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
  await doc.transform(prune());
  await io.write(out, doc);
  console.log(`carrier ${out}: ${baked.map((b) => `${b.name} (${b.duration}s, ${b.frames.length} frames)`).join(', ')}`);
}

/** The pose a baked frame was solved from (its edge alignment and ground correction included). */
function samplePoseAt(spec, b, f) { return b.poses[f]; }
function sampleTimes(spec) {
  // (the keys' times within the clip: a loop's keys beyond its ends only shape its tangents)
  const ks = spec.keys.map((k) => k.t).filter((t) => t >= 0 && t <= spec.duration);
  return ks.length > 7 ? ks.filter((_, i) => i % Math.ceil(ks.length / 7) === 0).concat(ks[ks.length - 1]) : ks;
}

export { baked, solver, rig };
