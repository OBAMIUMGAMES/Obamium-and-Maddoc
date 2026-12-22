/**
 * Animation-clip helpers for the Meshy/Mixamo fighters (unit-tested in tests/unit/anim/).
 */
import * as THREE from 'three';

/**
 * Strip horizontal hips motion from a clip and return it as forward (z) and sideways (x) curves, so
 * gameplay can move the fighter (and walls can stop it). Pure helper (works on any clip-shaped object).
 * By default the hips stay where the first key has them; `centre` pins them over the fighter's root
 * instead (a clip that starts off-centre, e.g. lying behind its origin: the root then follows the hips).
 * @param {{tracks:{name:string,times:Float32Array,values:Float32Array}[]}} clip
 * @param {{centre?:boolean}} [opts]
 * @returns {{times:Float32Array, z:Float32Array, x:Float32Array}|null} relative to the first key, in
 *   the model's frame (+z ahead, +x his left)
 */
export function extractRootMotion(clip, opts = {}) {
  const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (!track) return null;
  const { times, values } = track;
  const x0 = values[0], z0 = values[2];
  const px = opts.centre ? 0 : x0, pz = opts.centre ? 0 : z0;
  const z = new Float32Array(times.length), x = new Float32Array(times.length);
  for (let i = 0; i < times.length; i++) {
    z[i] = values[i * 3 + 2] - z0;
    x[i] = values[i * 3] - x0;
    values[i * 3] = px;
    values[i * 3 + 2] = pz;
  }
  return { times: Float32Array.from(times), z, x };
}

/** Linear sample of a root-motion curve at time t (clamped); `axis` 'z' (ahead, default) or 'x'. */
export function sampleRoot(rm, t, axis = 'z') {
  const { times } = rm, v = rm[axis];
  if (t <= times[0]) return v[0];
  const n = times.length - 1;
  if (t >= times[n]) return v[n];
  let lo = 0, hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
  const k = (t - times[lo]) / (times[hi] - times[lo]);
  return v[lo] + (v[hi] - v[lo]) * k;
}

/**
 * Re-sample every track of `clip` between `from` and `to` seconds into a new clip.
 * Unlike AnimationUtils.subclip, values are interpolated, so a track with no keyframe inside the
 * range (common after keyframe reduction) is still part of the result instead of being dropped.
 * @returns {THREE.AnimationClip}
 */
export function bakeSubclip(clip, name, from, to, fps = 30) {
  const n = Math.max(2, Math.round((to - from) * fps) + 1);
  const tracks = clip.tracks.map((tr) => {
    const interp = tr.createInterpolant();
    const size = tr.getValueSize();
    const times = new Float32Array(n);
    const values = new Float32Array(n * size);
    for (let i = 0; i < n; i++) {
      const t = from + ((to - from) * i) / (n - 1);
      times[i] = t - from;
      values.set(interp.evaluate(t), i * size);
    }
    return new tr.constructor(tr.name, times, values);
  });
  return new THREE.AnimationClip(name, to - from, tracks);
}

/**
 * Re-anchor a clip that moves the whole body up and down (a fall from a height, a dive from the sky):
 * at every hips key the body's lowest bone is put on the clip's ground (y 0 of the hips' parent space,
 * plus `clearance`). Played on a fighter, the body then rests on his root (his feet's ground point) at
 * every frame: gameplay owns the height (a launch arc, the descent of a dive) and nothing is applied
 * twice. The scene's bones are restored afterwards.
 * @param {THREE.Object3D} scene the rig the clip was authored for (its bones are posed by the clip)
 * @param {THREE.AnimationClip} clip modified in place (its hips position track)
 * @param {number} [clearance] source units the lowest bone stays above the ground
 */
export function groundAnchor(scene, clip, clearance = 0) {
  const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (!track) return;
  const bones = [];
  scene.traverse((o) => { if (o.isBone) bones.push(o); });
  const hips = bones.find((b) => /Hips$/.test(b.name));
  if (!hips || !hips.parent) return;
  const saved = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1); // the last key is sampled, not wrapped to the first
  action.clampWhenFinished = true;
  action.play();
  const inv = new THREE.Matrix4(), v = new THREE.Vector3();
  const { times, values } = track;
  const lift = new Float32Array(times.length);
  for (let i = 0; i < times.length; i++) {
    mixer.setTime(times[i]);
    scene.updateMatrixWorld(true);
    inv.copy(hips.parent.matrixWorld).invert();
    let minY = Infinity;
    for (const b of bones) { v.setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv); if (v.y < minY) minY = v.y; }
    lift[i] = minY - clearance;
  }
  for (let i = 0; i < times.length; i++) values[i * 3 + 1] -= lift[i];
  action.stop();
  mixer.uncacheRoot(scene);
  bones.forEach((b, i) => { b.position.copy(saved[i][0]); b.quaternion.copy(saved[i][1]); b.scale.copy(saved[i][2]); });
  scene.updateMatrixWorld(true);
}

/** The angle between two rotations of a track (radians), keys `i` and `j` of `v` (quaternions, any length). */
function keyAngle(v, i, j) {
  const a = i * 4, b = j * 4;
  const d = v[a] * v[b] + v[a + 1] * v[b + 1] + v[a + 2] * v[b + 2] + v[a + 3] * v[b + 3];
  const l = Math.hypot(v[a], v[a + 1], v[a + 2], v[a + 3]) * Math.hypot(v[b], v[b + 1], v[b + 2], v[b + 3]);
  return 2 * Math.acos(Math.min(1, Math.abs(d) / (l || 1)));
}

/**
 * Make a gait's loop run without a jerk (the owner: "he vibrates when he walks and runs"). In place, two faults of the
 * exports:
 *   - FLIPPED KEYS: a bone that swings away over one key and back `most` keys later at the latest, ending near where it
 *     began (a solver's elbow turning over for two frames): those keys are laid on the way between their neighbours;
 *   - AN OPEN SEAM: a loop cut before its last frames, whose end does not lead into its start (Toaku's run: his hand
 *     jumped 0.47 m once a stride). A closing key equal to the first is added after as long as the bones need for the gap
 *     at the pace they move at on both sides of it, and the clip ends there.
 * @param {THREE.AnimationClip} clip modified in place
 * @param {{seam?:number, flip?:number, most?:number}} [o] degrees of gap that count as open, of swing that count as a flip
 * @returns {{flips:number, closed:number}} keys relaid; seconds added
 */
export function smoothGait(clip, { seam = 2.5, flip = 20, most = 2 } = {}) {
  const DEG = Math.PI / 180, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q = new THREE.Quaternion();
  const turns = clip.tracks.filter((t) => /\.quaternion$/.test(t.name) && t.times.length > 3);
  let flips = 0;
  for (const { times, values: v } of turns) {
    const n = times.length;
    for (let i = 0; i < n - 2; i++) {
      if (keyAngle(v, i, i + 1) < flip * DEG) continue;
      for (let w = 1; w <= most && i + w + 1 < n; w++) {
        const back = keyAngle(v, i + w, i + w + 1);
        if (back < flip * DEG || keyAngle(v, i, i + w + 1) > Math.min(back, keyAngle(v, i, i + 1)) * 0.55) continue;
        q0.fromArray(v, i * 4).normalize(); q1.fromArray(v, (i + w + 1) * 4).normalize();
        for (let j = 1; j <= w; j++, flips++) q.slerpQuaternions(q0, q1, (times[i + j] - times[i]) / (times[i + w + 1] - times[i])).toArray(v, (i + j) * 4);
        break;
      }
    }
  }
  let gap = 0, pace = 0, widest = 0;
  for (const { times, values: v } of turns) {
    const n = times.length, g = keyAngle(v, n - 1, 0);
    const r = (keyAngle(v, n - 2, n - 1) / (times[n - 1] - times[n - 2]) + keyAngle(v, 0, 1) / (times[1] - times[0])) / 2;
    widest = Math.max(widest, g); gap += g * g; pace += r * g;
  }
  if (widest < seam * DEG || !(pace > 0)) return { flips, closed: 0 };
  const closed = Math.min(0.1, Math.max(1 / 60, gap / pace)), end = clip.duration + closed;
  for (const t of clip.tracks) {
    const size = t.getValueSize(), n = t.times.length;
    const times = new Float32Array(n + 1), values = new t.values.constructor((n + 1) * size);
    times.set(t.times); times[n] = end;
    values.set(t.values); values.set(t.values.subarray(0, size), n * size);
    t.times = times; t.values = values;
  }
  clip.duration = end;
  return { flips, closed };
}

/**
 * A closed loop's rotations and places laid on smooth curves at `rate` keys a second. The exports hold 30 keys a second
 * and three goes from one to the next in a straight line: drawn at 60, a limb turned a corner on every second picture - the
 * sprint's hands shook 3 x as much as their swing asks for. A Catmull-Rom curve through the same keys, round the loop's
 * seam: the clip's keys stay where they were.
 * @param {THREE.AnimationClip} clip modified in place; its last key equals its first (smoothGait)
 */
export function curveLoop(clip, rate = 60) {
  const D = clip.duration, n = Math.max(2, Math.round(D * rate));
  for (const t of clip.tracks) {
    const turn = /\.quaternion$/.test(t.name), size = t.getValueSize(), T = t.times, N = T.length;
    if (N < 4 || !(turn || /\.position$/.test(t.name))) continue;
    const V = Float64Array.from(t.values), at = (k, c) => V[k * size + c];
    if (turn) for (let k = 1; k < N; k++) {                            // (the same turn has two signs: the nearer to the last)
      let dot = 0; for (let c = 0; c < 4; c++) dot += at(k - 1, c) * at(k, c);
      if (dot < 0) for (let c = 0; c < 4; c++) V[k * 4 + c] *= -1;
    }
    let turned = 1;                                                    // (round the loop it may come back with the other sign)
    if (turn) { let dot = 0; for (let c = 0; c < 4; c++) dot += at(0, c) * at(N - 1, c); if (dot < 0) turned = -1; }
    // (what the last key lacks of the first - up to a degree in the packed clips, a twitch each stride - made up along the way)
    for (let c = 0; c < size; c++) { const gap = at(0, c) * turned - at(N - 1, c); for (let k = 1; k < N; k++) V[k * size + c] += (gap * (T[k] - T[0])) / (T[N - 1] - T[0]); }
    // the key before the first is the one before the last, a loop earlier; and so after the last
    const time = (k) => (k < 0 ? T[N - 1 + k] - D : k >= N ? T[k - N + 1] + D : T[k]);
    const val = (k, c) => (k < 0 ? at(N - 1 + k, c) * turned : k >= N ? at(k - N + 1, c) * turned : at(k, c));
    const times = new Float32Array(n + 1), out = new Float32Array((n + 1) * size);
    for (let i = 0, k = 0; i <= n; i++) {
      const x = i === n ? T[N - 1] : T[0] + ((T[N - 1] - T[0]) * i) / n;
      while (k < N - 2 && x > T[k + 1]) k++;
      const h = T[k + 1] - T[k], u = (x - T[k]) / h, u2 = u * u, u3 = u2 * u;
      let len = 0;
      for (let c = 0; c < size; c++) {
        const p1 = val(k, c), p2 = val(k + 1, c);
        const m1 = ((p2 - val(k - 1, c)) / (T[k + 1] - time(k - 1))) * h, m2 = ((val(k + 2, c) - p1) / (time(k + 2) - T[k])) * h;
        const v = (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2;
        out[i * size + c] = v; len += v * v;
      }
      if (turn) { len = Math.sqrt(len) || 1; for (let c = 0; c < 4; c++) out[i * 4 + c] /= len; }
      times[i] = x;
    }
    t.times = times; t.values = out;
  }
}

/** A single frame of `clip` at time t, as a clip (play it held at time 0). */
export function bakePose(clip, name, t) {
  return bakeSubclip(clip, name, t, t + 1 / 30, 30);
}

const _bound = new WeakMap(); // root -> clip -> [target property, interpolant][]

/**
 * Pose `root`'s bones as `clip` has them at time t, without a mixer: a mixer writes only the values that
 * changed since its own last update, so it cannot be asked for the same frame twice (and it would not
 * overwrite a pose set by hand). The tracks are bound once per root and clip. A clip without tracks
 * leaves the pose as it is.
 * @param {THREE.Object3D} root the mixer's root (the model)
 * @param {THREE.AnimationClip} clip
 * @param {number} t seconds
 */
export function poseFromClip(root, clip, t) {
  if (!clip || !clip.tracks) return;
  let byClip = _bound.get(root);
  if (!byClip) _bound.set(root, (byClip = new Map()));
  let bound = byClip.get(clip);
  if (!bound) {
    bound = [];
    for (const track of clip.tracks) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const node = THREE.PropertyBinding.findNode(root, nodeName);
      const target = node && node[propertyName];
      if (target && typeof target.fromArray === 'function') bound.push([target, track.createInterpolant()]);
    }
    byClip.set(clip, bound);
  }
  for (const [target, interp] of bound) target.fromArray(interp.evaluate(t));
}
