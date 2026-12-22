/**
 * TOAKU'S HANDS THAT CLOSE. The rig gave him the old model's five finger chains, in the air beside his hand, and left
 * both hands whole on the wrist bone: whatever the clips curled, his hands stayed open. His hand has three fingers and a
 * thumb. This moves the finger bones into them (Index: the front one, Middle: the middle one, Ring: the back one; the
 * Pinky lies along the Ring, nothing hangs on it) and hangs every piece of a finger on its own bone, stiff but for the
 * joints. The clips' finger turns are replaced by a fist, a grip and a loose hand of his own (POSES).
 *
 *   node tools/characters/fingers.mjs <in.glb> <out.glb> [<traversal in.glb> <traversal out.glb>]
 *
 * All places are in the mesh's own units (the drawn half height = 1), his left hand; the right one is its mirror.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/** The gaps between the fingers: z = a + b (y + 0.1). Before the first: the front finger; behind the second: the back one. */
const GAPS = [[-0.011, -0.2], [-0.0553, -0.143]];
/** Each finger's joints, knuckle to tip, through the middle of its pieces (the front finger's last piece is short). */
const JOINTS = {
  Thumb: [[0.402, 0.03, 0.008], [0.370, 0.033, 0.026], [0.346, 0.018, 0.03], [0.329, -0.009, 0.03]],
  Index: [[0.430, -0.04, -0.003], [0.420, -0.09, 0.005], [0.407, -0.118, 0.01], [0.398, -0.138, 0.01]],
  Middle: [[0.440, -0.04, -0.041], [0.425, -0.095, -0.035], [0.411, -0.126, -0.028], [0.386, -0.162, -0.022]],
  Ring: [[0.435, -0.04, -0.078], [0.422, -0.093, -0.073], [0.398, -0.12, -0.066], [0.368, -0.122, -0.066]],
};
JOINTS.Pinky = JOINTS.Ring;
/**
 * The hand's poses: how far each joint is bent from the hand as it was modelled (degrees; fingers: into the palm, knuckle
 * first; the thumb: [across the fingers, down along them] a joint). The old model's own finger turns were for a longer,
 * thinner hand and crumpled this one, so the clips give only how CLOSED the hand is, and the shape is these.
 *   fist: the first pieces square to the palm (the knuckles in front), the tips in it, the thumb over the fingers
 *   grip: a ledge or a rung held      rest: hanging loose
 */
const POSES = {
  fist: { Index: [85, 95, 60], Middle: [82, 88, 60], Ring: [85, 92, 40], Thumb: [[-25, 14], [-55, 22], [-42, 6]] },
  grip: { Index: [20, 40, 35], Middle: [20, 38, 30], Ring: [20, 40, 20], Thumb: [[0, 0], [-10, 10], [-10, 10]] },
  rest: { Index: [14, 16, 10], Middle: [10, 14, 8], Ring: [18, 20, 8], Thumb: [[-8, 6], [-12, 10], [-10, 6]] },
};
/** The old curl of the middle finger's first two joints (degrees) at which a hand is open, and shut. */
const OPEN = 25, SHUT = 95;
/** Clips fought or run with shut hands throughout. */
const FISTS = /^(run_fast|Punch|Rising_Flying_Kick)/;
/** The traversal clips' hands (their own finger turns are replaced). */
const HELD = (n) => (n === 'TR_Hands' || n === 'TR_Vault' ? 'rest' : 'grip');
/** Half the width of the bend at a joint; the hand's own part ends here (y), and the thumb's root (x). */
const SOFT = 0.005, PALM = -0.03, ROOT = 0.408;

const [src, out, lib, libOut] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/characters/fingers.mjs <in.glb> <out.glb> [<traversal in.glb> <traversal out.glb>]'); process.exit(2); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot();
const skin = root.listSkins()[0], joints = skin.listJoints(), prim = root.listMeshes()[0].listPrimitives()[0];
const name = (n) => n.getName().replace(/^mixamorig:?/, '');
const at = Object.fromEntries(joints.map((n, i) => [name(n), i]));
const POS = prim.getAttribute('POSITION'), JNT = prim.getAttribute('JOINTS_0'), WGT = prim.getAttribute('WEIGHTS_0'), IBM = skin.getInverseBindMatrices();

// ---- small matrices (column major) ----
const mul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) r[c * 4 + i] += a[k * 4 + i] * b[c * 4 + k]; return r; };
const point = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
/** The inverse of a rigid (turn, one scale, move) matrix. */
const inverse = (m) => {
  const s = m[0] ** 2 + m[1] ** 2 + m[2] ** 2, r = new Array(16).fill(0); r[15] = 1;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[j * 4 + i] = m[i * 4 + j] / s;
  for (let i = 0; i < 3; i++) r[12 + i] = -(r[i] * m[12] + r[4 + i] * m[13] + r[8 + i] * m[14]);
  return r;
};
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

const hips = at.Hips, toWorld = mul(joints[hips].getWorldMatrix(), IBM.getElement(hips, [])); // the mesh's units -> the model's
for (const [side, s] of [['Left', 1], ['Right', -1]]) {
  const hand = new Set(joints.flatMap((n, i) => (name(n).startsWith(`${side}Hand`) ? [i] : [])));
  // his hand's vertices, as if it were the left one
  const verts = [];
  for (let i = 0; i < POS.getCount(); i++) {
    const j = JNT.getElement(i, []), w = WGT.getElement(i, []), of = w.reduce((t, x, k) => t + (hand.has(j[k]) ? x : 0), 0);
    if (of > 0.9) { const p = POS.getElement(i, []); verts.push({ i, p: [p[0] * s, p[1], p[2]] }); }
  }
  const finger = ({ p }) => {
    if (p[1] > PALM) return p[0] < ROOT && p[1] > -0.03 ? 'Thumb' : null;
    // (the back finger's last piece leans in front of the middle one's)
    if (p[0] < 0.394 && p[2] < -0.03 && p[1] > -0.138 + (p[0] - 0.3765) * 1.11) return 'Ring';
    const [a, b] = GAPS.map(([a, b]) => a + b * (p[1] + 0.1));
    if (p[1] < -0.12 && p[2] < a - (p[1] + 0.12) * 0.5) return p[2] > b ? 'Middle' : 'Ring';
    return p[2] > a ? 'Index' : p[2] > b ? 'Middle' : 'Ring';
  };
  const chains = JOINTS;
  // the bones, moved but not turned
  for (const [f, L] of Object.entries(chains)) for (let k = 0; k < 4; k++) {
    const n = joints[at[`${side}Hand${f}${k + 1}`]], up = n.getParentNode().getWorldMatrix(), m = n.getWorldMatrix().slice();
    const to = point(toWorld, [L[k][0] * s, L[k][1], L[k][2]]);
    n.setTranslation(point(inverse(up), to));
    m[12] = to[0]; m[13] = to[1]; m[14] = to[2];
    IBM.setElement(at[`${side}Hand${f}${k + 1}`], mul(inverse(m), toWorld));
  }
  // every vertex on the piece it belongs to
  const count = {};
  for (const v of verts) {
    const f = finger(v), bones = ['', '1', '2', '3'].map((k) => at[`${side}Hand${k ? f + k : ''}`]);
    let a = at[`${side}Hand`], b = a, t = 0;
    if (f) {
      const L = chains[f];
      for (let k = 0; k < 3; k++) {
        const into = unit(sub(L[k + 1], L[k])), from = k ? unit(sub(L[k], L[k - 1])) : into, d = dot(sub(v.p, L[k]), unit(into.map((x, c) => x + from[c])));
        if (d <= -SOFT) break;
        a = bones[k]; b = bones[k + 1]; t = Math.min(1, (d + SOFT) / (2 * SOFT));
      }
    }
    const w = Math.round(t * 255) / 255;
    JNT.setElement(v.i, [b, w < 1 ? a : 0, 0, 0]); WGT.setElement(v.i, w > 0 ? [w, 1 - w, 0, 0] : [0, 1, 0, 0]);
    const n = name(joints[t > 0.5 ? b : a]); count[n] = (count[n] || 0) + 1;
  }
  console.log(side, verts.length, 'vertices', JSON.stringify(count));
  for (const [f, L] of Object.entries(chains)) console.log('  ', f.padEnd(6), L.map((p) => p.map((x) => x.toFixed(3)).join(',')).join('  '));
}

// ---- the poses, as each finger bone's own turn ----
const turn = (x, y, z, deg) => { const h = deg * Math.PI / 360, s = Math.sin(h); return [x * s, y * s, z * s, Math.cos(h)]; };
const times = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const back = ([x, y, z, w]) => [-x, -y, -z, w];
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;
const mix = (a, b, u) => { const g = a.reduce((d, x, i) => d + x * b[i], 0) < 0 ? -1 : 1, r = a.map((x, i) => x + (b[i] * g - x) * u), l = Math.hypot(...r); return r.map((x) => x / l); };
/** The turn of bone `bone` (its node's name) bent `u` of the way from the hand as modelled into a pose. */
const bent = (bone, pose, u) => {
  const [, side, f, k] = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)(\d)/.exec(bone), n = joints[at[bone]], s = side === 'Left' ? 1 : -1, own = n.getRotation();
  const b = k > 3 ? null : POSES[pose][f === 'Pinky' ? 'Ring' : f][k - 1];
  if (!b) return own;
  const world = f === 'Thumb' ? times(turn(0, 1, 0, s * b[0] * u), turn(0, 0, 1, s * b[1] * u)) : turn(0, 0, 1, -s * b * u); // (the model's axes)
  const up = n.getParentNode().getWorldRotation();
  return times(times(times(back(up), world), up), own);
};
const FINGER = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/;
/** Replace a clip's finger tracks: times and, for a side, how closed the hand is at each (0..1). */
const repose = (d, clip, pose, shut) => {
  const buffer = d.getRoot().listBuffers()[0];
  for (const c of clip.listChannels()) {
    const bone = c.getTargetNode() ? name(c.getTargetNode()) : '';
    if (!FINGER.test(bone) || c.getTargetPath() !== 'rotation') continue;
    const { t, u } = shut(bone.startsWith('Left') ? 'Left' : 'Right'), old = c.getSampler();
    const sampler = d.createAnimationSampler().setInterpolation('LINEAR')
      .setInput(d.createAccessor().setType('SCALAR').setArray(new Float32Array(t)).setBuffer(buffer))
      .setOutput(d.createAccessor().setType('VEC4').setArray(new Float32Array(u.flatMap((x) => bent(bone, pose, x)))).setBuffer(buffer));
    clip.addSampler(sampler); c.setSampler(sampler); clip.removeSampler(old); old.dispose();
  }
};
const tidy = (keys) => { // (only the keys that a straight line between their neighbours would miss)
  const { t, u } = keys, T = [t[0]], U = [u[0]]; let last = 0;
  for (let i = 1; i < t.length; i++) {
    if (i < t.length - 1) { let ok = true; for (let k = last + 1; k <= i && ok; k++) { const v = u[last] + (u[i + 1] - u[last]) * (t[k] - t[last]) / (t[i + 1] - t[last]); ok = Math.abs(v - u[k]) < 0.02; } if (ok) continue; }
    T.push(t[i]); U.push(u[i]); last = i;
  }
  return { t: T, u: U };
};
if (root.getExtras().fingers) { console.error('its clips are done already: start from the model before this tool'); process.exit(1); }
for (const clip of root.listAnimations()) {
  const track = (n) => clip.listChannels().find((c) => c.getTargetPath() === 'rotation' && c.getTargetNode() === joints[at[n]])?.getSampler();
  const keys = {};
  for (const side of ['Left', 'Right']) {
    const one = track(`${side}HandMiddle1`), two = track(`${side}HandMiddle2`);
    if (!one || !two) continue;
    if (FISTS.test(clip.getName())) { keys[side] = { t: [0], u: [1] }; continue; }
    const read = (smp, t) => { const T = smp.getInput().getArray(), V = smp.getOutput(); let k = 0; while (k < T.length - 2 && T[k + 1] < t) k++; return T.length < 2 ? V.getElement(0, []) : mix(V.getElement(k, []), V.getElement(k + 1, []), Math.min(1, Math.max(0, (t - T[k]) / (T[k + 1] - T[k])))); };
    const T = [...new Set([...one.getInput().getArray(), ...two.getInput().getArray()])].sort((a, b) => a - b), r1 = joints[at[`${side}HandMiddle1`]].getRotation(), r2 = joints[at[`${side}HandMiddle2`]].getRotation();
    keys[side] = tidy({ t: T, u: T.map((t) => Math.min(1, Math.max(0.12, (angle(read(one, t), r1) + angle(read(two, t), r2) - OPEN) / (SHUT - OPEN)))) });
  }
  if (!keys.Left) continue;
  repose(doc, clip, 'fist', (side) => keys[side]);
  console.log('  ', clip.getName().padEnd(24), ['Left', 'Right'].map((s) => `${s} ${keys[s].t.length} keys, shut ${Math.min(...keys[s].u).toFixed(2)}..${Math.max(...keys[s].u).toFixed(2)}`).join('   '));
}
root.setExtras({ ...root.getExtras(), fingers: 1 });
await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepSolidTextures: true }), dedup());
await io.write(out, doc);
if (lib) {
  const d = await io.read(lib);
  for (const clip of d.getRoot().listAnimations()) repose(d, clip, HELD(clip.getName()), () => ({ t: [0], u: [1] }));
  await d.transform(prune({ keepLeaves: true }), dedup());
  await io.write(libOut, d);
  console.log('   traversal clips done');
}
