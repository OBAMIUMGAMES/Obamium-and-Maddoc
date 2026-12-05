// Ultimate framework test fixtures: plain bodies, a recording host (the interface vsMode.js / main.js
// implement), and helpers to run a cinematic frame by frame.
import * as THREE from 'three';
import { UltimateSystem } from '../../../src/js/ultimate/ultimateSystem.js';

export const dt = 1 / 60;

/** A deterministic random source. */
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * A body the framework can drive: position, facing, size, a move with a clip clock (`clipT`) that its
 * `update` advances while in `moveState`, counters of how often it was updated / posed.
 */
export function body(kind, x = 0, z = 0, o = {}) {
  const b = {
    kind, pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), facing: o.facing ?? 0, height: o.height ?? 3,
    radius: o.radius ?? 0.8, alive: true, state: 'idle', clipT: 0, hp: o.hp ?? 100, maxHp: o.hp ?? 100,
    meter: o.meter ?? 0, cool: {}, invuln: 0, boss: !!o.boss, weapon: o.weapon ? { def: { id: o.weapon } } : null,
    updates: 0, poses: 0, syncs: 0, moveEnd: o.moveEnd ?? 3, moveSpeed: o.moveSpeed ?? 1, cfg: o.cfg || { special: { chargeFrom: 0.4, impact: 1.78, end: 3.0 } },
    stance: o.stance,
    update(d) {
      this.updates++;
      for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - d);
      if (this.state === 'move') { this.clipT += d * this.moveSpeed; if (this.clipT >= this.moveEnd) this.state = 'idle'; }
    },
    sync() { this.syncs++; },
    beginMove() { this.state = 'move'; this.clipT = 0; },
  };
  return b;
}

/**
 * A recording host: `bodies` in play, `side(b)` = its team. Every call the framework makes is logged in
 * `host.calls` ([name, ...args]); damage lowers hp (killed at 0), defeat zeroes it.
 */
export function recordingHost(bodies, opts = {}) {
  const calls = [];
  const rec = (name, ...a) => calls.push([name, ...a]);
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 1000);
  camera.position.set(0, 5, -12); camera.lookAt(0, 1, 0);
  const side = opts.side || ((b) => (b === bodies[0] ? 0 : 1));
  const host = {
    kind: 'test', camera, calls, suspended: false, hud: true, results: [], presented: [],
    busyFlag: false,
    characters: () => bodies.filter((b) => !b.removed),
    opponentsOf: (f) => bodies.filter((b) => b !== f && side(b) !== side(f) && !b.removed),
    world: () => ({ host }),
    updateCharacter(f, d) { rec('update', f.kind, d); f.update(d); },
    animateOnly(f, d) { rec('animate', f.kind, d); f.poses++; },
    updateEnvironment(sdt) { rec('env-update', sdt); },
    suspend(on, spec, cine, o = {}) { rec('suspend', on, o); host.suspended = on; host.hud = !on || spec.hud !== false ? !on || spec.hud !== false : false; if (!on && !o.keepHud) host.hud = true; },
    damage(a, t, amount, ev) { rec('damage', t.kind, amount, !!(ev && ev.blockable)); t.hp -= amount; if (t.hp <= 0) { t.hp = 0; t.alive = false; return { dealt: amount, killed: true }; } return { dealt: amount, killed: false }; },
    defeat(a, t) { rec('defeat', t.kind); if (!t.alive) return false; t.hp = 0; t.alive = false; return true; },
    endMatch(r) { rec('endMatch', r.winner.kind); host.results.push(r); },
    present(r, p) { rec('present', r.ultimate, !!p); host.presented.push(r); },
    restore(c) { rec('restore', c.id); },
    afterRestore(c) { rec('afterRestore', c.kills.length); },
    overlay(kind, p) { rec('overlay', kind, p && p.on); },
    env(kind) { rec('envc', kind); },
    sound(name) { rec('sound', name); },
    react(f, kind) { rec('react', f.kind, kind); },
    aura(f) { rec('aura', f.kind); return { set(w) { rec('aura-set', w); }, dispose() { rec('aura-off'); } }; },
    arena: () => ({ x: 0, y: 0, z: 0, radius: 30, top: 6 }),
    floor: () => 0.5,
    groundHeight: () => 0,
    busy: () => host.busyFlag,
  };
  return host;
}

/** A system with a host already set; `defs` an object of definitions (ids from the keys). */
export function system(defs, host, opts = {}) {
  const sys = new UltimateSystem(defs, { rng: seeded(7), ...opts });
  sys.setHost(host);
  return sys;
}

/** Run frames until `cond()` or `max` s; returns the frames run. */
export function runUntil(sys, cond, max = 30, onFrame = null) {
  let n = 0;
  for (let t = 0; t < max; t += dt) { if (cond()) return n; sys.step(dt); n++; if (onFrame) onFrame(n); }
  return cond() ? n : Infinity;
}

/** A minimal ultimate: the attacker's 'move' (beginMove, clipT, 'move' state), damage at its impact, an end. */
export function basicDef(over = {}) {
  return {
    id: 'basic', name: 'BASIC', character: 'hero',
    activation: { cost: 50, cooldown: 10, requires: ['alive'] },
    animation: { begin: 'beginMove', state: 'move', clock: 'clipT', markers: { impact: 1.0, end: 2.0 } },
    targeting: { mode: 'opponents' },
    suspension: { freeze: 'others', hud: false, lockOn: false, inputs: false, timers: false },
    outcome: { type: 'standard' },
    maxDuration: 10,
    timeline: [
      { at: 0, type: 'shot', subject: 'attacker', view: 'front', pitch: -10, fit: 0.7, dur: 1, blend: 0.3 },
      { id: 'hit', at: { marker: 'impact' }, type: 'damage', amount: 40, mods: { boss: 0.5 } },
      { at: { animEnd: true, offset: 0.2 }, type: 'end' },
    ],
    ...over,
  };
}
