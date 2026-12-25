/**
 * VAULT AND SLIDE - the traversal's contextual moves (traverser.js; docs/TRAVERSAL_SYSTEM.md).
 *
 * VAULT (the VAULT button only: walking into something never vaults). What stands ahead (probes.js vaultProbe: its
 * height, width, depth, the room over it, the ground beyond) says which of a few clips goes over it - a hurdle, a speed
 * vault, a step, a long vault, a pull-up onto it - and the clip is laid over the thing itself (parkour.js Placed): its
 * run-in joined to his stride where he is, its hands and feet on the real top, its landing on the real ground beyond,
 * its time his own speed's: HIS MOMENTUM IS KEPT - the clip runs as fast as takes him over at the speed he came with
 * (evenly()), a sprint goes on gathering meanwhile, and he runs on at that speed beyond it. With nothing ahead to vault,
 * at a run, VAULT is the ground slide (under a beam, into a turn).
 *
 * SLIDE. Down onto his hip, held there while it lasts, up into the run: on the flat his speed against a friction, on
 * ground too steep to stand on gravity's pull along it (this one starts by itself); the stick steers it a little. He is
 * low meanwhile: what he could not stand under lets him pass, and he does not get up under it. JUMP jumps out of it.
 */
import { rootAt } from './clips.js';
import { vaultProbe, slopeAt, isWater } from './probes.js';
import { FLUID } from '../world/worldData.js';
import { clamp, lerp, smooth, approach } from './kit.js';
import { Placed, inStep, speedAt, timeAtZ } from './parkour.js';
import { angleDelta } from './routes.js';
import { startSwim } from './swimming.js';
import { startClimb } from './climbing.js';

const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 }, _o = [0, 0];
const _s = { s: 0, dx: 0, dz: 0 };

// ================================================================= VAULT
/** Whether an enemy that can fight stands within `dist` m ahead of him (60 degrees either side of his facing). */
export function enemyAhead(tr, world, dist) {
  const f = tr.f, fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  for (const e of world.enemies || []) {
    if (!e || !e.alive || e === f || e.targetable === false) continue;
    const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z, d = Math.hypot(dx, dz);
    if (d < dist && dx * fx + dz * fz > d * 0.5) return true;
  }
  return false;
}

/** The ground between him and the obstacle: walkable all the way (no step up or down to it). */
function approachClear(tr, p) {
  const f = tr.f, g = tr.g, dx = Math.sin(p.facing), dz = Math.cos(p.facing);
  const run = Math.max(0, p.near - tr.R * 0.6);
  for (const k of [0.35, 0.7, 1]) {
    const x = f.pos.x + dx * run * k, z = f.pos.z + dz * run * k;
    if (Math.abs(g.height(x, z, f.pos.y + 0.6) - f.pos.y) > g.c.stepUp) return false;
  }
  return true;
}


/** Each kind's clip. */
const CLIP = { hurdle: 'PK_Hurdle', speed: 'PK_Speed', step: 'PK_Step', up: 'PK_Step', scale: 'PK_Step', long: 'PK_Long', longer: 'PK_Longer', mantle: 'PK_Mantle', over: 'PK_Mantle' };

/** The next of `list` he has: each in its turn, so that none comes twice running. */
export function inTurn(tr, key, list) {
  const own = list.filter((n) => tr.has.has(n)), i = tr.turns[key] || 0;
  tr.turns[key] = i + 1;
  return own[i % own.length];
}
/** In the air in a flip: over and open again before he comes down, then his landing (or the fall that is left). */
export function fliesIn(tr, clip, out) {
  const E = tr.C[clip].events, o = tr.cfg.dive.flip.open;
  tr.fly = { clip, from: E.takeoff, to: E.land, own: false, flip: true, open: E.takeoff + (E.land - E.takeoff) * o, out };
}

/**
 * What VAULT would go over or onto where he stands: the probe's answer when it is a move of his, else null. The probe
 * is kept in tr.dbg.vault either way. `early`: looked for further ahead, for a press before he is near it.
 */
export function vaultPlan(tr, world, early = false) {
  if (!tr.has.has('PK_Long')) return null;
  const f = tr.f, V = tr.cfg.vault;
  const p = vaultProbe(tr.g, f.pos, f.facing, tr.R, tr.H, tr.prof, V, early ? tr.speed * V.early / V.ahead : tr.speed);
  tr.dbg.vault = p;
  if (!p || !p.ok) return null;
  const refuse = (why) => { p.ok = false; p.reason = why; return null; };
  if (!tr.has.has(CLIP[p.kind])) return refuse('no clip');
  if (!approachClear(tr, p)) return refuse('approach');
  if (enemyAhead(tr, world, V.enemy)) return refuse('enemy');
  return p;
}
/** Whether he runs fast enough for VAULT to be the ground slide. */
export const slideReady = (tr) => tr.has.has('PK_Slide') && tr.f.onGround && tr.speed >= tr.prof.run * tr.cfg.slide.from && !(tr.fl.kind && tr.fl.depth > 0.3);

/** What bars his way at `near` m is open underneath, for a body lying down, all the way to where he can stand again. */
function slidesUnder(tr, near) {
  const f = tr.f, g = tr.g, fx = Math.sin(f.facing), fz = Math.cos(f.facing), low = tr.cfg.slide.body * tr.H, y0 = f.pos.y;
  const free = (d, l) => { const x = f.pos.x + fx * d, z = f.pos.z + fz * d; g.pushOut(x, z, tr.R, y0, _o, l); return Math.hypot(_o[0] - x, _o[1] - z) < 0.05 && Math.abs(g.height(x, z, y0 + 0.3) - y0) < 0.4 + 0.3 * d; };
  let under = false;
  for (let d = Math.max(0, near - tr.R); d < near + 2.6 * tr.H; d += 0.35) {
    if (!free(d, low)) return false;
    if (!free(d, undefined)) under = true; else if (under) return true;
  }
  return false;
}

/** VAULT pressed on the ground: what vaultPlan finds, else (at a run) the slide. False: neither (the press stays buffered). */
export function startVault(tr, world) {
  let p = vaultPlan(tr, world);
  // pressed early, at a run: the vault he is running to, not a slide that ends before it
  if (!p && slideReady(tr) && !(tr.dbg.vault && tr.dbg.vault.near)) { const had = tr.dbg.vault; p = vaultPlan(tr, world, true); if (!p) tr.dbg.vault = had; }
  // (at a run, under what he would have to climb over: a beam, a branch)
  if (p && (p.kind === 'over' || p.kind === 'mantle' || p.kind === 'up' || p.kind === 'scale') && slideReady(tr) && slidesUnder(tr, p.near)) { tr.vaultBuf = 0; tr.dbg.plan = 'under'; startSlide(tr, world, true); return true; }
  if (!p) {
    tr.dbg.plan = `vault refused: ${tr.dbg.vault ? tr.dbg.vault.reason : 'nothing ahead'}`;
    // (something in the way that he cannot vault: he does not slide into it)
    const d = tr.dbg.vault, blocked = d && d.reason !== 'low' && d.reason !== 'slope' && d.near < tr.speed * 0.5 + tr.R;
    if (!slideReady(tr) || (blocked && !slidesUnder(tr, d.near))) return false;
    tr.vaultBuf = 0;
    startSlide(tr, world, true);
    return true;
  }
  tr.vaultBuf = 0;
  tr.dbg.plan = p.kind;
  startOver(tr, p, world);
  return true;
}
/** Over or onto what the probe found: at once, or once he is near enough for the clip's own run-in. */
function startOver(tr, p, world) {
  // (who shows off has other ways over it: each in its turn)
  const f = tr.f, c0 = CLIP[p.kind], clip = tr.prof.tumble ? inTurn(tr, c0, [c0, `${c0}B`, `${c0}C`]) : c0, m = tr.C[clip], s = tr.s, fx = Math.sin(p.facing), fz = Math.cos(p.facing);
  tr.vault = { kind: p.kind, clip, p, facing: p.facing, speed: Math.max(tr.speed, tr.prof.walk[1]), phase: 'run', runT: 0, lx: f.pos.x + fx * p.near, lz: f.pos.z + fz * p.near, y0: f.pos.y, fx, fz };
  tr.go('vault');
  tr.vault.from = p.kind === 'mantle' || p.kind === 'over' ? 0 : runIn(tr, m, tr.vault.speed);
  // (nearer than the clip's own run-in: at once, from where he is in it)
  if (p.near <= -rootAt(m, tr.vault.from, _a).z * s) begin(tr, world);
}
/** CLIMB before something no higher than his chest: up onto what the probe found (`p.kind` mantle, or up), as VAULT would. */
export function mantleOnto(tr, p, world) {
  tr.dbg.plan = p.kind;
  tr.vaultBuf = 0;
  startOver(tr, p, world);
}
/**
 * UP ONTO A TOP FROM THE AIR, at a run: the platform he jumps for is a little too high for his feet - not a ledge to
 * hang from. The foot he leads with is set on its edge and he runs on over it (PK_Step), his speed kept.
 * @returns {boolean} he is on his way onto it: nothing is to be caught with the hands (tr.mode 'vault' from the step on)
 */
export function stepUpTo(tr, dt, ctl, world) {
  const f = tr.f, g = tr.g, a = tr.aim, clip = tr.has.has('PK_StepUp') ? 'PK_StepUp' : 'PK_Step', m = tr.C[clip], H = tr.H, S = tr.cfg.aim.step, G = world.cfg.arena.gravity;
  if (!a || !m || tr.fly || !tr.has.has(clip) || !(tr.stickOn)) return false;
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing), y = f.pos.y, v = f.vel.x * fx + f.vel.z * fz, on = (u) => Math.abs(g.height(f.pos.x + fx * u, f.pos.z + fz * u, a.top + 0.3) - a.top) < 0.25;
  if (v < tr.prof.run * S.from) return false;
  let near = 0; const far = tr.cfg.aim.look * H;
  while (near < far && !on(near)) near += 0.1;
  if (near >= far || near <= 0) return false;
  for (let i = 0, lo = near - 0.1; i < 5; i++) { const q = (lo + near) / 2; if (on(q)) near = q; else lo = q; }
  // where his feet are as he comes to it: over it (he lands on it), or too far under it for a step (his hands take it)
  const foot = m.contacts.find((c) => c[4] > 0.05), first = foot[1] - S.early, last = foot[1] - S.late, at = (t) => -rootAt(m, t, _a).z * tr.s;
  const N = Math.max(at(foot[1]), tr.R * 0.6), t = Math.max(0, near - N) / v;
  let low = a.top - (y + f.vel.y * t - 0.5 * G * t * t);
  // (just off the ground, and it will be a tall step: a little more of a jump)
  if (!tr.lifted && tr.airT < 0.2 && f.vel.y > 0 && low > S.easy * H) {
    // (... and, jumped too early for that, a little faster)
    for (let k = 1; k < S.push + 0.01; k += 0.05) {
      const T = t / k, l = a.top - (y + f.vel.y * T - 0.5 * G * T * T), dv = clamp((l - S.easy * H) / T, 0, S.lift);
      low = l - dv * T;
      if (low > (k + 0.05 < S.push + 0.01 ? S.tall : S.high) * H) continue;
      f.vel.y += dv; f.vel.x *= k; f.vel.z *= k; tr.airTop = Math.max(tr.airTop, v * k); tr.lifted = true;
      break;
    }
  }
  if (low > S.high * H) return false;
  const t2 = (near + 0.3 * tr.R) / v;
  if (y + f.vel.y * t2 - 0.5 * G * t2 * t2 > a.top + 0.02) return false;
  // a place to stand on there, wide and dry enough, nothing over it
  const u = near + tr.R + 0.3, x = f.pos.x + fx * u, z = f.pos.z + fz * u;
  if (!on(u) || !g.standable(x, z, tr.R * 0.5, a.top + 0.3, g.c.maxClimb) || g.height(x, z, a.top + tr.cfg.vault.clear * H) > a.top + 0.3) return false;
  g.pushOut(x, z, tr.R, a.top, _o);
  if (Math.hypot(_o[0] - x, _o[1] - z) > 0.1) return false;
  if (near > at(first) || (f.vel.y > S.rise && near > N)) return true;                 // (not yet)
  tr.dbg.plan = 'step up';
  tr.climbBuf = tr.climbKept = tr.vaultBuf = 0;
  const p = { ok: true, kind: 'up', near, far: Infinity, edge: near, top: a.top, h: a.top - y, depth: Infinity, facing: f.facing, turn: 0, fall: 0, solid: true, land: { x, y: a.top, z } };
  tr.vault = { kind: 'up', clip, p, facing: f.facing, speed: v, phase: 'run', runT: 0, lx: f.pos.x + fx * near, lz: f.pos.z + fz * near, y0: y, ground: f.groundY, fx, fz, from: first, before: last, foot: foot[1], vy: f.vel.y };
  tr.go('vault');
  begin(tr, world);
  stepVault(tr, dt, ctl, world);
  return true;
}
/**
 * The first moment of the clip's run-in that keeps up with a run at `v` m/s (some were filmed from a standing start): he
 * goes on in his own run until he is there.
 */
function runIn(tr, m, v) {
  const push = m.events.push, hi = most(tr);
  let t = Math.max(0, push - 0.04);
  while (t > 0 && speedAt(m, t, 0.05) * tr.s * hi >= 0.97 * v) t -= 0.02;
  return Math.max(0, t);
}
/** The fastest a vault's clip is played by this fighter. */
const most = (tr) => (tr.prof.vaultRate || tr.cfg.vault.rate)[1];

/**
 * EVENLY OVER IT: how far on he is at every 1/60 s of the clip as laid (m, along his way). Between the moments that hold
 * him to the place - off the ground, on his hands, down again - he flies as evenly as he runs, not at the ups and downs of
 * the one who was filmed; stepVault then plays it as fast as his speed asks. Returns what that adds to the clip's own way.
 */
function evenly(P, t0, end, at) {
  const n = Math.max(2, Math.ceil((end - t0) * 60) + 1), z = new Float32Array(n), e = new Float32Array(n), z0 = rootAt(P.m, t0, _a).z * P.s + P.offset(t0, _b).z;
  for (let i = 0; i < n; i++) { const t = t0 + i / 60; z[i] = rootAt(P.m, t, _a).z * P.s + P.offset(t, _b).z - z0; }
  const K = [...new Set(at.map((t) => Math.round(clamp((t - t0) * 60, 0, n - 1))))].sort((a, b) => a - b);
  for (let k = 0; k + 1 < K.length; k++) for (let a = K[k], b = K[k + 1], i = a; i <= b; i++) e[i] = 0.85 * (lerp(z[a], z[b], (i - a) / (b - a)) - z[i]);
  const out = new Float32Array(n), W = 5;
  for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let j = -W; j <= W; j++) { const w = 1 + Math.cos(Math.PI * j / (W + 1)); v += w * e[clamp(i + j, 0, n - 1)]; c += w; } out[i] = v / c * Math.min(1, i / W, (n - 1 - i) / W); }
  return out;
}

/** The clip laid over the obstacle, from where he is now. */
function begin(tr, world) {
  const f = tr.f, Vt = tr.vault, p = Vt.p, m = tr.C[Vt.clip], E = m.events, s = tr.s, H = tr.H, g = tr.g;
  const near = (Vt.lx - f.pos.x) * Vt.fx + (Vt.lz - f.pos.z) * Vt.fz, h = p.top - f.pos.y, onto = Vt.kind === 'mantle', over = Vt.kind === 'over', scale = Vt.kind === 'scale', up = scale || Vt.kind === 'up';
  const P = new Placed(Vt.clip, m, s, { x: Vt.lx, y: f.pos.y, z: Vt.lz, facing: Vt.facing });
  // the box of the clip and the thing itself: near face to near face, its depth to the real one (the edge of a rounded
  // rock counts from where a hand would find it)
  const lip = Math.min(p.edge - p.near, 0.5 * H), dc = m.box[1] * s, hc = m.box[2] * s;
  const depth = p.far - p.near, D = onto || !(depth === depth) ? dc : over ? depth : depth - lip;
  // (started late, close to it: from as far on as he can still be on his way up to it)
  const c1 = m.contacts.find((c) => c[4] > 0.05), before = scale ? E.push - 0.15 : E.push + (E.land ? clamp((c1 ? c1[1] : E.land) - E.push - 0.24, 0.1, 0.3) : E.hands ? 0.1 : 0), F = scale ? footOn(tr, Vt, m, lip, h) : null;
  const t0 = Vt.before ? timeAtZ(m, -near / s, Vt.from, Vt.before) : inStep(tr.f.inst, m, timeAtZ(m, -(near + (F ? F.dz : 0)) / s, Vt.from, before), 0.12, Math.max(0, Vt.from - 0.06), before);
  P.turn = angleDelta(f.facing, Vt.facing); P.turn0 = t0; P.turn1 = t0 + 0.3;
  P.t0 = t0; P.t = t0;
  P.keyAt(t0, f.pos.x, f.pos.y, f.pos.z);
  if (!scale && t0 < E.push - 0.12) P.key(E.push, 0, 0, 0);
  // hands and feet on it
  const y0 = f.pos.y, top = [], round = p.edge - p.near > tr.cfg.vault.round * H;
  if (up) {
    // (the foot he goes up on: a stride past the edge, not past the middle)
    // (nor so near the first step up a rock's side that he would have to come back for it)
    const c0 = m.contacts.find((c) => c[4] > 0.05), on = F ? c0[5] * s + F.dz - 0.75 * (rootAt(m, c0[1], _a).z - rootAt(m, F.c[2], _b).z) * s : 0;
    const at = Math.min(Math.max(on, Math.min(lip + 0.12 * H, depth === depth ? depth / 2 : Infinity)), depth === depth ? Math.max(depth / 2, depth - 0.2 * H) : Infinity);
    P.plant(g, 0.22 * H, (c) => (c[4] > 0.05 ? Vt.before && c[0][0] === 'h' ? null : { x: c[3] * s, y: h, z: at + (c[5] - c0[5]) * s } : F && c === F.c ? { x: c[3] * s, y: F.y, z: F.z } : null), t0);
  } else if (onto || over) {
    const mid = D * 0.5;
    P.plant(g, 0.22 * H, (c) => (c[4] > 0.05 ? { x: c[3] * s, y: h, z: over ? clamp(c[5] * s, 0.03 * H, mid + 0.05 * H) : lip + c[5] * s } : null), t0);
  } else {
    const rim = Math.min(0.05 * H, D / 2);
    P.plant(g, 0.22 * H, (c) => {
      if (c[4] < 0.05) return null;                                          // (the ground's: his run's own steps)
      // (on a rock, on its crown)
      return { x: c[3] * s, y: h, z: lip + clamp((c[5] * s / dc + (round && Vt.kind === 'step' ? 0.18 : 0)) * D, Math.min(rim, c[5] * s), D - rim) };
    }, t0);
  }
  for (const c of P.plants) top.push(c);
  if (up) {
    // off the foot on it and on over the top at a run: his own from there
    const c0 = m.contacts.find((c) => c[4] > 0.05), c = P.plants.find((q) => q.y > 0.05), z = c ? (c.X.x - P.x) * P.fx + (c.X.z - P.z) * P.fz - c0[5] * s : lip, y = (c ? c.X.y - y0 : h) - hc;
    Vt.end = c0[1] + (c0[2] - c0[1]) * 0.7;
    if (F) {
      // up the rock's side: his weight comes over the foot on it and is driven up from there
      if (t0 < F.c[1] - 0.2) P.key(F.c[1] - 0.14, 0, 0, F.dz);
      P.key(F.c[1] + 0.02, 0, F.y * 0.6, F.dz); P.key(F.c[2], 0, F.y * 1.15, F.dz);
    }
    P.key(Math.max(t0 + 0.05, c0[1] + 0.02), 0, y, z);
    const r = rootAt(m, Vt.end, _b), u = r.z * s + z;
    P.key(Vt.end, 0, Math.max(g.height(Vt.lx + Vt.fx * u, Vt.lz + Vt.fz * u, p.top + 0.3), y0 + 0.5 * h) - y0 - r.y * s, z);
  } else if (onto || over) {
    Vt.lip = lip; P.face = true;
    const end = m.duration, zEnd = rootAt(m, end, _b).z * s, stop = over ? D * 0.5 : Math.min(lip + zEnd, depth === depth && depth < 1e6 ? Math.max((lip + depth) / 2, depth - tr.R) : Infinity);
    // (at a rock's sloping side he leans back from it, his feet on the slope, his hands on its crown)
    P.key(E.hands, 0, h - hc, over ? 0 : lip * (1 - SLOPE));
    if (!over && lip > 0.02) { P.key((E.hands + E.foot) / 2, 0, h - hc, lip * (1 - SLOPE)); P.brace = [E.hands - 0.12, E.foot - 0.3]; }
    P.key(E.foot, 0, h - hc, Math.min(over ? 0 : lip, stop - rootAt(m, E.foot, _b).z * s));
    if (over) P.key(E.go, 0, h - hc, stop - rootAt(m, E.go, _b).z * s);
    else {
      // (set down on the ground there: he may walk on from `go` already)
      const dz = stop - zEnd, dy = (u) => Math.max(g.height(Vt.lx + Vt.fx * u, Vt.lz + Vt.fz * u, p.top + 0.3), y0 + 0.5 * h) - y0 - hc;
      const go = rootAt(m, E.go, _b).z * s;
      const gz = Math.min(Math.max(dz, lip), stop - go);
      // (clear of what rises beside him up there: his body comes over there as he pulls up, it is not pushed there once he stands)
      const u = go + gz, X = Vt.lx + Vt.fx * u, Z = Vt.lz + Vt.fz * u, Y = y0 + hc + dy(u);
      g.pushOut(X, Z, tr.R, Y, _o); const ox = _o[0] - X, oz = _o[1] - Z, far = Math.hypot(ox, oz) < 1.2 * tr.R ? 1 : 0, sx = far * (ox * Vt.fz - oz * Vt.fx), sz = far * (ox * Vt.fx + oz * Vt.fz);
      P.key(E.go, sx, dy(u), gz + sz); P.key(end, sx, dy(stop), dz + sz);
    }
    Vt.end = end;
    // (over a wall as tall as he is: once he is up on it, off the far side)
    if (over) for (Vt.end = E.foot + 0.08; Vt.end < E.go && P.body(Vt.end, _a).y < p.top - 0.03;) Vt.end += 0.02;
  } else {
    // over it where his hands or feet are on it; his body as much higher (or lower) than the clip's as its top is
    top.sort((a, b) => a.t0 + a.t1 - b.t0 - b.t1);
    const shift = D - dc + lip, on = further(tr, Vt, m, t0, shift), ly = p.fall > 0.4 ? y0 : p.land.y;
    let tb = -1;
    for (let i = 0; i < top.length; i++) {
      const c = top[i], t = Math.max(t0 + 0.05, (c.t0 + c.t1) / 2);
      if (t < tb + 0.15) continue;
      tb = t;
      const z = (c.X.x - P.x) * P.fx + (c.X.z - P.z) * P.fz - c.z * s;
      P.key(t, 0, Math.max(c.X.y - y0 - c.y * s, h - hc - 0.04 * H), clamp(z, Math.min(lip, shift), Math.max(lip, shift)));
    }
    if (!top.length) P.key(lerp(E.push, E.land, 0.45), 0, h - hc, lerp(lip, shift, 0.5));
    const zl = rootAt(m, E.land, _b);
    P.key(E.land, 0, ly - y0 - zl.y * s, shift + on);
    // (down a drop beyond: he is let go once he is past it)
    Vt.fall = p.fall > 0.4;
    Vt.end = E.land;
  }
  const clipRun = Math.max(1, speedAt(m, (t0 + E.push) / 2) * s);
  const rate = tr.prof.vaultRate || tr.cfg.vault.rate;
  Vt.rate = clamp(Vt.speed / clipRun, rate[0], rate[1]);
  Vt.even = !onto && !over;
  if (Vt.even) { P.even = evenly(P, t0, Vt.end, [Math.max(t0, E.push), ...top.map((c) => (c.t0 + c.t1) / 2).filter((t) => t > Math.max(t0, E.push) + 0.1 && t < Vt.end - 0.1), Vt.end]); P.even0 = t0; }
  Vt.phase = 'clip'; Vt.hit = false; Vt.touched = false;
  Vt.floor = Vt.before ? -Infinity : y0;
  Vt.t0 = t0;
  Vt.rise = (onto || scale) && lip > 0.02 ? riseOver(tr, Vt, P, lip) : null;
  tr.placed = P;
  tr.ct = t0;
  if (t0 > E.push - 0.05 && !Vt.before) world.audio.jump();
}

/** The faster he comes the further beyond it he lands (m), where the ground there is clear and as level: his clip is not hurried for it. */
function further(tr, Vt, m, t0, shift) {
  const E = m.events, g = tr.g, p = Vt.p, hi = most(tr) * 0.86, a = Math.max(t0, E.push), s = tr.s;
  // (no further than the ground found beyond it, where what stands there would have him land in it)
  const clip = rootAt(m, E.land, _b).z * s + shift, found = (p.land.x - Vt.lx) * Vt.fx + (p.land.z - Vt.lz) * Vt.fz;
  for (let u = found; u < clip;) {
    const last = u; u = Math.min(clip, u + 0.2);
    const x = Vt.lx + Vt.fx * u, k = Vt.lz + Vt.fz * u, y = p.land.y + 0.1;
    g.pushOut(x, k, tr.R, y, _o);
    if (g.height(x, k, y) - y > g.c.stepUp || Math.hypot(_o[0] - x, _o[1] - k) > 0.4 * tr.R) return Math.max(found, last - 0.2) - clip;
  }
  if (p.fall > 0.4) return 0;
  const has = (rootAt(m, E.land, _b).z - rootAt(m, a, _a).z) * s + shift, z = rootAt(m, E.land, _b).z * s + shift, want = Math.min(Vt.speed * (E.land - a) / hi - has, tr.cfg.vault.on * tr.H);
  let on = 0;
  for (let d = 0.2; d <= want + 0.3; d += 0.2) {
    const x = Vt.lx + Vt.fx * (z + d), k = Vt.lz + Vt.fz * (z + d);
    g.pushOut(x, k, tr.R, p.land.y + 0.1, _o);
    if (Math.abs(g.height(x, k, p.land.y + 0.6) - p.land.y) > 0.12 || Math.hypot(_o[0] - x, _o[1] - k) > 0.03) return Math.max(0, on - 0.3);
    on = d;
  }
  return clamp(want, 0, on);
}

/** The first of the two steps up a rock: the clip's push-off foot, put on the rock's side instead of the ground before it. */
function footOn(tr, Vt, m, lip, h) {
  const g = tr.g, c = m.contacts.find((q) => q[0][0] === 'f' && q[4] < 0.05 && Math.abs(q[1] - m.events.push) < 0.06), want = 0.42 * h;
  if (!c) return null;
  let z = 0, y = 0;
  for (; z < lip; z += 0.02 * tr.H) { y = g.height(Vt.lx + Vt.fx * z, Vt.lz + Vt.fz * z, Vt.p.top) - tr.f.pos.y; if (y >= want) break; }
  return { c, z, y: Math.min(y, 0.6 * h), dz: z - c[5] * tr.s };
}

/**
 * Up the SLOPING SIDE of a rock: how much higher than the clip has him his body must be at every 1/60 s of it for his legs
 * to be on the slope and not in it - found beforehand, so he rises along it smoothly instead of being pushed out of it.
 */
function riseOver(tr, Vt, P, lip) {
  const g = tr.g, H = tr.H, n = Math.max(2, Math.ceil((Vt.end - Vt.t0) * 60) + 1), need = new Float32Array(n), out = new Float32Array(n), W = 16;
  for (let i = 0; i < n; i++) {
    P.body(Vt.t0 + i / 60, _a);
    const y = Math.max(_a.y, Vt.floor), u = (_a.x - Vt.lx) * Vt.fx + (_a.z - Vt.lz) * Vt.fz, k = clamp((lip - u) / (0.2 * H), 0, 1);
    // (over its edge his body is still low while his foot takes the top)
    if (k <= 0) continue;
    for (const d of FEET) need[i] = Math.max(need[i], (Math.min(Vt.p.top, g.height(_a.x + Vt.fx * d * H, _a.z + Vt.fz * d * H, Vt.p.top)) - y) * k);
  }
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) out[i] = Math.max(out[i], need[j] * (0.5 + 0.5 * Math.cos(Math.PI * (i - j) / W)));
  for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++, c++) v += out[j]; need[i] = v / c; }
  // (from where he is now)
  for (let i = Math.min(n, W) - 1, r0 = need[0]; i >= 0; i--) need[i] -= r0 * (1 - i / W);
  return need;
}
/** How much of the way from a rock's foot to its edge he stays back while he pulls himself up (share). */
const SLOPE = 0.6;
/** Where his feet are as he goes up a face, ahead of his middle (H). */
const FEET = [0, 0.07, 0.14];

function stepVault(tr, dt, ctl, world) {
  const Vt = tr.vault, f = tr.f;
  if (!Vt) { tr.toGround(0); return; }
  if (Vt.phase === 'run') {
    // still further off than the clip's run-in: running straight at it
    f.turnTowards(Vt.facing, 9, dt);
    tr.speed = approach(tr.speed, Vt.speed, tr.prof.accel * dt);
    const near = (Vt.lx - f.pos.x) * Vt.fx + (Vt.lz - f.pos.z) * Vt.fz, side = (Vt.lx - f.pos.x) * Vt.fz - (Vt.lz - f.pos.z) * Vt.fx;
    f.vel.x = Vt.fx * tr.speed + Vt.fz * clamp(side * 3, -1, 1); f.vel.z = Vt.fz * tr.speed - Vt.fx * clamp(side * 3, -1, 1);
    const n0 = near;
    tr.physics(dt, world);
    tr.stride = tr.speed; Vt.runT += dt; Vt.y0 = f.pos.y;
    if (!f.onGround) { tr.vault = null; tr.toAir('fall'); return; }
    if (n0 - tr.speed * dt <= -rootAt(tr.C[Vt.clip], Vt.from, _a).z * tr.s) begin(tr, world);
    else if (Vt.runT > 1.2) { tr.vault = null; tr.toGround(tr.speed); }
    return;
  }
  const P = tr.placed, m = P.m, E = m.events, prev = tr.ct;
  let k = Vt.rate;
  if (Vt.even) {
    // as fast as takes him on at his own speed, which a sprint goes on gathering
    if (ctl.mag >= tr.cfg.stick.dead) { const w = tr.wishSpeed(ctl); if (w > Vt.speed) Vt.speed = approach(Vt.speed, w, tr.prof.accel * tr.cfg.vault.gather * dt); }
    const a = Math.max(Vt.t0, prev - 0.03), b = Math.min(Vt.end, prev + 0.05), v = P.travel(a, b) / Math.max(1e-3, b - a), R = tr.prof.vaultRate || tr.cfg.vault.rate;
    k = clamp(Vt.speed / Math.max(0.1, v), R[0], R[1]);
    Vt.k = k = Vt.k === undefined ? k : approach(Vt.k, k, tr.cfg.vault.ease * dt);
  } else {
    // his speed's time; further to go than the clip has it takes a little longer, not so much faster
    const q = Math.min(m.duration, prev + dt * Vt.rate), own = (rootAt(m, q, _a).z - rootAt(m, prev, _b).z) * tr.s, real = P.travel(prev, q);
    if (own > 1e-4 && real > 1e-4) k *= clamp(Math.sqrt(own / real), 0.7, 1.25);
  }
  // (never faster over the ground than he could go: begun late, the way he still has to make takes its time)
  const way = P.travel(prev, Math.min(Vt.end, prev + dt * k)), top = 1.6 * Math.max(Vt.speed, tr.prof.run) * dt;
  if (way > top && top > 0) k *= Math.max(0.15, top / way);
  tr.ct = P.t = Math.min(Vt.end, prev + dt * k);
  P.body(tr.ct, _a);
  const up = E.foot ?? E.land;
  let y = _a.y;
  if (tr.ct < up) y = Math.max(y, Math.min(Vt.floor, Vt.y0));
  if (Vt.before) {
    // from the air: he falls on until his foot is nearly on the edge, is caught on that leg and driven up over it
    const T0 = Vt.foot - tr.cfg.aim.step.catch;
    if (tr.ct < T0) { Vt.vy -= world.cfg.arena.gravity * dt; y = f.pos.y + Vt.vy * dt; }
    else {
      if (!Vt.by) Vt.by = [prev, f.pos.y, Vt.vy * (Vt.end - prev) / Math.max(0.3, k)];
      const [b0, by, m0] = Vt.by, q = clamp((tr.ct - b0) / (Vt.end - b0), 0, 1), w = 1 - q;
      y = by * (1 + 2 * q) * w * w + m0 * q * w * w + Vt.p.top * q * q * (3 - 2 * q);
    }
  }
  if (Vt.rise) { const i = clamp((tr.ct - Vt.t0) * 60, 0, Vt.rise.length - 1), n = Math.floor(i); y += lerp(Vt.rise[n], Vt.rise[Math.min(n + 1, Vt.rise.length - 1)], i - n); }
  if (dt > 0) f.vel.set((_a.x - f.pos.x) / dt, (y - f.pos.y) / dt, (_a.z - f.pos.z) / dt);
  f.pos.set(_a.x, y, _a.z);
  f.facing = P.yaw(tr.ct);
  tr.speed = tr.stride = Vt.speed;
  f.onGround = tr.ct < E.push; f.groundY = Vt.ground ?? Vt.y0;
  if (prev < E.push && tr.ct >= E.push) world.audio.jump();
  if (!Vt.hit && P.plants.length && tr.ct >= P.plants[0].t0) { Vt.hit = true; world.audio.grip(); world.fx.dust(f.pos, 3, 1.2 * tr.H / 3.6, tr.H / 3.6); }
  if (Vt.fall && P.plants.length ? tr.ct >= Math.min(E.land - 0.04, Math.max(...P.plants.map((c) => c.t1)) + 0.02) && past(Vt, f) > -0.1 : Vt.fall && tr.ct >= E.land - 0.12) {
    // the ground is further down there: he goes on into the air, his clip still running out
    drop(tr, Vt, Vt.speed, Math.min(0.5, f.vel.y), E.land - 0.02);
    return;
  }
  if (Vt.kind === 'over' && tr.ct >= Vt.end - 1e-4) {
    // off the far side: a hop that takes his whole body past its edge before he comes down
    f.pos.y = Math.max(f.pos.y, Vt.p.top + 0.03);
    const v = Math.max(3.6, Vt.speed * 0.7) * Math.sqrt(tr.H / 3.6), T = Math.max(0, tr.R + 0.1 - past(Vt, f)) / v;
    drop(tr, Vt, v, clamp(world.cfg.arena.gravity * T * 0.55, 1.5, 6), E.go);
    return;
  }
  if (Vt.kind === 'mantle') {
    if (!Vt.touched && tr.ct >= up) { Vt.touched = true; world.audio.step(0.5); }
    if (tr.ct >= Vt.end - 1e-4 || (tr.ct >= E.go && ctl.mag >= tr.cfg.stick.dead)) { tr.vault = null; tr.endPlaced(); tr.toGround(ctl.mag >= tr.cfg.stick.dead ? tr.prof.walk[1] * 0.9 : 0); }
    return;
  }
  if (tr.ct < Vt.end - 1e-4) return;
  if (Vt.kind === 'up' || Vt.kind === 'scale') {
    const on = ctl.mag >= tr.cfg.stick.dead;
    world.audio.step(0.5);
    tr.vault = null; tr.endPlaced(); tr.toGround(on ? Vt.speed : tr.prof.walk[0]);
    // (what is left of this frame: on at his speed)
    if (on) { const rest = Math.max(0, dt - (Vt.end - prev) / k) * Vt.speed; f.pos.x += Vt.fx * rest; f.pos.z += Vt.fz * rest; tr.inStride(); }
    return;
  }
  // down beyond it, into the run, his speed kept
  world.audio.land();
  world.fx.dust(f.pos, 6, 2.2 * tr.H / 3.6, tr.H / 3.6);
  f.vel.y = 0;
  tr.vault = null;
  const held = ctl.mag >= tr.cfg.stick.dead;
  tr.endPlaced();
  tr.toGround(Vt.speed);
  if (!held) tr.speed = Vt.speed * 0.75;
  if (tr.speed > tr.prof.walk[1]) tr.inStride();
}
/** How far he is past the far side of what he goes over (m). */
const past = (Vt, f) => (f.pos.x - Vt.lx) * Vt.fx + (f.pos.z - Vt.lz) * Vt.fz - (Vt.p.far - Vt.p.near);
/** Off the far side into the air at `v` m/s. */
function drop(tr, Vt, v, vy, t1) {
  const f = tr.f, clip = Vt.clip, t = tr.ct;
  tr.vault = null;
  tr.endPlaced(true);
  f.vel.set(Vt.fx * v, vy, Vt.fz * v);
  f.onGround = false; tr.speed = v;
  tr.fly = { clip, from: t, to: Math.max(t, t1), T: 0, k: 0 };
  tr.toAir('clip');
}

function poseVault(tr, T, A) {
  const Vt = tr.vault;
  if (!Vt || Vt.phase === 'run') return tr.groundPose(T, A);
  T[Vt.clip] = 1;
  A[Vt.clip].time = tr.ct;
  // (run into in step: quick is smooth; from standing, softer)
  return tr.t < 0.35 ? lerp(10, 16, clamp(Vt.speed / tr.prof.run, 0, 1)) : 18;
}

// ================================================================= SLIDE
/** Whether the open ground under him is too steep to stand on (and he slides): never on a deck, in a cave or in water. */
export function slideWanted(tr) {
  if (!tr.has.has('PK_Slide')) return false;
  const f = tr.f, g = tr.g, x = f.pos.x, z = f.pos.z, fl = tr.fl;
  if ((isWater(fl.kind) && fl.depth > 0.3) || fl.kind === FLUID.LAVA) return false;
  if (f.pos.y - (g.openGround ? g.openGround(x, z) : g.terrain(x, z)) > 0.2 || g.deckUnder(x, z, f.pos.y)) return false;
  const S = slopeAt(g, x, z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  return S.s > tr.cfg.slide.enter;
}

/**
 * Into the slide from the ground, the momentum he had carried into it. `own`: his choice (VAULT), on whatever ground.
 */
export function startSlide(tr, world, own = false) {
  const f = tr.f, E = tr.C.PK_Slide.events, k = own ? tr.cfg.slide.push : 1;
  tr.slide = { phase: 'in', vx: f.vel.x * k, vz: f.vel.z * k, v0: Math.hypot(f.vel.x, f.vel.z) * k, air: 0, gentle: 0, snd: 0, own, down: own, k: 0 };
  tr.ct = own ? 0.12 : E.hip * 0.4;
  tr.go('slide');
  f.moveRules = own ? tr.rulesLow : tr.rulesOn;
  world.audio.scrape();
}
/** Whether he could not stand where he is: something begins lower over him than he is tall. */
export function lowHere(tr) {
  const p = tr.f.pos;
  tr.g.pushOut(p.x, p.z, tr.R, p.y, _o, tr.cfg.slide.body * tr.H);
  const x = _o[0], z = _o[1];
  tr.g.pushOut(p.x, p.z, tr.R, p.y, _o);
  return Math.hypot(_o[0] - x, _o[1] - z) > 0.02;
}
/** Out of the slide, whatever comes next. */
function endSlide(tr) { tr.slide = null; tr.f.moveRules = tr.active ? tr.rulesOn : tr.rulesOff; }

function stepSlide(tr, dt, ctl, world) {
  const f = tr.f, Sc = tr.cfg.slide, Sl = tr.slide, P = tr.prof, dead = tr.cfg.stick.dead, m = tr.C.PK_Slide, E = m.events;
  if (!Sl) { tr.toGround(0); return; }
  const low = Sl.down && lowHere(tr);
  if (tr.jumpBuf > 0 && f.onGround && !low) { endSlide(tr); tr.speed = Math.hypot(f.vel.x, f.vel.z); tr.jumpNow(world); return; }
  // (sliding at a face's foot: CLIMB takes hold of it)
  if (tr.climbBuf > 0 && f.onGround && !low) { const was = tr.slide; tr.slide = null; if (startClimb(tr, world)) { f.moveRules = tr.rulesOn; return; } tr.slide = was; }
  const S = slopeAt(tr.g, f.pos.x, f.pos.z, _s, f.pos.y);
  tr.dbg.slope = S.s;
  const steep = S.s > Sc.enter && !tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y);
  let vx = Sl.vx, vz = Sl.vz;
  if (Sl.phase !== 'out') {
    // gravity's pull along the slope; against it a drag where it is steep, the ground's friction where it is not
    const a = world.cfg.arena.gravity * (S.s / Math.sqrt(1 + S.s * S.s)) * Sc.accel, sp0 = Math.hypot(vx, vz);
    vx += S.dx * a * dt; vz += S.dz * a * dt;
    if (steep || !Sl.own) { const k = Math.max(0, 1 - Sc.drag * dt); vx *= k; vz *= k; } else {
      const v = Math.hypot(vx, vz), to = Math.max(low ? Math.min(Sc.creep, sp0) : 0, v - Sc.friction * dt * (Sl.phase === 'in' ? 0.35 : 1));
      if (v > 1e-4) { vx *= to / v; vz *= to / v; }
      if (low && to < Sc.creep) { vx = Math.sin(f.facing) * Sc.creep; vz = Math.cos(f.facing) * Sc.creep; }
    }
    // the stick steers across the way he goes, a share of the speed
    if (ctl.mag >= dead) {
      const v = Math.hypot(vx, vz) || 1, ax = steep ? -S.dz : vz / v, az = steep ? S.dx : -vx / v;
      const lat = (Math.sin(ctl.wishYaw) * ax + Math.cos(ctl.wishYaw) * az) * Math.min(1, ctl.mag);
      const want = lat * Sc.steer * Math.max(v, 2), cur = vx * ax + vz * az;
      const d = (want - cur) * Math.min(1, 3 * dt);
      vx += ax * d; vz += az * d;
    }
    const sp = Math.hypot(vx, vz);
    if (sp > Sc.maxSpeed) { vx *= Sc.maxSpeed / sp; vz *= Sc.maxSpeed / sp; }
  } else {
    // getting up: the run takes over
    const sp = Math.hypot(vx, vz), wish = Math.max(tr.wishSpeed(ctl), ctl.mag >= dead ? P.walk[1] : 0);
    const v = approach(sp, wish, (wish > sp ? P.accel : P.decel * 0.5) * dt);
    if (ctl.mag >= dead) tr.turn(ctl.wishYaw, dt);
    vx = Math.sin(f.facing) * v; vz = Math.cos(f.facing) * v;
  }
  f.vel.x = vx; f.vel.z = vz;
  const px = f.pos.x, pz = f.pos.z;
  // (under what is over him only in a slide of his own; down a steep slope the rocks at its foot stop all of him)
  f.moveRules = Sl.down ? tr.rulesLow : tr.rulesOn;
  tr.physics(dt, world);
  // what a wall or a tree took off is lost
  if (dt > 0) {
    // (a push out of a rock's side may move him further than his own speed: that is no speed of his)
    Sl.vx = (f.pos.x - px) / dt; Sl.vz = (f.pos.z - pz) / dt;
    const got = Math.hypot(Sl.vx, Sl.vz), had = Math.hypot(vx, vz);
    if (got > had && got > 1e-4) { Sl.vx *= had / got; Sl.vz *= had / got; }
  }
  const sp = Math.hypot(Sl.vx, Sl.vz);
  tr.speed = sp; tr.stride = sp;
  if (Sl.phase !== 'out') f.turnTowards(sp > 1 ? Math.atan2(Sl.vx, Sl.vz) : steep ? Math.atan2(S.dx, S.dz) : f.facing, 7, dt);
  tr.sense();
  if (tr.deepWater()) { endSlide(tr); startSwim(tr, world, 0, false); return; }
  // (down a bank into lava: it holds him up)
  if (tr.holdUp()) { endSlide(tr); tr.toGround(sp); return; }
  if (tr.lavaStep(dt, ctl, world, true)) return;
  // off the ground: a bump (it carries on), or a drop (a fall)
  if (!f.onGround) { Sl.air += dt; if (Sl.air > 0.2) { endSlide(tr); tr.toAir('fall'); } return; }
  Sl.air = 0;
  if (Sl.phase !== 'out' && (Sl.snd -= dt) <= 0) { Sl.snd = 0.45; world.audio.scrape(); if (sp > 3) world.fx.dust(f.pos, 2, 1.2, tr.H / 3.6); }
  const rest = E.up - 0.12, held = E.hip + 0.12;
  if (Sl.phase === 'in') {
    tr.ct = Math.min(E.hip, tr.ct + dt * 1.15);
    if (tr.ct >= E.hip) Sl.phase = 'hold';
  } else if (Sl.phase === 'hold') {
    // held as his speed goes: the clip's slide is as far along as his own is
    const stop = P.walk[1] * Sc.up;
    if (steep) { Sl.own = false; Sl.v0 = Math.max(Sl.v0, sp); }
    const to = steep || !Sl.own || low ? held : lerp(held, rest, smooth(Sl.v0, stop, sp));
    tr.ct = Math.max(tr.ct, Math.min(to, tr.ct + dt * 1.3));
    // the ground levels out (or it is not open ground any more), his speed is spent, nothing over him: up into a run
    const done = Sl.own ? sp <= stop : S.s < Sc.exit || (!steep && sp < 0.8) || !!tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y);
    Sl.gentle = done && !low ? Sl.gentle + dt : 0;
    if (tr.t >= Sc.minTime && Sl.gentle > (Sl.own ? 0 : 0.12)) {
      // (off a steep slope onto the flat with speed left: it runs out as a slide of his own)
      if (!Sl.own && sp > stop * 1.6 && S.s < Sc.exit && !tr.g.deckUnder(f.pos.x, f.pos.z, f.pos.y) && Sl.down) { Sl.own = true; Sl.v0 = sp; Sl.gentle = 0; } else { Sl.phase = 'out'; tr.ct = Math.max(tr.ct, rest - 0.06); }
    }
  } else {
    tr.ct += dt * 1.1;
    if (steep) { Sl.phase = 'hold'; Sl.own = false; tr.ct = held; Sl.gentle = 0; } else if (tr.ct >= E.up + 0.1) {
      endSlide(tr);
      tr.tail = { clip: 'PK_Slide', t: tr.ct, rate: 1.1 };
      tr.toGround(sp);
      if (sp > P.walk[1] * 0.7) tr.inStride('PK_Slide', tr.ct);
    }
  }
}

function poseSlide(tr, T, A) {
  if (!tr.slide) return tr.groundPose(T, A);
  T.PK_Slide = 1; A.PK_Slide.time = tr.ct;
  return 13;
}

/** The vault and slide modes (traverser.js MODES). */
export const MOVE_MODES = {
  vault: { step: stepVault, pose: poseVault },
  slide: { step: stepSlide, pose: poseSlide },
};
