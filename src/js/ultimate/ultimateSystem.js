/**
 * UNIVERSAL CINEMATIC ULTIMATE FRAMEWORK (design/ultimates.md).
 *
 * An ultimate is data (CONFIG.ultimates.<id>): who can use it and when (activation), the attacker's move
 * (animation), whom it affects (targeting), what is frozen (suspension), a timeline of events (camera
 * shots, effects, sounds, damage, scripted movement, scene changes) and how it ends (outcome). This
 * module runs any of them; nothing in it knows a particular character.
 *
 * Responsibilities, each kept apart:
 *   activation      requirements (character, weapon, stance, energy, cooldown, range, predicates), one
 *                   cinematic at a time (it owns the suspension, the camera and the frame)
 *   suspension      who is frozen (pose and timers stand still: they are simply not updated), who is
 *                   animated only (scripted, no AI), HUD / lock-on / inputs / timers / ordinary sounds off
 *                   (through the host) - never a global pause: the attacker, effects and camera run on
 *   sequencing      CinematicTimeline (time, animation markers, progress, chains)
 *   camera          CameraDirector (shots, blends, cuts, shake, lens), owned by the cinematic only
 *   damage          deduplicated per event x hit x target, unblockable unless configured; ordinary hits
 *                   from the attacker's own move code are suppressed while it plays; scripted rhythms (a
 *                   schedule of hits on the attacker's own animation clock, so blows, the arms that throw
 *                   them and their effects never drift apart); a held target cannot die before the blow
 *                   meant to finish it (`hold` floors its health, `lethal` lifts the floor)
 *   outcome         standard / aoe / finishing / special; a special outcome may end the match and replace
 *                   the result presentation; results are queued and shown only once the sequence is over
 *   restoration     everything given back, legitimate effects kept (damage, positions, energy, cooldowns)
 *   cleanup         on completion, failure (handler errors, a watchdog on the duration) or abort (restart,
 *                   exit to a menu): nobody stays frozen, no camera / HUD / overlay / sound stays taken
 *
 * Game modes plug in through a HOST (see `UltimateHost` below); the system calls nothing else.
 */
import * as THREE from 'three';
import { CinematicTimeline } from './timeline.js';
import { CameraDirector, EASE } from './cameraDirector.js';
import { selectTargets, validTarget, damageScale } from './targeting.js';
import { frames, perFrame, gravityLag, setFrameClock } from '../timestep.js';

/**
 * @typedef {object} UltimateHost  what a game mode provides (vsMode.js, main.js; tests use fakes)
 * @property {string} kind                     'vs' | 'horde' | ...
 * @property {THREE.PerspectiveCamera} camera  the gameplay camera (taken while a cinematic plays)
 * @property {()=>object[]} characters         every character in play
 * @property {(f:object)=>object[]} opponentsOf
 * @property {(f:object)=>object} world        the world facade f is updated with
 * @property {(f:object, dt:number)=>void} updateCharacter  a full update with no input (the attacker)
 * @property {(f:object, dt:number)=>void} animateOnly      pose / mixer only, no AI, no physics (scripted)
 * @property {(sdt:number, dt:number)=>void} updateEnvironment  particles, fire, map visuals
 * @property {(on:boolean, spec:object, cine:object)=>void} suspend   HUD, lock-on, inputs, timers, sounds
 * @property {(attacker:object, target:object, amount:number, ev:object)=>{dealt:number, killed:boolean}} damage
 * @property {(attacker:object, target:object, ev:object)=>boolean} defeat   a silent, guaranteed defeat
 * @property {(result:object)=>void} endMatch     register the match result (presentation deferred)
 * @property {(result:object, pres:object|null)=>void} present  show the result (special outcomes)
 * @property {(cine:object)=>void} restore        gameplay back (camera blended from the cinematic's pose)
 * @property {(cine:object)=>void} [afterRestore] queued knockouts presented by the mode's own rules
 * @property {(kind:string, params:object)=>void} [overlay]  flash / fade / tint / vignette / bars / caption / clear
 * @property {(kind:string, params:object)=>void} [env]      dim / tint / restore the arena's light
 * @property {(name:string, params:object)=>void} [sound]
 * @property {(f:object, kind:string, ev:object)=>void} [react]  a cinematic hit reaction pose
 * @property {(f:object, ev:object)=>object|null} [aura]      an aura on f ({set(w,t), dispose()})
 * @property {()=>{x:number,y:number,z:number,radius:number,top?:number}} [arena]  the arena's bounds
 * @property {(x:number,z:number)=>number} [floor]  lowest camera height
 * @property {(px:number,pz:number,yaw:number,maxD:number)=>number} [reach]  camera room toward yaw
 * @property {(f:object,name:string,out:THREE.Vector3)=>boolean} [boneOf]
 * @property {(f:object,out:THREE.Vector3)=>boolean} [weaponOf]
 * @property {()=>boolean} [busy]  another scripted sequence holds the mode (boss intro, a weapon event)
 * @property {(dt:number)=>void} [tick]  every frame of a cinematic and its presentation (overlays, light tweens)
 * @property {(x:number,z:number)=>number} [groundHeight]
 * @property {(attacker:object, f:object, p:{speed:number, lift:number})=>void} [launch]  send a body flying away from the
 *   attacker through its own launch / knockout / death flight (a `free` event's `launch`)
 * @property {(attacker:object, targets:object[], def:object)=>boolean} [connect]  the attack is about to connect
 *   with its targets: false refuses the activation (nothing is paid) - e.g. VS MODE's Super Tahu answering any
 *   blow with his counter
 * @property {(px:number,pz:number,nx:number,nz:number,r:number,y:number)=>number[]} [resolve]  the map's collision:
 *   where a body of radius r moving from (px, pz) to (nx, nz) at height y ends up (walls, scenery, ledges)
 */

const _v = new THREE.Vector3();
let uidNext = 1;
const uids = new WeakMap();
/** A stable id per body (damage ledger keys). */
export const uidOf = (o) => { let u = uids.get(o); if (!u) { u = uidNext++; uids.set(o, u); } return u; };

/** Read `@a.b.c` from an object (marker values taken from the fighter's own config). */
export function cfgPath(obj, path) {
  let o = obj;
  for (const k of path.replace(/^@/, '').split('.')) { if (o == null) return undefined; o = o[k]; }
  return typeof o === 'number' ? o : undefined;
}

/** Deterministic random 0..1 (schedules, spreads: the same every activation, so tests and captures repeat). */
export function seededRandom(seed = 1) { let x = (seed >>> 0) || 1; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }

/** A piecewise-linear curve: `keys[i]` at `times[i]` (held flat before the first and after the last). */
export function rampAt(times, keys, t) {
  if (!times || !times.length) return keys && keys.length ? keys[0] : 0;
  if (t <= times[0]) return keys[0];
  for (let i = 0; i < times.length - 1; i++) {
    if (t <= times[i + 1]) return keys[i] + (keys[i + 1] - keys[i]) * ((t - times[i]) / Math.max(1e-9, times[i + 1] - times[i]));
  }
  return keys[keys.length - 1];
}

/** The integral of that curve from times[0] to t (exact: trapezoids) - a tempo's phase. */
export function rampIntegral(times, keys, t) {
  if (!times || !times.length || t <= times[0]) return 0;
  let acc = 0;
  for (let i = 0; i < times.length - 1; i++) {
    const a = times[i], b = times[i + 1];
    if (t <= a) return acc;
    const e = Math.min(t, b);
    acc += (keys[i] + rampAt(times, keys, e)) * 0.5 * (e - a);
    if (t <= b) return acc;
  }
  return acc + keys[keys.length - 1] * (t - times[times.length - 1]);
}

/**
 * The first time a tempo's phase (rampIntegral) reaches `phase` (bisection: the phase only grows).
 * @returns {number} s from times[0]
 */
export function rampSolve(times, keys, phase, hi = 600) {
  let lo = times[0] || 0, top = lo + 1;
  while (rampIntegral(times, keys, top) < phase && top < hi) top *= 2;
  for (let k = 0; k < 48; k++) { const m = (lo + top) / 2; if (rampIntegral(times, keys, m) < phase) lo = m; else top = m; }
  return top;
}

/** `total` in `n` whole shares (the first ones a point larger where it does not divide evenly): they sum to it. */
export function splitTotal(total, n) {
  const out = new Array(Math.max(0, n)).fill(0);
  for (let i = 0; i < n; i++) out[i] = Math.floor(((i + 1) * total) / n) - Math.floor((i * total) / n);
  return out;
}

/**
 * Where a stand-off puts an attacker `a` and its target `t` (the `standoff` event): `o.dist` [min, max] x his height
 * apart (centre to centre, `o.prefer` x first), facing each other. The attacker stays where he is if he can: the
 * target goes back along their line, or round him (the nearest clear bearing); failing that both move, centred
 * between them and the arena's middle. A placing is clear when each stands inside the arena (`env.bounds`, room to
 * spare), on the attacker's level, where the map lets a body stand, clear of every other body (`env.others`
 * {x, z, r}), and the straight run from one to the other is walkable - stepped through the map's own collision
 * (`env.resolve`, its walls, scenery and ledges) without a step down or up. Where even the shortest of it does not
 * fit (a narrow terrace), the longest run that does, down to `o.least` (2.5) x his height - never closer than they
 * stand; null when not even that.
 * @param {object} a @param {object} t bodies {pos, radius, height}
 * @param {{ground:(x:number,z:number)=>number, resolve?:Function|null, bounds?:{x:number,z:number,radius:number}|null, others?:{x:number,z:number,r:number}[]}} env
 * @param {{dist?:number[], prefer?:number, margin?:number}} [o]
 * @returns {{attacker:{x:number,z:number}, target:{x:number,z:number}, d:number}|null}
 */
export function placeStandoff(a, t, env, o = {}) {
  const h = a.height || 3, ra = a.radius || 1, rt = t.radius || 0.8, rr = Math.max(ra, rt);
  const [kMin, kMax] = o.dist || [4, 6], kPref = o.prefer ?? (kMin + kMax) / 2;
  const ks = [kPref];
  for (let s = 0.25; kPref - s >= kMin - 1e-9 || kPref + s <= kMax + 1e-9; s += 0.25) { if (kPref - s >= kMin - 1e-9) ks.push(kPref - s); if (kPref + s <= kMax + 1e-9) ks.push(kPref + s); }
  const turns = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.25, -1.25, 1.6, -1.6, 2.0, -2.0, 2.5, -2.5, Math.PI];
  const y0 = env.ground(a.pos.x, a.pos.z), B = env.bounds, margin = o.margin ?? 1.5, others = env.others || [];
  const level = (x, z) => Math.abs(env.ground(x, z) - y0) < 0.6;
  const inside = (x, z, r) => !B || Math.hypot(x - B.x, z - B.z) <= B.radius - r - margin;
  const free = (x, z, r, pad) => others.every((b) => Math.hypot(x - b.x, z - b.z) > r + b.r + pad);
  // walked through the map's collision in short steps: blocked if it ever pushes the body off its line or the
  // ground under it changes level
  const walk = (x0, z0, x1, z1, r) => {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.5));
    let px = x0, pz = z0;
    for (let i = 1; i <= n; i++) {
      const nx = x0 + ((x1 - x0) * i) / n, nz = z0 + ((z1 - z0) * i) / n;
      if (!level(nx, nz) || !free(nx, nz, r, 0.2)) return false;
      if (env.resolve) { const q = env.resolve(px, pz, nx, nz, r, y0); if (Math.hypot(q[0] - nx, q[1] - nz) > 0.02) return false; }
      px = nx; pz = nz;
    }
    return true;
  };
  const clear = (A, T, fromA) => inside(A.x, A.z, ra) && inside(T.x, T.z, rt) && level(A.x, A.z) && level(T.x, T.z)
    && free(A.x, A.z, ra, 0.4) && free(T.x, T.z, rt, 0.4)
    && (!fromA || walk(a.pos.x, a.pos.z, A.x, A.z, ra)) && walk(A.x, A.z, T.x, T.z, rr);
  const bearing = Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z);
  const mx = (a.pos.x + t.pos.x) / 2, mz = (a.pos.z + t.pos.z) / 2;
  const search = (list) => {
    // 1. he stays; the target goes back along their line (or round him)
    for (const dy of turns) {
      for (const k of list) {
        const D = k * h, b = bearing + dy;
        const T = { x: a.pos.x + Math.sin(b) * D, z: a.pos.z + Math.cos(b) * D };
        if (clear({ x: a.pos.x, z: a.pos.z }, T, false)) return { attacker: { x: a.pos.x, z: a.pos.z }, target: T, d: D };
      }
    }
    // 2. both move: centred between them, drawn toward the arena's middle
    for (const pull of [0.3, 0.6, 1]) {
      const cx = B ? mx + (B.x - mx) * pull : mx, cz = B ? mz + (B.z - mz) * pull : mz;
      for (const dy of turns) {
        for (const k of list) {
          const D = k * h, b = bearing + dy, ux = Math.sin(b), uz = Math.cos(b);
          const A = { x: cx - (ux * D) / 2, z: cz - (uz * D) / 2 }, T = { x: cx + (ux * D) / 2, z: cz + (uz * D) / 2 };
          if (clear(A, T, true)) return { attacker: A, target: T, d: D };
        }
      }
    }
    return null;
  };
  const found = search(ks);
  if (found) return found;
  // 3. somewhere too cramped for the whole stand-off (a narrow terrace): the longest run that fits, down to `least`
  // x his height - and never closer than they already stand
  const least = Math.max(o.least ?? 2.5, Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z) / h + 0.25);
  const short = [];
  for (let k = kMin - 0.25; k >= least - 1e-9; k -= 0.25) short.push(k);
  return short.length ? search(short) : null;
}

/**
 * The blows of one arm on its own rhythm (a schedule's stream):
 *   rate [..]        blows per second at each of the schedule's `phases` keys (linear between): it quickens
 *   start, jitter    its first blow, +- share of each gap (deterministic): every arm out of step with the others
 *   speed [..], loop, beats, every   instead of a rate: a looped punch animation at `speed` x (`loop` s of clip,
 *                    a fist landing at each of `beats` s into it), every `every`-th of those punches a blow - so
 *                    the blows are the frames the fists land on (`sides` [..]: which fist each beat is)
 *   side, height     where its blows come from: +1 the attacker's left .. -1 his right; +1 high .. -1 low (the
 *                    target's reactions read them)
 */
function streamHits(st, phases, dur, rnd) {
  const out = [], height = st.height ?? 0;
  if (st.speed) {
    const beats = st.beats || [0], loop = st.loop || 1, every = Math.max(1, st.every || 1);
    for (let n = 0; ; n += every) {
      const j = n % beats.length, ph = Math.floor(n / beats.length) * loop + beats[j];
      const t = rampSolve(phases, st.speed, ph);
      if (t > dur) break;
      if (t >= (st.start || 0)) out.push({ t, side: st.sides ? st.sides[j] ?? 0 : st.side ?? 0, height });
    }
    return out;
  }
  for (let t = st.start || 0; t <= dur;) {
    out.push({ t, side: st.side ?? 0, height });
    const rate = Math.max(0.2, rampAt(phases, st.rate, t));
    t += (1 / rate) * (1 + (rnd() * 2 - 1) * (st.jitter ?? 0));
  }
  return out;
}

/**
 * The hits of a scripted rhythm (an ultimate's `schedules.<name>`, a `damage` event's `schedule`), offsets in s of
 * the clock it runs on from its start. Two forms:
 *   streams [..]     every arm on its own rhythm (streamHits), over `dur` s, tempo keys at `phases` [s]; the arms
 *                    are independent - blows overlap, none waits for another (seed: their jitter)
 *   hits             a single rhythm: how many,
 *     interval/intervalTo  the gap between hits at the start / the end (it ramps; `curve` > 1 keeps it slow longer)
 *     jitter         +- share of each gap, deterministic (`seed`): blows that do not march in step
 *     cycle          which arm throws each blow, in turn ('P' = the attacker's own fists; numbers = extra arms)
 *     join           the hit from which each numbered arm takes its turns (before it: skipped in the cycle)
 * Returns [{t, arm, i}] in time order - every consumer (the damage, the arms' animation, the effects) reads this list.
 */
export function scheduleHits(S) {
  if (S && Array.isArray(S.streams)) {
    const rnd = seededRandom(S.seed ?? 7), phases = S.phases || [0, S.dur || 1], dur = S.dur ?? phases[phases.length - 1];
    const all = [];
    for (const st of S.streams) for (const h of streamHits(st, phases, dur, rnd)) all.push({ t: h.t, arm: st.arm, side: h.side, height: h.height });
    all.sort((a, b) => a.t - b.t || (a.arm === 'P' ? -1 : 1));
    return all.map((h, i) => ({ ...h, i }));
  }
  if (!S || !(S.hits > 0)) return [];
  const rnd = seededRandom(S.seed ?? 7), cycle = S.cycle || ['P'], join = S.join || [];
  const out = [];
  let t = 0, ci = 0;
  for (let i = 0; i < S.hits; i++) {
    if (i > 0) {
      const u = (i - 1) / Math.max(1, S.hits - 2);
      const iv = S.interval + ((S.intervalTo ?? S.interval) - S.interval) * Math.pow(u, S.curve ?? 1);
      t += iv * (1 + (rnd() * 2 - 1) * (S.jitter ?? 0));
    }
    let arm = 'P';
    for (let k = 0; k < cycle.length; k++) {
      const a = cycle[(ci + k) % cycle.length];
      if (a === 'P' || i >= (join[a] ?? 0)) { arm = a; ci = (ci + k + 1) % cycle.length; break; }
    }
    out.push({ t, arm, i });
  }
  return out;
}

/** Built-in activation predicates (an ultimate lists the ones it needs in `activation.requires`). */
export const PREDICATES = {
  alive: (f) => f.alive !== false,
  grounded: (f) => f.onGround !== false,
  free: (f) => f.state === 'idle' || f.state === 'run' || f.state === 'walk' || ((f.state === 'punch' || f.state === 'kick') && !!f.hitDone),
  notHeld: (f) => !f.holder && !['grabbed', 'thrown', 'launched', 'pinned', 'ragdoll', 'dead', 'down', 'getup'].includes(f.state),
  armed: (f) => !!f.weapon,
  unarmed: (f) => !f.weapon,
};

/** One running cinematic (created by UltimateSystem.activate). */
class Cinematic {
  constructor(sys, def, attacker, opts) {
    this.sys = sys;
    this.def = def;
    this.id = def.id;
    this.attacker = attacker;
    this.host = sys.host;
    this.opts = opts || {};
    this.t = 0;                 // real seconds since activation
    this.wt = 0;                // world (scaled) seconds
    this.targets = [];
    this.frozen = new Set();
    this.animated = new Set();  // animated only (scripted), no AI
    this.movers = new Map();    // body -> scripted movement
    this.persist = [];          // effect instances running until the end
    this.ledger = new Set();    // damage already applied (event x hit x target)
    this.kills = [];
    this.hits = 0;
    this.animSpeed = def.animation && def.animation.speed ? def.animation.speed : 1;
    this.speedTween = null;
    this.slow = null;
    this.stopUntil = -1;
    this.impact = new THREE.Vector3().copy(attacker.pos);
    this.view = null;           // a separate cinematic scene being rendered ({scene, camera, update, dispose})
    this.result = null;         // the match result this cinematic produced (queued)
    this.outcomeApplied = false;
    this.ending = false;
    this.errors = 0;
    this.applying = false;      // the framework itself is applying damage (ordinary hits are suppressed otherwise)
    this.markers = {};
    this.named = {};            // event id -> its running instance (a `release` event can end it early)
    this.held = new Set();      // bodies a `hold` pins (their health floored, damage only) - given back at the end
    this.live = new Set();      // bodies given back their own full update (`free`): physics, falls, knockdowns
    this.bus = {};              // event name -> listeners ('hit': every blow the framework lands)
    this.director = new CameraDirector({ rng: sys.rng });
    this.frameCtx = this.makeFrameCtx();
  }

  /** Framing context for the camera director (live: positions are read every frame). */
  makeFrameCtx() {
    const c = this, H = () => c.host;
    return {
      get attacker() { return c.attacker; },
      get targets() { return c.targets; },
      get impact() { return c.impact; },
      get arena() { return H().arena ? H().arena() : null; },
      get bounds() { return H().arena ? H().arena() : null; },
      floor: (x, z) => (c.view ? -1e9 : H().floor ? H().floor(x, z) : -1e9),
      /** Where the host's world closes over the camera (a cave): the camera is brought back inside it. */
      confine: (pos, look) => { if (!c.view && H().confine) H().confine(pos, look); },
      get reach() { return c.view || !H().reach ? undefined : H().reach; },
      /** The arena's scenery (upright cylinders) the camera keeps clear of; none in a separate scene. */
      obstacles: () => (c.view || !H().obstacles ? [] : H().obstacles()),
      boneOf: (f, n, out) => (H().boneOf ? H().boneOf(f, n, out) : false),
      weaponOf: (f, out) => (H().weaponOf ? H().weaponOf(f, out) : false),
      occluders: () => {
        if (c.view) return [];
        const out = [];
        for (const f of H().characters()) {
          if (!f || f.removed || !f.pos) continue;
          out.push({ x: f.pos.x, z: f.pos.z, y0: f.pos.y, y1: f.pos.y + (f.height || 2), r: (f.radius || 0.8) * 1.05, ref: f });
        }
        return out;
      },
    };
  }

  /** Listen to the cinematic's events ('hit' {target, index, i, arm, event, dealt, killed}); returns the unsubscribe. */
  on(name, fn) {
    (this.bus[name] || (this.bus[name] = [])).push(fn);
    return () => { const L = this.bus[name]; const i = L ? L.indexOf(fn) : -1; if (i >= 0) L.splice(i, 1); };
  }
  /** Tell the listeners (an effect that throws is noted, never stops the blow). */
  emit(name, data) {
    for (const fn of (this.bus[name] || []).slice()) { try { fn(data); } catch (e) { this.sys.fail(this, e, `on ${name}`); } }
  }

  /** The world clock's scale now: hit-stop, slow motion, or 1. */
  scale() {
    if (this.t < this.stopUntil) return 0.02;
    const S = this.slow;
    if (!S) return 1;
    const u = this.t - S.start;
    if (u >= S.dur) { this.slow = null; return 1; }
    const left = S.dur - u, r = S.ramp || 0;
    return left < r ? S.scale + (1 - S.scale) * EASE.inOut(1 - left / r) : S.scale;
  }

  /** The attacker's animation clock (markers live on it) and whether the move still plays. */
  anim() {
    const A = this.def.animation || {};
    const f = this.attacker;
    const time = f[A.clock || 'clipT'] || 0;
    const active = A.state ? f.state === A.state : this.t < (this.markers.end ?? 0);
    return { time, active, held: this.animSpeed * this.scale() < 0.05 };
  }

  /** Bodies a role names: 'attacker' | 'targets' | 'others' | 'opponents' | 'all' | an array of bodies. */
  bodies(who) {
    if (Array.isArray(who)) return who;
    const all = this.host.characters().filter((f) => f && !f.removed);
    switch (who) {
      case 'attacker': return [this.attacker];
      case 'targets': return this.targets.slice();
      case 'opponents': return this.host.opponentsOf(this.attacker).filter((f) => f && !f.removed);
      case 'others': return all.filter((f) => f !== this.attacker);
      case 'bystanders': return all.filter((f) => f !== this.attacker && !this.targets.includes(f));
      case 'all': return all;
      default: return [];
    }
  }
}

/** Built-in event types. Each: (cine, ev, sys) -> optional instance {update(k|null, dt, sdt), stop()}. */
const HANDLERS = {
  /** A camera shot (fields: see cameraDirector.js). */
  shot(c, ev) { c.director.play(ev, c.frameCtx); },
  /** Camera shake: `amount` (0..1) at once, or rising to `amountTo` over `dur`. */
  shake(c, ev) {
    c.director.shake(ev.amount ?? 0.5, ev.decay);
    if (!(ev.dur > 0) || ev.amountTo === undefined) return undefined;
    return { update(k) { c.director.shake((ev.amount ?? 0) + ((ev.amountTo - (ev.amount ?? 0)) * (ev.ease ? EASE[ev.ease](k) : k)), ev.decay); } };
  },
  /** World slow motion: `scale` for `dur` s (eased back to 1 over `ramp` s). */
  slowmo(c, ev) { c.slow = { scale: ev.scale ?? 0.3, start: c.t, dur: ev.dur || 0.5, ramp: ev.ramp ?? 0 }; },
  /** A brief world freeze (impacts). */
  hitstop(c, ev) { c.stopUntil = c.t + (ev.dur ?? 0.08); },
  /** The attacker's animation speed (tweened over `dur` when given). */
  animSpeed(c, ev) {
    const from = c.animSpeed, to = ev.speed ?? 1;
    if (!(ev.dur > 0)) { c.animSpeed = to; return undefined; }
    return { update(k) { c.animSpeed = from + (to - from) * EASE.inOut(k); } };
  },
  /** Freeze bodies (pose and timers stand still). */
  freeze(c, ev) { for (const f of c.bodies(ev.who || 'others')) if (f !== c.attacker) { c.frozen.add(f); c.animated.delete(f); } },
  /** Unfreeze bodies: `animate: true` = animated only (scripted, no AI); otherwise they are left alone. */
  unfreeze(c, ev) { for (const f of c.bodies(ev.who || 'targets')) { c.frozen.delete(f); if (ev.animate !== false) c.animated.add(f); } },
  /** (Re)select targets now (`rule`), replacing them or adding (`add`). */
  targets(c, ev, sys) {
    const t = sys.pickTargets(c, ev.rule || c.def.targeting);
    c.targets = ev.add ? [...new Set([...c.targets, ...t])] : t;
  },
  /** Where the attack lands: `ahead` m in front of the attacker (or a bone of his) - camera subject 'impact'. */
  impact(c, ev) {
    const f = c.attacker;
    if (ev.bone && c.host.boneOf && c.host.boneOf(f, ev.bone, _v)) c.impact.copy(_v);
    else c.impact.set(f.pos.x + Math.sin(f.facing) * (ev.ahead ?? 0), f.pos.y, f.pos.z + Math.cos(f.facing) * (ev.ahead ?? 0));
    if (c.host.groundHeight) c.impact.y = c.host.groundHeight(c.impact.x, c.impact.z);
  },
  /**
   * Damage to the targets (deduplicated). `hits` x `interval` = several scripted impacts; `dps` over `dur`;
   * `schedule` = the hits of `def.schedules[name]` (scheduleHits) on the attacker's animation clock from the
   * marker the event fires at (frame-exact with the move that throws them); with `total` instead of `amount`, that
   * total is shared out over the schedule's blows in whole points (splitTotal: they sum to it exactly, however many
   * blows its rhythm makes). Options: `react` (a reaction pose per blow: the host's react gets the blow - attacker,
   * index, arm - for its direction), `jolt` (m a held body is knocked back), `lethal` (the blow meant to finish: a
   * hold's health floor is lifted first), `release` (also out of the hold's grip: knockback and launches as usual).
   * Every blow that lands is told on the cinematic's bus ('hit').
   */
  damage(c, ev, sys, entry) {
    const evKey = entry ? entry.index : 'x';
    let share = null; // `total` split over a schedule's blows (whole points, summing to it exactly)
    const apply = (hitIndex, amount, h = null) => {
      const list = ev.rule ? sys.pickTargets(c, ev.rule) : c.targets;
      for (const t of list) {
        if (!validTarget(t, c.attacker)) continue;
        const key = `${evKey}:${hitIndex}:${uidOf(t)}`;
        if (c.ledger.has(key)) continue;
        c.ledger.add(key);
        if (ev.lethal || ev.release) t.hpFloor = 0;
        if (ev.release) t.cineHeld = false;
        const r = sys.applyDamage(c, t, amount * damageScale(ev.mods, t), ev) || {};
        if (ev.react && c.host.react && t.alive !== false) c.host.react(t, ev.react, ev, { attacker: c.attacker, i: h ? h.i : typeof hitIndex === 'number' ? hitIndex : 0, arm: h ? h.arm : null, side: h ? h.side ?? 0 : 0, height: h ? h.height ?? 0 : 0.3, heavy: !!ev.heavy });
        c.emit('hit', { target: t, index: hitIndex, i: h ? h.i : 0, arm: h ? h.arm : null, event: ev, jolt: ev.jolt ?? 0, dealt: r.dealt ?? 0, killed: !!r.killed });
      }
    };
    if (ev.schedule) {
      const list = scheduleHits(c.def.schedules && c.def.schedules[ev.schedule]);
      if (ev.total !== undefined) share = splitTotal(ev.total, list.length);
      const at = ev.at && typeof ev.at === 'object' && ev.at.marker !== undefined ? c.markers[ev.at.marker] : undefined;
      const base = at ?? c.anim().time;
      let next = 0;
      const run = () => {
        const A = c.anim();
        // (the move ended early: what is left lands now - a blow is never lost)
        while (next < list.length && (!A.active || A.time >= base + list[next].t - 1e-9)) { apply(next, share ? share[next] : ev.amount ?? 0, list[next]); next++; }
        return next < list.length;
      };
      if (!run()) return undefined;
      return { update: run };
    }
    if (ev.dps && ev.dur > 0) {
      let done = 0, tick = 0; const step = ev.tick || 0.25, total = ev.dps * ev.dur;
      return { update(k) { const want = total * k; while (want - done >= ev.dps * step - 1e-9 && done < total - 1e-9) { done += ev.dps * step; apply(`dot${tick++}`, ev.dps * step); } } };
    }
    const n = ev.hits || 1;
    if (n <= 1 || !(ev.interval > 0)) { apply(0, ev.amount ?? 0); return undefined; }
    let next = 1;
    apply(0, ev.amount ?? 0);
    const t0 = c.t;
    return { update() { while (next < n && c.t - t0 >= next * ev.interval) { apply(next, ev.amount ?? 0); next++; } return next < n; } };
  },
  /** A cinematic hit reaction on the targets (or `who`): 'hurt' | 'stagger' | 'launch' | 'knockdown'. */
  react(c, ev) { for (const f of c.bodies(ev.who || 'targets')) if (c.host.react) c.host.react(f, ev.kind || 'hurt', ev); },
  /**
   * Scripted pull toward the attacker (gravity): every body in `who` (default targets) slides to within
   * `stop` m of him over `dur` s (eased `ease`), on the ground, animated only (its AI stays off).
   */
  attract(c, ev) {
    const list = c.bodies(ev.who || 'targets');
    const H = c.host, a = c.attacker;
    const starts = list.map((f) => ({ f, x: f.pos.x, z: f.pos.z }));
    for (const s of starts) { c.frozen.delete(s.f); c.animated.add(s.f); c.movers.set(s.f, 'attract'); }
    const E = EASE[ev.ease || 'in'];
    return {
      update(k) {
        const e = E(k);
        for (const s of starts) {
          const f = s.f;
          if (c.movers.get(f) !== 'attract') continue;
          const dx = s.x - a.pos.x, dz = s.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
          const stop = (ev.stop ?? 2) + (a.radius || 1) + (f.radius || 0.8);
          const r = d <= stop ? d : d + (stop - d) * e;
          f.pos.x = a.pos.x + (dx / d) * r; f.pos.z = a.pos.z + (dz / d) * r;
          if (H.groundHeight) f.pos.y = H.groundHeight(f.pos.x, f.pos.z) + (ev.lift || 0) * Math.sin(Math.PI * e);
          if (ev.face !== false) f.facing = Math.atan2(a.pos.x - f.pos.x, a.pos.z - f.pos.z);
          if (f.vel) f.vel.set(0, 0, 0);
          if (f.sync) f.sync();
        }
      },
      stop() { for (const s of starts) if (c.movers.get(s.f) === 'attract') c.movers.delete(s.f); },
    };
  },
  /**
   * Scripted ballistic launch of the targets away from the attacker (or `from` 'impact'): `speed` m/s
   * outward, `lift` m/s up, gravity `g`; lands on the ground. Lasts `dur`.
   */
  launch(c, ev) {
    const H = c.host, o = ev.from === 'impact' ? c.impact : c.attacker.pos;
    const bodies = c.bodies(ev.who || 'targets').map((f) => {
      const dx = f.pos.x - o.x, dz = f.pos.z - o.z, d = Math.hypot(dx, dz) || 1;
      c.frozen.delete(f); c.animated.add(f); c.movers.set(f, 'launch');
      return { f, vx: (dx / d) * (ev.speed ?? 10), vz: (dz / d) * (ev.speed ?? 10), vy: ev.lift ?? 8, down: false };
    });
    const g = ev.g ?? 26;
    return {
      update(k, dt, sdt) {
        // per 60 Hz frame (src/js/timestep.js): x 0.6 a frame on the ground, the 60 Hz step's arc in the air; a body
        // sliding on the ground moves as far as the m frames of its slowing slide would have carried it
        const m = frames(sdt), kg = perFrame(0.6, sdt), slide = m === 1 ? 1 : (1 - kg) / (0.4 * m);
        for (const b of bodies) {
          const f = b.f;
          if (c.movers.get(f) !== 'launch') continue;
          b.vy -= g * sdt;
          const s = b.down ? slide : 1;
          f.pos.x += b.vx * sdt * s; f.pos.z += b.vz * sdt * s; f.pos.y += b.vy * sdt;
          if (m !== 1) f.pos.y += gravityLag(g, sdt);
          const gy = H.groundHeight ? H.groundHeight(f.pos.x, f.pos.z) : 0;
          b.down = f.pos.y <= gy;
          if (b.down) { f.pos.y = gy; b.vx *= kg; b.vz *= kg; b.vy = 0; }
          if (f.sync) f.sync();
        }
      },
      stop() { for (const b of bodies) if (c.movers.get(b.f) === 'launch') c.movers.delete(b.f); },
    };
  },
  /**
   * The stand-off: the attacker and its (first) target set apart for a long run-up - `dist` [min, max] x the
   * attacker's height between them (`prefer` first), facing each other - by placeStandoff (inside the arena, on one
   * level, out of walls and scenery, clear of every other body, the run between them open). Meant for the opening
   * cut, which hides the move. The target is left standing still (animated only, its run settled).
   */
  standoff(c, ev, sys) {
    const a = c.attacker, t = c.targets[0];
    if (!t || t === a) return;
    const H = c.host;
    const others = c.bodies('all').filter((f) => f && f !== a && f !== t).map((f) => ({ x: f.pos.x, z: f.pos.z, r: f.radius || 0.8 }));
    const P = placeStandoff(a, t, {
      ground: (x, z) => (H.groundHeight ? H.groundHeight(x, z) : a.pos.y),
      resolve: H.resolve ? (px, pz, nx, nz, r, y) => H.resolve(px, pz, nx, nz, r, y) : null,
      bounds: H.arena ? H.arena() : null,
      others,
    }, ev);
    if (!P) { sys.note('standoff: no room - they stay where they are'); return; }
    c.standoff = P;
    const put = (f, p, facing) => {
      f.pos.set(p.x, H.groundHeight ? H.groundHeight(p.x, p.z) : f.pos.y, p.z);
      f.facing = facing;
      if (f.vel) f.vel.set(0, 0, 0);
      if (f.sync) f.sync();
    };
    const yaw = Math.atan2(P.target.x - P.attacker.x, P.target.z - P.attacker.z);
    put(a, P.attacker, yaw);
    put(t, P.target, yaw + Math.PI);
    // a fighter caught mid-run stands in its stance while it waits (a scripted body: no AI)
    if (typeof t.setState === 'function' && ['run', 'walk', 'dodge', 'land'].includes(t.state)) t.setState('idle');
  },
  /**
   * Hold the targets (`who`) in front of the attacker while he strikes: each is drawn over `ease` s from where it
   * stands to `gap` m from his body (their radii apart), facing him; a body shorter than he is is lifted until its
   * middle is at `lift` x his height (over `liftIn` s: held up by the blows); every blow's `jolt` knocks it back,
   * springing home (`spring`/s). While held it is animated only (no AI), takes damage only (`cineHeld`: no stagger,
   * knockback or invulnerability in between) and cannot die (`hpFloor` = `floor` hp) until a `lethal` blow. Until
   * `free`, a `release` of its id, or the cinematic's end.
   */
  hold(c, ev) {
    const H = c.host, a = c.attacker;
    const st = new Map();
    for (const f of c.bodies(ev.who || 'targets')) {
      if (!f || f === a || f.alive === false) continue;
      c.frozen.delete(f); c.animated.add(f); c.movers.set(f, 'hold');
      f.cineHeld = true; f.hpFloor = ev.floor ?? 1;
      c.held.add(f);
      if (f.vel) f.vel.set(0, 0, 0);
      st.set(f, { x0: f.pos.x, y0: f.pos.y, z0: f.pos.z, t: 0, jolt: 0 });
    }
    if (!st.size) return undefined;
    const off = c.on('hit', (e) => { const s = st.get(e.target); if (s && e.jolt) s.jolt = Math.min(ev.maxJolt ?? 1.2, s.jolt + e.jolt); });
    const E = EASE.outCubic;
    return {
      update(k, dt, sdt) {
        const fx = Math.sin(a.facing), fz = Math.cos(a.facing);
        for (const [f, s] of st) {
          if (c.movers.get(f) !== 'hold') continue;
          s.t += sdt;
          s.jolt *= Math.exp(-(ev.spring ?? 7) * sdt);
          const d = (a.radius || 1) + (f.radius || 0.8) + (ev.gap ?? 0.3) + s.jolt;
          const tx = a.pos.x + fx * d, tz = a.pos.z + fz * d;
          const gy = H.groundHeight ? H.groundHeight(tx, tz) : a.pos.y;
          const up = Math.max(0, (ev.lift ?? 0) * (a.height || 3) - (f.height || 2) * 0.5) * E(Math.min(1, s.t / Math.max(0.01, ev.liftIn ?? 0.5)));
          const e = E(Math.min(1, s.t / Math.max(0.01, ev.ease ?? 0.2)));
          f.pos.x = s.x0 + (tx - s.x0) * e; f.pos.z = s.z0 + (tz - s.z0) * e;
          f.pos.y = s.y0 + (gy - s.y0) * e + up;
          f.facing = Math.atan2(a.pos.x - f.pos.x, a.pos.z - f.pos.z);
          if (f.vel) f.vel.set(0, 0, 0);
          // (a body's own flinch - a boss's recoil - springs back between blows: its update, which eases it, is off)
          if (typeof f.recoil === 'number') f.recoil = Math.max(0, f.recoil - sdt * 3);
          if (f.sync) f.sync();
        }
      },
      stop() { off(); for (const f of st.keys()) if (c.movers.get(f) === 'hold') c.movers.delete(f); },
    };
  },
  /**
   * Give bodies (`who`, default targets) back their own full update for the rest of the cinematic: their physics,
   * their own falls and knockdowns (a VS fighter's launch and ragdoll, a robot's flight, a boss's collapse) carry
   * on from the blow that sent them. Out of any hold. The host's update for them has no AI or input.
   * `launch` {speed, lift}: each is sent flying away from the attacker through its own launch (the host's `launch`:
   * a VS fighter's launch or knockout flight into its ragdoll, a robot's death flight, a boss's fall).
   */
  free(c, ev, sys) {
    for (const f of c.bodies(ev.who || 'targets')) {
      if (!f || f === c.attacker || f.removed) continue;
      c.frozen.delete(f); c.animated.delete(f); c.movers.delete(f);
      if (f.cineT) delete f.cineT;
      if (f.flinch && f.flinch.clear) f.flinch.clear();
      unhold(f);
      c.live.add(f);
      if (ev.launch && c.host.launch) { try { c.host.launch(c.attacker, f, ev.launch); } catch (e) { sys.fail(c, e, 'launch'); } }
    }
  },
  /** A directional jolt of the camera (deg: `x` screen-right, `y` up) and a lens punch (`fov` deg), springing back. */
  kick(c, ev) { c.director.kick(ev.x ?? 0, ev.y ?? 0, ev.fov ?? 0, ev.decay); },
  /** Scripted move of a body (`who`, default attacker) by `by` [right, up, forward] m (his frame) over `dur`. */
  move(c, ev) {
    const [f] = c.bodies(ev.who || 'attacker');
    if (!f) return undefined;
    const x0 = f.pos.x, y0 = f.pos.y, z0 = f.pos.z, yaw = f.facing, [r, u, fw] = ev.by || [0, 0, 0];
    const tx = x0 + Math.sin(yaw) * fw + Math.cos(yaw) * -r, tz = z0 + Math.cos(yaw) * fw - Math.sin(yaw) * -r;
    if (f !== c.attacker) { c.frozen.delete(f); c.animated.add(f); }
    const E = EASE[ev.ease || 'inOut'];
    return { update(k) { const e = E(k); f.pos.set(x0 + (tx - x0) * e, y0 + u * e, z0 + (tz - z0) * e); if (f.sync) f.sync(); } };
  },
  /** An aura on a body (`who`, default attacker): `color`, `rim`, `opacity`, rising over `rise` s. */
  aura(c, ev) {
    const [f] = c.bodies(ev.who || 'attacker');
    const a = f && c.host.aura ? c.host.aura(f, ev) : null;
    if (!a) return undefined;
    let w = 0, out = false, outT = 0;
    const inst = {
      update(k, dt) {
        if (out) { outT += dt; w = Math.max(0, 1 - outT / (ev.fade || 0.4)); } else w = Math.min(1, w + dt / Math.max(0.01, ev.rise ?? 0.5));
        a.set(w * (ev.peak ?? 1), c.t);
        return !(out && w <= 0);
      },
      stop() { a.set(0, c.t); a.dispose(); },
      fadeOut() { out = true; },
    };
    return inst;
  },
  /** A named effect module (registered with registerEffect). */
  fx(c, ev, sys) {
    const make = sys.effects[ev.fx];
    if (!make) { sys.note(`unknown effect ${ev.fx}`); return undefined; }
    return make(c, ev, sys);
  },
  /** A sound from the host's cinematic sound bank. */
  sound(c, ev) { if (c.host.sound) c.host.sound(ev.name, ev); },
  /** Screen overlay: flash / fade / tint / vignette / bars / caption / clear. */
  overlay(c, ev) { if (c.host.overlay) c.host.overlay(ev.kind, ev, c); },
  /** The arena's light: dim / tint / restore. */
  env(c, ev) { if (c.host.env) c.host.env(ev.kind, ev); },
  /** Render a separate cinematic scene from now on (`scene` name), or the arena again ('arena'). */
  scene(c, ev, sys) {
    if (ev.scene === 'arena') { if (c.view && c.view.dispose && ev.dispose !== false) c.view.dispose(); c.view = null; c.director.retarget(c.host.camera); return undefined; }
    const make = sys.scenes[ev.scene];
    if (!make) { sys.note(`unknown scene ${ev.scene}`); return undefined; }
    const v = make(c, ev, sys);
    if (!v) return undefined;
    if (c.view && c.view !== v && c.view.dispose) c.view.dispose();
    c.view = v;
    c.director.retarget(v.camera);
    return undefined;
  },
  /** A phase of the separate scene being rendered (its module's `cue(name, ev)`, e.g. the planet's 'crack'). */
  cue(c, ev, sys) {
    if (!c.view || !c.view.cue) { sys.note(`cue ${ev.cue} without a scene`); return undefined; }
    return c.view.cue(ev.cue, ev) || undefined;
  },
  /** Warm a scene up ahead of time (textures, shaders) so its cut is instant. */
  preload(c, ev, sys) { const s = sys.scenes[ev.scene]; if (s && s.preload) s.preload(c, ev, sys); },
  /** Apply the ultimate's outcome now (defeats, the match result) - it is guaranteed anyway. */
  outcome(c, ev, sys) { sys.applyOutcome(c); },
  /** End the cinematic now (gameplay restored, or the special presentation takes over). */
  end(c) { c.ending = true; },
  /** Let a running effect (the event with id `ref`) fade out now instead of at the cinematic's end. */
  release(c, ev) {
    const inst = c.named[ev.ref];
    if (!inst) return;
    if (inst.fadeOut) inst.fadeOut(ev);
    else if (inst.stop) { inst.stop(); const i = c.persist.indexOf(inst); if (i >= 0) c.persist.splice(i, 1); }
  },
  /** Escape hatch: a host hook by name. */
  call(c, ev) { if (c.host.hooks && c.host.hooks[ev.hook]) return c.host.hooks[ev.hook](c, ev) || undefined; return undefined; },
};

/** The framework: one per game (both modes share it; one cinematic at a time). */
export class UltimateSystem {
  /**
   * @param {Object<string,object>} defs CONFIG.ultimates (entries starting with '_' are templates, not registered)
   * @param {{rng?:()=>number, maxErrors?:number}} [opts]
   */
  constructor(defs = {}, opts = {}) {
    this.rng = opts.rng || Math.random;
    this.maxErrors = opts.maxErrors ?? 3;
    this.defs = {};
    this.handlers = { ...HANDLERS };
    this.effects = {};
    this.scenes = {};
    this.presentations = {};
    this.predicates = { ...PREDICATES };
    this.cleanups = [];
    this.host = null;
    this.cine = null;
    this.after = null;
    this.log = [];
    this.stats = { activations: 0, refused: 0, completed: 0, aborted: 0, errors: 0, emergencies: 0, results: 0 };
    for (const [id, d] of Object.entries(defs || {})) if (!id.startsWith('_') && d && d.enabled !== false) this.register({ id, ...d });
  }

  /** Add (or replace) an ultimate definition. */
  register(def) { this.defs[def.id] = def; return def; }
  /** Remove one (the internal test configuration is registered only by the test harness). */
  unregister(id) { delete this.defs[id]; }
  /** Event type handlers, effect modules, cinematic scenes, result presentations. */
  registerHandler(type, fn) { this.handlers[type] = fn; }
  registerEffect(name, fn) { this.effects[name] = fn; }
  registerScene(name, fn) { this.scenes[name] = fn; }
  registerPresentation(name, fn) { this.presentations[name] = fn; }
  /** Called whenever a cinematic's arena effects must be gone (its end, an abort, a released presentation). */
  addCleanup(fn) { this.cleanups.push(fn); }
  runCleanups() { for (const fn of this.cleanups) { try { fn(); } catch (e) { this.fail(null, e, 'cleanup'); } } }
  /** The game mode now running (its host). */
  setHost(host) { if (this.host !== host && (this.cine || this.after)) this.abort('host changed'); this.host = host; }

  /** A cinematic is playing (it owns the suspension, the camera and the frame). */
  get active() { return !!this.cine; }
  /** The frame belongs to the framework: a cinematic, or a special outcome's presentation after it. */
  get running() { return !!(this.cine || this.after); }
  /** The id of the ultimate playing. */
  get current() { return this.cine ? this.cine.id : null; }
  /** Whether `f` is the attacker of the playing cinematic. */
  owns(f) { return !!this.cine && this.cine.attacker === f; }
  /** Whether `f` is frozen. */
  isFrozen(f) { return !!this.cine && this.cine.frozen.has(f); }
  /** Whether `f`'s own move hits must be ignored (the framework applies the ultimate's damage itself). */
  suppressHits(f) { return !!this.cine && this.cine.attacker === f && !this.cine.applying; }
  /** Knockouts must not be presented now (they are queued until the sequence is over). */
  get defersResults() { return this.running; }

  note(msg) { this.log.push({ t: this.cine ? this.cine.t : 0, msg }); if (this.log.length > 60) this.log.shift(); }

  /** The definitions a fighter could use (its character, its weapon). */
  available(f) { return Object.values(this.defs).filter((d) => this.check(f, d.id, { dry: true }).ok); }

  /**
   * Whether fighter `f` may activate ultimate `id` now.
   * @returns {{ok:boolean, reason:string|null}}
   */
  check(f, id, opts = {}) {
    const def = this.defs[id];
    if (!def) return { ok: false, reason: 'unknown' };
    if (!f || f.alive === false) return { ok: false, reason: 'dead' };
    const chars = Array.isArray(def.character) ? def.character : [def.character];
    if (def.character && !chars.includes(f.kind)) return { ok: false, reason: 'character' };
    if (def.weapon === 'none' && f.weapon) return { ok: false, reason: 'weapon' };
    if (def.weapon && def.weapon !== 'none' && !(f.weapon && f.weapon.def && f.weapon.def.id === def.weapon)) return { ok: false, reason: 'weapon' };
    if (def.stance) {
      const st = typeof f.stanceName === 'function' ? f.stanceName() : f.stance;
      if (st !== def.stance) return { ok: false, reason: 'stance' };
    }
    if (opts.dry) return { ok: true, reason: null };
    if (this.cine || this.after) return { ok: false, reason: 'busy' };
    if (!this.host) return { ok: false, reason: 'no host' };
    if (this.host.busy && this.host.busy()) return { ok: false, reason: 'scene' };
    const A = def.activation || {};
    if (A.cost > 0 && (f[A.resource || 'meter'] || 0) < A.cost) return { ok: false, reason: 'energy' };
    if (f.cool && f.cool['ult:' + id] > 0) return { ok: false, reason: 'cooldown' };
    for (const p of A.requires || []) { const fn = this.predicates[p]; if (fn && !fn(f)) return { ok: false, reason: p }; }
    if (A.range > 0) {
      const t = selectTargets({ mode: 'nearest', radius: A.range }, f, this.host.opponentsOf(f));
      if (!t.length) return { ok: false, reason: 'range' };
    }
    return { ok: true, reason: null };
  }

  /**
   * A fighter able to use ultimates entered play: warm up the separate scenes they will cut to (textures,
   * shaders) now, so their cut is instant. Returns the scene names prepared.
   */
  prepare(f) {
    const done = [];
    for (const d of Object.values(this.defs)) {
      if (!this.check(f, d.id, { dry: true }).ok) continue;
      for (const ev of d.timeline || []) {
        const s = (ev.type === 'scene' || ev.type === 'preload') && this.scenes[ev.scene];
        if (s && s.preload && !done.includes(ev.scene)) { try { s.preload(null, ev, this); done.push(ev.scene); } catch (e) { this.fail(null, e, 'prepare'); } }
      }
    }
    return done;
  }

  /** The targets a rule picks for a cinematic (its attacker's opponents). */
  pickTargets(c, rule) {
    return selectTargets(rule || { mode: 'opponents' }, c.attacker, c.host.opponentsOf(c.attacker));
  }

  /**
   * Activate ultimate `id` for fighter `f` (player or CPU). Once this returns true the sequence plays
   * through to its end: nothing in ordinary combat can skip or interrupt it.
   */
  activate(f, id, opts = {}) {
    const chk = this.check(f, id, opts);
    if (!chk.ok) { this.stats.refused++; this.lastRefusal = chk.reason; return false; }
    const def = this.defs[id];
    const c = new Cinematic(this, def, f, opts);
    const A = def.activation || {};
    // targets locked now (or later by a `targets` event)
    const T = def.targeting || { mode: 'opponents' };
    if (T.lock !== 'event') c.targets = this.pickTargets(c, T);
    // the attack is about to connect: the mode may answer it instead (nothing is paid then)
    if (this.host.connect) {
      let ok = true;
      try { ok = this.host.connect(f, c.targets, def) !== false; } catch (e) { this.fail(null, e, 'connect'); }
      if (!ok) { this.stats.refused++; this.lastRefusal = 'answered'; this.note(`${id}: answered by the mode`); return false; }
    }
    // the price and the cooldown are paid now (they stay paid, whatever happens next)
    if (A.cost > 0) f[A.resource || 'meter'] = Math.max(0, (f[A.resource || 'meter'] || 0) - A.cost);
    if (A.cooldown > 0) { f.cool = f.cool || {}; f.cool['ult:' + id] = A.cooldown; }
    // markers on the attacker's animation clock (numbers, or '@path' into his config)
    const M = (def.animation && def.animation.markers) || {};
    c.markers = {};
    for (const [k, v] of Object.entries(M)) { const n = typeof v === 'string' ? cfgPath(f.cfg, v) : v; if (typeof n === 'number') c.markers[k] = n; }
    c.timeline = new CinematicTimeline(def.timeline || [], { markers: c.markers, stallAfter: def.stallAfter ?? 1.5 });
    this.cine = c;
    this.stats.activations++;
    // the suspension: everyone else frozen (or the configured set), the mode's HUD / controls / timers off
    const S = def.suspension || {};
    const freeze = S.freeze ?? 'others';
    if (freeze !== 'none') for (const b of c.bodies(freeze)) if (b !== f) c.frozen.add(b);
    for (const role of S.animate || []) for (const b of c.bodies(role)) { c.frozen.delete(b); c.animated.add(b); }
    // (`settle`: the animated bodies stop where they are - a body caught mid-run poses its stance, not a run in place)
    if (S.settle) for (const b of c.animated) if (b.vel) { b.vel.x = 0; b.vel.z = 0; }
    f.ultimate = c;
    f.invuln = Math.max(f.invuln || 0, 999); // untouchable while it plays
    c.director.begin(this.host.camera);
    try { this.host.suspend(true, S, c); } catch (e) { this.fail(c, e, 'suspend'); }
    // the attacker's move: its own method (his state machine plays the clip untouched) or the generic clip state
    const AN = def.animation || {};
    try {
      const w = this.host.world ? this.host.world(f) : f.world;
      if (AN.begin && typeof f[AN.begin] === 'function') f[AN.begin](w, def);
      else if (AN.clip && typeof f.beginUltimate === 'function') f.beginUltimate(def, w);
    } catch (e) { this.fail(c, e, 'animation'); }
    this.note(`activate ${id} by ${f.kind}`);
    return true;
  }

  /** A fighter-side signal while its cinematic plays (e.g. 'impact' from its move code): reaches that marker now. */
  signal(f, name) {
    const c = this.cine;
    if (!c || c.attacker !== f) return false;
    if (c.timeline.markerAt[name] === undefined) c.timeline.markerAt[name] = c.timeline.t;
    return true;
  }

  /** Apply damage through the host (ordinary hit suppression lifted for the call). */
  applyDamage(c, target, amount, ev) {
    c.applying = true;
    try {
      const r = this.host.damage(c.attacker, target, amount, ev) || {};
      c.hits++;
      if (r.killed && !c.kills.includes(target)) c.kills.push(target);
      return r;
    } catch (e) { this.fail(c, e, 'damage'); return { dealt: 0, killed: false }; } finally { c.applying = false; }
  }

  /** The outcome's defeats and the match result (once). Guaranteed outcomes also run at the end / on failure. */
  applyOutcome(c) {
    if (c.outcomeApplied) return c.result;
    c.outcomeApplied = true;
    const O = c.def.outcome || { type: 'standard' };
    if (O.defeat) {
      const list = O.defeat === 'opponents' ? c.bodies('opponents') : c.targets;
      for (const t of list) {
        if (!t || t.alive === false) { if (t && !c.kills.includes(t)) c.kills.push(t); continue; }
        let ok = false;
        try { ok = this.host.defeat(c.attacker, t, O); } catch (e) { this.fail(c, e, 'defeat'); }
        if (ok && !c.kills.includes(t)) c.kills.push(t);
      }
    }
    if (O.endMatch && !c.result) {
      c.result = { winner: c.attacker, losers: c.kills.slice(), ultimate: c.id, presentation: O.presentation || null };
      this.stats.results++;
      try { this.host.endMatch(c.result); } catch (e) { this.fail(c, e, 'endMatch'); }
    }
    return c.result;
  }

  /** A handler / effect / host call threw: noted; enough of them end the cinematic safely. */
  fail(c, err, where) {
    this.stats.errors++;
    if (c) c.errors++;
    this.note(`error in ${where}: ${err && err.message ? err.message : err}`);
    if (typeof console !== 'undefined' && console.warn) console.warn('[ultimate]', where, err);
  }

  /** Start one timeline entry's handler. */
  startEvent(c, entry) {
    const h = this.handlers[entry.ev.type];
    if (!h) { this.note(`unknown event ${entry.ev.type}`); return; }
    try {
      const inst = h(c, entry.ev, this, entry);
      if (!inst) return;
      if (entry.ev.id) c.named[entry.ev.id] = inst;
      if (entry.ev.dur > 0) entry.inst = inst;
      else c.persist.push(inst);
    } catch (e) { this.fail(c, e, `event ${entry.ev.type}`); }
  }

  /**
   * One frame (real `dt` seconds) of whatever the framework runs: the cinematic (attacker and animated
   * bodies, scripted movement, timeline, effects, camera, environment), or a special outcome's
   * presentation afterwards. The game mode calls this instead of its own step while `running`.
   */
  step(dt) {
    if (this.cine) return this.stepCinematic(dt);
    if (this.after) return this.stepAfter(dt);
    return false;
  }

  stepCinematic(dt) {
    const c = this.cine, H = this.host;
    try {
      c.t += dt;
      // 1. the sequence's own (real) clock: events due by now start (a hit-stop or a speed change at once)
      const r = c.timeline.step(dt, c.anim());
      for (const e of r.started) this.startEvent(c, e);
      // 2. the world clock: the attacker plays his move (his own update, no input); animated bodies pose only
      const sdt = dt * c.scale();
      c.wt += sdt;
      // (the bodies' per-frame rules count real frames through the world clock's hit-stops and slow motion: timestep.js)
      const adt = sdt * c.animSpeed;
      setFrameClock(adt, dt);
      if (!c.attacker.removed) H.updateCharacter(c.attacker, adt);
      setFrameClock(sdt, dt);
      for (const f of c.animated) if (!f.removed && !c.frozen.has(f)) H.animateOnly(f, sdt);
      for (const f of c.live) if (!f.removed) H.updateCharacter(f, sdt);
      // 3. markers his clock crossed in this very frame fire now (frame-exact synchronisation)
      for (const e of c.timeline.fire(c.anim())) this.startEvent(c, e);
      // 4. running events and effects
      for (const e of r.updated) this.updateInst(c, e.inst, e.k, dt, sdt);
      for (const e of r.ended) { this.updateInst(c, e.inst, 1, dt, sdt); this.stopInst(c, e.inst); e.inst = null; }
      for (let i = c.persist.length - 1; i >= 0; i--) {
        const inst = c.persist[i];
        if (inst.update && this.updateInst(c, inst, null, dt, sdt) === false) { this.stopInst(c, inst); c.persist.splice(i, 1); }
      }
      if (c.view && c.view.update) c.view.update(dt, sdt);
      c.director.update(dt, c.frameCtx);
      if (!c.view) H.updateEnvironment(sdt, dt);
      if (H.tick) H.tick(dt);
      if (c.ending || c.timeline.done) return this.finish(c);
      if (c.t > (c.def.maxDuration ?? 25)) { this.note('watchdog: over its maximum duration'); return this.finish(c, 'timeout'); }
      if (c.errors >= this.maxErrors) { this.note('too many errors'); return this.finish(c, 'errors'); }
    } catch (e) {
      this.fail(c, e, 'step');
      if (c.errors >= this.maxErrors) return this.finish(c, 'errors');
    }
    return true;
  }

  updateInst(c, inst, k, dt, sdt) {
    if (!inst || !inst.update) return undefined;
    try { return inst.update(k, dt, sdt); } catch (e) { this.fail(c, e, 'update'); return false; }
  }
  stopInst(c, inst) {
    if (!inst || !inst.stop) return;
    try { inst.stop(); } catch (e) { this.fail(c, e, 'stop'); }
  }

  /** Stop everything the cinematic started (effects, movers, scripted bodies). */
  teardown(c) {
    for (const e of c.timeline ? c.timeline.events : []) { if (e.inst) { this.stopInst(c, e.inst); e.inst = null; } e.running = false; }
    for (const inst of c.persist) this.stopInst(c, inst);
    c.persist.length = 0;
    c.movers.clear();
    for (const b of c.held) unhold(b);
    c.held.clear();
    c.director.end();
    this.runCleanups();
    const f = c.attacker;
    if (f.ultimate === c) f.ultimate = null;
    f.invuln = Math.min(f.invuln || 0, c.def.recoverInvuln ?? 0.5);
  }

  /**
   * The cinematic is over (its `end` event, its timeline done, the watchdog, or repeated errors). Its
   * guaranteed outcome is applied if it was not yet; then either gameplay is restored or a special
   * outcome's presentation takes over. `why`: null (normal) | 'timeout' | 'errors'.
   */
  finish(c, why = null) {
    if (this.cine !== c) return false;
    if (why) this.stats.emergencies++;
    const O = c.def.outcome || { type: 'standard' };
    if ((O.type === 'special' || O.type === 'finishing' || O.endMatch) && !c.outcomeApplied) this.applyOutcome(c);
    this.teardown(c);
    this.cine = null;
    this.stats.completed++;
    const H = this.host;
    const pres = O.presentation && c.result ? O.presentation : null;
    if (pres) {
      // a special outcome: the separate scene (if any) stays on screen under the result presentation; the
      // arena's gameplay never resumes. The mode is told to show its result screen (navigation).
      let p = null;
      try { p = this.presentations[pres] ? this.presentations[pres](c, c.result, this) : null; } catch (e) { this.fail(null, e, 'presentation'); }
      this.after = { cine: c, view: c.view, pres: p, t: 0 };
      frozenRelease(c);
      try { H.suspend(false, c.def.suspension || {}, c, { keepHud: true }); } catch (e) { this.fail(null, e, 'unsuspend'); }
      try { H.present(c.result, p); } catch (e) { this.fail(null, e, 'present'); }
      return false;
    }
    // gameplay back: everyone unfrozen, HUD / lock-on / inputs / timers / sounds, the camera blended home
    if (c.view && c.view.dispose) { try { c.view.dispose(); } catch (e) { this.fail(null, e, 'dispose'); } }
    c.view = null;
    frozenRelease(c);
    try { if (H.overlay) H.overlay('clear', {}); if (H.env) H.env('restore', {}); } catch (e) { this.fail(null, e, 'overlay'); }
    try { H.suspend(false, c.def.suspension || {}, c); } catch (e) { this.fail(null, e, 'unsuspend'); }
    try { H.restore(c); } catch (e) { this.fail(null, e, 'restore'); }
    try { if (H.afterRestore) H.afterRestore(c); } catch (e) { this.fail(null, e, 'afterRestore'); }
    return false;
  }

  stepAfter(dt) {
    const A = this.after;
    A.t += dt;
    try {
      if (A.view && A.view.update) A.view.update(dt, dt);
      if (A.pres && A.pres.update) A.pres.update(dt);
      if (this.host && this.host.tick) this.host.tick(dt);
    } catch (e) { this.fail(null, e, 'after'); }
    return true;
  }

  /** The scene to render instead of the arena, if any: {scene, camera}. */
  view() {
    const v = (this.cine && this.cine.view) || (this.after && this.after.view);
    return v && v.scene && v.camera ? v : null;
  }

  /** Extra passes after the frame is rendered (an effect's screen-space pass). */
  postRender(renderer) {
    const c = this.cine;
    if (!c) return;
    for (const inst of c.persist) if (inst.postRender) { try { inst.postRender(renderer); } catch (e) { this.fail(c, e, 'postRender'); } }
    for (const e of c.timeline.events) if (e.inst && e.inst.postRender) { try { e.inst.postRender(renderer); } catch (er) { this.fail(c, er, 'postRender'); } }
  }

  /** A special outcome's presentation is dismissed (rematch, menus): its scene and screen are released. */
  release() {
    const A = this.after;
    this.after = null;
    if (!A) return false;
    this.runCleanups();
    try { if (A.pres && A.pres.dispose) A.pres.dispose(); } catch (e) { this.fail(null, e, 'release'); }
    try { if (A.view && A.view.dispose) A.view.dispose(); } catch (e) { this.fail(null, e, 'release'); }
    try { if (this.host && this.host.overlay) this.host.overlay('clear', {}); if (this.host && this.host.env) this.host.env('restore', {}); } catch (e) { this.fail(null, e, 'release'); }
    try { if (this.host) this.host.suspend(false, (A.cine && A.cine.def.suspension) || {}, A.cine, { released: true }); } catch (e) { this.fail(null, e, 'release'); }
    return true;
  }

  /**
   * Emergency / forced cleanup (the match restarted, the player left for a menu, the mode changed): the
   * cinematic stops where it is, nothing is presented, nothing stays frozen or taken. Not a skip: the
   * game itself is tearing the scene down.
   */
  abort(reason = 'abort') {
    const c = this.cine;
    if (c) {
      this.note(`abort: ${reason}`);
      this.stats.aborted++;
      this.teardown(c);
      this.cine = null;
      if (c.view && c.view.dispose) { try { c.view.dispose(); } catch (e) { this.fail(null, e, 'abort'); } }
      c.view = null;
      frozenRelease(c);
      const H = this.host;
      try { if (H && H.overlay) H.overlay('clear', {}); if (H && H.env) H.env('restore', {}); } catch (e) { this.fail(null, e, 'abort'); }
      try { if (H) H.suspend(false, c.def.suspension || {}, c, { aborted: true }); } catch (e) { this.fail(null, e, 'abort'); }
    }
    this.release();
    return !!c;
  }
}

/** Nobody stays frozen or scripted (nor keeps a cinematic reaction pose). */
function frozenRelease(c) {
  for (const f of c.animated) { if (f && f.cineT) delete f.cineT; if (f && f.flinch && f.flinch.clear) f.flinch.clear(); }
  c.frozen.clear();
  c.animated.clear();
  c.movers.clear();
  c.live.clear();
}

/** A held body given back: its health may fall to zero again, blows treat it as usual. */
function unhold(f) {
  if (!f) return;
  delete f.hpFloor;
  delete f.cineHeld;
}
