/**
 * CINEMATIC CAMERA DIRECTOR (design/ultimates.md). Shared by every cinematic ultimate: a shot is data -
 * what to frame (a subject), from where (a view and an elevation), how big (the share of the frame the
 * subject fills, so framing is in the subject's own heights and a 3.6 m Toaku and a 5.2 m Dreadnought get
 * the same composition), what lens, and how all of it moves over the shot. Shots blend from the previous
 * pose or cut; trauma-based shake rides on top. The camera is kept out of the floor, out of arena walls
 * (the map's camera reach) and out of every character's body, and a shot whose line of sight is blocked
 * by a character picks the nearest clear angle when it starts (so it never jitters).
 *
 * No DOM and no scene access: it writes a THREE.PerspectiveCamera it is handed and reads positions from
 * the context it is given, so it runs in unit tests (tests/unit/ultimate/director.test.mjs).
 *
 * Shot fields (all optional; `<field>To` = its value at the shot's end, eased by `ease`):
 *   subject  'attacker' | 'target' | 'midpoint' | 'impact' | 'arena' | 'scene' | {bone, of} | {weapon} | {point:[x,y,z]}
 *   view     'front' | 'back' | 'left' | 'right' | 'shoulder' | 'reverse' | 'aerial'   (relative to the subject's
 *            facing; 'shoulder': over the attacker's shoulder at the target, 'reverse': over the target's at the
 *            attacker's face - the near body frames one side, it never counts as blocking the view)
 *   yaw      extra yaw (rad) on top of the view (orbit: yaw -> yawTo)
 *   pitch    elevation of the camera above the look point (deg; negative = a low angle looking up)
 *   fit      share of the frame's height the subject fills (auto distance) | dist: distance in subject heights
 *   focus    look height on the subject (fraction of its height); side: sideways offset (subject heights)
 *   fov      vertical field of view (deg; default: the gameplay camera's)
 *   roll     camera roll (deg)
 *   pos/look explicit points ([x,y,z], scene units) for predefined positions (subject 'scene')
 *   dur, ease ('linear' | 'in' | 'out' | 'inOut'), blend (s from the previous pose; 0 = a cut), shake (0..1 floor)
 *   room     (0..1) the shot wants its distance: an angle where the arena's walls would push the camera in to less
 *            than `room` of it counts as blocked, like a body in the way (the nearest roomy angle is taken)
 *
 * On top of a shot: `shake` (trauma: angular noise, decaying) and `kick` (a blow's directional jolt of the view and a
 * punch of the lens, springing back) - both ride on whatever the shot does and never move its framing for good.
 */
import * as THREE from 'three';

/** Easing curves. */
export const EASE = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => k * k * (3 - 2 * k),
  outCubic: (k) => 1 - (1 - k) ** 3,
  inCubic: (k) => k * k * k,
};

const VIEW_YAW = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2, aerial: Math.PI, shoulder: Math.PI, reverse: 0 };
const PITCH = { low: -12, eye: 4, high: 28, aerial: 68, top: 85 };
const DEG = Math.PI / 180;
const OCCLUSION_TRIES = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.25, -1.25];
/** Points of a shot (eased progress) checked for a clear view when it starts. */
const OCCLUSION_SAMPLES = [0, 0.25, 0.5, 0.75, 1];
/** Share of the frame's half-width around its centre line that declared scenery must stay out of. */
const OBSTACLE_SHARE = 0.6;
/** Room kept between the camera and declared scenery (m). */
const OBSTACLE_CLEARANCE = 0.3;

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Linear interpolation of a shot field toward its `<name>To` value. */
function field(shot, name, k, dflt) {
  const a = shot[name] ?? dflt;
  const b = shot[name + 'To'];
  return b === undefined || a === undefined ? a : a + (b - a) * k;
}
const vec = (a, out) => (Array.isArray(a) ? out.set(a[0], a[1], a[2]) : out.set(a.x, a.y, a.z));

/** Closest distance from point P to segment AB (3D), and the segment parameter there. */
export function segPointDist(ax, ay, az, bx, by, bz, px, py, pz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l2));
  const cx = ax + dx * t - px, cy = ay + dy * t - py, cz = az + dz * t - pz;
  return { d: Math.hypot(cx, cy, cz), t };
}

/**
 * Whether the line of sight camera -> look passes through a character's body (an upright capsule
 * {x, z, y0, y1, r}). Checked at several heights of the capsule's axis.
 */
export function blocked(pos, look, caps) {
  for (const c of caps) {
    for (let s = 0; s <= 4; s++) {
      const y = c.y0 + ((c.y1 - c.y0) * s) / 4;
      const { d, t } = segPointDist(pos.x, pos.y, pos.z, look.x, look.y, look.z, c.x, y, c.z);
      if (d < c.r && t > 0.02 && t < 0.98) return c;
    }
  }
  return null;
}

const _MID = new THREE.Vector3();
/**
 * Whether either of a two-shot's pair is hidden behind the other: the line from the camera to its middle (0.6 of its
 * height) passes through the other's body (`caps`: the pair's capsules, `ref` the body).
 */
export function pairHidden(pos, pair, caps) {
  for (let i = 0; i < 2; i++) {
    const f = pair[i], other = caps.filter((c) => c.ref === pair[1 - i]);
    if (!other.length || !f || !f.pos) continue;
    _MID.set(f.pos.x, f.pos.y + (f.height || 3) * 0.6, f.pos.z);
    if (blocked(pos, _MID, other)) return true;
  }
  return false;
}

const _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3();
/**
 * How near the middle of the frame a scenery obstacle (an upright cylinder {x, z, y0, y1, r}: a pillar, a lamp
 * pole) stands, seen from `pos` looking at `look`. The result is in shares of the frame's half-width, between its
 * vertical centre line and the cylinder's near side: 0 means it covers the centre line, Infinity means none of it
 * is in view. Only the part that is on screen counts, and only between the camera and the look point (what stands
 * behind the subject is background).
 * @param {number} tanHalf tan(vertical fov / 2)
 * @param {number} aspect the frame's width / height
 */
export function obstacleShare(pos, look, o, tanHalf, aspect) {
  _F.subVectors(look, pos);
  const L = _F.length();
  if (L < 1e-6) return Infinity;
  _F.divideScalar(L);
  _R.set(-_F.z, 0, _F.x); // forward x up: horizontal, screen-right
  if (_R.lengthSq() < 1e-12) _R.set(1, 0, 0); else _R.normalize();
  _U.crossVectors(_R, _F);
  const n = Math.min(40, Math.max(2, Math.ceil((o.y1 - o.y0) / 0.5)));
  let best = Infinity;
  for (let i = 0; i <= n; i++) {
    const px = o.x - pos.x, py = o.y0 + ((o.y1 - o.y0) * i) / n - pos.y, pz = o.z - pos.z;
    const along = px * _F.x + py * _F.y + pz * _F.z;
    if (along <= 0.02 * L || along >= 0.98 * L) continue;
    if (Math.abs(px * _U.x + py * _U.y + pz * _U.z) > along * tanHalf) continue; // above or below the frame there
    const side = Math.abs(px * _R.x + py * _R.y + pz * _R.z) - o.r;
    best = Math.min(best, Math.max(0, side) / (along * tanHalf * aspect));
  }
  return best;
}

/** The director. One per cinematic; `begin` takes the camera, `end` gives its lens back. */
export class CameraDirector {
  /** @param {{rng?:()=>number, maxShakeDeg?:number, maxRollDeg?:number}} [opts] */
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.maxShakeDeg = opts.maxShakeDeg ?? 2.4;
    this.maxRollDeg = opts.maxRollDeg ?? 2.8;
    this.camera = null;
    this.savedFov = 58;
    this.shot = null;
    this.t = 0;              // time in the current shot
    this.time = 0;           // time since begin (noise clock)
    this.trauma = 0;
    this.traumaDecay = 1.1;  // per second
    this.phase = [0, 1, 2, 3].map(() => this.rng() * 100);
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fov = 58;
    this.roll = 0;
    this.from = null;        // the pose a blend starts from {pos, look, fov, roll}
    this.blendT = 0;
    this.occYaw = 0;         // occlusion yaw offset chosen at the shot's start
    this.cuts = 0;
    this.shots = 0;
    this.kickX = 0;          // the view's directional jolt (deg, screen-right / up) and the lens punch (deg of fov)
    this.kickY = 0;
    this.kickFov = 0;
    this.kickDecay = 9;      // per second
  }

  /** Take `camera` (its current pose becomes the first blend's start). */
  begin(camera) {
    this.camera = camera;
    this.home = camera;
    this.savedFov = camera.fov;
    this.fov = camera.fov;
    this.pos.copy(camera.position);
    camera.getWorldDirection(_v);
    this.look.copy(camera.position).addScaledVector(_v, 10);
    this.roll = 0;
    return this;
  }

  /** Drive another camera from now on (a separate cinematic scene); `end` still restores the first one's lens. */
  retarget(camera) {
    this.camera = camera;
    this.fov = camera.fov;
    return this;
  }

  /**
   * Start a shot. `blend` s from the current pose (0 / undefined with cut: true = a cut).
   * @param {object} shot see the file header
   * @param {object} ctx framing context (see `subject`)
   */
  play(shot, ctx) {
    const blend = shot.cut ? 0 : shot.blend ?? 0;
    this.from = blend > 0 ? { pos: this.pos.clone(), look: this.look.clone(), fov: this.fov, roll: this.roll, dur: blend } : null;
    if (!(blend > 0)) this.cuts++;
    this.shots++;
    this.shot = shot;
    this.t = 0;
    this.blendT = 0;
    this.occYaw = 0;
    if (shot.clip !== false && ctx && (ctx.occluders || ctx.obstacles || shot.room > 0)) this.occYaw = this.solveOcclusion(shot, ctx);
    return this;
  }

  /**
   * A blow's jolt: the view thrown `x` deg toward screen-right and `y` deg up, the lens widened by `fov` deg - all
   * springing back at `decay`/s. Jolts add up (a barrage's rhythm) within a few degrees.
   */
  kick(x = 0, y = 0, fov = 0, decay) {
    this.kickX = Math.max(-8, Math.min(8, this.kickX + x));
    this.kickY = Math.max(-8, Math.min(8, this.kickY + y));
    this.kickFov = Math.max(-12, Math.min(16, this.kickFov + fov));
    if (decay !== undefined) this.kickDecay = decay;
  }

  /** Add camera shake (0..1 trauma; it decays by itself). */
  shake(amount, decay) {
    this.trauma = Math.min(1, Math.max(this.trauma, amount));
    if (decay !== undefined) this.traumaDecay = decay;
  }

  /**
   * The subject of a shot: {base (ground point), height, facing, focusY (look base height)}.
   * ctx: attacker, targets, impact (Vector3), arena {x,y,z,radius}, boneOf(f, name, out), weaponOf(f, out)
   */
  subject(spec, ctx, out = { base: new THREE.Vector3(), height: 1, facing: 0, size: 1 }) {
    const a = ctx.attacker, t0 = (ctx.targets && ctx.targets[0]) || null;
    const S = spec ?? 'attacker';
    out.bone = false; // (the object is reused from shot to shot: only a bone / weapon subject sets it again)
    const fighter = (f) => { out.base.copy(f.pos); out.height = f.height || 3; out.facing = f.facing || 0; out.size = out.height; return out; };
    if (S === 'attacker' && a) return fighter(a);
    if (S === 'target' && t0) return fighter(t0);
    if (S === 'midpoint' && a && t0) {
      out.base.copy(a.pos).add(t0.pos).multiplyScalar(0.5);
      out.height = Math.max(a.height || 3, t0.height || 3);
      out.facing = Math.atan2(t0.pos.x - a.pos.x, t0.pos.z - a.pos.z);
      out.size = Math.max(out.height, Math.hypot(t0.pos.x - a.pos.x, t0.pos.z - a.pos.z) + out.height * 0.6);
      return out;
    }
    if (S === 'impact' && ctx.impact) { out.base.copy(ctx.impact); out.height = a ? a.height : 3; out.facing = a ? a.facing : 0; out.size = out.height; return out; }
    if (S === 'arena' && ctx.arena) {
      const A = ctx.arena;
      out.base.set(A.x, A.y || 0, A.z);
      out.height = A.radius * 2; out.size = A.radius * 2;
      out.facing = a ? a.facing : 0;
      return out;
    }
    if (S === 'scene') { out.base.set(0, 0, 0); out.height = 1; out.facing = 0; out.size = 1; return out; }
    if (typeof S === 'object') {
      if (S.point) { vec(S.point, out.base); out.height = S.height || (a ? a.height : 3); out.facing = a ? a.facing : 0; out.size = out.height; return out; }
      const f = S.of === 'target' ? t0 : a;
      if (f && S.bone && ctx.boneOf && ctx.boneOf(f, S.bone, out.base)) { out.base.y -= (f.height || 3) * (S.focusBase ?? 0); out.height = f.height || 3; out.facing = f.facing || 0; out.size = out.height; out.bone = true; return out; }
      if (f && S.weapon && ctx.weaponOf && ctx.weaponOf(f, out.base)) { out.height = f.height || 3; out.facing = f.facing || 0; out.size = out.height; out.bone = true; return out; }
      if (f) return fighter(f);
    }
    if (a) return fighter(a);
    out.base.set(0, 0, 0); out.height = 3; out.facing = 0; out.size = 3;
    return out;
  }

  /**
   * The ideal (unclipped) pose of `shot` at eased progress `k` with an extra yaw `dyaw`.
   * @returns {{pos:THREE.Vector3, look:THREE.Vector3, fov:number, roll:number, dist:number}}
   */
  ideal(shot, k, ctx, dyaw = 0, out = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 58, roll: 0, dist: 0 }) {
    out.fov = field(shot, 'fov', k, this.savedFov);
    out.roll = field(shot, 'roll', k, 0) * DEG;
    if (shot.pos && shot.look) {
      // a predefined position (scene units)
      vec(shot.pos, out.pos); vec(shot.look, out.look);
      if (shot.posTo) out.pos.lerp(vec(shot.posTo, _v), k);
      if (shot.lookTo) out.look.lerp(vec(shot.lookTo, _w), k);
      out.dist = out.pos.distanceTo(out.look);
      return out;
    }
    const S = this.subject(shot.subject, ctx, this._subj || (this._subj = { base: new THREE.Vector3(), height: 1, facing: 0, size: 1 }));
    const view = shot.view || 'front';
    const pitch = (typeof shot.pitch === 'string' ? PITCH[shot.pitch] : field(shot, 'pitch', k, view === 'aerial' ? PITCH.aerial : PITCH.eye)) * DEG;
    const focus = field(shot, 'focus', k, view === 'aerial' ? 0 : 0.6);
    const side = field(shot, 'side', k, 0);
    // the look point: on the subject at `focus` of its height (a bone/weapon subject is the point itself)
    const fy = S.bone ? S.base.y + S.height * (focus - 0.6) * 0.5 : S.base.y + S.height * focus;
    let yawW = S.facing + (VIEW_YAW[view] ?? 0) + field(shot, 'yaw', k, 0) + dyaw;
    if (view === 'shoulder' && ctx.attacker && ctx.targets && ctx.targets[0]) {
      // over the attacker's shoulder toward the target: behind him on the line to it, off to `side`
      const a = ctx.attacker, t = ctx.targets[0];
      yawW = Math.atan2(a.pos.x - t.pos.x, a.pos.z - t.pos.z) + field(shot, 'yaw', k, 0) + dyaw;
      out.look.set(t.pos.x, t.pos.y + (t.height || 3) * focus, t.pos.z);
      const d = field(shot, 'dist', k, 0.9) * (a.height || 3);
      const rx = Math.cos(yawW), rz = -Math.sin(yawW);
      out.pos.set(a.pos.x + Math.sin(yawW) * d * Math.cos(pitch) + rx * side * a.height, a.pos.y + (a.height || 3) * focus + Math.sin(pitch) * d, a.pos.z + Math.cos(yawW) * d * Math.cos(pitch) + rz * side * a.height);
      out.dist = out.pos.distanceTo(out.look);
      return out;
    }
    if (view === 'reverse' && ctx.attacker && ctx.targets && ctx.targets[0]) {
      // over the target's shoulder toward the attacker's face: behind it on the line from him, off to `side`
      const a = ctx.attacker, t = ctx.targets[0], th = t.height || 3;
      yawW = Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) + field(shot, 'yaw', k, 0) + dyaw;
      // (a bone subject - his head - is followed exactly: the face stays framed whatever his pose)
      if (S.bone) out.look.copy(S.base); else out.look.set(a.pos.x, a.pos.y + (a.height || 3) * focus, a.pos.z);
      const d = field(shot, 'dist', k, 0.6) * th;
      const rx = Math.cos(yawW), rz = -Math.sin(yawW);
      out.pos.set(t.pos.x + Math.sin(yawW) * d * Math.cos(pitch) + rx * side * th, out.look.y + Math.sin(pitch) * d, t.pos.z + Math.cos(yawW) * d * Math.cos(pitch) + rz * side * th);
      out.dist = out.pos.distanceTo(out.look);
      return out;
    }
    let dist;
    if (shot.dist !== undefined) dist = field(shot, 'dist', k, 2) * S.height;
    else {
      // auto distance: the subject's size fills `fit` of the frame's height at this field of view
      const fit = Math.max(0.05, field(shot, 'fit', k, 0.75));
      dist = (S.size / fit) / (2 * Math.tan((out.fov * DEG) / 2));
    }
    // sideways (screen-right of the camera) offset: right = forward x up, forward = -(sin yaw, 0, cos yaw)
    const rx = Math.cos(yawW), rz = -Math.sin(yawW);
    out.look.set(S.base.x + rx * side * S.height, fy, S.base.z + rz * side * S.height);
    out.pos.set(
      out.look.x + Math.sin(yawW) * Math.cos(pitch) * dist,
      out.look.y + Math.sin(pitch) * dist,
      out.look.z + Math.cos(yawW) * Math.cos(pitch) * dist,
    );
    out.dist = dist;
    return out;
  }

  /** Character capsules that may block the camera (not the shot's own subject when it is a character). */
  capsules(ctx, shot) {
    const list = ctx.occluders ? ctx.occluders() : [];
    const subj = shot.subject === 'target' ? ctx.targets && ctx.targets[0] : shot.subject === 'attacker' || shot.subject === undefined ? ctx.attacker : null;
    // (over a body's shoulder, that body frames the shot: it does not block it)
    const near = shot.view === 'reverse' ? ctx.targets && ctx.targets[0] : shot.view === 'shoulder' ? ctx.attacker : null;
    return list.filter((c) => c.ref !== subj && c.ref !== near);
  }

  /**
   * The smallest extra yaw for which the shot stays clear all through: no character in its line of sight and no
   * declared scenery (ctx.obstacles) in the middle of its frame, checked on the poses the camera will really take
   * (limits applied). When no angle is clear all through, the one clear the longest (the smaller turn on a tie).
   */
  solveOcclusion(shot, ctx) {
    if (shot.pos && shot.look) return 0;
    let caps = this.capsules(ctx, shot);
    // a two-shot: each of the pair must stay in view past the other. The point between them lies inside both bodies
    // when they stand close (a barrage), so the line to it says nothing about them - only about anyone else.
    const pair = shot.subject === 'midpoint' && ctx.attacker && ctx.targets && ctx.targets[0] ? [ctx.attacker, ctx.targets[0]] : null;
    const pairCaps = pair ? caps.filter((c) => c.ref === pair[0] || c.ref === pair[1]) : [];
    if (pair) caps = caps.filter((c) => c.ref !== pair[0] && c.ref !== pair[1]);
    const obs = ctx.obstacles ? ctx.obstacles() : [];
    const room = shot.room > 0 ? shot.room : 0;
    if (!caps.length && !pairCaps.length && !obs.length && !room) return 0;
    const aspect = (this.camera && this.camera.aspect) || 16 / 9;
    const ease = EASE[shot.ease] || EASE.inOut;
    const p = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 58, roll: 0, dist: 0 };
    let best = 0, bestHits = Infinity;
    for (const dy of OCCLUSION_TRIES) {
      let hits = 0;
      for (const k of OCCLUSION_SAMPLES) {
        this.ideal(shot, ease(k), ctx, dy, p);
        const want = Math.hypot(p.pos.x - p.look.x, p.pos.z - p.look.z);
        this.unclip(p.pos, p.look, ctx, shot);
        const tanHalf = Math.tan((p.fov * DEG) / 2);
        const cramped = room && Math.hypot(p.pos.x - p.look.x, p.pos.z - p.look.z) < want * room;
        if (cramped || (caps.length && blocked(p.pos, p.look, caps)) || (pairCaps.length && pairHidden(p.pos, pair, pairCaps)) || obs.some((o) => obstacleShare(p.pos, p.look, o, tanHalf, aspect) < OBSTACLE_SHARE)) hits++;
      }
      if (!hits) return dy;
      if (hits < bestHits) { bestHits = hits; best = dy; }
    }
    return best;
  }

  /**
   * Keep a camera position out of the floor, arena walls and bodies.
   * ctx.floor(x, z) -> lowest camera height; ctx.reach(px, pz, yaw, maxD) -> horizontal room from the look
   * point toward yaw; ctx.bounds {x, z, radius, top} for maps without a reach.
   */
  unclip(pos, look, ctx, shot) {
    if (shot.clip === false) { if (ctx.confine) ctx.confine(pos, look); return pos; }   // (a cave's rock is not a shot's to ignore)
    const hx = pos.x - look.x, hz = pos.z - look.z, hd = Math.hypot(hx, hz);
    if (ctx.reach && hd > 0.01) {
      const room = ctx.reach(look.x, look.z, Math.atan2(hx, hz), hd);
      if (room < hd) { const s = Math.max(0.2, room) / hd; pos.x = look.x + hx * s; pos.z = look.z + hz * s; }
    } else if (ctx.bounds && (ctx.bounds.top === undefined || pos.y < ctx.bounds.top)) {
      const B = ctx.bounds, bx = pos.x - B.x, bz = pos.z - B.z, r = Math.hypot(bx, bz), lim = B.radius + (B.margin ?? 2);
      if (r > lim) { pos.x = B.x + (bx / r) * lim; pos.z = B.z + (bz / r) * lim; }
    }
    if (ctx.floor) pos.y = Math.max(pos.y, ctx.floor(pos.x, pos.z) + (shot.floorMargin ?? 0.35));
    // never inside declared scenery (a pillar, a pole): pushed out sideways
    if (ctx.obstacles) {
      for (const o of ctx.obstacles()) {
        const dx = pos.x - o.x, dz = pos.z - o.z, d = Math.hypot(dx, dz), r = o.r + OBSTACLE_CLEARANCE;
        if (d < r && pos.y > o.y0 - OBSTACLE_CLEARANCE && pos.y < o.y1 + OBSTACLE_CLEARANCE) {
          const s = d > 1e-4 ? r / d : 1;
          pos.x = o.x + (d > 1e-4 ? dx * s : r); pos.z = o.z + (d > 1e-4 ? dz * s : 0);
        }
      }
    }
    // never inside a body (the subject's included): pushed out sideways
    if (ctx.occluders) {
      for (const c of ctx.occluders()) {
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.25;
        if (d < r && pos.y > c.y0 - 0.2 && pos.y < c.y1 + 0.2) {
          const s = d > 1e-4 ? r / d : 1;
          pos.x = c.x + (d > 1e-4 ? dx * s : r); pos.z = c.z + (d > 1e-4 ? dz * s : 0);
        }
      }
    }
    if (ctx.confine) ctx.confine(pos, look);                         // last: nothing above may push it into a cave's rock
    return pos;
  }

  /**
   * Advance `dt` (real seconds) and write the camera. Returns the pose ({pos, look, fov, roll}).
   * @param {number} dt
   * @param {object} ctx framing context
   */
  update(dt, ctx) {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - this.traumaDecay * dt);
    const kd = Math.exp(-this.kickDecay * dt);
    this.kickX *= kd; this.kickY *= kd; this.kickFov *= kd;
    const shot = this.shot;
    if (shot) {
      this.t += dt;
      const k = shot.dur > 0 ? Math.min(1, this.t / shot.dur) : 1;
      const e = (EASE[shot.ease] || EASE.inOut)(k);
      const p = this.ideal(shot, e, ctx, this.occYaw, this._pose || (this._pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 58, roll: 0, dist: 0 }));
      this.unclip(p.pos, p.look, ctx, shot);
      if (this.from) {
        this.blendT += dt;
        const b = EASE.inOut(Math.min(1, this.blendT / this.from.dur));
        this.pos.lerpVectors(this.from.pos, p.pos, b);
        this.look.lerpVectors(this.from.look, p.look, b);
        this.fov = this.from.fov + (p.fov - this.from.fov) * b;
        this.roll = this.from.roll + (p.roll - this.from.roll) * b;
        if (b >= 1) this.from = null;
      } else {
        this.pos.copy(p.pos); this.look.copy(p.look); this.fov = p.fov; this.roll = p.roll;
      }
    }
    this.apply(shot ? shot.shake || 0 : 0);
    return { pos: this.pos, look: this.look, fov: this.fov, roll: this.roll };
  }

  /** Write the pose (with shake) to the camera. */
  apply(floor = 0) {
    const cam = this.camera;
    if (!cam) return;
    const tr = Math.max(this.trauma, floor);
    const a = tr * tr, T = this.time, P = this.phase;
    const n = (i, f) => Math.sin(T * f + P[i]) * 0.6 + Math.sin(T * f * 1.73 + P[i] * 2.1) * 0.3 + Math.sin(T * f * 2.91 + P[i] * 0.7) * 0.1;
    cam.position.copy(this.pos);
    _f.copy(this.look);
    if (a > 0) {
      // angular shake: the look point swings by a few degrees, the camera rolls (distance-independent)
      const d = this.pos.distanceTo(this.look);
      const ang = this.maxShakeDeg * DEG * a;
      _f.x += n(0, 23) * ang * d; _f.y += n(1, 29) * ang * d; _f.z += n(2, 19) * ang * d;
    }
    if (Math.abs(this.kickX) > 1e-3 || Math.abs(this.kickY) > 1e-3) {
      // the jolt: the look point swung across the screen (right = forward x up)
      _v.subVectors(_f, this.pos);
      const d = _v.length();
      if (d > 1e-4) {
        _v.divideScalar(d);
        _w.crossVectors(_v, UP);
        if (_w.lengthSq() > 1e-8) {
          _w.normalize();
          _u.crossVectors(_w, _v);
          _f.addScaledVector(_w, Math.tan(this.kickX * DEG) * d).addScaledVector(_u, Math.tan(this.kickY * DEG) * d);
        }
      }
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(_f);
    const roll = this.roll + (a > 0 ? n(3, 17) * this.maxRollDeg * DEG * a : 0);
    if (roll) cam.rotateZ(roll);
    const fov = this.fov + this.kickFov;
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  /** Give the lens back (the gameplay camera's field of view, whichever camera was driven last). */
  end() {
    const cam = this.home || this.camera;
    if (cam && Math.abs(cam.fov - this.savedFov) > 1e-3) { cam.fov = this.savedFov; cam.updateProjectionMatrix(); }
    this.camera = cam;
    this.shot = null;
    this.from = null;
    this.trauma = 0;
    this.kickX = 0; this.kickY = 0; this.kickFov = 0;
  }
}
