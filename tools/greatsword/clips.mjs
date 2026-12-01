/**
 * DREADNOUGHT's greatsword moveset as key poses (tools/greatsword/solver.mjs parameters; his rig's frame, source
 * units: +Z ahead, +X his left, +Y up; angles [pitch, yaw, roll] in degrees). Each clip is authored the way an
 * animator blocks a move - anticipation, the strike, follow-through, recovery - and every frame between the keys is
 * interpolated and solved by tools/greatsword/bake.mjs. Keys marked `opt` have their sword placement refined by
 * tools/greatsword/optimize.mjs (wrists, reach, clearance) before baking.
 *
 * Timings follow the moveset's frame data (design/weapons.md; the game reads the same numbers from
 * CONFIG.dreadnought.sword): clip seconds = game seconds (the clips play at 1x).
 */

/** Unit vector. */
export const n3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
/** Direction a turned toward b by `deg` degrees along their great circle (no further than b). */
export function toward(a, b, deg) {
  const A = n3(a), B = n3(b), th = angle(A, B);
  if (th < 1e-6) return A;
  const s = Math.min(1, (deg * Math.PI) / 180 / th), w1 = Math.sin((1 - s) * th) / Math.sin(th), w2 = Math.sin(s * th) / Math.sin(th);
  return n3([A[0] * w1 + B[0] * w2, A[1] * w1 + B[1] * w2, A[2] * w1 + B[2] * w2]);
}
/**
 * A pose a fraction w of the way from p to q: the trunk's channels and the sword's grip lerped, its aim along the
 * great circle (a seed for a key the optimiser refines - a breakdown between two poses).
 */
export function between(p, q, w) {
  const l = (a, b) => a.map((v, i) => v + (b[i] - v) * w);
  const out = {};
  for (const c of ['hips', 'pelvis', 'chest', 'head']) if (p[c] && q[c]) out[c] = l(p[c], q[c]);
  if (p.sword && q.sword) {
    const A = n3(p.sword.aim), B = n3(q.sword.aim);
    out.sword = { grip: l(p.sword.grip, q.sword.grip), aim: toward(A, B, (w * angle(A, B) * 180) / Math.PI), roll: (p.sword.roll || 0) * (1 - w) + (q.sword.roll || 0) * w };
  }
  return out;
}
/** A pose moved by (dx, dz): hips, feet and sword grip (the root's travel over a move). */
export function moved(p, dx, dz) {
  const m = (v) => (v ? [v[0] + dx, v[1], v[2] + dz] : v);
  const out = { ...p, hips: m(p.hips) };
  for (const f of ['lfoot', 'rfoot']) if (p[f]) out[f] = { ...p[f], at: m(p[f].at) };
  if (p.sword) out.sword = { ...p.sword, grip: m(p.sword.grip) };
  return out;
}

/**
 * THE COMBAT STANCE: feet staggered (left foot forward, the rear foot turned out), knees bent, the hips low and
 * turned toward the sword side, the chest a little less (the left shoulder comes forward so both hands reach the
 * handle), the head square to the enemy; both hands on the handle at his right hip, the blade rising diagonally in
 * front of him to the upper right. Its sword placement is optimised (both wrists, reach, clearance) once.
 */
export const STANCE = {
  hips: [0.0, 0.935, -0.02], pelvis: [7, -30, 0], chest: [11, -22, 0], head: [-3, 0, 0],
  lfoot: { at: [0.2, 0.176, 0.17], rot: [0, 10, 0] }, rfoot: { at: [-0.26, 0.176, -0.21], rot: [0, -32, 0] },
  sword: { grip: [-0.2206, 1.0774, 0.41], aim: [-0.4862, 0.7443, 0.4578], roll: 0.7387 },
  lw: 1,
};

/**
 * The breathing idle in the stance: a loop (first key = last key). On the breath in the chest lifts and opens, the
 * shoulders rise, the hands and the blade come up and the hips settle a little; the blade's tip drifts a beat behind
 * the chest (its weight), and the weight sways gently between the feet. One key beyond each end of the loop (its
 * neighbours across the seam) gives the seam the same smooth tangents as every other key: no hitch as it loops.
 */
export function idleClip(S) {
  const P = 3.2, N = 8, lagT = 0.3; // the loop (s), keys per breath, the blade's drift behind the chest (s)
  const tilt = (aim, deg) => { // turned about his left-right axis: positive tips the blade back
    const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return n3([aim[0], aim[1] * c - aim[2] * s, aim[1] * s + aim[2] * c]);
  };
  const breath = (i) => {
    const ph = (2 * Math.PI * i) / N, a = Math.sin(ph), d = Math.sin(ph - (2 * Math.PI * lagT) / P), sway = Math.cos(ph);
    return {
      t: (P * i) / N,
      hips: [S.hips[0] + 0.006 * sway, S.hips[1] - 0.012 * a, S.hips[2]],
      chest: [S.chest[0] - 3 * a, S.chest[1] + 0.8 * a, S.chest[2]],
      head: [S.head[0] + 1.6 * a, S.head[1] - 0.6 * a, S.head[2]],
      pelvis: [S.pelvis[0], S.pelvis[1] + 0.5 * a, S.pelvis[2]],
      lclav: [0, 0, 2 * a], rclav: [0, 0, -2 * a], // (each shoulder raised on the breath in)
      sword: { ...S.sword, grip: [S.sword.grip[0], S.sword.grip[1] + 0.02 * a, S.sword.grip[2] - 0.006 * a], aim: tilt(S.sword.aim, 1.5 * d) },
    };
  };
  const keys = [];
  for (let i = -1; i <= N + 1; i++) keys.push(breath(i));
  keys[1] = { ...S, ...keys[1] }; // t = 0: the stance's feet and hands
  return { name: 'GS_Idle', duration: P, fps: 30, loop: true, keys };
}

/**
 * LIGHT 1 - HORIZONTAL CLEAVE (0.45 s to the chain point region; recovery tail to the stance). A short coil to the
 * right with the blade drawn back level, then the hips start the turn, the chest follows and the blade comes through
 * flat at waist height across his front (edge leading), the front foot stepping forward with it; the follow-through
 * carries the blade round to his left and settles (the chain pose LIGHT 2 starts from); left alone, he recovers into
 * the stance, the rear foot following the step.
 */
export function light1(S) {
  const step = 0.22;
  const F = moved(S, 0, step);
  return {
    name: 'GS_Light1', duration: 0.66, fps: 60,
    // overlapping action: the hips start the turn, the head settles last (the chest stays with the blade: the hands
    // hold it - a chest trailing a blade on time would fold the off arm)
    lag: { pelvis: -0.015, head: 0.03 },
    keys: [
      { t: 0, ...S, stop: true },
      // the coil: the body turns away, the blade drawn back level on his right, the weight back; both feet planted
      // (drawn back no further to his side: the off hand would have to fold round the handle)
      { t: 0.1, stop: true, opt: { cone: 18, box: 0.09, rollFree: true },
        hips: [-0.03, 0.925, -0.05], pelvis: [6, -50, 0], chest: [6, -64, -2], head: [-2, -8, 0],
        lfoot: { hold: true }, rfoot: { hold: true },
        sword: { grip: [-0.32, 1.12, 0.17], aim: n3([-0.85, 0.2, -0.42]), roll: 1.2 } },
      // the blade comes through his front sloping down - through a man-sized enemy's body, not over its head - the
      // knees bent into it, the front foot landing its step (contact)
      { t: 0.2, autoEdge: 1, hips: [0.0, 0.83, 0.06], pelvis: [9, -2, 0], chest: [15, 4, 1], head: [-3, 0, 0],
        lfoot: { ...F.lfoot, lift: 0.05 },
        sword: { grip: [-0.04, 0.88, 0.44], aim: n3([0.28, -0.36, 0.96]), roll: 0 } },
      { t: 0.26, autoEdge: 1, pelvis: [9, 26, 0], chest: [14, 40, 2], hips: [0.01, 0.83, 0.1],
        rfoot: { at: [-0.26, 0.176, -0.21], rot: [0, -18, 0] }, // (the rear heel pivots with the turn)
        sword: { grip: [0.1, 0.87, 0.36], aim: n3([0.84, -0.36, 0.54]), roll: 0 } },
      // the follow-through: carried round to his left (as far as his lead arm takes it across him), decelerating,
      // settled (the chain pose); the torso has carried the blade round, the hands stay before his chest
      { t: 0.33, stop: true, autoEdge: 0, opt: { cone: 14, box: 0.07, rollFree: true },
        hips: [0.02, 0.86, 0.12], pelvis: [8, 40, 0], chest: [11, 58, 2], head: [-2, 8, 0],
        sword: { grip: [0.14, 0.99, 0.32], aim: n3([0.85, -0.18, 0.5]), roll: 0 } },
      // recovery: the blade raised beside his head on the way back (never across his face, never through his body)...
      { t: 0.5, opt: { cone: 14, box: 0.07, rollFree: true },
        hips: [0.01, 0.92, 0.14], pelvis: [7, 4, 0], chest: [10, 10, 0], head: [-3, 2, 0],
        rfoot: { hold: true },
        sword: { grip: [-0.06, 1.16, 0.4], aim: n3([-0.2, 0.93, 0.3]), roll: 0 } },
      // ... and down into the stance, the rear foot stepping after the front one
      { t: 0.66, stop: true, ...F, rfoot: { ...F.rfoot, lift: 0.04 } },
    ],
  };
}

/**
 * LIGHT 2 - REVERSE DIAGONAL (from LIGHT 1's follow-through; contact 0.16, chain point 0.36). The blade's momentum
 * is turned over: it rises past his left shoulder, the wrists turning so the edge faces down, and comes down on a
 * diagonal from his upper left to his lower right across his front while the hips and chest turn back right and the
 * rear foot closes in under him (the weight moves onto it); it finishes low on his right (the chain pose LIGHT 3
 * starts from); left alone, he recovers into the stance.
 */
export function light2(S, from) {
  // no further travel of its own: the rear foot, left behind by LIGHT 1's step, follows it in - back to the stance's
  // width under him - as the blade comes down (the step drives the blow); the front foot stays planted throughout
  const F = moved(S, 0, 0.22);
  const follow = { at: F.rfoot.at, rot: F.rfoot.rot };
  const settled = { hips: [-0.02, 0.905, 0.2], pelvis: [10, -28, 0], chest: [15, -42, -3], head: [-2, -6, 0],
    sword: { grip: [-0.2, 0.98, 0.33], aim: n3([-0.62, -0.42, 0.66]), roll: 0 } };
  const rise = between(settled, F, 0.5);
  return {
    name: 'GS_Light2', duration: 0.74, fps: 60,
    lag: { pelvis: -0.035, head: 0.04 },
    keys: [
      { t: 0, ...from, stop: true },
      // the turn-over: the blade up past his left shoulder, edge to the front, weight still on the front foot
      { t: 0.11, stop: true, opt: { cone: 16, box: 0.08, rollFree: true },
        hips: [0.02, 0.93, 0.13], pelvis: [6, 30, 0], chest: [2, 42, 3], head: [-4, 10, 0],
        sword: { grip: [0.12, 1.34, 0.28], aim: n3([0.62, 0.58, -0.52]), roll: 0 } },
      // contact: coming down across his front on the diagonal, the rear foot landing beside him (its step began with
      // the move: 0.16 s, lifted)
      { t: 0.16, autoEdge: 1, hips: [0.0, 0.92, 0.18], pelvis: [9, 2, 0], chest: [12, -6, -2], head: [-3, 0, 0],
        rfoot: { ...follow, lift: 0.05 },
        sword: { grip: [-0.02, 1.24, 0.44], aim: n3([0.38, 0.42, 0.82]), roll: 0 } },
      { t: 0.22, autoEdge: 1, hips: [-0.01, 0.91, 0.2], pelvis: [10, -18, 0], chest: [14, -30, -3],
        sword: { grip: [-0.14, 1.06, 0.4], aim: n3([-0.42, -0.12, 0.9]), roll: 0 } },
      // the follow-through low on his right, settled (the chain pose)
      { t: 0.3, autoEdge: 0, stop: true, opt: { cone: 14, box: 0.07, rollFree: true }, ...settled },
      { t: 0.36, stop: true },
      // recovery: the blade swung up into the guard - kept out in front of his hip on the way (a breakdown)
      { t: 0.54, opt: { cone: 24, box: 0.1, rollFree: true }, ...rise,
        sword: { ...rise.sword, grip: [rise.sword.grip[0], rise.sword.grip[1], rise.sword.grip[2] + 0.05] } },
      { t: 0.74, stop: true, ...F },
    ],
  };
}

/**
 * LIGHT 3 - EXECUTIONER CLEAVE (from LIGHT 2's follow-through; contact 0.40). The big one: the blade swung back and
 * up behind his right shoulder, the body coiled and leaning back on the rear foot (a readable wind-up), then the
 * front foot lunges and the whole body uncoils and drops into a descending diagonal from his upper right to his lower
 * left, the blade finishing just over the ground before his left foot; he holds the finish (the longer recovery)
 * before rising into the stance.
 */
export function light3(S, from) {
  const step = 0.29;
  const base = 0.22; // where LIGHT 2 left his stance (LIGHT 1's step)
  const F = moved(S, 0, base + step);
  const held = { hips: [0.012, 0.865, base + 0.2], chest: [24, 33, 3] };
  return {
    name: 'GS_Light3', duration: 1.05, fps: 60,
    lag: { pelvis: -0.04, head: 0.045 },
    keys: [
      { t: 0, ...from, stop: true },
      // the wind-up: back and up behind his right shoulder, leaning back - the hips drawn back over the rear foot
      // (the root gives ground before the lunge: the contrast that sells it)
      { t: 0.24, opt: { cone: 18, box: 0.09, rollFree: true },
        hips: [-0.05, 0.93, base - 0.15], pelvis: [0, -40, 0], chest: [-6, -50, -4], head: [-6, -8, 0],
        sword: { grip: [-0.16, 1.55, base + 0.01], aim: n3([-0.36, 0.62, -0.7]), roll: 0 } },
      // (the front foot starts its lunge a beat before the body uncoils)
      { t: 0.27, lfoot: { hold: true } },
      { t: 0.3, stop: true, hips: [-0.05, 0.925, base - 0.16], chest: [-8, -54, -5] },
      // contact: the lunge lands, the body drops and uncoils, the blade crossing his front on the diagonal
      { t: 0.4, autoEdge: 1, hips: [0.0, 0.89, base + 0.12], pelvis: [12, 8, 0], chest: [20, 16, 3], head: [0, 0, 0],
        lfoot: { at: F.lfoot.at, rot: F.lfoot.rot, lift: 0.08 },
        sword: { grip: [0.0, 1.2, base + 0.52], aim: n3([-0.36, 0.42, 0.83]), roll: 0 } },
      { t: 0.46, autoEdge: 1, hips: [0.01, 0.86, base + 0.18], pelvis: [14, 22, 0], chest: [25, 30, 4],
        sword: { grip: [0.1, 0.96, base + 0.46], aim: n3([0.45, -0.36, 0.82]), roll: 0 } },
      // the finish: driven down before his left foot at full speed and stopped dead there (an impact), then held
      { t: 0.54, autoEdge: 0, hit: 1.3, opt: { cone: 14, box: 0.07, rollFree: true },
        hips: [0.015, 0.85, base + 0.2], pelvis: [15, 26, 0], chest: [27, 36, 4], head: [6, 6, 0],
        sword: { grip: [0.16, 0.86, base + 0.38], aim: n3([0.58, -0.6, 0.55]), roll: 0 } },
      { t: 0.72, stop: true, ...held, rfoot: { hold: true } },
      // rising into the stance, the blade swung back up through the guard, settling as it arrives
      { t: 1.05, stop: true, ease: 'out', ...F, rfoot: { ...F.rfoot, lift: 0.05 } },
    ],
  };
}

/**
 * The pose a clip's spec holds at its key nearest time t (for chaining a move from another's follow-through). The
 * feet as their last entries put them (a held foot is where it was; the chain times have both feet planted).
 */
export function keyAt(spec, t) {
  let p = {};
  const prevFeet = {};
  for (const k of spec.keys) {
    if (k.t > t + 1e-6) break;
    p = { ...p, ...k, sword: { ...(p.sword || {}), ...(k.sword || {}) } };
    for (const f of ['lfoot', 'rfoot']) {
      if (!k[f] || k[f].hold) { if (k[f]) p[f] = prevFeet[f]; continue; }
      const { flow: _f, hit: _h, lift: _l, ...e } = k[f];
      p[f] = { ...(prevFeet[f] || {}), ...e };
    }
    prevFeet.lfoot = p.lfoot; prevFeet.rfoot = p.rfoot;
  }
  const { t: _t, opt: _o, stop: _s, hit: _hi, ease: _e, autoEdge: _a, strikeOpt: _so, ...pose } = p;
  return pose;
}

/**
 * CATACLYSM SLAM (1.70 s; the blade meets the ground at 1.10). He plants his feet wide (the front foot out), brings
 * the sword up through the centre line and raises it over his head in both hands, leaning back as he gathers it -
 * a held peak - then drives it down over his head with his whole body, the knees folding and the chest pitching
 * over as the blade strikes the ground well in front of him; he holds the impact, then pulls it free and rises into
 * the stance. The blade stays in the swing's plane (his centre line, the edge leading) from the raise to the strike:
 * no turn of the wrists in the downswing.
 */
export function slam(S) {
  // the front foot steps out wide; the rear foot stays where it stands and turns out on its heel (no skate)
  const plantL = { at: [0.27, 0.176, 0.34], rot: [0, 14, 0] }, plantR = { at: S.rfoot.at, rot: [0, -40, 0] };
  const inPlane = { cone: 24, box: 0.1, rollRange: 30, edgeEither: true };
  return {
    name: 'GS_Slam', duration: 1.7, fps: 60,
    lag: { pelvis: -0.035, head: 0.045 },
    keys: [
      { t: 0, ...S, stop: true },
      // planted wide, the blade brought up the centre line
      { t: 0.22, opt: { ...inPlane, cone: 18, box: 0.08 }, hips: [0.0, 0.905, 0.04], pelvis: [4, -12, 0], chest: [3, -4, 0], head: [-4, 0, 0],
        lfoot: { ...plantL, lift: 0.05 }, rfoot: plantR,
        sword: { grip: [-0.04, 1.32, 0.36], aim: n3([0.0, 0.95, 0.3]), edge: [0, -0.3, 1] } },
      // raised over his head, leaning back, gathering it
      { t: 0.6, opt: inPlane, hips: [0.0, 0.925, -0.03], pelvis: [-6, -8, 0], chest: [-16, -4, 0], head: [-14, 0, 0],
        sword: { grip: [-0.03, 1.7, 0.2], aim: n3([0.0, 0.62, -0.78]), edge: [0, 0.78, 0.62] } },
      // the peak, held: a touch further back
      { t: 0.86, stop: true, opt: inPlane, hips: [0.0, 0.93, -0.05], pelvis: [-8, -8, 0], chest: [-20, -4, 0], head: [-16, 0, 0],
        sword: { grip: [-0.03, 1.72, 0.17], aim: n3([0.0, 0.42, -0.9]), edge: [0, 0.9, 0.42] } },
      // the body starts down first; the blade, still up, comes after it
      { t: 0.92, hips: [0.0, 0.925, -0.04], chest: [-18, -4, 0] },
      // the downswing: the blade passes upright over his head - two thirds of its arc still ahead of it, so it gathers
      // speed all the way down (never fastest over his head)
      { t: 1.0, autoEdge: 1, hips: [0.0, 0.86, 0.05], pelvis: [10, -4, 0], chest: [16, -2, 0], head: [2, 0, 0],
        sword: { grip: [-0.03, 1.58, 0.42], aim: n3([0.0, 1.0, 0.05]) } },
      // contact: driven into the ground at full speed and stopped dead there - the tip bitten in (2 cm), knees folded,
      // chest over, the arms driven out ahead
      { t: 1.1, hit: 1.6, autoEdge: 1, strikeOpt: { groundAt: -0.02, box: 0.14, weights: { clear: 90 } }, hips: [0.0, 0.73, 0.13], pelvis: [20, -2, 0], chest: [48, 0, 0], head: [26, 0, 0],
        sword: { grip: [-0.02, 0.76, 0.76], aim: n3([0.0, -0.44, 0.9]) } },
      // the impact held: the body settles a touch over the bitten blade (the hands keep it in the ground)
      { t: 1.17, hips: [0.0, 0.745, 0.12], chest: [46, 0, 0], head: [20, 0, 0] },
      { t: 1.36, stop: true, hips: [0.0, 0.75, 0.12], chest: [44, 0, 0], head: [16, 0, 0] },
      // pulled free: the hands rise first, drawing the blade out of the ground ahead of him...
      { t: 1.45, opt: { cone: 16, box: 0.08, rollRange: 30, groundMin: 0.06 }, hips: [0.0, 0.79, 0.1], pelvis: [16, -4, 0], chest: [32, -4, 0], head: [12, 0, 0],
        sword: { grip: [-0.04, 0.92, 0.72], aim: n3([0.0, -0.2, 0.98]), roll: 1.9 } },
      // ...then lever it up (the edge rising), his chest coming up; the feet start back in
      { t: 1.56, opt: { cone: 20, box: 0.08, rollRange: 35, edgeEither: true, groundMin: 0.1 }, hips: [0.0, 0.83, 0.07], pelvis: [12, -8, 0], chest: [20, -8, 0], head: [6, 0, 0],
        lfoot: { hold: true }, rfoot: { hold: true },
        sword: { grip: [-0.08, 0.98, 0.62], aim: n3([-0.15, 0.25, 0.96]), edge: [0, 1, -0.25] } },
      // rising into the stance (the front foot back in)
      { t: 1.7, stop: true, ...S, lfoot: { ...S.lfoot, lift: 0.04 } },
    ],
  };
}

/**
 * THE ROLL (0.80 s; evasion 0.10-0.42). He sinks, dives forward and rolls over his upper back - tucked, the knees to
 * his chest, the chin down - with the greatsword held in both hands at his right flank, the blade laid back along
 * his thigh (it turns with him, clear of the ground), and as he comes up the blade swings forward along his front
 * so it points ahead, never into the ground; his feet come down ~1.16 units (3.2 m) ahead and he rises into the
 * stance. The game turns him toward the stick first: the roll goes wherever he is pushed.
 */
export function roll(S) {
  const D = 1.16; // forward travel
  const tuck = { l: { loc: [0.15, -0.28, 0.18], rotL: [-40, 0, 0] }, r: { loc: [-0.15, -0.28, 0.18], rotL: [-40, 0, 0] } };
  // in his chest's frame: the lead fist at his right hip, the blade laid back outside his right thigh (level behind
  // him as he sinks - clear of the ground - pointing up as he dives, ahead of him on his back)
  const tucked = { grip: [-0.32, -0.26, 0.14], aim: n3([-0.12, -0.75, -0.65]), roll: 1.3 };
  // over his back: the blade along his body toward his feet (up and ahead of him, out of the ground)
  const along = { grip: [-0.3, -0.28, 0.16], aim: n3([-0.08, -0.96, 0.12]), roll: 1.3 };
  // coming out of it: the blade swung forward along his front, then up as his chest comes over - level ahead of him
  // in the world all the while (it never points into the ground)
  const rising = { grip: [-0.22, -0.3, 0.3], aim: n3([-0.1, -0.55, 0.83]), roll: 1.3 };
  // (its turn about the blade kept between the rising key's and the stance's: no twist back and forth)
  const risen = { grip: [-0.22, -0.32, 0.36], aim: n3([-0.25, 0.58, 0.77]), roll: 1.2 };
  const land = (f) => ({ at: [f.at[0], 0.176, f.at[2] + D], rot: f.rot, fw: 0 });
  return {
    name: 'GS_Roll', duration: 0.8, fps: 60,
    keys: [
      { t: 0, ...S, stop: true },
      // the sink: hips down, chest over, the sword snapped in to his right flank (a dodge: the blade gets out of the
      // way at once)
      { t: 0.1, floor: true, opt: { cone: 22, box: 0.08, rollFree: true, groundMin: 0.12 }, hips: [0.0, 0.72, 0.1], pelvis: [30, -10, 0], chest: [50, -6, 0], head: [40, 0, 0],
        lfoot: { at: S.lfoot.at, rot: S.lfoot.rot, loc: tuck.l.loc, rotL: tuck.l.rotL, fw: 0 }, rfoot: { at: S.rfoot.at, rot: S.rfoot.rot, loc: tuck.r.loc, rotL: tuck.r.rotL, fw: 0 },
        sword: { ...S.sword, loc: tucked, sw: 1 } },
      // the dive: over the front, tucking (the feet come up to him)
      { t: 0.2, hips: [0.0, 0.56, 0.42], pelvis: [110, 0, 0], chest: [140, 0, 0], head: [165, 0, 0], ground: 1,
        lfoot: { fw: 1 }, rfoot: { fw: 1 } },
      // over the upper back
      { t: 0.31, opt: { cone: 20, box: 0.08, rollFree: true }, hips: [0.0, 0.5, 0.72], pelvis: [215, 0, 0], chest: [245, 0, 0], head: [265, 0, 0], ground: 1,
        sword: { loc: along, sw: 1 } },
      // coming up, the blade swinging forward (clear of the floor); the feet still tucked
      { t: 0.42, opt: { cone: 24, box: 0.1, rollFree: true, groundMin: 0.08, groundRel: true }, hips: [0.0, 0.52, 0.96], pelvis: [300, 0, 0], chest: [322, 0, 0], head: [340, 0, 0], ground: 1,
        lfoot: { hold: true }, rfoot: { hold: true },
        sword: { loc: rising, sw: 1 } },
      // the feet planted under him, a deep crouch, the sword out level ahead of him
      { t: 0.48, floor: true, opt: { cone: 22, box: 0.1, rollRange: 25, groundMin: 0.1 }, hips: [0.0, 0.58, 1.05], pelvis: [352, -10, 0], chest: [384, -8, 0], head: [366, 0, 0], ground: 1,
        lfoot: land(S.lfoot), rfoot: land(S.rfoot),
        sword: { loc: risen, sw: 1 } },
      // rising over his feet, the sword ahead of him
      { t: 0.57, floor: true, opt: { cone: 22, box: 0.1, rollFree: true, groundMin: 0.08 }, hips: [0.0, 0.76, D - 0.05], pelvis: [370, -14, 0], chest: [396, -12, 0], head: [368, 0, 0],
        sword: { grip: [-0.18, 0.86, D + 0.36], aim: n3([-0.3, 0.6, 0.74]), roll: 1.0, sw: 0 } },
      // into the stance
      { t: 0.8, stop: true, ...moved(S, 0, D), pelvis: [S.pelvis[0] + 360, S.pelvis[1], S.pelvis[2]], chest: [S.chest[0] + 360, S.chest[1], S.chest[2]], head: [S.head[0] + 360, S.head[1], S.head[2]],
        sword: { ...moved(S, 0, D).sword, sw: 0 } },
    ],
  };
}

/**
 * WARLORD'S REJECTION (1.15 s): one move in two blows. A quick diagonal cut from his upper right (contact 0.20)
 * staggers the enemy; the blade comes back up in front of him, the left hand lets go and swings out for balance and
 * the sword is raised at his right side in the right hand, the blade up (clear of the ground and of the kicking
 * leg); his weight goes onto the front foot, the rear knee comes up and he drives a front kick through the
 * enemy's middle - the hips extending, the chest leaning back against it (contact 0.53) - holds it, re-chambers as
 * the sword swings forward and up at his right, sets the foot down a little ahead, takes the handle in both hands
 * again and settles into the stance.
 */
export function kick(S) {
  const F = moved(S, 0, 0.12);
  // in his chest's frame: the sword raised at his right side in the right hand (the elbow down, the fist at his chest's
  // height, close to him: his weight over the support foot), the blade up - clear of the kicking leg and of the
  // ground, and it leans back with him through the kick
  const aside = { grip: [-0.34, 0.02, 0.12], aim: n3([-0.28, 0.9, -0.25]), roll: 1.0 };
  const cutEnd = n3([0.55, -0.3, 0.78]);
  return {
    name: 'GS_Kick', duration: 1.15, fps: 60,
    lag: { pelvis: -0.035, head: 0.04 },
    keys: [
      { t: 0, ...S, stop: true },
      // the blade cocked up past his right shoulder; both feet planted
      { t: 0.09, stop: true, opt: { cone: 18, box: 0.08, rollFree: true }, hips: [-0.02, 0.94, -0.03], pelvis: [5, -40, 0], chest: [4, -44, -2], head: [-3, -4, 0],
        lfoot: { hold: true },
        sword: { grip: [-0.15, 1.4, 0.24], aim: n3([-0.32, 0.74, -0.58]), roll: 1.0 } },
      // the cut: down across his front on the diagonal (one even arc), a short step in with the front foot
      { t: 0.2, autoEdge: 1, hips: [0.0, 0.92, 0.06], pelvis: [10, 0, 0], chest: [14, 10, 2], head: [-3, 0, 0],
        lfoot: { ...F.lfoot, lift: 0.04 },
        sword: { grip: [0.0, 1.2, 0.5], aim: n3([-0.3, 0.42, 0.86]), roll: 1.0 } },
      // the cut's end: across his front, not dropped low (the blade has less to climb back)
      { t: 0.28, autoEdge: 1, stop: true, opt: { cone: 14, box: 0.07, rollFree: true }, hips: [0.02, 0.915, 0.08], pelvis: [10, 18, 0], chest: [15, 28, 3],
        rfoot: { hold: true },
        sword: { grip: [0.12, 1.02, 0.4], aim: cutEnd, roll: 1.0 } },
      // the blade brought back up in front of him in both hands - unhurried, no second slash - his weight moving over
      // the front foot, leaning onto it; the rear knee rising
      { t: 0.4, lw: 1, opt: { cone: 20, box: 0.08, rollFree: true }, hips: [0.12, 0.925, 0.12], pelvis: [2, 10, -2], chest: [2, 8, -3], head: [-3, 0, 0],
        sword: { grip: [-0.12, 1.18, 0.32], aim: n3([-0.25, 0.92, 0.22]), roll: 1.0 } },
      // the left hand peels off the handle and swings out for balance; the sword raised at his right in one hand; the
      // rear knee chambered under him (the foot came up over 0.28-0.46, lifted)
      { t: 0.46, lw: 0, opt: { cone: 26, box: 0.1, rollFree: true }, hips: [0.16, 0.93, 0.16], pelvis: [-4, 8, -3], chest: [-6, 6, -4], head: [-2, 0, 0],
        rfoot: { at: [-0.04, 0.56, 0.16], rot: [-20, -6, 0], lift: 0.06 },
        lfree: { wrist: [0.5, 1.12, 0.16], pole: [1, -0.4, -0.3] },
        sword: { loc: aside, sw: 1 } },
      // the kick: the leg snaps out through the enemy's middle at full speed and locks (an impact), hips extended,
      // chest back - his weight over the support foot
      { t: 0.54, hips: [0.16, 0.94, 0.2], pelvis: [-14, 6, -3], chest: [-17, 4, -4], head: [-6, 0, 0],
        rfoot: { at: [0.0, 0.62, 0.86], rot: [-65, -4, 0], hit: 1.2 },
        lfree: { wrist: [0.52, 1.18, 0.1] } },
      { t: 0.64, stop: true, rfoot: { at: [0.0, 0.61, 0.85], rot: [-62, -4, 0] } },
      // re-chamber (the foot on its way back down, flowing); the sword swung forward and up in front of his right side,
      // the left hand coming in under it
      { t: 0.77, lw: 0, opt: { cone: 22, box: 0.05, rollFree: true, weights: { cramp: 8 } }, hips: [0.05, 0.935, 0.17], pelvis: [-2, 4, 0], chest: [0, 2, 1],
        rfoot: { at: [-0.06, 0.5, 0.26], rot: [-15, -10, 0], flow: true },
        lfree: { wrist: [0.06, 1.04, 0.38] },
        sword: { grip: [-0.24, 1.08, 0.44], aim: n3([-0.3, 0.84, 0.45]), roll: 1.0, sw: 0 } },
      // the foot set down a little ahead, the left hand back on the handle, the weight back between the feet
      { t: 0.88, lw: 1, opt: { cone: 16, box: 0.06, rollFree: true }, hips: [0.0, 0.93, 0.1], pelvis: [6, -20, 0], chest: [10, -14, 0], rfoot: { at: [-0.26, 0.176, -0.09], rot: [0, -30, 0] },
        sword: { grip: [-0.21, 1.08, 0.39], aim: n3([-0.45, 0.76, 0.47]), roll: 1.0 } },
      { t: 1.15, stop: true, ...F, lw: 1, sword: { ...F.sword, sw: 0 } },
    ],
  };
}
