/**
 * CLIMBING - the traversal's wall modes (traverser.js): a registered face (Climbing Up / Down Wall, and across it
 * between its sides - lateral climbing, shown with the braced shimmy), a ledge (Braced Hang and its shimmy), Jump To Hang (from the ground, or a ledge caught in the air), pulling up over a ledge (Braced
 * Hang To Crouch - also the top of a climb, of a ladder and the way out of the water - and played backwards to lower
 * himself onto a ledge from above), letting go (Braced Hang Drop), ladders.
 *
 * What can be climbed: what routes.js registered (ladders, and any face or ledge an island registers), and the island's
 * own natural surfaces (surface.js: steep terrain and rock, read from the ground - no registration), their lips held
 * as ledges. Only CLIMB starts a climb: walking into a wall never does. A natural surface is climbed leaning into it
 * (the body at its pose's distance off the surface, its lean the surface's), turned to stay square to it as it
 * curves, and pulled up over at its lip where the top can be stood on.
 *
 * Placement: the body is put where the clip's root (its feet's point under the hanging or climbing body, baked) stands
 * against the real ledge or face - `out` m in front of it (the clip's own distance from its wall, or the distance of
 * the pose being shown, blended), its hands on the ledge (M.hang.up under it). One-shots follow their root curve,
 * stretched to the real ledge's height and distance; what remains between the body and the clip's start is eased out
 * over the move's first part. No full-body IK: the hands meet the ledge because the body is put under them.
 */
import { rootAt } from './clips.js';
import { pointOn, segment, angleDelta, local } from './routes.js';
import { readSurface, surfaceUAt, surfaceNear, surfaceAt, dropAt, groundAlong, holdable, held, lipLedge, lipExtent, surfaceFace, squareSegment } from './surface.js';
import { clamp, lerp, smooth, approach } from './kit.js';

const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 }, _e = { x: 0, y: 0, z: 0 }, _q = { x: 0, z: 0 }, _o = [0, 0], _sl = { x: 0, z: 0 };
const _o2 = [0, 0];

// ---------------------------------------------------------------- what CLIMB would do here
/**
 * What CLIMB would start where he stands: a ladder (at its foot or its top), Jump To Hang (a ledge at his catch
 * height ahead), a face to climb, or lowering himself onto a ledge he stands over. Null: nothing (the button stays
 * subdued, and a press does nothing).
 * @returns {{kind:'ladder'|'hangJump'|'face'|'lower', item:object, s?:number, d?:number, end?:string}|null}
 */
export function planClimb(tr) {
  const R = tr.routes;
  if (!tr.M.hang) return null;
  const f = tr.f, p = f.pos, C = tr.cfg.climb, D = tr.cfg.ladder, M = tr.M;
  if (R) {
    const lad = R.ladderAt(p.x, p.z, p.y, f.facing, D.reach, D.face);
    if (lad && tr.has.has('TR_ClimbUp')) return { kind: 'ladder', item: lad.ladder, end: lad.end };
    if (M.catch && tr.has.has('TR_HangJump')) {
      const c = M.catch.ledge;
      const lg = R.ledgeAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach + C.jumpReach, C.face, c * C.hangJump[0], c * C.hangJump[1], C.shimmyEnd, c);
      if (lg && lg.d >= tr.R * 0.5) return { kind: 'hangJump', item: lg.ledge, s: lg.s, d: lg.d };
    }
    const fa = R.faceAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach, C.face);
    if (fa && tr.has.has('TR_ClimbUp') && p.y < (fa.face.ledge ? fa.face.ledge.y : fa.face.y1) - M.hang.up * 0.9) return { kind: 'face', item: fa.face, s: fa.s, d: fa.d };
    const lb = R.ledgeBelowFeet(p.x, p.z, p.y, f.facing, tr.R, C.lowerReach, C.face);
    if (lb && lowerOk(tr, lb.ledge, lb.s)) return { kind: 'lower', item: lb.ledge, s: lb.s, d: lb.d };
  }
  return surfacePlan(tr);
}

/** CLIMB pressed on the ground: start what planClimb finds. False: nothing here (the press stays buffered). */
export function startClimb(tr, world) {
  const pl = planClimb(tr);
  tr.dbg.plan = pl ? pl.kind : null;
  if (!pl) return false;
  tr.climbBuf = 0;
  tr.sprint = false;
  tr.speed = 0;
  if (pl.kind === 'ladder') { if (pl.end === 'foot') ladderFromFoot(tr, pl.item, world); else ladderFromTop(tr, pl.item, world); }
  else if (pl.kind === 'hangJump') hangJumpFromGround(tr, pl.item, pl.s, pl.d, world);
  else if (pl.kind === 'face') faceFromGround(tr, pl.item, pl.s, world);
  else if (pl.kind === 'surface') surfaceOn(tr, world, tr.cfg.climb.onTime);
  else if (pl.kind === 'pullUp') startMantle(tr, pl.item, pl.s, world);
  else lowerOnto(tr, pl.item, pl.s, world, null);
  return true;
}

/** A ledge the hands could catch in the air now (CLIMB while jumping or falling past it). */
export function airGrabPlan(tr) {
  const R = tr.routes;
  if (!tr.M.hang || !tr.has.has('TR_HangJump')) return null;
  const f = tr.f, p = f.pos, C = tr.cfg.climb, up = tr.M.hang.up;
  if (f.vel.y > C.grabRise) return null;
  const lg = R ? R.ledgeAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach + 0.3, C.face, up - C.grabWindow, up + C.grabWindow, C.shimmyEnd, up) : null;
  return lg || surfaceGrabPlan(tr);
}

/**
 * CLIMB in the air: catch the ledge - Jump To Hang from its catch, the body eased onto it (no snap); or a natural
 * surface's face, held where he is.
 */
export function startAirGrab(tr, world) {
  const lg = airGrabPlan(tr);
  if (!lg) return false;
  if (lg.surface) { tr.climbBuf = 0; tr.sprint = false; tr.f.vel.set(0, 0, 0); surfaceOn(tr, world, tr.cfg.climb.grabBlend); world.shake(0.05); return true; }
  const f = tr.f, L = lg.ledge, m = tr.C.TR_HangJump, sc = tr.s, e = tr.cfg.climb.shimmyEnd;
  tr.climbBuf = 0;
  tr.sprint = false;
  tr.ledge = L;
  tr.hs = clamp(lg.s, e, L.len - e);
  tr.ct = m.events.grab;
  const r = rootAt(m, tr.ct, _a);
  pointOn(L, lg.s, (m.wall - r.z) * sc, _q);
  tr.hj = { air: true, s0: lg.s, f0: f.facing, y0: f.pos.y, d0: 0, dx: f.pos.x - _q.x, dy: f.pos.y - (L.y - (m.ledge - r.y) * sc), dz: f.pos.z - _q.z };
  f.vel.set(0, 0, 0);
  tr.go('hangJump');
  world.audio.grip();
  world.shake(0.06);
  return true;
}

/**
 * Whether what stands by the pull-up's end leaves him room: it pushes him (from `q` to `o`) hardly at all (`endPush`), or
 * along the top or farther in by no more than `endSide` m, to a place as level where nothing pushes him again - the
 * pull-up is drawn over to there (stepMantle). Out over the edge: never. (Le-Koro's landing: the Dreadnought's shoulders
 * reach the great tree from wherever he comes up; 0.48.0.)
 */
function endRoom(tr, L, q, o, y) {
  const g = tr.g, C = tr.cfg.climb, dx = o[0] - q.x, dz = o[1] - q.z, d = Math.hypot(dx, dz);
  if (d <= C.endPush) return true;
  if (d > C.endSide || dx * L.nx + dz * L.nz > C.endPush) return false;
  const h = g.height(o[0], o[1], y + 0.3);
  if (!(Math.abs(h - y) <= 0.3)) return false;
  g.pushOut(o[0], o[1], tr.R, y, _o2);
  return Math.hypot(_o2[0] - o[0], _o2[1] - o[1]) <= C.endPush;
}

/**
 * Whether he can pull up over ledge L at s: standable ground on its top behind the edge (his radius, and `topDepth`
 * m in), level with it, headroom (`topClear` H) over it, and room for his whole body where the pull-up leaves him - a
 * hand past the edge, where whatever stands within his radius would push him (`endPush`) back over it, from his feet
 * at the lip's height or (a natural top) set down on its ground there; and on a natural top, ground there he stands on
 * without sliding (`slide.enter`).
 */
export function topOk(tr, L, s) {
  if (!L || !tr.has.has('TR_Mantle')) return false;
  const g = tr.g, C = tr.cfg.climb, m = tr.C.TR_Mantle;
  // a natural lip's top (surface.js lipLedge) may go on rising behind it as steeply as ground a body stands on - a
  // rock's sloping top, a hillside over a cliff: the pull-up leaves him on it (toGround), not level with the lip - or
  // fall away behind it as steeply as ground walked down (a hump's crest, a ridge's)
  // it is stood on where its top settles (its far point): right behind the brink it is still rounding over - and as
  // steep there as ground he walks up (`maxClimb`: a long hillside over a cliff, across a slope, is a top too)
  const rise = L.surface ? g.c.slowSlope : 0, fall = L.surface ? g.c.maxClimb : 0;
  let near = L.y;
  for (const back of [tr.R + 0.3, tr.R + C.topDepth]) {
    pointOn(L, s, -back, _q);
    const h = g.height(_q.x, _q.z, L.y + 0.3 + rise * back);
    if (h < L.y - 0.35 - fall * back || h > L.y + 0.35 + rise * back) return false;
    if (!rise) { if (!g.standable(_q.x, _q.z, tr.R * C.topRoom, L.y + 0.3)) return false; }
    else if (back === tr.R + 0.3) near = h;
    else if (!g.standable(_q.x, _q.z, tr.R * C.topRoom, h + 0.3, g.c.maxClimb)) return false;
  }
  const end = (m.wall - rootAt(m, m.duration, _e).z) * tr.s;
  pointOn(L, s, end, _q);
  const feet = rise ? g.height(_q.x, _q.z, L.y + 0.3 + rise * Math.abs(end)) : L.y;
  g.pushOut(_q.x, _q.z, tr.R, rise ? Math.max(L.y, feet) : L.y, _o);
  if (!endRoom(tr, L, _q, _o, rise ? Math.max(L.y, feet) : L.y)) return false;
  // ... and where a natural top's ground lies under the lip there, the pull-up sets his feet down onto it (stepMantle):
  // the walls round him counted from there, a rock's shoulder a step over the lip is two steps over his feet - what
  // pushes him back out over the brink from there leaves him no room either (kini_c03, Tahu, 0.27.0)
  if (rise && feet < L.y) {
    g.pushOut(_q.x, _q.z, tr.R, feet, _o);
    if ((_o[0] - _q.x) * L.nx + (_o[1] - _q.z) * L.nz > C.endPush) return false;
  }
  // ... nor on ground there steep enough to slide him at once (moves.js slideWanted): once sliding he slides on down
  // ground he would have stood on (to `slide.exit`) - off a rock's sloping top onto the slab he came up, and down it
  // back over the brink (kini_c02, Toaku, 0.27.0)
  if (rise) {
    if (!(feet > -Infinity)) return false;
    const sl = g.slopeUnder(_q.x, _q.z, feet, _sl);
    if (Math.hypot(sl.x, sl.z) > tr.cfg.slide.enter) return false;
  }
  pointOn(L, s, -(tr.R + 0.3), _q);
  return !(g.height(_q.x, _q.z, L.y + C.topClear * tr.H) > near + 0.4);
}

/** Whether he can lower himself to hang from L at s: the drop under the hanging body is deeper than his hang. */
function lowerOk(tr, L, s) {
  if (!tr.has.has('TR_Mantle') || !tr.has.has('TR_Hang')) return false;
  pointOn(L, s, tr.M.hang.out, _q);
  return tr.g.height(_q.x, _q.z, L.y - tr.M.hang.up) < L.y - tr.M.hang.up - 0.3;
}

/** The raw stick's up / down (a climber's: stick up climbs up), -1..1 past a dead zone. */
function climbStick(ctl) {
  const my = ctl.input.moveY || 0;
  return Math.abs(my) < 0.3 ? 0 : clamp((my - 0.3 * Math.sign(my)) / 0.55, -1, 1);
}

// ---------------------------------------------------------------- a face
function faceFromGround(tr, face, s, world) {
  const f = tr.f, C = tr.cfg.climb;
  tr.face = face;
  tr.fs = clamp(s, tr.R * 0.5, face.len - tr.R * 0.5);
  tr.vy = 0; tr.side = 0;
  pointOn(face, tr.fs, tr.M.climbIdle, _q);
  tr.easeTo({ x: _q.x, y: Math.max(f.pos.y, tr.g.height(_q.x, _q.z, f.pos.y + 0.3)), z: _q.z, facing: face.facing, T: C.onTime, pose: poseClimbIdle, then: (t) => t.go('climb') });
  world.audio.grip();
}

/**
 * Lateral climbing: how fast the stick (as the camera sees it) asks to move across a face, m/s along it (+ his
 * right). Only when it is held more to the side than up or down (as on a ledge), and only for a fighter with the
 * shimmy clips it is shown with; 0 otherwise.
 */
function sideStick(tr, ctl, face) {
  const mx = ctl.input.moveX || 0, my = ctl.input.moveY || 0;
  if (Math.abs(my) > 1.2 * Math.abs(mx) || ctl.mag < tr.cfg.stick.dead || !tr.has.has('TR_ShimmyR') || !tr.has.has('TR_ShimmyL')) return 0;
  const lat = (Math.sin(ctl.wishYaw) * face.ux + Math.cos(ctl.wishYaw) * face.uz) * ctl.mag;
  if (Math.abs(lat) < 0.3) return 0;
  const v = tr.prof.shimmy * tr.cfg.climb.side;
  return Math.sign(lat) * v * Math.min(1, Math.abs(lat) * 1.3);
}

function stepClimb(tr, dt, ctl, world) {
  const f = tr.f, face = tr.face, P = tr.prof, M = tr.M;
  if (face.surface) { stepSurface(tr, dt, ctl, world); return; }
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; letGo(tr, face.nx, face.nz, world); return; }
  // across the face (between its sides) or up and down it: one at a time, as the stick is held
  const side = sideStick(tr, ctl, face);
  const want = side === 0 ? climbStick(ctl) * P.climb : 0;
  tr.vy = approach(tr.vy, want, P.climb * 6 * dt);
  const sv = P.shimmy * tr.cfg.climb.side;
  tr.side = approach(tr.side, side, sv * 5 * dt);
  if (tr.side !== 0) {
    const lo = tr.R * 0.5, hi = face.len - tr.R * 0.5, fs = tr.fs + tr.side * dt;
    tr.fs = clamp(fs, lo, hi);
    if (tr.fs !== fs) tr.side = 0;
  }
  f.pos.y += tr.vy * dt;
  pointOn(face, tr.fs, tr.wallOut(), _q);
  f.pos.x = _q.x; f.pos.z = _q.z;
  f.facing = face.facing;
  // the top: the hands reach the ledge - he hangs from it (or stops, where nothing can be held)
  const L = face.ledge, top = (L ? L.y : face.y1) - M.hang.up;
  if (f.pos.y >= top) {
    f.pos.y = top;
    if (L && want > 0) { toHang(tr, L, tr.fs); return; }
    tr.vy = Math.min(0, tr.vy);
  }
  // the foot: the ground again
  const gy = tr.g.height(f.pos.x, f.pos.z, f.pos.y + 0.3);
  if (f.pos.y <= gy) {
    f.pos.y = gy;
    tr.vy = Math.max(0, tr.vy);
    if (want < 0) offWall(tr, face, world);
  }
}

/** Off the foot of a face: a step back from it onto the ground. */
function offWall(tr, face, world) {
  pointOn(face, tr.fs, tr.R + 0.08, _q);
  const y = tr.g.height(_q.x, _q.z, tr.f.pos.y + 0.5);
  tr.face = null;
  tr.easeTo({ x: _q.x, y, z: _q.z, T: 0.25, pose: (t, T) => { T[t.idleClip] = 1; return 10; }, then: (t) => t.toGround(0) });
  world.audio.step(0.3);
}

/** JUMP on a face or a ladder: let go, pushed off it (along (nx, nz)), falling backwards. */
function letGo(tr, nx, nz, world) {
  const f = tr.f, push = tr.cfg.climb.dropPush;
  f.vel.set(nx * push, 0, nz * push);
  f.onGround = false;
  tr.face = null; tr.ladder = null; tr.surf = null;
  tr.toAir('drop');
  tr.ct = tr.C.TR_Drop.events.release;
  world.audio.whoosh();
}

// ---------------------------------------------------------------- a ledge
/** Hanging from L at s (from a climb's top, Jump To Hang, a pull-up played backwards). */
function toHang(tr, L, s) {
  const e = tr.cfg.climb.shimmyEnd;
  tr.ledge = L;
  tr.hs = clamp(s, e, L.len - e);
  tr.shim = 0;
  tr.face = null;
  tr.sprint = false;
  tr.go('hang');
  placeHang(tr);
}
function placeHang(tr) {
  const f = tr.f, L = tr.ledge;
  pointOn(L, tr.hs, tr.wallOut(), _q);
  f.pos.x = _q.x; f.pos.z = _q.z;
  f.pos.y = L.y - tr.M.hang.up;
  f.facing = L.facing;
}

function stepHang(tr, dt, ctl, world) {
  const L = tr.ledge, P = tr.prof, C = tr.cfg.climb;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; tr.ct = 0; tr.go('drop'); return; }
  const mx = ctl.input.moveX || 0, my = ctl.input.moveY || 0;
  const vertical = Math.abs(my) > 1.2 * Math.abs(mx);
  // up, or CLIMB: pull up onto the top (where there is room)
  if ((tr.climbBuf > 0 || (vertical && my > 0.5)) && topOk(tr, L, tr.hs)) { tr.climbBuf = 0; startMantle(tr, L, tr.hs, world); return; }
  // down: back onto the face under the ledge
  if (vertical && my < -0.5 && L.face && tr.has.has('TR_ClimbDown')) {
    tr.face = L.face; tr.fs = clamp(tr.hs, tr.R * 0.5, L.face.len - tr.R * 0.5); tr.vy = 0; tr.side = 0;
    tr.go('climb');
    return;
  }
  // sideways: the shimmy (the stick, as the camera sees it, along the ledge: +u is his right)
  let lat = 0;
  if (!vertical && ctl.mag >= tr.cfg.stick.dead) {
    lat = (Math.sin(ctl.wishYaw) * L.ux + Math.cos(ctl.wishYaw) * L.uz) * ctl.mag;
    if (Math.abs(lat) < 0.3) lat = 0;
  }
  tr.shim = approach(tr.shim, lat === 0 ? 0 : Math.sign(lat) * P.shimmy * Math.min(1, Math.abs(lat) * 1.3), P.shimmy * 5 * dt);
  const e = C.shimmyEnd, hs = tr.hs + tr.shim * dt;
  tr.hs = clamp(hs, e, L.len - e);
  if (tr.hs !== hs) tr.shim = 0;
  placeHang(tr);
}

// ---------------------------------------------------------------- Jump To Hang
function hangJumpFromGround(tr, L, s, d, world) {
  const f = tr.f, e = tr.cfg.climb.shimmyEnd;
  tr.ledge = L;
  tr.hs = clamp(s, e, L.len - e);
  tr.hj = { air: false, s0: s, f0: f.facing, y0: f.pos.y, d0: d, dx: 0, dy: 0, dz: 0 };
  tr.ct = 0;
  f.vel.set(0, 0, 0);
  tr.go('hangJump');
}

function stepHangJump(tr, dt, ctl, world) {
  const f = tr.f, L = tr.ledge, m = tr.C.TR_HangJump, E = m.events, sc = tr.s, J = tr.hj, C = tr.cfg.climb;
  const prev = tr.ct;
  tr.ct = Math.min(m.duration, tr.ct + dt);
  const r = rootAt(m, tr.ct, _a), r0 = rootAt(m, 0, _b);
  let out, y;
  if (tr.ct < E.grab) {
    // on the way up: the clip's own travel, stretched to this ledge's height and distance (the height in the flight,
    // the distance over the crouch and the flight)
    const kh = smooth(E.takeoff, E.grab, tr.ct), kd = smooth(0, E.grab, tr.ct);
    out = J.d0 - (r.z - r0.z) * sc - (J.d0 - (m.wall - r0.z) * sc) * kd;
    y = J.y0 + (r.y - r0.y) * sc + (L.y - J.y0 - (m.ledge - r0.y) * sc) * kh;
  } else {
    // caught: the hands on the ledge, the body swinging in under them
    out = (m.wall - r.z) * sc;
    y = L.y - (m.ledge - r.y) * sc;
  }
  const k = J.air ? smooth(0, C.grabBlend, tr.t) : smooth(0, E.takeoff, tr.ct);
  pointOn(L, lerp(J.s0, tr.hs, k), out, _q);
  const off = J.air ? 1 - k : 0;
  f.pos.x = _q.x + J.dx * off; f.pos.y = y + J.dy * off; f.pos.z = _q.z + J.dz * off;
  f.facing = J.f0 + angleDelta(L.facing, J.f0) * k;
  if (!J.air && prev < E.takeoff && tr.ct >= E.takeoff) world.audio.jump();
  if (!J.air && prev < E.grab && tr.ct >= E.grab) { world.audio.grip(); world.shake(0.05); }
  if (tr.ct >= E.settled) { tr.hj = null; toHang(tr, L, tr.hs); }
}

// ---------------------------------------------------------------- pulling up (and lowering down)
/**
 * Braced Hang To Crouch over L at s: from a hang, the top of a climb or a ladder, the water. Its root curve rises
 * from the hang to the crouch on top; `ky` stretches it to the real rise (a short ladder, a low edge). The difference
 * between where he is and where the clip starts is eased out before the hands let go (`release`). `t0`: the clip
 * time it starts from (out of the water onto a low edge: the pull-up already under way, the head above the surface).
 */
function startMantle(tr, L, s, world, pitch = 0, t0 = 0) {
  const f = tr.f, m = tr.C.TR_Mantle, sc = tr.s;
  const r0 = rootAt(m, t0, _a), rise = (m.ledge - r0.y) * sc;
  pointOn(L, s, (m.wall - r0.z) * sc, _q);
  tr.ledge = L; tr.hs = s;
  tr.mantle = { reverse: false, ky: clamp((L.y - f.pos.y) / rise, 0.25, 1.3), dx: f.pos.x - _q.x, dz: f.pos.z - _q.z, ex: 0, ez: 0, pitch, then: null };
  // (what stands by its end: he is drawn clear of it on the way, not pushed when he stands: endRoom)
  pointOn(L, s, (m.wall - rootAt(m, m.duration, _b).z) * sc, _q);
  tr.g.pushOut(_q.x, _q.z, tr.R, L.y, _o);
  const ex = _o[0] - _q.x, ez = _o[1] - _q.z;
  if (Math.hypot(ex, ez) <= tr.cfg.climb.endSide && ex * L.nx + ez * L.nz <= tr.cfg.climb.endPush) { tr.mantle.ex = ex; tr.mantle.ez = ez; }
  tr.ct = t0;
  tr.sprint = false;
  tr.face = null; tr.ladder = null;
  tr.go('mantle');
  world.audio.grip();
}

/**
 * From standing on top of L, facing out over it, down to hang from it (or onto a ladder below its top): a turn to
 * face it while stepping to where a pull-up ends, then the pull-up backwards. `then(tr)`: what follows (default: the
 * hang); `bottom`: the lowest the body may go (a short ladder's foot).
 */
function lowerOnto(tr, L, s, world, then, bottom = -Infinity) {
  const m = tr.C.TR_Mantle, sc = tr.s, C = tr.cfg.climb;
  const r0 = rootAt(m, 0, _a), rise = (m.ledge - r0.y) * sc;
  const rEnd = rootAt(m, m.duration, _b);
  pointOn(L, s, (m.wall - rEnd.z) * sc, _q);
  const ky = clamp((L.y - Math.max(bottom, L.y - rise)) / rise, 0.25, 1.3);
  tr.ledge = L; tr.hs = s;
  tr.easeTo({
    x: _q.x, y: L.y, z: _q.z, facing: L.facing, T: C.turnTime,
    pose: (t, T, A) => { T.TR_Mantle = 1; A.TR_Mantle.time = m.duration; return 12; },
    then: (t) => { t.mantle = { reverse: true, ky, dx: 0, dz: 0, pitch: 0, then }; t.ct = m.duration; t.go('mantle'); },
  });
  world.audio.step(0.3);
}

function stepMantle(tr, dt, ctl, world) {
  const f = tr.f, L = tr.ledge, m = tr.C.TR_Mantle, E = m.events, Mn = tr.mantle, sc = tr.s;
  const rate = tr.cfg.climb.mantleRate;
  tr.ct = Mn.reverse ? Math.max(0, tr.ct - dt * rate) : Math.min(m.duration, tr.ct + dt * rate);
  const r = rootAt(m, tr.ct, _a);
  const k = Mn.reverse ? 0 : 1 - smooth(0, E.release, tr.ct);
  pointOn(L, tr.hs, (m.wall - r.z) * sc, _q);
  const e = Mn.reverse ? 0 : smooth(E.release, E.top + 0.1, tr.ct);
  f.pos.x = _q.x + Mn.dx * k + (Mn.ex || 0) * e; f.pos.z = _q.z + Mn.dz * k + (Mn.ez || 0) * e;
  f.pos.y = L.y + (r.y - m.ledge) * sc * Mn.ky;
  f.facing = L.facing;
  if (Mn.reverse) {
    if (tr.ct <= 0) { tr.mantle = null; if (Mn.then) Mn.then(tr, world); else toHang(tr, L, tr.hs); }
    return;
  }
  if (tr.ct >= m.duration - 1e-4 || (tr.ct >= E.top + 0.1 && ctl.mag >= tr.cfg.stick.dead)) {
    f.pos.y = Math.max(f.pos.y, L.y);
    // a natural top: his feet set on its ground where he ends (a sloping top, or the last of a sheer face's brink, lies
    // a little under the lip's height there - as the ground holds him a frame later: no hop down onto it)
    if (L.surface) { const gy = tr.g.height(f.pos.x, f.pos.z, L.y + 0.3); if (gy < f.pos.y && gy > L.y - 0.35) f.pos.y = gy; }
    tr.mantle = null; tr.ledge = null;
    tr.toGround(0);
  }
}

// ---------------------------------------------------------------- letting go (Braced Hang Drop)
function stepDrop(tr, dt, ctl, world) {
  const f = tr.f, L = tr.ledge, m = tr.C.TR_Drop, E = m.events, sc = tr.s;
  tr.ct = Math.min(E.release, tr.ct + dt);
  const r = rootAt(m, tr.ct, _a);
  pointOn(L, tr.hs, (m.wall - r.z) * sc, _q);
  f.pos.x = _q.x; f.pos.z = _q.z;
  f.pos.y = L.y - (m.ledge - r.y) * sc;
  f.facing = L.facing;
  if (tr.ct < E.release) return;
  // let go: the clip's own motion at the release, and a push off the wall
  const rp = rootAt(m, E.release - 0.05, _b);
  const away = -((r.z - rp.z) * sc) / 0.05 + tr.cfg.climb.dropPush, vy = ((r.y - rp.y) * sc) / 0.05;
  f.vel.set(L.nx * away, vy, L.nz * away);
  f.onGround = false;
  tr.ledge = null;
  tr.toAir('drop');
  tr.ct = E.release;
  world.audio.whoosh();
}

// ---------------------------------------------------------------- ladders
/** A ladder's axes (cached on it): up along it, and out of its plane toward the climber. */
function axes(lad) {
  if (!lad._a) {
    const s = Math.sin(lad.lean), c = Math.cos(lad.lean);
    lad._a = [lad.fx * s, c, lad.fz * s];
    lad._n = [-lad.fx * c, s, -lad.fz * c];
    // its top as a ledge (the floor's edge above): what the pull-up at its top holds
    const rx = -Math.cos(lad.facing), rz = Math.sin(lad.facing), hw = Math.max(0.5, (lad.width || 0.8) / 2);
    lad._ledge = Object.assign(segment(lad.top.x - rx * hw, lad.top.z - rz * hw, lad.top.x + rx * hw, lad.top.z + rz * hw, lad.facing + Math.PI),
      { kind: 'ledge', id: `${lad.id}:top`, y: lad.top.y, depth: 1.5, face: null });
  }
  return lad;
}
/** The body's place `ls` m up the ladder, `off` m out of its plane. */
function ladderPoint(lad, ls, off, out) {
  axes(lad);
  out.x = lad.foot.x + lad._a[0] * ls + lad._n[0] * off;
  out.y = lad.foot.y + lad._a[1] * ls + lad._n[1] * off;
  out.z = lad.foot.z + lad._a[2] * ls + lad._n[2] * off;
  return out;
}

function ladderFromFoot(tr, lad, world) {
  const C = tr.cfg.climb;
  tr.ladder = axes(lad); tr.ls = 0; tr.vy = 0; tr.lfix = null;
  ladderPoint(lad, 0, tr.M.climbIdle, _a);
  tr.easeTo({ x: _a.x, y: _a.y, z: _a.z, facing: lad.facing, T: C.onTime, pose: poseClimbIdle, then: (t) => t.go('ladder') });
  world.audio.grip();
}

function ladderFromTop(tr, lad, world) {
  axes(lad);
  const L = lad._ledge;
  lowerOnto(tr, L, L.len / 2, world, (t) => {
    // on the ladder where the pull-up's start leaves him (the difference eased out on the ladder)
    const f = t.f, off = t.M.climbIdle;
    const ls = clamp((f.pos.y - lad.foot.y - lad._n[1] * off) / lad._a[1], 0, lad.len);
    ladderPoint(lad, ls, off, _a);
    t.ladder = lad; t.ls = ls; t.vy = 0;
    t.lfix = { x: f.pos.x - _a.x, y: f.pos.y - _a.y, z: f.pos.z - _a.z };
    t.go('ladder');
  }, lad.foot.y + 0.05);
}

function stepLadder(tr, dt, ctl, world) {
  const f = tr.f, lad = tr.ladder, P = tr.prof, M = tr.M;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; letGo(tr, -lad.fx, -lad.fz, world); return; }
  const want = climbStick(ctl) * P.climb;
  tr.vy = approach(tr.vy, want, P.climb * 6 * dt);
  tr.ls = Math.min(lad.len, tr.ls + tr.vy * dt);
  if (tr.ls <= 0) { tr.ls = 0; tr.vy = Math.max(0, tr.vy); if (want < 0) { offLadder(tr, world); return; } }
  ladderPoint(lad, tr.ls, tr.wallOut(), _a);
  const k = tr.lfix ? 1 - smooth(0, 0.3, tr.t) : 0;
  f.pos.x = _a.x + (k ? tr.lfix.x * k : 0); f.pos.y = _a.y + (k ? tr.lfix.y * k : 0); f.pos.z = _a.z + (k ? tr.lfix.z * k : 0);
  f.facing = lad.facing;
  // the top: the hands at its last hold - pulled up onto the floor above
  if (want > 0 && f.pos.y + M.hang.up * Math.cos(lad.lean) >= lad.top.y) { startMantle(tr, lad._ledge, lad._ledge.len / 2, world, lad.lean); return; }
  if (tr.ls >= lad.len) tr.vy = Math.min(0, tr.vy);
}

/** Off the foot of a ladder: a step back onto its floor. */
function offLadder(tr, world) {
  const lad = tr.ladder, f = tr.f;
  const x = lad.foot.x - lad.fx * (tr.R + 0.2), z = lad.foot.z - lad.fz * (tr.R + 0.2);
  const y = tr.g.height(x, z, f.pos.y + 0.5);
  tr.ladder = null;
  tr.easeTo({ x, y, z, T: 0.3, pose: (t, T) => { T[t.idleClip] = 1; return 10; }, then: (t) => t.toGround(0) });
  world.audio.step(0.3);
}

// ---------------------------------------------------------------- a natural surface (surface.js)
const _pl = { x: 0, z: 0, cx: 0, cz: 0, uM: 0, over: false, hold: true };

/** How a surface is read for this climber (kept): his reach, the ground's step, the climb's rules. */
function surfOpts(tr) {
  if (!tr._so) {
    const C = tr.cfg.climb, S = C.surface, catchTop = tr.M.catch ? tr.M.catch.ledge * C.hangJump[1] : 0;
    tr._so = { near: tr.R * 0.3, far: tr.R + C.reach, stepUp: tr.g.c.stepUp, min: S.min, rise: S.rise, band: S.band, scan: Math.max(S.scan, catchTop + 0.5) };
  }
  return tr._so;
}

/** Whether the surface reading has what it needs: a ground with mounds' open ground, the climbing clips. */
function surfaceReady(tr) { return !!(tr.cfg.climb.surface && tr.g && tr.g.openGround && tr.M.hang && tr.has.has('TR_ClimbUp')); }

/**
 * A natural lip read before him (readSurface) as a ledge: through its edge, square to his facing, as far to each side
 * as the lip goes on (at most half the configured width; never less than room to hold at his place), at the lip's
 * height. `sAt`: his place along it.
 */
function lipOf(tr, x, z, facing, rd) {
  const C = tr.cfg.climb, half = C.surface.width / 2, min = C.shimmyEnd + 0.05;
  const [l, r] = lipExtent(tr.g, x, z, facing, rd.uTop, rd.top - 0.4, half);
  const L = lipLedge(x + rd.fx * rd.uTop, z + rd.fz * rd.uTop, facing, rd.top, Math.max(l, min), Math.max(r, min));
  L.sAt = Math.max(l, min);
  return L;
}

/**
 * What CLIMB would do before a natural surface (after everything registered): Jump To Hang to its lip (a top at his
 * catch height over a face as upright as a wall), a pull-up straight onto it (a top between a vault's height and the
 * hang's), or climbing it (taller, or sloping); or, standing at a lip looking out over a steep drop, lowering himself
 * over it. Only from the open ground: on a deck or a cave's floor, the hill over him is no wall.
 */
function surfacePlan(tr) {
  if (!surfaceReady(tr)) return null;
  const g = tr.g, f = tr.f, p = f.pos, M = tr.M, C = tr.cfg.climb, S = C.surface;
  if (Math.abs(g.openGround(p.x, p.z) - p.y) > 0.3) return null;
  const rd = readSurface(g, p.x, p.z, p.y, f.facing, surfOpts(tr));
  if (!rd) return lowerSurfacePlan(tr);
  const hTop = rd.top - p.y;
  // low (a vault's height for him): where the ground falls back beyond it, a vault's (moves.js); a shelf is pulled up onto
  const low = !rd.tall && hTop < tr.prof.vaultMax * tr.H;
  if (low && held(dropAt(g, p.x, p.z, rd.fx, rd.fz, p.y + g.c.stepUp, rd.uTop, rd.uTop + Math.max(tr.prof.vaultDepth, tr.prof.leapDepth)))) return null;
  const uh = surfaceUAt(rd, p.y + M.hang.up * 0.5) + 0.05;                  // a hand must hold it half way up his reach
  if (!holdable(g, p.x + rd.fx * uh, p.z + rd.fz * uh, S.noClimb)) return null;
  if (!rd.tall && tr.has.has('TR_Mantle')) {
    const c = M.catch ? M.catch.ledge : Infinity, lo = c * C.hangJump[0], hi = c * C.hangJump[1];
    const plumb = rd.uTop - surfaceUAt(rd, rd.top - M.hang.up + 0.3) <= S.plumb * M.hang.out;
    if (hTop <= hi && plumb) {
      const L = lipOf(tr, p.x, p.z, f.facing, rd);
      if (topOk(tr, L, L.sAt)) {
        if (hTop >= lo && M.catch && tr.has.has('TR_HangJump')) return { kind: 'hangJump', item: L, s: L.sAt, d: local(L, p.x, p.z).d };
        if (hTop < lo) return { kind: 'pullUp', item: L, s: L.sAt };
      }
    }
  }
  if (low) return null;                                                      // a low shelf: pulled up onto, or not climbed
  return { kind: 'surface', item: null, top: rd.tall ? null : rd.top };
}

/**
 * Standing at a natural lip looking out over a drop as upright as a wall (nothing of it within `plumb` x his hang's
 * distance out from the lip above his hanging feet) and deeper than his hang: lower himself over it, to hang from
 * it (and climb down the face under it).
 */
function lowerSurfacePlan(tr) {
  const g = tr.g, f = tr.f, p = f.pos, M = tr.M, C = tr.cfg.climb, S = C.surface;
  if (!tr.has.has('TR_Mantle') || !tr.has.has('TR_Hang')) return null;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  const ue = dropAt(g, p.x, p.z, fx, fz, p.y - 0.3, 0, tr.R + C.lowerReach, 0.05);
  if (!(ue > 0)) return null;
  const back = f.facing + Math.PI, half = S.width / 2, cx = p.x + fx * ue, cz = p.z + fz * ue;
  const L = lipLedge(cx, cz, back, p.y, half, half);
  if (!lowerOk(tr, L, half)) return null;
  pointOn(L, half, M.hang.out * S.plumb, _q);
  if (g.openGround(_q.x, _q.z) > p.y - M.hang.up) return null;
  if (!holdable(g, cx - fx * 0.15, cz - fz * 0.15, S.noClimb)) return null;
  L.face = surfaceFace(cx, cz, back, half, p.y - M.hang.up - 1, p.y);
  return { kind: 'lower', item: L, s: half, d: local(L, p.x, p.z).d };
}

/**
 * In the air before a natural surface (CLIMB): its lip, if his hands pass it now - a ledge, caught as a registered
 * one is - else its face, if it rises steeply over his hands: held where he is ({surface: true}).
 */
function surfaceGrabPlan(tr) {
  if (!surfaceReady(tr)) return null;
  const g = tr.g, f = tr.f, p = f.pos, M = tr.M, C = tr.cfg.climb, S = C.surface, up = M.hang.up;
  const o = surfOpts(tr);
  const rd = readSurface(g, p.x, p.z, p.y, f.facing, { ...o, stepUp: 0.3, far: tr.R + C.reach + 0.3, scan: up + C.grabWindow + 1 });
  if (!rd) return null;
  const hTop = rd.top - p.y;
  if (!rd.tall && hTop < up + C.grabWindow) {
    if (hTop < up - C.grabWindow) return null;                               // its top is below his hands: no hold there
    if (rd.uTop - surfaceUAt(rd, rd.top - up + 0.3) > S.plumb * M.hang.out) return null;
    const L = lipOf(tr, p.x, p.z, f.facing, rd);
    if (!topOk(tr, L, L.sAt)) return null;
    return { ledge: L, s: L.sAt, d: local(L, p.x, p.z).d };
  }
  const uh = surfaceUAt(rd, p.y + up * 0.5) + 0.05;
  if (!holdable(g, p.x + rd.fx * uh, p.z + rd.fz * uh, S.noClimb)) return null;
  return { surface: true };
}

/**
 * The place on the natural surface ahead of the column (x, z) along `facing` for a climber whose root is at height
 * y: by the surface at his middle (half his reach up his body), his lean (tr.surf.beta) eased toward the surface's
 * between his feet and his hands (at most `lean`), his root `out` m off it. `over`: his hands are at its lip (no
 * surface at their height within reach, or flat just past it); `hold`: a hand can hold it at his hands' height.
 * Null: nothing at his middle to hold.
 */
function placeOnSurface(tr, x, z, facing, y, dt, out, init = false) {
  const g = tr.g, sf = tr.surf, S = tr.cfg.climb.surface, up = tr.M.hang.up, P = _pl;
  const fx = Math.sin(facing), fz = Math.cos(facing), b = sf.beta, cb = Math.cos(b), sb = Math.sin(b);
  const vM = y + 0.5 * up * cb - out * sb, eM = 0.5 * up * sb + out * cb;
  const uM = surfaceNear(g, x, z, fx, fz, vM, eM, eM + 3);
  if (!held(uM)) return null;
  const vH = y + up * cb - out * sb, eH = up * sb + out * cb;
  const uH = surfaceNear(g, x, z, fx, fz, vH, eH, eH + 2.5);
  const vL = y + 0.12 * up * cb - out * sb, eL = 0.12 * up * sb + out * cb;
  const uL = surfaceNear(g, x, z, fx, fz, vL, eL, eL + 2);
  let bt = b;
  if (held(uH) && held(uL)) bt = Math.atan2(uH - uL, vH - vL);
  else if (held(uL)) bt = Math.atan2(uM - uL, vM - vL);
  else if (held(uH)) bt = Math.atan2(uH - uM, vH - vM);
  bt = clamp(bt, 0, S.lean);
  sf.beta = init ? bt : approach(b, bt, S.leanRate * dt);
  const nb = sf.beta, root = uM - (0.5 * up * Math.sin(nb) + out * Math.cos(nb));
  P.x = x + fx * root; P.z = z + fz * root;
  P.cx = x + fx * uM; P.cz = z + fz * uM;
  P.uM = uM - root;
  P.uH = held(uH) ? uH - root : -Infinity;
  // at the lip: past his hands it rises no more steeply than ground a body stands on
  P.over = uH !== -Infinity && (!held(uH) || groundAlong(g, x, z, fx, fz, uH + 0.3) < vH + 0.3 * g.c.slowSlope);
  // a hand must hold it where it is steeper than ground walked up (`maxClimb`) - at a brow he scrambles over (snow, sand
  // past a rock face's top: no steeper than that within a hand's reach past his hands) he needs no hold; a face of snow
  // or ice is never climbed from its foot (holdable, readSurface)
  const brow = (u) => groundAlong(g, x, z, fx, fz, u + 0.3) - groundAlong(g, x, z, fx, fz, u) < 0.3 * g.c.maxClimb;
  P.hold = !held(uH) || brow(uH) || brow(uH + 0.3) || holdable(g, x + fx * (uH + 0.05), z + fz * (uH + 0.05), S.noClimb);
  return P;
}

/**
 * Onto the natural surface before him from where he is (standing at its foot, or in the air before it): eased over
 * `T` s onto the place the climb holds him at his height, then climbing it.
 */
function surfaceOn(tr, world, T) {
  const f = tr.f, half = tr.cfg.climb.surface.width / 2;
  tr.surf = { beta: 0, face: null };
  // his lean read from the surface about an upright body, then the surface read again about the body leaning so -
  // where the climb will hold him (placed by the upright body's middle, the first frame on a sloping face moved him
  // up to 0.75 m across the ground at once)
  let pl = placeOnSurface(tr, f.pos.x, f.pos.z, f.facing, f.pos.y, 0, tr.M.climbIdle, true);
  for (let i = 0; pl && i < 2; i++) pl = placeOnSurface(tr, f.pos.x, f.pos.z, f.facing, f.pos.y, 0, tr.M.climbIdle, true);
  if (!pl) { tr.surf = null; return false; }
  tr.face = tr.surf.face = surfaceFace(pl.cx, pl.cz, f.facing, half, f.pos.y, f.pos.y + tr.M.hang.up);
  tr.fs = half; tr.vy = 0; tr.side = 0;
  tr.easeTo({ x: pl.x, y: f.pos.y, z: pl.z, facing: f.facing, T, pose: poseClimbIdle, then: (t) => t.go('climb') });
  world.audio.grip();
  return true;
}

/**
 * His hands at a natural lip: its brink - past the surface at his middle, the first place from which the ground rises
 * no more steeply than ground a body stands on (`slowSlope`, over the next 0.3 m) and goes on so up to where his hands
 * hold it: a sheer face's top edge, a rounded top where it can be stood on, a cliff's where the hillside over it
 * begins - its height, its edge, a ledge there. A flat with the face rising steeply again over it before his hands (a
 * ledge in the face at his middle, as his hands come over the top) is no lip.
 */
function lipAt(tr, pl, facing) {
  const g = tr.g, fx = Math.sin(facing), fz = Math.cos(facing), half = tr.cfg.climb.surface.width / 2, flat = 0.3 * g.c.slowSlope;
  const at = (u) => groundAlong(g, pl.x, pl.z, fx, fz, u);
  const steep = (u) => at(u + 0.3) - at(u) > flat;
  let u = pl.uM;
  for (let k = 1; k <= 40; k++) {
    if (steep(u)) { u = pl.uM + k * 0.1; continue; }
    let v = u + 0.3;
    while (v < pl.uH - 0.3 && !steep(v)) v += 0.1;
    if (!(v < pl.uH - 0.3)) break;                                            // gentle on to his hands: the brink
    k = Math.max(k, Math.ceil((v - pl.uM) / 0.1));                            // a ledge: on past it
    u = pl.uM + k * 0.1;
  }
  // its height: the highest of the 0.3 m past it (a sheer edge's top, not a sample short of it)
  const top = Math.max(at(u), at(u + 0.1), at(u + 0.2), at(u + 0.3));
  let ue = surfaceAt(g, pl.x, pl.z, fx, fz, top - 0.1, Math.max(pl.uM, u - 0.1) - 0.05, u + 0.35, 0.02);
  if (!(ue > -Infinity)) ue = u;
  return { top, u, s: half, L: lipLedge(pl.x + fx * ue, pl.z + fz * ue, facing, top, half, half) };
}

/**
 * Whether the face goes on over a lip whose top cannot be stood on: past its brink, within the room a body needs on a
 * top (his radius and `topDepth`), the surface rises again from the ledge (a step over it, as steeply as a climbed
 * surface, `min`) and a hand can hold it there - a ledge in the face too shallow to stand on, climbed on past.
 */
function faceOver(tr, pl, lip, facing) {
  const g = tr.g, C = tr.cfg.climb, S = C.surface, fx = Math.sin(facing), fz = Math.cos(facing);
  const at = (u) => groundAlong(g, pl.x, pl.z, fx, fz, u), room = lip.u + tr.R + C.topDepth + 0.3;
  for (let v = lip.u + 0.3; v < room; v += 0.1) {
    if (at(v + 0.3) - at(v) <= 0.3 * S.min) continue;
    // rising from the ledge as a face: more than a step over its top (a ledge sloping up to it may be already), a
    // hand holding it there
    let ue = surfaceAt(g, pl.x, pl.z, fx, fz, lip.top + g.c.stepUp, v - 0.1, v + 1.2, 0.05);
    if (ue === -Infinity) ue = v;
    return held(ue) && holdable(g, pl.x + fx * (ue + 0.05), pl.z + fz * (ue + 0.05), S.noClimb);
  }
  return false;
}

/**
 * On a natural surface: up and down it (at his climbing rate along it), across it while it goes on and a hand can
 * hold it that way, turned to stay square to it; at its lip pulled up over it where its top can be stood on (else
 * held there); at its foot stepped off it; JUMP lets go.
 */
function stepSurface(tr, dt, ctl, world) {
  const f = tr.f, P = tr.prof, M = tr.M, g = tr.g, C = tr.cfg.climb, S = C.surface, up = M.hang.up, half = S.width / 2;
  if (!tr.surf || tr.surf.face !== tr.face) tr.surf = { beta: 0, face: tr.face };
  const sf = tr.surf, face = tr.face;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; letGo(tr, face.nx, face.nz, world); return; }
  const side = sideStick(tr, ctl, face);
  const want = side === 0 ? climbStick(ctl) * P.climb : 0;
  tr.vy = approach(tr.vy, want, P.climb * 6 * dt);
  tr.side = approach(tr.side, side, P.shimmy * C.side * 5 * dt);
  let facing = f.facing;
  const fx = Math.sin(facing), fz = Math.cos(facing), rx = -Math.cos(facing), rz = Math.sin(facing);
  const out = tr.wallOut(), cb = Math.cos(sf.beta), sb = Math.sin(sf.beta), w = S.probe;
  // the surface a hand's width to each side at his middle: square to it, and across only while it goes on that way
  const vM = f.pos.y + 0.5 * up * cb - out * sb, eM = 0.5 * up * sb + out * cb;
  const ul = surfaceNear(g, f.pos.x - rx * w, f.pos.z - rz * w, fx, fz, vM, eM, eM + 1.5);
  const ur = surfaceNear(g, f.pos.x + rx * w, f.pos.z + rz * w, fx, fz, vM, eM, eM + 1.5);
  if (held(ul) && held(ur)) facing += clamp(Math.atan2(ur - ul, 2 * w), -0.6, 0.6) * Math.min(1, S.turn * dt);
  if (tr.side !== 0) {
    const sg = tr.side > 0 ? 1 : -1, us = sg > 0 ? ur : ul;
    const ok = held(us) && Math.abs(us - eM) <= S.edge && holdable(g, f.pos.x + rx * sg * w + fx * (us + 0.05), f.pos.z + rz * sg * w + fz * (us + 0.05), S.noClimb);
    if (!ok) tr.side = 0;
  }
  const x = f.pos.x + rx * tr.side * dt, z = f.pos.z + rz * tr.side * dt;
  let y = f.pos.y + tr.vy * cb * dt;
  let pl = placeOnSurface(tr, x, z, facing, y, dt, out);
  // up only while a hand can hold it above him
  tr.dbg.held = null;
  if (pl && tr.vy > 0 && !pl.hold) { y = f.pos.y; tr.vy = 0; tr.dbg.held = 'hold'; pl = placeOnSurface(tr, x, z, facing, y, dt, out); }
  if (!pl) { letGo(tr, face.nx, face.nz, world); return; }
  // the lip: his hands at it - pulled up over it where its top can be stood on, else held there
  if (pl.over) {
    const lip = lipAt(tr, pl, facing);
    const yMax = lip.top - (up * Math.cos(sf.beta) - out * Math.sin(sf.beta));
    if (y >= yMax - 0.02) {
      // its top stood on: pulled up onto it; a ledge too shallow to stand on under more of the face: on up past it
      const on = want > 0 && topOk(tr, lip.L, lip.s), past = !on && want > 0 && faceOver(tr, pl, lip, facing);
      if (!past) y = Math.min(y, yMax);
      if (on) {
        f.pos.set(pl.x, y, pl.z); f.facing = facing;
        const lean = sf.beta;
        tr.surf = null;
        startMantle(tr, lip.L, lip.s, world, lean);
        return;
      }
      if (want > 0 && !past) { tr.vy = Math.min(0, tr.vy); tr.dbg.held = 'lip'; }
    }
  }
  // the foot: the ground again
  const gy = g.height(pl.x, pl.z, y + 0.3);
  f.pos.set(pl.x, Math.max(y, gy), pl.z);
  f.facing = facing;
  squareSegment(pl.cx, pl.cz, facing, half, half, face);
  face.y0 = gy; face.y1 = f.pos.y + up;
  tr.fs = half;
  if (y <= gy) { tr.vy = Math.max(0, tr.vy); if (want < 0) offSurface(tr, world); }
}

/** Off the foot of a natural surface: a step back from it onto the ground, clear of it by his radius. */
function offSurface(tr, world) {
  const f = tr.f, fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  const back = Math.max(0.1, tr.R + 0.08 - tr.wallOut());
  const x = f.pos.x - fx * back, z = f.pos.z - fz * back;
  const y = tr.g.height(x, z, f.pos.y + 0.5);
  tr.face = null; tr.surf = null;
  tr.easeTo({ x, y, z, T: 0.25, pose: (t, T) => { T[t.idleClip] = 1; return 10; }, then: (t) => t.toGround(0) });
  world.audio.step(0.3);
}

// ---------------------------------------------------------------- poses
function poseClimbIdle(tr, T) { T.TR_ClimbIdle = 1; return 10; }
function poseClimb(tr, T, A) {
  const P = tr.prof, M = tr.M, v = tr.vy;
  const up = smooth(0.05, 0.35, v / P.climb), down = smooth(0.05, 0.35, -v / P.climb);
  // across a face: the braced shimmy, at the rate of the move (never on a ladder)
  const sd = tr.face && A.TR_ShimmyR && A.TR_ShimmyL ? tr.side : 0, sv = P.shimmy * tr.cfg.climb.side;
  const r = sd > 0 ? smooth(0.05, 0.3, sd / sv) : 0, l = sd < 0 ? smooth(0.05, 0.3, -sd / sv) : 0;
  T.TR_ClimbUp = up; T.TR_ClimbDown = down; T.TR_ClimbIdle = Math.max(0, 1 - up - down - r - l);
  if (sd !== 0) { T.TR_ShimmyR = r; T.TR_ShimmyL = l; }
  // each cycle at the rate of the climb (frozen, not reset, when he stops: it carries on where it was)
  A.TR_ClimbUp.timeScale = v > 0.01 ? v / M.climb : 0;
  A.TR_ClimbDown.timeScale = v < -0.01 ? -v / M.climbDownSpeed : 0;
  if (sd !== 0) { A.TR_ShimmyR.timeScale = sd > 0.01 ? sd / M.shimmy : 0; A.TR_ShimmyL.timeScale = sd < -0.01 ? -sd / M.shimmy : 0; }
  return 8;
}
function poseLadder(tr, T, A) { const r = poseClimb(tr, T, A); tr.f.pitch = tr.ladder ? tr.ladder.lean : 0; return r; }
/** On a face: a natural surface's lean (the body leaning into a sloping one, about his feet). */
function poseFace(tr, T, A) { const r = poseClimb(tr, T, A); if (tr.face && tr.face.surface && tr.surf) tr.f.pitch = tr.surf.beta; return r; }
function poseHang(tr, T, A) {
  const P = tr.prof, M = tr.M, v = tr.shim;
  const r = smooth(0.05, 0.3, v / P.shimmy), l = smooth(0.05, 0.3, -v / P.shimmy);
  T.TR_ShimmyR = r; T.TR_ShimmyL = l; T.TR_Hang = Math.max(0, 1 - r - l);
  A.TR_ShimmyR.timeScale = v > 0.01 ? v / M.shimmy : 0;
  A.TR_ShimmyL.timeScale = v < -0.01 ? -v / M.shimmy : 0;
  return 10;
}
function poseHangJump(tr, T, A) { T.TR_HangJump = 1; A.TR_HangJump.time = tr.ct; return tr.hj && tr.hj.air ? 26 : 16; }
function poseMantle(tr, T, A) {
  T.TR_Mantle = 1;
  A.TR_Mantle.time = tr.ct;
  if (tr.mantle && tr.mantle.pitch) tr.f.pitch = tr.mantle.pitch * (1 - smooth(0, 0.6, tr.ct));
  return 18;
}
function poseDrop(tr, T, A) { T.TR_Drop = 1; A.TR_Drop.time = tr.ct; return 18; }

/** The climbing modes (traverser.js MODES). */
export const CLIMB_MODES = {
  climb: { step: stepClimb, pose: poseFace },
  hang: { step: stepHang, pose: poseHang },
  hangJump: { step: stepHangJump, pose: poseHangJump },
  mantle: { step: stepMantle, pose: poseMantle },
  drop: { step: stepDrop, pose: poseDrop },
  ladder: { step: stepLadder, pose: poseLadder },
};

export { startMantle, toHang, ladderPoint };
