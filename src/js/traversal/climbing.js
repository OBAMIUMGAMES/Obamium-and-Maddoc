/**
 * CLIMBING - the traversal's wall modes (traverser.js): a face (two strides at it and up: PK_ClimbOn, then the climbing
 * cycle; across it between its sides - lateral climbing, shown with the braced shimmy), a ledge (Braced Hang and its
 * shimmy), the jump to a ledge, the pull-up over it and the way down from it (PK_Ledge, PK_Down), pushing off a wall
 * (PK_WallDive), ladders.
 *
 * What can be climbed: what routes.js registered (ladders, and any face or ledge an island registers), and the island's
 * own natural surfaces (surface.js: steep terrain and rock, read from the ground - no registration), their lips held
 * as ledges. Only CLIMB starts a climb: walking into a wall never does. A natural surface is climbed leaning into it
 * (the body at its pose's distance off the surface, its lean the surface's), turned to stay square to it as it
 * curves. THE MOMENT HIS HANDS CAN REACH AN EDGE THAT CAN BE STOOD ON he takes it and is up: no more cycles than the
 * wall needs, however high it is.
 *
 * Placement: the clips are laid over the real ledge or face (parkour.js Placed): their root's travel, offset where the
 * real ledge is higher or lower than theirs, what remains between the body and the clip's start eased out over the
 * move's first part. His hands and feet are then set on the real edge and rock (parkour.js Limbs).
 */
import { rootAt } from './clips.js';
import { pointOn, segment, angleDelta, local } from './routes.js';
import { readSurface, surfaceUAt, surfaceNear, surfaceAt, dropAt, groundAlong, holdable, held, lipLedge, lipExtent, surfaceFace, squareSegment } from './surface.js';
import { clamp, lerp, smooth, approach } from './kit.js';
import { Placed, timeAtZ, yawAt } from './parkour.js';
import { vaultProbe, isWater, fluidHere } from './probes.js';
import { mantleOnto, inTurn, fliesIn } from './moves.js';

const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 }, _e = { x: 0, y: 0, z: 0 }, _q = { x: 0, z: 0 }, _o = [0, 0], _sl = { x: 0, z: 0 };
const _o2 = [0, 0];

// ---------------------------------------------------------------- what CLIMB would do here
/**
 * What CLIMB would start where he stands: a ladder (at its foot or its top), Jump To Hang (a ledge at his catch
 * height ahead), a face to climb, or lowering himself onto a ledge he stands over. Null: nothing (the button stays
 * subdued, and a press does nothing).
 * @returns {{kind:'ladder'|'hangJump'|'face'|'surface'|'pullUp'|'onto'|'lower', item:object, s?:number, d?:number, end?:string}|null}
 */
export function planClimb(tr) {
  const R = tr.routes;
  if (!tr.M.hang) return null;
  const f = tr.f, p = f.pos, C = tr.cfg.climb, D = tr.cfg.ladder, M = tr.M;
  if (R) {
    const lad = R.ladderAt(p.x, p.z, p.y, f.facing, D.reach, D.face);
    if (lad && tr.has.has('PK_Climb')) return { kind: 'ladder', item: lad.ladder, end: lad.end };
    if (M.catch && tr.has.has('PK_Ledge')) {
      const c = M.catch.ledge;
      const lg = R.ledgeAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach + C.jumpReach + runUp(tr), C.face, c * C.hangJump[0], c * C.hangJump[1], C.shimmyEnd, c);
      if (lg && lg.d >= tr.R * 0.5) return { kind: 'hangJump', item: lg.ledge, s: lg.s, d: lg.d };
    }
    const fa = R.faceAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach + runUp(tr), C.face);
    if (fa && tr.has.has('PK_Climb') && p.y < (fa.face.ledge ? fa.face.ledge.y : fa.face.y1) - tr.grip * 0.9) return { kind: 'face', item: fa.face, s: fa.s, d: fa.d };
    const lb = R.ledgeBelowFeet(p.x, p.z, p.y, f.facing, tr.R, C.lowerReach, C.face);
    if (lb && lowerOk(tr, lb.ledge, lb.s)) return { kind: 'lower', item: lb.ledge, s: lb.s, d: lb.d };
  }
  return surfacePlan(tr) || ontoPlan(tr);
}
/** How much further ahead he takes a wall at the speed he comes at it with (m). */
const runUp = (tr) => Math.min(tr.cfg.climb.runUpMax, tr.speed * tr.cfg.climb.runUp);
/** Up to his chest, whatever it is - a rock, a wall, a crate: up onto it, if its top can be stood on. */
function ontoPlan(tr) {
  if (!tr.has.has('PK_Mantle')) return null;
  const p = vaultProbe(tr.g, tr.f.pos, tr.f.facing, tr.R, tr.H, tr.prof, tr.cfg.vault, tr.speed, true);
  return p && p.ok ? { kind: 'onto', item: null, p } : null;
}

/** CLIMB pressed on the ground: start what planClimb finds. False: nothing here (the press stays buffered). */
export function startClimb(tr, world) {
  const pl = planClimb(tr);
  tr.dbg.plan = pl ? pl.kind : null;
  if (!pl) return false;
  tr.climbBuf = 0;
  tr.sprint = false;
  if (pl.kind === 'onto') { mantleOnto(tr, pl.p, world); return true; }
  if (pl.kind !== 'hangJump' && pl.kind !== 'face' && pl.kind !== 'surface') tr.speed = 0;
  if (pl.kind === 'ladder') { if (pl.end === 'foot') ladderFromFoot(tr, pl.item, world); else ladderFromTop(tr, pl.item, world); }
  else if (pl.kind === 'hangJump') ledgeFromGround(tr, pl.item, pl.s, pl.d);
  else if (pl.kind === 'face') faceFromGround(tr, pl.item, pl.s, world);
  else if (pl.kind === 'surface') { if (!climbOnSurface(tr, world)) return false; }
  else if (pl.kind === 'pullUp') ledgeFromGround(tr, pl.item, pl.s, pl.d);
  else lowerOnto(tr, pl.item, pl.s, world, null);
  return true;
}

/**
 * THE LEDGE HE IS FLYING FOR: the first top ahead with a side to hold that his feet or his hands can still make from
 * where he is and as fast as he falls - with a little more speed than he has, if that is all it takes. Walked, run or
 * jumped off one platform to the next, small and heavy bodies alike.
 * @returns {{v:number, u:number, top:number, feet:boolean}|null} `v` m/s he needs, `u` m to its edge, `feet`: he comes down on it
 */
export function airAim(tr, ctl) {
  const f = tr.f;
  if (!(ctl.mag >= tr.cfg.stick.dead) || Math.abs(angleDelta(f.facing, ctl.wishYaw)) > tr.cfg.aim.cone) return null;
  return ledgeFor(tr, f.vel.y, f.vel.x * Math.sin(f.facing) + f.vel.z * Math.cos(f.facing), tr.airTop);
}
/** The same for a flight that starts here at `vy` m/s up and `hs` m/s ahead (`own` m/s his own speed: what `push` is of). */
export function ledgeFor(tr, vy, hs, own) {
  const A = tr.cfg.aim, f = tr.f, g = tr.g, p = f.pos, H = tr.H, G = tr.world.cfg.arena.gravity;
  if (!tr.M.hang || !tr.has.has('PK_Ledge')) return null;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing), step = 0.12 * H;
  const apex = p.y + (vy > 0 ? (vy * vy) / (2 * G) : 0), hands = 0.8 * tr.M.reach, most = Math.min(tr.prof.sprint, Math.max(A.push * own, tr.prof.run));
  // s from now until his feet are at height y on the way down (0: under it already)
  const down = (y) => { const d = vy * vy + 2 * G * (p.y - y); return d > 0 ? Math.max(0, (vy + Math.sqrt(d)) / G) : 0; };
  let last = g.height(p.x, p.z, p.y + 0.1);
  for (let u = step; u <= Math.min(A.look * H, A.most); u += step) {
    const h = g.height(p.x + fx * u, p.z + fz * u, apex + hands + 0.3);
    if (h - last >= A.rise * H && h <= apex + hands) {
      const d = Math.max(0, u - step / 2 - tr.R), tf = down(h), th = down(h - hands), on = d + tr.R * 1.4;
      if (h <= apex && on / Math.max(tf, 1e-3) <= Math.min(most, 1.12 * Math.max(hs, tr.prof.walk[1]))) return { v: on / tf, u: d, top: h, feet: true };
      const v = d / Math.max(th, 1e-3);
      return v <= most ? { v, u: d, top: h, feet: false } : null;
    }
    last = h;
  }
  return null;
}

/** A ledge the hands could catch in the air now (CLIMB while jumping or falling past it): from his chest to his reach. */
export function airGrabPlan(tr) {
  const R = tr.routes;
  if (!tr.M.hang || !tr.has.has('PK_Ledge')) return null;
  const f = tr.f, p = f.pos, C = tr.cfg.climb, M = tr.M;
  if (f.vel.y > C.grabRise) return null;
  const lg = R ? R.ledgeAhead(p.x, p.z, p.y, f.facing, tr.R, C.reach + 0.3, C.face, tr.aim ? tr.cfg.aim.low * tr.H : tr.grip - C.grabWindow, M.reach + C.grabWindow, C.shimmyEnd, M.reach) : null;
  return lg || surfaceGrabPlan(tr) || (tr.aim && !tr.aim.feet ? edgeGrabPlan(tr) : null);
}

/**
 * The edge of a platform nobody registered as a ledge - a deck, a floor, a wall's top - that he is flying for, in his
 * hands' reach now: where it begins, along its side as it stands, if he can stand on it.
 */
function edgeGrabPlan(tr) {
  const f = tr.f, g = tr.g, p = f.pos, C = tr.cfg.climb, top = tr.aim.top, over = top - p.y;
  if (over < tr.cfg.aim.low * tr.H || over > tr.M.reach + C.grabWindow) return null;
  const far = tr.R + C.reach + 0.3, on = (x, z) => Math.abs(g.height(x, z, top + 0.3) - top) < 0.25;
  // where the top begins, ahead of (x, z)
  const edge = (x, z, dx, dz) => {
    let a = -0.2, b = -1;
    for (let u = 0; u <= far + 0.6; u += 0.2) { if (on(x + dx * u, z + dz * u)) { b = u; break; } a = u; }
    if (b < 0) return NaN;
    for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (on(x + dx * m, z + dz * m)) b = m; else a = m; }
    return b;
  };
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing), w = 0.25 * tr.H, l = edge(p.x + fz * w, p.z - fx * w, fx, fz), r = edge(p.x - fz * w, p.z + fx * w, fx, fz);
  if (!(l === l && r === r)) return null;
  const turn = -Math.atan2(l - r, 2 * w), yaw = f.facing + turn;
  if (Math.abs(turn) > C.face) return null;
  const u = edge(p.x, p.z, Math.sin(yaw), Math.cos(yaw));
  if (!(u <= far)) return null;
  const L = lipLedge(p.x + Math.sin(yaw) * u, p.z + Math.cos(yaw) * u, yaw, top, w, w);
  return topOk(tr, L, w) ? { ledge: L, s: w, d: u } : null;
}

/** CLIMB in the air: catch the ledge, the body eased in under it (no snap); or a natural surface's face, held where he is. */
export function startAirGrab(tr, world) {
  const lg = airGrabPlan(tr);
  if (!lg) return false;
  tr.climbBuf = 0;
  tr.sprint = false;
  tr.fly = null;
  if (lg.surface) { tr.f.vel.set(0, 0, 0); surfaceOn(tr, world, tr.cfg.climb.grabBlend); world.shake(0.05); return true; }
  if (!topOk(tr, lg.ledge, lg.s)) { tr.f.vel.set(0, 0, 0); toHang(tr, lg.ledge, lg.s); world.audio.grip(); return true; }
  startPull(tr, lg.ledge, lg.s, world);
  tr.caught = true;
  world.shake(0.06);
  return true;
}

/**
 * Whether what stands by the pull-up's end leaves him room: it pushes him (from `q` to `o`) hardly at all (`endPush`), or
 * along the top or farther in by no more than `endSide` m, to a place as level where nothing pushes him again - the
 * pull-up is drawn over to there (startPull). Out over the edge: never. (Le-Koro's landing: the Dreadnought's shoulders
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
  if (!L || !tr.has.has('PK_Ledge')) return false;
  const g = tr.g, C = tr.cfg.climb, m = tr.C.PK_Ledge;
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
  pointOn(L, s, -(tr.R + 0.3), _q);
  if (g.height(_q.x, _q.z, L.y + C.topClear * tr.H) > near + 0.4) return false;
  // where the clip ends, or a little short of it or farther in where that is no place to stand
  const end = -rootAt(m, m.duration, _e).z * tr.s;
  for (const by of END_BY) if (endOk(tr, L, s, end - by * tr.H, rise)) { L.endBy = by * tr.H; return true; }
  return false;
}
/** How far past the clip's own end the pull-up may set him down (x his height). */
const END_BY = [0, -0.08, 0.09, -0.17, 0.18, -0.27];
/** Whether he can stand where the pull-up ends, `end` m out from the edge (negative: in on the top). */
function endOk(tr, L, s, end, rise) {
  const g = tr.g, C = tr.cfg.climb;
  pointOn(L, s, end, _q);
  const feet = rise ? g.height(_q.x, _q.z, L.y + 0.3 + rise * Math.abs(end)) : L.y;
  g.pushOut(_q.x, _q.z, tr.R, rise ? Math.max(L.y, feet) : L.y, _o);
  if (!endRoom(tr, L, _q, _o, rise ? Math.max(L.y, feet) : L.y)) return false;
  // ... and where a natural top's ground lies under the lip there, the pull-up sets his feet down onto it (startPull):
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
    // ... nor over a hollow: his feet are set down no farther than this (layLedge's `oy`)
    if (!(feet - L.y > -0.9 && feet - L.y < 1.2)) return false;
    const sl = g.slopeUnder(_q.x, _q.z, feet, _sl);
    if (Math.hypot(sl.x, sl.z) > tr.cfg.slide.enter) return false;
  }
  return true;
}

/** Whether he can lower himself to hang from L at s: the drop under the hanging body is deeper than his hang. */
function lowerOk(tr, L, s) {
  if (!tr.has.has('PK_Down') || !tr.has.has('TR_Hang')) return false;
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
  tr.face = face; tr.surf = null;
  tr.fs = clamp(s, tr.R * 0.5, face.len - tr.R * 0.5);
  tr.vy = 0; tr.side = 0;
  pointOn(face, tr.fs, 0, _q);
  stepsAtWall(tr, _q.x, _q.z, face.facing, 0);
}

/**
 * At the wall: PK_ClimbOn from where he is - the strides left to it, the foot that goes onto it - its wall at (x, z),
 * climbed along `facing`; from the moment he is on it the climb itself carries on (tr.on) with the clip's own rise.
 */
function stepsAtWall(tr, x, z, facing, beta) {
  const f = tr.f, m = tr.C.PK_ClimbOn, E = m.events, s = tr.s;
  if (!m) { tr.go('climb'); return; }
  const P = new Placed('PK_ClimbOn', m, s, { x, y: f.pos.y, z, facing });
  const d = (x - f.pos.x) * P.fx + (z - f.pos.z) * P.fz;
  // (closer than its last stride: at once, off the spot he stands on)
  const t0 = Math.min(timeAtZ(m, -d / s, 0, E.wall), E.push - 0.05);
  P.turn = angleDelta(f.facing, facing); P.turn0 = t0; P.turn1 = t0 + 0.3;
  P.keyAt(t0, f.pos.x, f.pos.y, f.pos.z);
  const w = rootAt(m, E.wall, _b), y = f.pos.y + w.y * s, out = -w.z * s;
  P.keyAt(E.wall, x - P.fx * out * Math.cos(beta), y, z - P.fz * out * Math.cos(beta));
  P.beta = beta;
  tr.placed = P; tr.ct = P.t = t0;
  P.rate = clamp(tr.speed / Math.max(1, speedOf(m, t0) * s), 0.9, 1.35);
  tr.go('climbOn');
}
const speedOf = (m, t) => (rootAt(m, Math.min(m.duration, t + 0.1), _b).z - rootAt(m, t, _a).z) / 0.1;

function stepClimbOn(tr, dt, ctl, world) {
  const f = tr.f, P = tr.placed, m = P.m, E = m.events, prev = tr.ct;
  tr.ct = P.t = Math.min(E.wall, prev + dt * P.rate);
  P.body(tr.ct, _a);
  const gy = tr.g.height(_a.x, _a.z, _a.y + 0.3);
  f.pos.set(_a.x, gy > _a.y + tr.g.c.stepUp ? _a.y : Math.max(_a.y, gy), _a.z);          // (not onto what hangs over him there)
  f.facing = P.yaw(tr.ct);
  tr.stride = tr.speed;
  if (prev < E.push && tr.ct >= E.push) world.audio.jump();
  if (tr.ct < E.wall) return;
  tr.placed = null; tr.speed = 0;
  world.audio.grip();
  world.fx.dust(f.pos, 4, 1.4 * tr.H / 3.6, tr.H / 3.6);
  tr.on = { t: tr.ct };
  if (tr.surf) tr.surf.beta = P.beta;
  tr.go('climb');
}
/** The stick held back or to the side: not on up. */
const backs = (ctl) => { const my = ctl.input.moveY || 0, mx = Math.abs(ctl.input.moveX || 0); return my < -0.3 || mx > Math.max(0.5, 1.2 * Math.abs(my)); };
/** The first pulls up the wall carry PK_ClimbOn's own rise; then the cycle takes over where that clip leaves it. */
function onRise(tr, dt) {
  const O = tr.on; if (!O) return 0;
  const m = tr.C.PK_ClimbOn, t = Math.min(m.duration, O.t + dt), dy = (rootAt(m, t, _b).y - rootAt(m, O.t, _a).y) * tr.s;
  O.t = t;
  if (t >= m.duration - 1e-4) { tr.on = null; const a = tr.f.inst.actions.PK_Climb; if (a) a.time = 0; }
  return Math.max(0, dy);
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
  if (tr.on && backs(ctl)) tr.on = null;
  const on = !!tr.on;
  if (face.surface) { stepSurface(tr, dt, ctl, world); return; }
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; offFace(tr, face.nx, face.nz, ctl, world); return; }
  // across the face (between its sides) or up and down it: one at a time, as the stick is held
  const side = on ? 0 : sideStick(tr, ctl, face);
  const want = on ? P.climb : side === 0 ? climbStick(ctl) * P.climb : 0;
  tr.vy = on ? P.climb * 0.6 : approach(tr.vy, want, P.climb * 6 * dt);
  const sv = P.shimmy * tr.cfg.climb.side;
  tr.side = approach(tr.side, side, sv * 5 * dt);
  if (tr.side !== 0) {
    const lo = tr.R * 0.5, hi = face.len - tr.R * 0.5, fs = tr.fs + tr.side * dt;
    tr.fs = clamp(fs, lo, hi);
    if (tr.fs !== fs) tr.side = 0;
  }
  const y0 = f.pos.y;
  f.pos.y += on ? onRise(tr, dt) : tr.vy * dt;
  pointOn(face, tr.fs, tr.wallOut(), _q);
  f.pos.x = _q.x; f.pos.z = _q.z;
  tr.settle();
  f.facing = face.facing;
  // the top: the moment his hands reach the ledge he takes it - and is up over it, where there is room (or hangs there)
  const L = face.ledge, top = (L ? L.y : face.y1) - M.reach;
  if (f.pos.y >= top && want > 0) {
    if (L) { tr.on = null; if (topOk(tr, L, tr.fs)) startPull(tr, L, tr.fs, world); else toHang(tr, L, tr.fs); return; }
    f.pos.y = Math.max(y0, top); tr.on = null;
    tr.vy = 0;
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

/** JUMP on a wall or a ledge whose way out is (nx, nz): off it in a dive - with the stick down (or no room) he lets go. */
function offFace(tr, nx, nz, ctl, world) {
  tr.on = null;
  if ((ctl.input.moveY || 0) > -0.3 && diveOff(tr, nx, nz, world)) return;
  letGo(tr, nx, nz, world);
}

/** Let go of a wall, a ledge or a ladder, a push off it along (nx, nz): PK_Down's drop, to its landing. */
function letGo(tr, nx, nz, world) {
  const f = tr.f, push = tr.cfg.climb.dropPush, m = tr.C.PK_Down;
  tr.endPlaced(true);
  f.vel.set(nx * push, 0, nz * push);
  f.onGround = false;
  tr.face = null; tr.ladder = null; tr.surf = null; tr.ledge = null;
  tr.speed = 0;
  if (m) tr.fly = { clip: 'PK_Down', from: m.events.release, to: m.events.land, own: true };
  tr.toAir(m ? 'clip' : 'fall');
  world.audio.whoosh();
}

/**
 * THE WALL DIVE: off the wall (or the ledge) he holds, along (nx, nz) - a push of both feet, headlong, into the roll.
 * Where something stands in the way out, or what is under it is no ground to land on: no.
 */
function diveOff(tr, nx, nz, world) {
  const D = tr.cfg.dive, f = tr.f, g = tr.g;
  if (!tr.C.PK_WallDive) return false;
  const k = Math.sqrt(tr.H / 3.6), v = D.out * k, G = world.cfg.arena.gravity, up = tr.prof.tumble ? D.flip.wall * k : D.rise * k;
  // along the arc: nothing in it, down to the ground
  let x = f.pos.x, y = f.pos.y, z = f.pos.z, ly = -Infinity;
  for (let t = 0.1; t < 3; t += 0.1) {
    x = f.pos.x + nx * v * t; z = f.pos.z + nz * v * t; y = f.pos.y + up * t - 0.5 * G * t * t;
    ly = g.height(x, z, Math.max(y, f.pos.y - 0.5));
    if (t > 0.15) { g.pushOut(x, z, tr.R * 0.8, y + 0.3, _o); if (Math.hypot(_o[0] - x, _o[1] - z) > 0.05) return false; }
    if (y <= ly) break;
  }
  if (!(ly > -Infinity) || ly > f.pos.y + 0.6) return false;
  const w = fluidHere(g, x, z, ly);
  if (w.kind && !isWater(w.kind)) return false;
  if (!isWater(w.kind) && f.pos.y - ly < 0.15 * tr.H) return false;           // (his feet all but on the ground)
  tr.endPlaced(true);
  tr.face = tr.ladder = tr.surf = tr.ledge = null;
  const clip = inTurn(tr, 'wall', ['PK_WallFlip', 'PK_WallDive']), m = tr.C[clip];
  tr.wd = { clip, nx, nz, v, up, x: f.pos.x, y: f.pos.y, z: f.pos.z, turn: angleDelta(f.facing, Math.atan2(nx, nz) + Math.PI) };
  tr.ct = m.events.wall || 0;
  tr.go('wallDive');
  world.audio.step(0.5);
  return true;
}
function stepWallDive(tr, dt, ctl, world) {
  const f = tr.f, W = tr.wd, m = tr.C[W.clip], E = m.events, s = tr.s, t0 = E.wall || 0;
  tr.ct = Math.min(E.takeoff, tr.ct + dt);
  const a = rootAt(m, t0, _a), z0 = a.z, y0 = a.y, r = rootAt(m, tr.ct, _b);
  f.pos.set(W.x + W.nx * (r.z - z0) * s, W.y + Math.max(0, r.y - y0) * s, W.z + W.nz * (r.z - z0) * s);
  f.facing = Math.atan2(W.nx, W.nz) + yawAt(m, tr.ct) + W.turn * (1 - smooth(t0, E.takeoff, tr.ct));
  if (tr.ct < E.takeoff) return;
  f.vel.set(W.nx * W.v, W.up, W.nz * W.v);
  f.onGround = false;
  tr.speed = W.v; tr.wd = null;
  if (tr.prof.tumble) fliesIn(tr, W.clip, Math.atan2(W.nx, W.nz));
  else tr.fly = { clip: W.clip, from: E.takeoff, to: E.land, own: true, out: Math.atan2(W.nx, W.nz) };
  tr.toAir('clip');
  world.audio.whoosh();
  world.fx.dust(f.pos, 5, 2 * tr.H / 3.6, tr.H / 3.6);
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
  tr.hold();
  tr.hangT = tr.M.hang.at;
  tr.go('hang');
  placeHang(tr);
}
function placeHang(tr) {
  const f = tr.f, L = tr.ledge;
  pointOn(L, tr.hs, tr.wallOut(), _q);
  f.pos.x = _q.x; f.pos.z = _q.z;
  f.pos.y = L.y - tr.hangBy('up');
  f.facing = L.facing;
  tr.settle(true);
}

function stepHang(tr, dt, ctl, world) {
  const L = tr.ledge, P = tr.prof, C = tr.cfg.climb;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; offFace(tr, L.nx, L.nz, ctl, world); return; }
  const mx = ctl.input.moveX || 0, my = ctl.input.moveY || 0;
  const vertical = Math.abs(my) > 1.2 * Math.abs(mx);
  // up, or CLIMB: pull up onto the top (where there is room)
  if ((tr.climbBuf > 0 || (vertical && my > 0.5)) && topOk(tr, L, tr.hs)) { tr.climbBuf = 0; startPull(tr, L, tr.hs, world, tr.hangBy('pitch')); return; }
  // down: back onto the face under the ledge
  if (vertical && my < -0.5 && L.face && tr.has.has('PK_Climb')) {
    tr.face = L.face; tr.fs = clamp(tr.hs, tr.R * 0.5, L.face.len - tr.R * 0.5); tr.vy = 0; tr.side = 0;
    tr.hold();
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

// ---------------------------------------------------------------- up to a ledge and over it (PK_Ledge)
/**
 * From the ground to a ledge within a jump's reach: the last strides to where the clip jumps from, the jump - higher or
 * lower than the clip's as the ledge is - the hands on it, and on up over it.
 */
function ledgeFromGround(tr, L, s, d) {
  const f = tr.f, m = tr.C.PK_Ledge, e = tr.cfg.climb.shimmyEnd, from = -rootAt(m, 0, _a).z * tr.s;
  tr.ledge = L;
  tr.hs = clamp(s, Math.min(e, L.len / 2), Math.max(L.len - e, L.len / 2));
  tr.hj = { run: d > from + 0.5, d, from, v: Math.max(tr.speed, tr.prof.walk[1]) };
  tr.go('hangJump');
  if (!tr.hj.run) layLedge(tr, L, tr.hs, 0);
}
/** PK_Ledge laid over L at s, from where he is, at clip time t0. */
function layLedge(tr, L, s, t0, pitch = 0) {
  const f = tr.f, m = tr.C.PK_Ledge, E = m.events, sc = tr.s, g = tr.g, C = tr.cfg.climb;
  pointOn(L, s, 0, _q);
  const ground = t0 < E.jump, P = new Placed('PK_Ledge', m, sc, { x: _q.x, y: ground ? f.pos.y : L.y - m.ledge * sc, z: _q.z, facing: L.facing });
  const dh = ground ? L.y - f.pos.y - m.ledge * sc : 0;
  P.turn = angleDelta(f.facing, L.facing); P.turn0 = t0; P.turn1 = t0 + 0.28;
  P.keyAt(t0, f.pos.x, f.pos.y, f.pos.z);
  if (ground) { P.key(E.jump, 0, 0, 0); P.key(E.catch, 0, dh, 0); }
  // (up a leaning face the edge is still well ahead of his feet: he comes up to it over as much of the clip as that takes)
  else {
    pointOn(L, s, -rootAt(m, t0, _b).z * sc, _q);
    const need = Math.max(C.grabBlend + 0.08, Math.hypot(f.pos.x - _q.x, f.pos.z - _q.z) / Math.max(C.pullIn, C.pullKeep * (tr.cameAt || 0))), w = Math.min(need, Math.max(E.go - 0.3 - t0, C.grabBlend + 0.08), E.go - 0.04 - t0);   // (caught late, his feet nearly up: on the top before he walks on)
    if (t0 + w < E.go - 0.2) P.key(t0 + w, 0, 0, 0);                           // (later than that, straight to where he ends)
    P.slow = Math.max(0.35, w / need); P.slowTo = t0 + w;                     // (... and slower where there is not enough of it)
  }
  // where he ends: clear of what stands there (endRoom), his feet on a natural top's own ground
  if (ground) P.key(Math.max(E.foot, t0 + 0.4), 0, dh, 0);
  const r = rootAt(m, m.duration, _b), by = L.endBy || 0, end = -r.z * sc - by;
  pointOn(L, s, end, _q);
  g.pushOut(_q.x, _q.z, tr.R, L.y, _o);
  let ex = _o[0] - _q.x, ez = _o[1] - _q.z;
  if (Math.hypot(ex, ez) > C.endSide || ex * L.nx + ez * L.nz > C.endPush) ex = ez = 0;
  if (L.surface) {
    // rock standing up beside him where he comes up: that much farther from it, if there is ground there
    pointOn(L, s, end, _q);
    const W = 1.6 * tr.R, x0 = _q.x + ex, z0 = _q.z + ez, at = (u, d) => g.openGround(x0 + P.fx * u + P.fz * d, z0 + P.fz * u - P.fx * d);
    const free = (sg) => { let w = W; for (const u of [-0.8 * tr.R, 0, 0.7 * tr.R]) { const y = at(u, 0) + 0.2 * tr.H; for (let d = 0.2 * tr.R; d < w; d += 0.2 * tr.R) if (at(u, sg * d) > y) w = d; } return w; };
    const a = free(1), b = free(-1), k = a < W && b < W ? (a - b) / 2 : a < W ? a - W : W - b, d = clamp(k, -C.endSide, C.endSide);
    if (d && Math.abs(at(0, d) - at(0, 0)) < 0.2 * tr.H) { ex += P.fz * d; ez -= P.fx * d; }
  }
  const go = rootAt(m, E.go, _b).z * sc + by, sx = ex * P.fz - ez * P.fx, sz = ex * P.fx + ez * P.fz + by;
  const oy = (u) => {
    if (!L.surface) return dh;
    pointOn(L, s, -u, _q);
    const d = g.height(_q.x + ex, _q.z + ez, L.y + 0.3 + g.c.slowSlope * Math.abs(u)) - L.y;
    return dh + (d > -0.9 && d < 1.2 ? d : 0);
  };
  // (he may walk on from `go` already: on the ground by then)
  P.key(E.go, sx, oy(go), sz); P.key(m.duration, sx, oy(-end), sz);
  P.floor = ground ? f.pos.y : -Infinity;
  P.pitch = pitch;
  P.face = true;                                                            // (a foot in it comes back out of it, not up through it)
  // his hands on the edge, his feet on the top beyond it
  P.plant(g, 0.2 * tr.H, (c) => (c[4] > m.ledge - 0.05 && c[2] > t0 ? { x: c[3] * sc, y: L.y - P.y, z: Math.max(0.03, c[5] * sc) } : null), t0);
  tr.placed = P; tr.ct = P.t = t0;
  return P;
}

/**
 * Up over ledge L at s from wherever his hands can take it - a hang, the top of a climb or a ladder, the air, the
 * water: PK_Ledge from the moment that has his body as far under the edge as he is. `pitch`: his lean, eased out;
 * `t0`: that moment, when it is known.
 */
export function startPull(tr, L, s, world, pitch = 0, t0 = -1) {
  const f = tr.f, m = tr.C.PK_Ledge, E = m.events;
  if (t0 < 0) {
    const y = m.ledge - (L.y - f.pos.y) / tr.s;                                // (his root's height in the clip's frame)
    t0 = E.catch;
    if (y > rootAt(m, E.pull, _a).y) for (t0 = E.pull; t0 < Math.min(E.foot, E.go - 0.16) && rootAt(m, t0, _a).y < y; t0 += 0.02);
  }
  tr.ledge = L; tr.hs = s;
  tr.cameAt = Math.hypot(f.vel.x, f.vel.z);                                 // (in at a run: his body goes on in at it)
  f.vel.set(0, 0, 0);
  tr.sprint = false; tr.on = null; tr.caught = false;
  tr.face = null; tr.ladder = null;
  layLedge(tr, L, s, t0, pitch);
  tr.go('mantle');
  world.audio.grip();
}

function stepPull(tr, dt, ctl, world) {
  const f = tr.f, L = tr.ledge, m = tr.C.PK_Ledge, E = m.events, J = tr.hj;
  if (J && J.run) {
    // the strides left to where he jumps from
    pointOn(L, tr.hs, 0, _q);
    const dx = _q.x - f.pos.x, dz = _q.z - f.pos.z, d = dx * -L.nx + dz * -L.nz;
    f.turnTowards(Math.atan2(dx, dz), 10, dt);
    tr.speed = approach(tr.speed, J.v, tr.prof.accel * dt); tr.stride = tr.speed;
    f.vel.x = Math.sin(f.facing) * tr.speed; f.vel.z = Math.cos(f.facing) * tr.speed;
    tr.physics(dt, world);
    if (!f.onGround) { tr.hj = null; tr.ledge = null; tr.toAir('fall'); return; }
    // (near enough - or as near as the rock before the edge lets him)
    J.stuck = J.last !== undefined && J.last - d < tr.speed * dt * 0.3 ? (J.stuck || 0) + dt : 0; J.last = d;
    if (d - tr.speed * dt <= J.from + tr.speed * 0.12 || J.stuck > 0.12) { J.run = false; layLedge(tr, L, tr.hs, 0); } else if (tr.t > 1.5) { tr.hj = null; tr.toGround(tr.speed); }
    return;
  }
  const P = tr.placed, prev = tr.ct;
  tr.ct = P.t = Math.min(m.duration, prev + dt * tr.cfg.climb.mantleRate * (prev < P.slowTo ? P.slow : 1));
  P.body(tr.ct, _a);
  let y = tr.ct < E.pull ? Math.max(P.floor, _a.y) : _a.y;
  // (never into a leaning face on his way up it; over the brink his body is still low while his foot takes the top)
  if (L.surface && tr.mode === 'mantle') {
    const k = clamp(local(L, _a.x, _a.z).d / (0.2 * tr.H), 0, 1);
    P.lift = approach(P.lift || 0, Math.max(0, Math.min(lerp(y, L.y, k), tr.g.openGround(_a.x, _a.z) - 0.05) - y), tr.cfg.climb.liftRate * dt);
    y += P.lift;
  }
  f.pos.set(_a.x, y, _a.z);
  f.facing = P.yaw(tr.ct);
  tr.speed = tr.stride = 0;
  if (prev < E.jump && tr.ct >= E.jump) world.audio.jump();
  if (tr.mode === 'hangJump' && tr.ct >= E.catch) {
    tr.hj = null;
    world.audio.grip(); world.shake(0.05);
    // up over it - unless there is no room up there, or he is held back (the stick down, or along it): he hangs there
    if (topOk(tr, L, tr.hs) && !backs(ctl)) tr.go('mantle'); else { toHang(tr, L, tr.hs); return; }
  } else if (tr.caught && tr.ct >= E.pull) { tr.caught = false; if (backs(ctl)) { toHang(tr, L, tr.hs); return; } }
  if (prev < E.foot && tr.ct >= E.foot) world.audio.step(0.4);
  const moving = ctl.mag >= tr.cfg.stick.dead;
  if (tr.ct >= m.duration - 1e-4 || (tr.ct >= E.go && (moving || tr.jumpBuf > 0))) {
    tr.ledge = null;
    tr.endPlaced();
    tr.toGround(moving ? Math.max(tr.prof.walk[1] * 0.9, Math.min(tr.prof.run, tr.cfg.climb.pullKeep * (tr.cameAt || 0))) : 0);
    tr.cameAt = 0;
  }
}

// ---------------------------------------------------------------- down over a ledge (PK_Down)
/**
 * From standing on top of L, over its edge: turned round on it, hands on it, his body let down under it - and dropped
 * where the ground is near under his feet, else held there: hanging, or (`then(tr)`) onto what is below. `bottom`: the
 * lowest the body may go (a short ladder's foot).
 */
function lowerOnto(tr, L, s, world, then, bottom = -Infinity) {
  const f = tr.f, m = tr.C.PK_Down, E = m.events, sc = tr.s, g = tr.g;
  pointOn(L, s, 0, _q);
  const P = new Placed('PK_Down', m, sc, { x: _q.x, y: L.y - m.ledge * sc, z: _q.z, facing: L.yaw });
  P.turn = angleDelta(f.facing, L.yaw); P.turn0 = 0; P.turn1 = E.turn;
  P.keyAt(0, f.pos.x, f.pos.y, f.pos.z);
  P.key(Math.max(E.turn, 0.45), 0, 0, 0);
  P.plant(g, 0.2 * tr.H, (c) => (c[4] > m.ledge - 0.05 ? { x: c[3] * sc, y: L.y - P.y, z: Math.min(-0.03, c[5] * sc) } : null), 0);
  // how far his feet would be off the ground, hanging at arm's length
  const h = rootAt(m, E.hang, _a), yh = P.y + h.y * sc;
  pointOn(L, s, Math.max(tr.R, h.z * sc), _q);
  const gap = yh - g.height(_q.x, _q.z, yh);
  tr.ledge = L; tr.hs = s;
  tr.low = { then, bottom, drop: !then && gap <= tr.cfg.climb.dropGap * tr.H };
  // ... else from where he hangs (his arms bent, his feet on the wall) on
  tr.low.end = E.hang;
  if (!tr.low.drop) for (let t = E.hands; t < E.hang; t += 0.02) if (rootAt(m, t, _a).y <= m.ledge - tr.M.hang.up / sc) { tr.low.end = t; break; }
  tr.placed = P; tr.ct = P.t = 0;
  tr.go('lower');
  world.audio.step(0.3);
}
function stepLower(tr, dt, ctl, world) {
  const f = tr.f, L = tr.ledge, m = tr.C.PK_Down, E = m.events, P = tr.placed, W = tr.low, prev = tr.ct;
  tr.ct = P.t = Math.min(W.drop ? E.release : W.end, prev + dt * tr.cfg.climb.mantleRate);
  P.body(tr.ct, _a);
  f.pos.set(_a.x, Math.max(W.bottom, _a.y), _a.z);
  f.facing = P.yaw(tr.ct);
  if (prev < E.hands && tr.ct >= E.hands) world.audio.grip();
  if (W.drop) { if (tr.ct >= E.release) { tr.low = null; f.facing = L.facing; letGo(tr, L.nx, L.nz, world); } return; }
  if (tr.ct < W.end && !(_a.y <= W.bottom)) return;
  tr.low = null;
  tr.endPlaced();
  if (W.then) W.then(tr, world); else toHang(tr, L, tr.hs);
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
    t.ledge = null;
    t.go('ladder');
  }, lad.foot.y + 0.05);
}

function stepLadder(tr, dt, ctl, world) {
  const f = tr.f, lad = tr.ladder, P = tr.prof, M = tr.M;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; offFace(tr, -lad.fx, -lad.fz, ctl, world); return; }
  const want = climbStick(ctl) * P.climb;
  tr.vy = approach(tr.vy, want, P.climb * 6 * dt);
  tr.ls = Math.min(lad.len, tr.ls + tr.vy * dt);
  if (tr.ls <= 0) { tr.ls = 0; tr.vy = Math.max(0, tr.vy); if (want < 0) { offLadder(tr, world); return; } }
  ladderPoint(lad, tr.ls, tr.wallOut(), _a);
  const k = tr.lfix ? 1 - smooth(0, 0.3, tr.t) : 0;
  f.pos.x = _a.x + (k ? tr.lfix.x * k : 0); f.pos.y = _a.y + (k ? tr.lfix.y * k : 0); f.pos.z = _a.z + (k ? tr.lfix.z * k : 0);
  f.facing = lad.facing;
  // the top: the hands at its last hold - pulled up onto the floor above
  if (want > 0 && f.pos.y + M.reach * Math.cos(lad.lean) >= lad.top.y) { startPull(tr, lad._ledge, lad._ledge.len / 2, world, lad.lean); return; }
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
    tr._so = { near: tr.R * 0.3, far: 0, stepUp: tr.g.c.stepUp, min: S.min, rise: S.rise, band: S.band, scan: Math.max(S.scan, catchTop + 0.5) };
  }
  tr._so.far = tr.R + tr.cfg.climb.reach + runUp(tr);
  return tr._so;
}

/** Whether the surface reading has what it needs: a ground with mounds' open ground, the climbing clips. */
function surfaceReady(tr) { return !!(tr.cfg.climb.surface && tr.g && tr.g.openGround && tr.M.hang && tr.has.has('PK_Climb')); }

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
  if (low && held(dropAt(g, p.x, p.z, rd.fx, rd.fz, p.y + g.c.stepUp, rd.uTop, rd.uTop + tr.prof.vaultDepth))) return null;
  const uh = surfaceUAt(rd, p.y + tr.grip * 0.5) + 0.05;                  // a hand must hold it half way up his reach
  if (!holdable(g, p.x + rd.fx * uh, p.z + rd.fz * uh, S.noClimb)) return null;
  if (!rd.tall && tr.has.has('PK_Ledge')) {
    const c = M.catch ? M.catch.ledge : Infinity, lo = c * C.hangJump[0], hi = c * C.hangJump[1];
    const plumb = rd.uTop - surfaceUAt(rd, rd.top - tr.grip + 0.3) <= S.plumb * (M.hang.room ?? M.hang.out);
    if (hTop <= hi && plumb) {
      const L = lipOf(tr, p.x, p.z, f.facing, rd);
      if (topOk(tr, L, L.sAt)) {
        if (hTop >= lo && M.catch) return { kind: 'hangJump', item: L, s: L.sAt, d: local(L, p.x, p.z).d };
        if (hTop > tr.prof.mantleMax * tr.H) return { kind: 'pullUp', item: L, s: L.sAt, d: local(L, p.x, p.z).d };
      }
    }
  }
  if (low || (!rd.tall && hTop <= tr.prof.mantleMax * tr.H && ontoPlan(tr))) return null;   // a low shelf: pulled up onto (ontoPlan), or not climbed
  return { kind: 'surface', item: null, top: rd.tall ? null : rd.top };
}

/**
 * Standing at a natural lip looking out over a drop as upright as a wall (nothing of it within `plumb` x his hang's
 * distance out from the lip above his hanging feet) and deeper than his hang: lower himself over it, to hang from
 * it (and climb down the face under it).
 */
function lowerSurfacePlan(tr) {
  const g = tr.g, f = tr.f, p = f.pos, M = tr.M, C = tr.cfg.climb, S = C.surface;
  if (!tr.has.has('PK_Down') || !tr.has.has('TR_Hang')) return null;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  const ue = dropAt(g, p.x, p.z, fx, fz, p.y - 0.3, 0, tr.R + C.lowerReach, 0.05);
  if (!(ue > 0)) return null;
  const back = f.facing + Math.PI, half = S.width / 2, cx = p.x + fx * ue, cz = p.z + fz * ue;
  const L = lipLedge(cx, cz, back, p.y, half, half);
  if (!lowerOk(tr, L, half)) return null;
  pointOn(L, half, (M.hang.room ?? M.hang.out) * S.plumb, _q);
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
  const g = tr.g, f = tr.f, p = f.pos, M = tr.M, C = tr.cfg.climb, S = C.surface, up = tr.grip;
  const o = surfOpts(tr);
  const rd = readSurface(g, p.x, p.z, p.y, f.facing, { ...o, stepUp: 0.3, far: tr.R + C.reach + 0.3, scan: M.reach + C.grabWindow + 1 });
  if (!rd) return null;
  const hTop = rd.top - p.y;
  if (!rd.tall && hTop < M.reach + C.grabWindow) {
    if (hTop < (tr.aim ? tr.cfg.aim.low : 0.35) * tr.H) return null;         // its top is under his chest: no hold there (unless he flew for it)
    if (rd.uTop - surfaceUAt(rd, rd.top - up + 0.3) > S.plumb * (M.hang.room ?? M.hang.out)) return null;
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
  const g = tr.g, sf = tr.surf, S = tr.cfg.climb.surface, up = tr.grip, P = _pl;
  const fx = Math.sin(facing), fz = Math.cos(facing), b = sf.beta, cb = Math.cos(b), sb = Math.sin(b);
  const vM = y + 0.5 * up * cb - out * sb, eM = 0.5 * up * sb + out * cb;
  const uM = surfaceNear(g, x, z, fx, fz, vM, eM, eM + (init ? tr.R + tr.cfg.climb.reach + tr.cfg.climb.runUpMax + 0.5 : 3));   // (as far ahead as CLIMB is lit, run at)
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
  tr.face = tr.surf.face = surfaceFace(pl.cx, pl.cz, f.facing, half, f.pos.y, f.pos.y + tr.grip);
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

/** The lip his hands reach at full stretch (M.reach) from the place `pl` holds him at, if its top can be stood on. */
function reachLip(tr, pl, facing, y, out) {
  const g = tr.g, b = tr.surf.beta, cb = Math.cos(b), sb = Math.sin(b), up = tr.M.reach, fx = Math.sin(facing), fz = Math.cos(facing);
  const vH = y + up * cb - out * sb, eH = up * sb + out * cb, uH = surfaceNear(g, pl.x, pl.z, fx, fz, vH, eH, eH + 2.5);
  if (uH === -Infinity || (held(uH) && groundAlong(g, pl.x, pl.z, fx, fz, uH + 0.3) >= vH + 0.3 * g.c.slowSlope)) return null;
  _pr.x = pl.x; _pr.z = pl.z; _pr.uM = pl.uM; _pr.uH = held(uH) ? uH : -Infinity;
  const lip = lipAt(tr, _pr, facing);
  // (an edge straight over him: up a leaning face it is still out of his arms' way)
  if (lip.u - (tr.M.mantle ? tr.M.mantle.wall : 0) > 0.14 * tr.H) return null;
  return y >= lip.top - (up * cb - out * sb) - 0.02 && topOk(tr, lip.L, lip.s) ? lip : null;
}
/**
 * Held under a lip that is no place to stand (a rib of rock, a ledge too narrow): which way along the face the nearest
 * place is where it goes on up, or its top can be stood on - +1 to his right, -1 to his left, 0 none within `round` m.
 */
function wayRound(tr, pl, y, facing, out) {
  const sf = tr.surf, S = tr.cfg.climb.surface, keep = sf.beta, rx = -Math.cos(facing), rz = Math.sin(facing), x = pl.x, z = pl.z, at = { ...pl };
  let to = 0;
  if (!tr.has.has('TR_ShimmyR') || !tr.has.has('TR_ShimmyL')) return 0;
  for (let d = S.probe; d <= S.round && !to; d += S.probe) {
    for (const sg of [1, -1]) {
      if ((sf.tried || 0) & (sg > 0 ? 1 : 2)) continue;
      const q = placeOnSurface(tr, x + rx * sg * d, z + rz * sg * d, facing, y, 0, out);
      if (!q || !q.hold) continue;
      if (q.over) { const lip = lipAt(tr, q, facing); if (!topOk(tr, lip.L, lip.s) && !faceOver(tr, q, lip, facing)) continue; }
      to = sg; break;
    }
  }
  sf.beta = keep;
  Object.assign(_pl, at);
  return to;
}
const _pr = { x: 0, z: 0, uM: 0, uH: 0 };
function pullOver(tr, pl, y, facing, lip, world) {
  const f = tr.f, lean = tr.surf.beta;
  // (the lip lies off to his side: over to it in the pull-up, not put there)
  if (Math.hypot(pl.x - f.pos.x, pl.z - f.pos.z) < 0.12 * tr.H) f.pos.set(pl.x, y, pl.z); else f.pos.y = y;
  f.facing = facing;
  tr.surf = null;
  startPull(tr, lip.L, lip.s, world, lean);
}

/**
 * On a natural surface: up and down it (at his climbing rate along it), across it while it goes on and a hand can
 * hold it that way, turned to stay square to it; at its lip pulled up over it where its top can be stood on (else
 * held there); at its foot stepped off it; JUMP lets go.
 */
function stepSurface(tr, dt, ctl, world) {
  const f = tr.f, P = tr.prof, M = tr.M, g = tr.g, C = tr.cfg.climb, S = C.surface, up = tr.grip, half = S.width / 2;
  if (tr.on && backs(ctl)) tr.on = null;
  const rising = !!tr.on;
  if (!tr.surf || tr.surf.face !== tr.face) tr.surf = { beta: 0, face: tr.face };
  const sf = tr.surf, face = tr.face;
  if (tr.jumpBuf > 0) { tr.jumpBuf = 0; offFace(tr, face.nx, face.nz, ctl, world); return; }
  let side = rising ? 0 : sideStick(tr, ctl, face);
  const want = rising ? P.climb : side === 0 ? climbStick(ctl) * P.climb : 0;
  // no way on over the lip above him: along to where there is one (wayRound)
  if (side !== 0 || want <= 0) sf.round = 0; else if (sf.round) side = sf.round * P.shimmy * C.side;
  tr.vy = rising ? onRise(tr, dt) / Math.max(1e-4, dt) : approach(tr.vy, want, P.climb * 6 * dt);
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
    if (!ok) { tr.side = 0; if (sf.round) { sf.round = 0; sf.tried = (sf.tried || 0) | (sg > 0 ? 1 : 2); } }
  }
  const x = f.pos.x + rx * tr.side * dt, z = f.pos.z + rz * tr.side * dt;
  let y = f.pos.y + tr.vy * cb * dt;
  let pl = placeOnSurface(tr, x, z, facing, y, dt, out);
  // up only while a hand can hold it above him
  tr.dbg.held = null;
  if (pl && tr.vy > 0 && !pl.hold) { y = f.pos.y; tr.vy = 0; tr.on = null; tr.dbg.held = 'hold'; pl = placeOnSurface(tr, x, z, facing, y, dt, out); }
  if (!pl) {
    // nothing to hold where that would take him: he stays where he was (and lets go only where that has gone too)
    y = f.pos.y; facing = f.facing; tr.vy = 0; tr.side = 0; tr.on = null; tr.dbg.held = 'gap';
    if (sf.round) { sf.tried = (sf.tried || 0) | (sf.round > 0 ? 1 : 2); sf.round = 0; }
    pl = placeOnSurface(tr, f.pos.x, f.pos.z, facing, y, dt, out);
    if (!pl) { letGo(tr, face.nx, face.nz, world); return; }
  }
  // a lip his hands reach at full stretch, its top one he can stand on: taken at once
  const early = want > 0 && reachLip(tr, pl, facing, y, out);
  if (early) { pullOver(tr, pl, y, facing, early, world); return; }
  // the lip: his hands at it - pulled up over it where its top can be stood on, else held there
  if (pl.over) {
    const lip = lipAt(tr, pl, facing);
    const yMax = lip.top - (up * Math.cos(sf.beta) - out * Math.sin(sf.beta));
    if (y >= yMax - 0.02) {
      // its top stood on: pulled up onto it; a ledge too shallow to stand on under more of the face: on up past it
      const on = want > 0 && topOk(tr, lip.L, lip.s), past = !on && want > 0 && faceOver(tr, pl, lip, facing);
      if (!past) y = Math.min(y, Math.max(yMax, f.pos.y));
      if (on) {
        pullOver(tr, pl, y, facing, lip, world);
        return;
      }
      if (want > 0 && !past) {
        tr.vy = Math.min(0, tr.vy); tr.on = null; tr.dbg.held = 'lip';
        if (!sf.round && (sf.look = (sf.look || 0) - dt) <= 0) { sf.look = 0.25; sf.round = wayRound(tr, pl, y, facing, out); }
      }
    }
  }
  // (clear of it once he has gone on up for a moment - not at the first frame the lip lets him rise a hair along it)
  sf.free = tr.dbg.held ? 0 : (sf.free || 0) + dt;
  if (sf.round && sf.free > 0.2 && Math.abs(tr.side) > 0) { sf.round = 0; sf.tried = 0; }
  // the foot: the ground again
  let gy = g.height(pl.x, pl.z, y + 0.3);
  // (rock closing in over him where that would take him: he goes on up where he is, he is not put on top of it)
  if (gy > y + g.c.stepUp) { pl.x = f.pos.x; pl.z = f.pos.z; tr.side = 0; gy = Math.min(y, g.height(pl.x, pl.z, y + 0.3)); }
  // (where the rock steps back or out he is taken there, not put there)
  const mx = pl.x - f.pos.x, mz = pl.z - f.pos.z, far = Math.hypot(mx, mz), most = C.follow * tr.H * dt, k = far > most ? most / far : 1;
  f.pos.set(f.pos.x + mx * k, Math.max(y, gy), f.pos.z + mz * k);
  tr.settle();
  f.facing = facing;
  squareSegment(pl.cx, pl.cz, facing, half, half, face);
  face.y0 = gy; face.y1 = f.pos.y + up;
  tr.fs = half;
  if (y <= gy && !rising) { tr.vy = Math.max(0, tr.vy); if (want < 0) offSurface(tr, world); }
}

/**
 * At the natural surface before him from the ground: where the climb will hold him as his strides end on it, his lean
 * there, and the strides laid over the way to it.
 */
function climbOnSurface(tr, world) {
  const f = tr.f, g = tr.g, m = tr.C.PK_ClimbOn, half = tr.cfg.climb.surface.width / 2;
  if (!m) return surfaceOn(tr, world, tr.cfg.climb.onTime);
  const w = rootAt(m, m.events.wall, _b), out = -w.z * tr.s, y = f.pos.y + w.y * tr.s;
  tr.surf = { beta: 0, face: null };
  let pl = null;
  for (let i = 0; i < 3; i++) { pl = placeOnSurface(tr, f.pos.x, f.pos.z, f.facing, y, 0, out, true); if (!pl) return surfaceOn(tr, world, tr.cfg.climb.onTime); }
  tr.face = tr.surf.face = surfaceFace(pl.cx, pl.cz, f.facing, half, f.pos.y, f.pos.y + tr.grip);
  tr.fs = half; tr.vy = 0; tr.side = 0;
  // (its wall: as far ahead of where he ends as the clip's is)
  const c = out * Math.cos(tr.surf.beta);
  stepsAtWall(tr, pl.x + Math.sin(f.facing) * c, pl.z + Math.cos(f.facing) * c, f.facing, tr.surf.beta);
  return true;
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
function poseClimbIdle(tr, T, A) { T.PK_Climb = 1; A.PK_Climb.timeScale = 0; return 10; }
function poseClimb(tr, T, A) {
  const P = tr.prof, M = tr.M, v = tr.vy;
  if (tr.on) { T.PK_ClimbOn = 1; A.PK_ClimbOn.time = tr.on.t; return 16; }
  // across a face, at the rate of the move (never on a ladder)
  const own = M.sideways && A.PK_SideR && A.PK_SideL, R = own ? 'PK_SideR' : 'TR_ShimmyR', L = own ? 'PK_SideL' : 'TR_ShimmyL', at = own ? M.sideways : M.shimmy;
  const sd = tr.face && A[R] && A[L] ? tr.side : 0, sv = P.shimmy * tr.cfg.climb.side;
  const r = sd > 0 ? smooth(0.05, 0.3, sd / sv) : 0, l = sd < 0 ? smooth(0.05, 0.3, -sd / sv) : 0;
  T.PK_Climb = Math.max(0, 1 - r - l);
  if (sd !== 0) { T[R] = r; T[L] = l; }
  // the cycle at the rate of the climb, up and down (still when he stops: it carries on where it was)
  A.PK_Climb.timeScale = Math.abs(v) > 0.01 ? v / M.climb : 0;
  if (sd !== 0) { A[R].timeScale = sd > 0.01 ? sd / at : 0; A[L].timeScale = sd < -0.01 ? -sd / at : 0; }
  return tr.t < 0.3 ? 12 : 8;
}
function poseClimbOn(tr, T, A) {
  const P = tr.placed;
  if (!P) return poseClimb(tr, T, A);
  T.PK_ClimbOn = 1; A.PK_ClimbOn.time = tr.ct;
  tr.f.pitch = (P.beta || 0) * smooth(P.m.events.push, P.m.events.wall, tr.ct);
  return 16;
}
function poseLadder(tr, T, A) { const r = poseClimb(tr, T, A); tr.f.pitch = tr.ladder ? tr.ladder.lean : 0; return r; }
/** On a face: a natural surface's lean (the body leaning into a sloping one, about his feet). */
function poseFace(tr, T, A) { const r = poseClimb(tr, T, A); if (tr.face && tr.face.surface && tr.surf) tr.f.pitch = tr.surf.beta; return r; }
function poseHang(tr, T, A) {
  const P = tr.prof, M = tr.M, v = tr.shim;
  const r = smooth(0.05, 0.3, v / P.shimmy), l = smooth(0.05, 0.3, -v / P.shimmy);
  const still = Math.max(0, 1 - r - l), at = M.hang.at;
  T.TR_ShimmyR = r; T.TR_ShimmyL = l;
  if (at === undefined) T.TR_Hang = still;
  else {
    // (hanging still, and breathing: the last of the way down, a little up it and down again)
    const E = tr.C.PK_Down.events;
    T.PK_Down = still; tr.hangT = at - tr.cfg.climb.hangSway * (E.hang - E.hands) * (0.5 - 0.5 * Math.cos(tr.t * 2));
    A.PK_Down.time = tr.hangT;
  }
  // (his lean goes with the clips as they are blended: behind them, his hands would leave the edge)
  tr.f.pitch = tr.hangBy('pitch');
  tr.f.pitchRate = tr.t < 0.15 ? 12 : 90;
  A.TR_ShimmyR.timeScale = v > 0.01 ? v / M.shimmy : 0;
  A.TR_ShimmyL.timeScale = v < -0.01 ? -v / M.shimmy : 0;
  return 10;
}
function posePull(tr, T, A) {
  if (!tr.placed) return tr.groundPose(T, A);                                  // (still running at it)
  T.PK_Ledge = 1;
  A.PK_Ledge.time = tr.ct;
  const p = tr.placed.pitch;
  if (p) tr.f.pitch = p * (1 - smooth(0, 0.5, tr.t));
  return tr.mode === 'mantle' ? 20 : 16;
}
function poseLower(tr, T, A) { T.PK_Down = 1; A.PK_Down.time = tr.ct; return 14; }
function poseWallDive(tr, T, A) { const c = tr.wd.clip; T[c] = 1; A[c].time = tr.ct; return 22; }

/** The climbing modes (traverser.js MODES). */
export const CLIMB_MODES = {
  climb: { step: stepClimb, pose: poseFace },
  hang: { step: stepHang, pose: poseHang },
  climbOn: { step: stepClimbOn, pose: poseClimbOn },
  hangJump: { step: stepPull, pose: posePull },
  mantle: { step: stepPull, pose: posePull },
  lower: { step: stepLower, pose: poseLower },
  wallDive: { step: stepWallDive, pose: poseWallDive },
  ladder: { step: stepLadder, pose: poseLadder },
};

export { toHang, ladderPoint };
