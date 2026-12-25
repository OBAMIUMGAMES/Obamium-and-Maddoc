/**
 * THE TRAVERSAL CLIPS AT RUN TIME. A fighter's baked library (assets/models/traversal/<id>.glb, made by
 * tools/traversal/bake.mjs) holds only animation tracks for his own bones and, in its root extras, each clip's
 * metadata (tools/traversal/catalogue.mjs): duration, events, air interval, root curve, loop speed, and where the
 * ledge, the wall or the water's surface lie in the clip's frame. It is parsed once per fighter kind, then its clips
 * become more channels of the fighter's own clip blend (src/js/clipFighter.js).
 *
 * Units: the metadata is in rig units (the model's own); `scale` (the fighter instance's, cfg.height /
 * cfg.sourceHeight) turns them into metres.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { smoothGait, curveLoop } from '../clipUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** The clips that grip (they carry finger tracks); every other clip's fingers take TR_Hands' rest pose. */
export const GRIPPING = new Set(['TR_Hang', 'TR_ShimmyR', 'TR_ShimmyL']);

/** Clips made without fingers that want the run's closed fists. */
const FISTS = new Set(['TR_Sprint', 'PK_Hero']);

const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)\d\.quaternion$/;

const hasFingers = (action) => !!action.getClip && action.getClip().tracks.some((t) => FINGER.test(t.name));

/**
 * A clip without fingers, with the hands of another: that one's pose at its start, held (his fists stay shut from the
 * run into the sprint, instead of springing open).
 * @param {THREE.AnimationClip} clip
 * @param {THREE.AnimationClip} from
 * @returns {THREE.AnimationClip} a new clip, or `clip` itself when there is nothing to give it
 */
export function withHandsOf(clip, from) {
  const held = from ? from.tracks.filter((t) => FINGER.test(t.name)) : [];
  if (!held.length || clip.tracks.some((t) => FINGER.test(t.name))) return clip;
  const tracks = held.map((t) => new THREE.QuaternionKeyframeTrack(t.name, [0], Array.from(t.values.slice(0, 4))));
  return new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks, ...tracks]);
}

/**
 * Parse a fighter's traversal library.
 * @param {Uint8Array} bytes the GLB
 * @returns {Promise<{meta:object, clips:Object<string, THREE.AnimationClip>}>} `meta`: the GLB's `traversal` extras
 */
export async function parseTraversal(bytes) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await loader.parseAsync(buf, '');
  const meta = gltf.userData && gltf.userData.traversal;
  if (!meta || !meta.clips) throw new Error('traversal library without metadata');
  const clips = {};
  for (const c of gltf.animations) if (meta.clips[c.name]) clips[c.name] = c;
  for (const n of ['TR_Walk', 'TR_Sprint']) if (clips[n]) { smoothGait(clips[n]); curveLoop(clips[n]); }
  return { meta, clips };
}

/**
 * Add a library's clips to a fighter's blend: an action per clip on his own mixer, a channel (weight 0) per clip in
 * his blend - except TR_Hands, which is weighed apart (`handsAction`): it fills in the fingers the clips that do not
 * grip leave out, so it never takes a share of the body's weight. Loops and held poses play on their own; one-shots
 * are driven by their time (timeScale 0), like the fighter's own moves.
 * @param {import('../clipFighter.js').ClipFighter} fighter
 * @param {{meta:object, clips:Object<string, THREE.AnimationClip>}} lib
 * @returns {{names:string[], hands:THREE.AnimationAction|null, grips:Set<string>}} the channels added; those with fingers of their own
 */
export function attachTraversalClips(fighter, lib) {
  const inst = fighter.inst, names = [];
  let hands = null;
  for (const [name, own] of Object.entries(lib.clips)) {
    if (inst.actions[name]) { if (name !== 'TR_Hands') names.push(name); continue; }     // (already there)
    const clip = FISTS.has(name) && inst.actions.Run && inst.actions.Run.getClip ? withHandsOf(own, inst.actions.Run.getClip()) : own;
    const a = inst.mixer.clipAction(clip);
    const m = lib.meta.clips[name];
    if (m.mode === 'once') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 0; }
    else a.setLoop(THREE.LoopRepeat, Infinity);
    a.enabled = false;
    a.setEffectiveWeight(0);
    a.play();
    inst.actions[name] = a;
    if (name === 'TR_Hands') { hands = a; continue; }
    names.push(name);
  }
  if (!hands && inst.actions.TR_Hands) hands = inst.actions.TR_Hands;
  // (a fighter's channel list may be its kind's shared array - TOAKU_CHANNELS: his own copy, never the shared one)
  fighter.channels = [...fighter.channels, ...names.filter((n) => !fighter.channels.includes(n))];
  for (const n of names) if (fighter.weights[n] === undefined) fighter.weights[n] = 0;
  const grips = new Set(names.filter((n) => GRIPPING.has(n) || hasFingers(inst.actions[n])));
  return { names, hands, grips };
}

/**
 * A clip's root at time t (rig units, the clip's frame): linear between the baked samples of its `rootCurve`;
 * a clip without one gives its `rootAt` (or the origin).
 * @param {object} m the clip's metadata
 * @param {number} t clip seconds
 * @param {{x:number,y:number,z:number}} out
 */
export function rootAt(m, t, out) {
  const c = m.rootCurve;
  if (!c) { const r = m.rootAt || [0, 0, 0]; out.x = r[0]; out.y = r[1]; out.z = r[2]; return out; }
  const T = c.t, P = c.p, n = T.length;
  if (t <= T[0]) { out.x = P[0]; out.y = P[1]; out.z = P[2]; return out; }
  if (t >= T[n - 1]) { const k = (n - 1) * 3; out.x = P[k]; out.y = P[k + 1]; out.z = P[k + 2]; return out; }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= t) lo = mid; else hi = mid; }
  const f = (t - T[lo]) / (T[hi] - T[lo]), a = lo * 3, b = hi * 3;
  out.x = P[a] + (P[b] - P[a]) * f; out.y = P[a + 1] + (P[b + 1] - P[a + 1]) * f; out.z = P[a + 2] + (P[b + 2] - P[a + 2]) * f;
  return out;
}

/**
 * The time at which a one-shot's root has travelled `dz` (rig units) forward from its start: the inverse of the root
 * curve's z (monotonic where it is used: run-ups). Clamped to the clip.
 */
export function timeAtTravel(m, dz, t0 = 0, t1 = m.duration) {
  const p = { x: 0, y: 0, z: 0 };
  const z0 = rootAt(m, t0, p).z;
  let lo = t0, hi = t1;
  if (rootAt(m, t1, p).z - z0 <= dz) return t1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (rootAt(m, mid, p).z - z0 < dz) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/**
 * What the runtime needs of a library for one fighter, in metres: each clip's metadata, and the measures derived from
 * it that place the body against real geometry (src/js/traversal/traverser.js).
 * @param {object} meta the library's metadata
 * @param {number} scale the fighter's (inst.scale)
 * @param {number} off m his body keeps farther off a face he climbs than the clip has it (big hands: their thickness)
 */
export function clipMeasures(meta, scale, off = 0) {
  const C = meta.clips, M = {};
  const at = (name) => (C[name] && C[name].rootAt) || [0, 0, 0];
  const hangOff = (name) => C[name] ? { up: (C[name].ledge - at(name)[1]) * scale, out: (C[name].wall - at(name)[2]) * scale } : null;
  // hanging: the ledge this far above the character's position, the wall this far in front
  M.hang = hangOff('TR_Hang');
  M.shimmyR = hangOff('TR_ShimmyR');
  M.shimmyL = hangOff('TR_ShimmyL');
  // (`room`: what a natural top's edge may lean within)
  // (hanging still is the end of his own way down over an edge: made on his own body, hands on the edge and feet on the
  //  wall. The pack's hang had its wall at the toes, wherever that left the hands: the bigger his feet, the farther off)
  if (C.PK_Down && C.PK_Down.events) {
    const r = rootAt(C.PK_Down, C.PK_Down.events.hang, { x: 0, y: 0, z: 0 });
    M.hang = { up: (C.PK_Down.ledge - r.y) * scale, out: r.z * scale, at: C.PK_Down.events.hang, room: M.hang ? M.hang.out : r.z * scale };
  }
  // across a wall: his own clip for it, at its own speed; its hands and feet this far (their joints) from the rock they hold
  M.sideways = C.PK_SideR && C.PK_SideL ? C.PK_SideR.speed * scale : 0;
  // climbing: the wall this far in front of the position in the climbing cycle, and the cycle's own speed
  const cl = C.PK_Climb, r = { x: 0, y: 0, z: 0 };
  M.climbClip = cl ? -rootAt(cl, 0, r).z * scale : 0;
  M.climbOut = M.climbClip + off;
  M.climbIdle = M.climbOut;
  M.gripHand = cl && cl.grip ? cl.grip[0] * scale + off : 0; M.gripFoot = cl && cl.grip ? cl.grip[1] * scale : 0;
  M.climb = cl ? (cl.gain / cl.duration) * scale : 1;
  // ground speeds at rate 1, m/s
  const sp = (name) => (C[name] && C[name].speed ? C[name].speed * scale : 1);
  M.walk = sp('TR_Walk'); M.sprint = sp('TR_Sprint'); M.shimmy = sp('TR_ShimmyR');
  // up to a ledge: the one the clip jumps to stands this high over the floor it leaves (`catch.ledge`), its wall this far
  // ahead of where it starts; `reach`: how far over his feet his hands take an edge; `mantle`: the pull-up from there
  const lg = C.PK_Ledge;
  if (lg) {
    const at0 = rootAt(lg, 0, { x: 0, y: 0, z: 0 }), hold = rootAt(lg, lg.events.catch, { x: 0, y: 0, z: 0 }), end = rootAt(lg, lg.duration, { x: 0, y: 0, z: 0 });
    M.catch = { ledge: lg.ledge * scale, wall: -at0.z * scale };
    M.reach = (lg.ledge - hold.y) * scale;
    M.mantle = { rise: (end.y - hold.y) * scale, wall: -hold.z * scale, ledgeUp: M.reach };
  } else M.reach = M.hang ? M.hang.up : 0;
  // water: the swimming clips' roots lie at the waterline
  M.swimLine = C.TR_Swim ? C.TR_Swim.waterline * scale : 0;
  M.height = (meta.height || 1.7) * scale;
  M.clips = C;
  M.scale = scale;
  return M;
}
