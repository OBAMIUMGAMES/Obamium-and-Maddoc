// DREADNOUGHT armed with the GREATSWORD (src/js/dreadnought.js, CONFIG.dreadnought.sword, design/greatsword-moveset.md):
// equipping keeps his health and meter; no grab while armed; SWORD taps = the three-hit combo (queue windows, chain
// points, no mashing, no fourth hit, the light cooldown after a string), SWORD held = CATACLYSM SLAM (the ground
// shockwave by distance, launches in its core); KICK = WARLORD'S REJECTION (the cut, then the kick that launches only
// whom it meets); DODGE with the stick = the roll (its evasion window, its travel, never from hitstun), without = the
// BLOCK; the blade (or the leg) is swept frame by frame (once per enemy per blow; a still blade never hurts); the
// stances ease; INSATIABLE DOMINION multiplies sword damage; no runtime IK once the moveset's clip has blended in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { fakeDreadnought, fakeGreatsword, arm, dt } from '../vs/fixture.mjs';
import { SweepStrike } from '../../../src/js/weapons.js';

const C = CONFIG.dreadnought, S = C.sword, DEF = CONFIG.weapons.greatsword;
const secs = (s) => Math.round(s / dt);
const idle = { moveX: 0, moveY: 0, camDX: 0, punch: false, kick: false, grab: false, jump: false, dodge: false, special: false, punchHeld: false };
const noop = () => {};

/** A standing enemy (a Bohrok-sized body) at (x, z), ready to be hit. */
function enemy(x, z, h = 1.74) {
  return { pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), radius: 0.62, height: h, hp: 60, maxHp: 60, alive: true, targetable: true, state: 'idle', hits: 0, onGround: true, facing: 0, groundY: 0,
    root: { rotation: { x: 0 } },
    center(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }, altitude: () => 0, update() {}, sync() {},
    grabbedBy(h) { this.state = 'grabbed'; this.holder = h; this.targetable = false; }, release() { this.state = 'idle'; this.holder = null; this.targetable = true; },
    thrownBy() { this.state = 'thrown'; this.holder = null; this.targetable = false; } };
}
/** A world whose hits are logged. */
function makeWorld(player) {
  const log = { hits: [], weapon: [], rage: [] };
  const world = {
    cfg: CONFIG, player, enemies: [], log,
    fx: new Proxy({}, { get: () => noop }), audio: new Proxy({}, { get: () => noop }),
    map: { groundHeight: () => 0, resolve: (px, pz, nx, nz) => [nx, nz], waypoint: (f, t) => t, sameLevel: () => true, snapDown: 0.3, cameraFloor: () => 0 },
    shake: noop, hitStop: noop, onCombo: noop, onPlayerHurt: noop, onPlayerDead: noop, attackersActive: () => 0, onSpecial: noop, onPlayerHeal: noop,
    onRage: (on) => log.rage.push(on), onWeapon: (f, w) => log.weapon.push(w ? w.def.id : null), cinematic: () => false,
    hitEnemy(e, dmg, dx, dz, knock, lift, stun, heavy, opts) { log.hits.push({ e, dmg, dx, dz, knock, lift, heavy, forceLaunch: !!(opts && opts.forceLaunch) }); e.hits++; e.hp -= dmg; if (e.hp <= 0) e.alive = false; return !e.alive; },
  };
  return world;
}
function setup(armed = true) {
  const f = fakeDreadnought();
  const world = makeWorld(f);
  f.facing = 0; // facing +Z
  if (armed) arm(f);
  return { f, world };
}
/** Run `frames` ticks; `inp` pressed on the first, `held` throughout. Returns the states seen. */
function run(f, world, frames, inp = {}, held = {}) {
  const states = [];
  for (let i = 0; i < frames; i++) { f.update(dt, { ...idle, ...held, ...(i === 0 ? inp : {}) }, Math.PI, world); states.push(f.state); }
  return states;
}

test('equipping keeps health, meter and cooldowns; the HUD is told; unequipping hands the weapon back; a new fighter is unarmed', () => {
  const { f, world } = setup(false);
  assert.ok(!f.armed && f.weapon === null);
  f.hp = 420; f.meter = 55;
  run(f, world, 2);
  f.cool.kick = 0.9;
  const w = fakeGreatsword(f);
  f.equipWeapon(w, { grip: 'rest', immediate: true });
  assert.ok(f.armed && f.weapon === w && w.attached && w.socket.parent === f.inst.bones.RightHand);
  assert.equal(f.hp, 420); assert.equal(f.meter, 55); assert.equal(f.cool.kick, 0.9);
  assert.deepEqual(world.log.weapon, ['greatsword']);
  assert.equal(f.unequipWeapon(), w);
  assert.ok(!f.armed && !w.attached);
  assert.deepEqual(world.log.weapon, ['greatsword', null]);
  assert.equal(f.cooldownFrac('grab'), 0, 'his own moveset again');
});

test('no grab while armed: the press is dropped, canAttack refuses, nothing is ever held; unarmed he still grabs', () => {
  const { f, world } = setup(true);
  world.enemies.push(enemy(0, 2.4));
  assert.ok(!f.canAttack('grab'));
  assert.deepEqual(f.armedMoves, { grab: false, dodge: true, block: true });
  const st = run(f, world, secs(2), { grab: true });
  assert.ok(!st.includes('grab'), 'never the grab state');
  assert.equal(f.held, null);
  const u = setup(false);
  u.world.enemies.push(enemy(0, 2.4));
  assert.ok(u.f.canAttack('grab') && u.f.armedMoves === null);
  assert.ok(run(u.f, u.world, secs(1), { grab: true }).includes('grab'), 'unarmed: the grab');
});

/** Frames until the predicate holds (or `max`), pressing nothing. */
function until(f, world, pred, max = 400, held = {}) { let n = 0; while (!pred() && n++ < max) run(f, world, 1, {}, held); return n; }

test('SWORD tapped: the combo\'s sweep, one hit per press (no chain without a second press); held: CATACLYSM SLAM, never a sweep first', () => {
  const { f, world } = setup(true);
  const H0 = S.combo.hits[0], real = H0.end / (H0.speed ?? 1); // (each move plays at its capture's speed)
  const st = run(f, world, secs(real + 0.3), { punch: true });
  assert.equal(st[0], 'combo');
  assert.equal(f.comboIdx, 0, 'the first hit only');
  assert.ok(st.filter((s) => s === 'combo').length >= secs(real) - 2, 'the sweep played to its end');
  assert.equal(f.state, 'idle');
  const h = setup(true);
  const hs = run(h.f, h.world, secs(2.4), { punch: true, punchHeld: true }, { punchHeld: true });
  assert.ok(hs.includes('charge') && hs.includes('cataclysm'), 'held: the plant, then the slam');
  assert.ok(!hs.includes('combo'), 'no cleave before the slam');
  const charge = hs.filter((s) => s === 'charge').length;
  assert.ok(Math.abs(charge - secs(S.slam.hold)) <= 2, `committed after ${charge} frames of holding`);
  // let go before it commits: the cleave instead
  const r = setup(true);
  const rs = run(r.f, r.world, secs(0.2), { punch: true, punchHeld: true }, { punchHeld: true }).concat(run(r.f, r.world, secs(0.3)));
  assert.ok(rs.includes('charge') && rs.includes('combo') && !rs.includes('cataclysm'), 'released early: the cleave');
});

test('the combo chains on a press inside the queue window, at the chain pose; early presses are dropped; three hits at most, then the light cooldown', () => {
  const H = S.combo.hits;
  const { f, world } = setup(true);
  run(f, world, 1, { punch: true });
  // a press too early (before the queue window) is dropped: no chain
  run(f, world, 1, { punch: true });
  assert.ok(f.clipT < H[0].queue[0]);
  assert.ok(!f.comboQueued, 'an early press is not remembered');
  let furthest = 0;
  until(f, world, () => { furthest = Math.max(furthest, f.comboIdx); return f.state !== 'combo'; });
  assert.equal(furthest, 0, 'an early press never chains');
  assert.equal(f.state, 'idle');
  assert.ok(f.cool.punch > 0, 'the string is over: the light cooldown');
  run(f, world, secs(S.cooldowns.punch + 0.05));
  // presses inside the windows: the cleave, the reverse diagonal, the finisher - each starting at its chain point
  run(f, world, 1, { punch: true });
  until(f, world, () => f.clipT >= (H[0].queue[0] + H[0].chain) / 2);
  run(f, world, 1, { punch: true });
  assert.ok(f.comboQueued, 'remembered');
  let at = 0;
  until(f, world, () => { if (f.comboIdx === 1 && !at) at = 1; return f.comboIdx === 1; });
  assert.equal(f.comboIdx, 1, 'the second hit');
  assert.ok(f.clipT <= 1.5 * dt, 'from its first frame');
  until(f, world, () => f.clipT >= (H[1].queue[0] + H[1].chain) / 2);
  run(f, world, 1, { punch: true });
  until(f, world, () => f.comboIdx === 2);
  assert.equal(f.comboIdx, 2, 'the finisher');
  assert.equal(f.cool.punch || 0, 0, 'no cooldown inside a string');
  // a fourth press does nothing: the finisher plays out, then the cooldown
  until(f, world, () => f.clipT >= 0.5);
  run(f, world, 1, { punch: true });
  until(f, world, () => f.state !== 'combo');
  assert.equal(f.state, 'idle');
  assert.ok(f.cool.punch > S.cooldowns.punch - 0.05 && f.cool.punch <= S.cooldowns.punch, `the light cooldown ${f.cool.punch.toFixed(2)}`);
  // inside the cooldown a press starts nothing
  assert.ok(!run(f, world, secs(0.3), { punch: true }).includes('combo'));
});

test('a combo hit\'s blade strikes the enemies in its path once each, only inside its active window, with its own damage; a still blade hurts nobody', () => {
  const H = S.combo.hits;
  const { f, world } = setup(true);
  const ahead = enemy(0, 3.0), left = enemy(2.2, 2.8), far = enemy(0, 9.0);
  world.enemies.push(ahead, left, far);
  run(f, world, 1, { punch: true });
  // nothing before the blade arrives
  until(f, world, () => f.clipT >= H[0].active[0] - dt);
  assert.equal(world.log.hits.length, 0, 'no damage before the blade gets there');
  until(f, world, () => f.state !== 'combo');
  assert.equal(ahead.hits, 1, 'the one ahead, once');
  assert.equal(left.hits, 1, 'the one the cut sweeps on to, once');
  assert.equal(far.hits, 0, 'the one beyond the blade');
  assert.ok(world.log.hits.every((h) => h.dmg === H[0].damage && h.knock === H[0].knockback), 'the cleave\'s damage and knockback');
  // standing against an enemy with the sword out: nothing
  const s2 = setup(true);
  s2.world.enemies.push(enemy(0, 2.2));
  run(s2.f, s2.world, secs(3));
  assert.equal(s2.world.log.hits.length, 0);
});

test('the finisher strikes only in the live parts of its swing (the sweep behind him, the chop): its blade circling overhead between them strikes nobody under it', () => {
  // (the captured spin's blade passes over a fighter's head between its sweep and its chop: counted as a blow, the
  // 1 m reach under the blade struck a 3.6 m fighter there - before the chop ever came down on him)
  const H = S.combo.hits[2];
  assert.ok(Array.isArray(H.live) && H.live.length >= 2, 'the finisher lists the parts of its swing that strike');
  const [[, a1], [b0, b1]] = H.live;
  assert.ok(H.active[0] <= H.live[0][0] && b1 <= H.active[1] && a1 < b0, 'its live parts lie inside its window, apart');
  /** One pass of the finisher's window with the blade crossing a body straight ahead from `t0` (still otherwise). */
  const crossAt = (t0) => {
    const { f, world } = setup(true);
    const e = enemy(0, 3.0, 3.6);
    world.enemies.push(e);
    f.setState('combo'); f.comboIdx = 2; f.beginSwing(H, true);
    const base = new THREE.Vector3(-0.5, 2.5, 1.0), tip = new THREE.Vector3(-4, 2.5, 3.0);
    f.weapon.bladePoints = (a, b) => { a.copy(base); b.copy(tip); };
    for (let t = H.active[0] - 0.1; t <= H.active[1] + 0.05; t += dt) {
      f.clipT = t;
      const k = Math.max(0, Math.min(1, (t - t0) / 0.06)); // the tip swept from his right across the body to his left
      tip.set(-4 + 8 * k, 2.5, 3.0);
      f.swingUpdate(dt, world);
    }
    return e.hits;
  };
  assert.equal(crossAt((a1 + b0) / 2 - 0.03), 0, 'between the live parts: the blade passing through strikes nobody');
  assert.equal(crossAt((b0 + b1) / 2 - 0.03), 1, 'in the chop: struck once');
  assert.equal(crossAt(H.live[0][0] + 0.05), 1, 'in the sweep: struck once');
});

test('CATACLYSM SLAM: the ground impact strikes by distance - the core launched, the ring thrown back, nobody beyond its radius - then its long cooldown', () => {
  const U = S.slam;
  const { f, world } = setup(true);
  const core = enemy(0, 4.0), ring = enemy(2.5, 4.0), out = enemy(0, 9.6);
  world.enemies.push(core, ring, out);
  run(f, world, 1, { punch: true, punchHeld: true });
  until(f, world, () => f.state === 'cataclysm', 60, { punchHeld: true });
  // super armour through the downswing
  until(f, world, () => f.clipT >= (U.armour[0] + U.armour[1]) / 2);
  assert.ok(f.armored(), 'armoured in the downswing');
  until(f, world, () => f.hitDone);
  const c = world.log.hits.find((h) => h.e === core), r = world.log.hits.find((h) => h.e === ring);
  assert.ok(c && r, 'both in the shockwave');
  assert.equal(out.hits, 0, 'beyond the radius: untouched');
  assert.equal(c.dmg, U.damage[0], 'the core: full damage');
  assert.ok(c.forceLaunch && c.lift === U.launch.lift, 'the core: launched');
  assert.ok(r.dmg < U.damage[0] && r.dmg >= U.damage[1], `the ring: less (${r.dmg})`);
  assert.ok(!r.forceLaunch && r.lift === U.wave.lift, 'the ring: thrown back, not launched');
  assert.equal(world.log.hits.filter((h) => h.e === core).length, 1, 'once each');
  until(f, world, () => f.state !== 'cataclysm');
  assert.ok(f.cool.uppercut > U.end - U.contact && !f.canAttack('uppercut'), 'cooling');
  assert.ok(f.cool.uppercut <= S.cooldowns.uppercut + 1e-9);
});

test('WARLORD\'S REJECTION: the cut, then the kick that launches whom it meets; a kick that meets nobody launches nobody; a long cooldown', () => {
  const R = S.rejection;
  const { f, world } = setup(true);
  const e = enemy(0, 3.2, 3.6);
  world.enemies.push(e);
  const real = R.end / (R.speed ?? 1); // (at its capture's speed)
  const st = run(f, world, secs(real + 0.1), { kick: true });
  assert.equal(st[0], 'rejection');
  const hits = world.log.hits.filter((h) => h.e === e);
  assert.equal(hits.length, 2, 'two blows');
  assert.equal(hits[0].dmg, R.slash.damage, 'the cut');
  assert.ok(!hits[0].forceLaunch && hits[0].lift === 0, 'the cut staggers, never launches');
  assert.equal(hits[1].dmg, R.kick.damage, 'the kick');
  assert.ok(hits[1].forceLaunch && hits[1].lift === R.kick.lift, 'the kick launches');
  assert.equal(f.state, 'idle');
  assert.ok(f.cool.kick > S.cooldowns.kick - 0.2 && !f.canAttack('kick'), 'its cooldown');
  assert.ok(!run(f, world, secs(0.5), { kick: true }).includes('rejection'), 'not again inside it');
  // nobody within the kick's reach: no launch at all
  const m = setup(true);
  const far = enemy(0, 9.5, 3.6);
  m.world.enemies.push(far);
  run(m.f, m.world, secs(real + 0.1), { kick: true });
  assert.ok(!m.world.log.hits.some((h) => h.forceLaunch), 'a kick that misses launches nobody');
});

test('the REJECTION ends the combo\'s first hit once its blade has passed, never the finisher - not even its recovery', () => {
  const H = S.combo.hits;
  const { f, world } = setup(true);
  run(f, world, 1, { punch: true });
  // during the cut's own window: not yet
  until(f, world, () => f.clipT >= H[0].active[0] + 0.02);
  assert.ok(!run(f, world, 1, { kick: true }).includes('rejection') || f.clipT > H[0].active[1], 'not mid-blade');
  until(f, world, () => f.clipT > H[0].active[1] + 0.02 || f.state !== 'combo');
  assert.ok(run(f, world, 3, { kick: true }).includes('rejection'), 'the ender');
  // a full string: KICK pressed again and again through the finisher and its recovery starts nothing while it plays
  const g = setup(true);
  run(g.f, g.world, 1, { punch: true });
  until(g.f, g.world, () => g.f.clipT >= H[0].queue[0] + 0.02); run(g.f, g.world, 1, { punch: true });
  until(g.f, g.world, () => g.f.comboIdx === 1);
  until(g.f, g.world, () => g.f.clipT >= H[1].queue[0] + 0.02); run(g.f, g.world, 1, { punch: true });
  until(g.f, g.world, () => g.f.comboIdx === 2);
  assert.equal(g.f.comboIdx, 2, 'the finisher reached');
  const seen = [];
  while (g.f.state === 'combo' && seen.length < 200) { const st = run(g.f, g.world, 1, { kick: true })[0]; seen.push(st === 'combo' ? g.f.clipT : st); }
  assert.ok(!seen.includes('rejection'), 'never out of the finisher');
  assert.equal(g.f.state, 'idle', 'the finisher plays out into the stance');
  assert.ok(seen.some((x) => typeof x === 'number' && x > H[2].cancel), 'pressed through its recovery too');
});

test('the roll\'s cooldown runs however the roll is left: cut short into the cleave, the next roll waits for it', () => {
  const R = S.roll;
  const { f, world } = setup(true);
  run(f, world, 1, { dodge: true, moveY: 1 }, { moveY: 1 });
  assert.equal(f.state, 'dodge');
  until(f, world, () => f.clipT >= R.attackFrom);
  run(f, world, 1, { punch: true });
  assert.equal(f.state, 'combo', 'cut short into the cleave');
  assert.ok(f.dodgeCool > R.cooldown - 0.05, `its cooldown started (${f.dodgeCool.toFixed(2)})`);
  until(f, world, () => f.clipT >= 0.45);
  assert.ok(!run(f, world, 2, { dodge: true, moveY: 1 }, { moveY: 1 }).includes('dodge'), 'no second roll inside the cooldown');
  // and a roll press refused (cooling) never turns into a block, the button held, the stick let go
  const st = run(f, world, secs(0.4), {}, { dodgeHeld: true });
  assert.ok(!st.includes('block'), 'not a block');
});

test('the block\'s cooldown and latch start however the guard is lost - even to a grab from behind', () => {
  const B = S.block;
  const { f, world } = setup(true);
  run(f, world, secs(0.3), { dodge: true }, { dodgeHeld: true });
  assert.equal(f.state, 'block');
  f.grabbedBy({ pos: new THREE.Vector3(0, 0, -3) });
  assert.equal(f.state, 'grabbed');
  assert.ok(f.blockCool > B.cooldown - 0.05 && f.blockLatch, 'cooling, latched');
});

test('a sweep primed before its window strikes on the window\'s first frame (a long frame loses nothing); unprimed it only records', () => {
  // a blade crossing an enemy between the last frame before the window and the first frame inside it
  const blade = (x) => ({ bladePoints: (a, b) => { a.set(x, 2, 1); b.set(x, 2, 4.5); } });
  const e = { pos: new THREE.Vector3(0, 0, 3), radius: 0.6, height: 3, alive: true, targetable: true };
  const hits = [];
  const world = { enemies: [e], map: { sameLevel: () => true }, hitEnemy: (...a) => hits.push(a) };
  const self = { pos: new THREE.Vector3(0, 0, 0), facing: 0, dmgMul: 1 };
  const h = { damage: 10, knockback: 1, lift: 0, pad: 0.3, bottom: 0.4 };
  const primed = new SweepStrike().begin();
  primed.prime(blade(-1.2));                       // the frame before the window: the blade to his right
  primed.step(self, blade(1.2), world, h, false);  // the first frame inside it: the blade has crossed him
  assert.equal(hits.length, 1, 'primed: struck');
  hits.length = 0;
  const cold = new SweepStrike().begin();
  cold.step(self, blade(1.2), world, h, false);
  assert.equal(hits.length, 0, 'unprimed: the first frame only records');
});

test('unequipping mid-move ends the sword move cleanly (no blow without the sword, nothing thrown)', () => {
  const U = S.slam;
  const { f, world } = setup(true);
  world.enemies.push(enemy(0, 4.2));
  run(f, world, 1, { punch: true, punchHeld: true });
  until(f, world, () => f.state === 'cataclysm', 60, { punchHeld: true });
  until(f, world, () => f.clipT >= U.contact - 0.05);
  f.unequipWeapon();
  assert.equal(f.state, 'idle');
  assert.doesNotThrow(() => run(f, world, secs(1)));
  assert.equal(world.log.hits.length, 0, 'no impact without the sword');
});

test('DODGE with the stick pushed: the roll toward it - evasive in its window, ~3.2 m of travel, its cooldown; never from hitstun; never turned into a block', () => {
  const R = S.roll;
  const { f, world } = setup(true);
  f.pos.set(0, 0, 0);
  const st = run(f, world, 2, { dodge: true, moveY: 1 }, { moveY: 1 });
  assert.equal(st[0], 'dodge', 'the roll');
  assert.ok(f.weights.GSRoll > 0 || f.inst.actions.GSRoll.time >= 0, 'its clip');
  until(f, world, () => f.clipT >= (R.invuln[0] + R.invuln[1]) / 2, 120, { moveY: 1 });
  assert.equal(f.takeHit(30, 0, 9, world), false, 'evaded inside the window');
  until(f, world, () => f.state !== 'dodge', 120, {});
  const travelled = Math.hypot(f.pos.x, f.pos.z);
  assert.ok(travelled > 2.8 && travelled < 3.6, `travelled ${travelled.toFixed(2)} m`);
  assert.ok(f.pos.z > 2.5, 'toward the stick');
  assert.ok(f.dodgeCool > R.cooldown - 0.1 && f.dodgeCool <= R.cooldown, 'its cooldown');
  assert.notEqual(f.state, 'block', 'the roll\'s press never becomes a block');
  // from hitstun: no roll
  const h = setup(true);
  h.f.takeHit(10, 0, 5, h.world);
  assert.equal(h.f.state, 'hurt');
  assert.ok(!run(h.f, h.world, 2, { dodge: true, moveY: 1 }, { moveY: 1 }).includes('dodge'), 'never out of hitstun');
});

test('BLOCK while armed: DODGE held with the stick neutral raises the guard (no roll), release or the time limit lowers it, then its cooldown; a tap is no toggle', () => {
  const B = S.block;
  const { f, world } = setup(true);
  // held: up for as long as the button is down
  const st = run(f, world, secs(1.0), { dodge: true }, { dodgeHeld: true });
  assert.ok(!st.includes('dodge'), 'the stick neutral: no roll');
  assert.equal(st[0], 'block', 'the guard comes up at once');
  assert.equal(f.state, 'block');
  assert.ok(f.weapon.grip === f.weapon.grips.pack, 'the captured moveset\'s grip (the guard was baked with the hands there)');
  assert.ok(f.weights[B.clips.hold] > 0.9, 'the captured guard, raised (GS_BlockIn) and now held (GS_Block)');
  assert.ok(f.dodgeCooldownFrac() > 0.2 && f.dodgeCooldownFrac() < 0.3, 'the button shows the hold used');
  // released: down within a few frames, the cooldown running, the button wedge now the cooldown's
  run(f, world, secs(0.2));
  assert.equal(f.state, 'idle');
  assert.ok(f.blockCool > B.cooldown - 0.25 && f.blockCool <= B.cooldown, `cooling ${f.blockCool.toFixed(2)}`);
  assert.equal(f.dodgeCooldownFrac(), 0, 'the button shows the roll ready (the block cools on its own)');
  // held again at once: nothing until the cooldown has run out
  assert.ok(!run(f, world, secs(0.5), { dodge: true }, { dodgeHeld: true }).includes('block'));
  run(f, world, secs(B.cooldown));
  assert.ok(f.blockCool === 0 && f.blockReady);
  // a tap: the guard comes up for its minimum and down again (no toggle)
  const t = run(f, world, secs(0.8), { dodge: true });
  assert.equal(t[0], 'block');
  assert.ok(t.filter((x) => x === 'block').length <= secs(B.minHold) + 2 && f.state === 'idle', 'down again by itself');
  // the time limit: a hold longer than maxHold ends by itself, and holding on does not start another
  const g = setup(true);
  const h = run(g.f, g.world, secs(B.maxHold + 1.5), { dodge: true }, { dodgeHeld: true });
  const up = h.filter((x) => x === 'block').length;
  assert.ok(Math.abs(up - secs(B.maxHold)) <= 2, `held ${up} frames of ${secs(B.maxHold)}`);
  assert.equal(g.f.state, 'idle');
  assert.ok(g.f.blockLatch, 'the button must come up before another block');
  run(g.f, g.world, 2, {}, { dodgeHeld: false });
  assert.ok(!g.f.blockLatch);
  // unarmed: the roll as ever
  const u = setup(false);
  assert.equal(run(u.f, u.world, 3, { dodge: true })[0], 'dodge');
});
test('a blow on the guard: frontal light blows lose 80% and heavy ones 60% without a stagger; a blow from behind lands in full and breaks the guard; unblockable ones always land', () => {
  const B = S.block, R = B.reduce;
  const { f, world } = setup(true);
  f.pos.set(0, 0, 0); f.facing = 0; // facing +Z
  run(f, world, secs(0.3), { dodge: true }, { dodgeHeld: true });
  assert.equal(f.state, 'block');
  let hp = f.hp;
  assert.equal(f.takeHit(50, 0, 5, world), true, 'landed (on the blade)');
  assert.equal(hp - f.hp, Math.round(50 * (1 - R.light)), 'a fifth gets through');
  assert.equal(f.state, 'block', 'no stagger');
  assert.ok(f.blockRecoil > 0, 'the flinch');
  run(f, world, secs(0.7), {}, { dodgeHeld: true }); // past the invulnerability frames
  hp = f.hp;
  f.takeHit(50, 2, 4, world, { heavy: true }); // from the front-left, heavy
  assert.equal(hp - f.hp, Math.round(50 * (1 - R.heavy)));
  assert.equal(f.state, 'block');
  // from behind: the full blow, the guard broken
  run(f, world, secs(0.7), {}, { dodgeHeld: true });
  hp = f.hp;
  f.takeHit(30, 0, -5, world);
  assert.equal(hp - f.hp, 30);
  assert.ok(f.state === 'hurt' && f.blockCool > 0, 'staggered, the block cooling');
  // unblockable: through the guard (Sidorak's charge)
  const g = setup(true);
  run(g.f, g.world, secs(0.3), { dodge: true }, { dodgeHeld: true });
  hp = g.f.hp;
  g.f.takeHit(40, 0, 5, g.world, { heavy: true, unblockable: true });
  assert.equal(hp - g.f.hp, 40);
  assert.equal(g.f.state, 'hurt');
  // heavy blows wear the hold down: enough of them crush the guard
  const k = setup(true);
  run(k.f, k.world, secs(0.3), { dodge: true }, { dodgeHeld: true });
  let crushed = false;
  for (let i = 0; i < 6 && !crushed; i++) { run(k.f, k.world, secs(0.6), {}, { dodgeHeld: true }); k.f.takeHit(20, 0, 5, k.world, { heavy: true }); crushed = k.f.state !== 'block'; }
  assert.ok(crushed, 'the guard gives way under repeated heavy blows');
});
test('the stances ease: the two-handed guard after a blow, back to the shoulder rest once calm; no snap', () => {
  const { f, world } = setup(true);
  assert.equal(f.stanceW, 0);
  const deltas = [];
  let prev = 0;
  // (the cleave lasts 0.66 s; the guard holds `combatFor` s after it)
  for (let i = 0; i < secs(1.5); i++) { f.update(dt, { ...idle, ...(i === 0 ? { punch: true } : {}) }, Math.PI, world); deltas.push(Math.abs(f.stanceW - prev)); prev = f.stanceW; }
  assert.ok(f.stanceW > 0.95, `in the guard (${f.stanceW.toFixed(2)})`);
  assert.ok(f.weapon.grip === f.weapon.grips.pack, 'the captured moveset\'s grip (its clips were baked with the hands there)');
  // calm again, standing: the captured SHEATHE takes him to the shoulder rest (the stance reached when it ends)
  let sheathed = false;
  for (let i = 0; i < secs(S.stance.combatFor + 2.5); i++) { f.update(dt, idle, Math.PI, world); if (f.overlay && f.overlay.clip === S.stance.sheathe.clip) sheathed = true; }
  assert.ok(sheathed, 'the sheathe played');
  assert.ok(f.stanceW < 0.05 && !f.overlay, `at rest again (${f.stanceW.toFixed(2)})`);
  assert.ok(f.weapon.grip === f.weapon.grips.pack, 'the rest was baked on the same grip');
  assert.ok(Math.max(...deltas) < 0.12, `eased: largest step ${Math.max(...deltas).toFixed(3)}`);
  // an enemy beyond `near` m leaves him at rest; within it he DRAWS (the captured draw, then the guard); a hit taken too
  world.enemies.push(enemy(0, S.stance.near + 3));
  run(f, world, secs(1.5));
  assert.ok(f.stanceW < 0.05, 'still at rest with an enemy far off');
  world.enemies[0].pos.z = S.stance.near - 2;
  let drew = false;
  for (let i = 0; i < secs(1.5); i++) { f.update(dt, idle, Math.PI, world); if (f.overlay && f.overlay.clip === S.stance.draw.clip) drew = true; }
  assert.ok(drew && f.stanceW > 0.95, `an enemy within ${S.stance.near} m: the draw, then the guard (${f.stanceW.toFixed(2)})`);
  world.enemies.length = 0;
  run(f, world, secs(S.stance.combatFor + 2.5));
  f.takeHit(5, 0, 5, world);
  run(f, world, secs(1.0));
  assert.ok(f.stanceW > 0.8, 'in the guard after a blow taken');
});

test('INSATIABLE DOMINION while armed: the scream, the aura, sword damage x1.5', () => {
  const { f, world } = setup(true);
  f.meter = C.rage.max;
  const st = run(f, world, secs(2.5), { special: true });
  assert.ok(st.includes('scream') && f.rageT > 0 && f.raging);
  world.enemies.push(enemy(0, 3.2, 3.6));
  run(f, world, secs(2.5), { punch: true });
  assert.equal(world.log.hits[0].dmg, Math.round(S.combo.hits[0].damage * C.rage.damageMul));
});

test('armed, his victory is the raised-sword roar and the results wait for it; unarmed, the scream as before', () => {
  const { f } = setup(true);
  f.vs = { hurtInvuln: 0.1, knockMul: 0.55, launchFrom: 7, downTime: 0.5, getUpTime: 0.4, getUpGrace: 0.3 };
  assert.ok(f.vsVictory());
  const T = {}, A = f.inst.actions;
  for (const n of f.channels) T[n] = 0;
  assert.ok(f.vsPose(T, A) && T.SwordShout === 1);
  assert.equal(f.victoryLength(), S.victory.to / S.victory.speed);
  const u = setup(false).f;
  u.vs = f.vs; u.vsVictory();
  const T2 = Object.fromEntries(u.channels.map((n) => [n, 0]));
  assert.ok(u.vsPose(T2, u.inst.actions) && T2.Scream === 1);
  assert.equal(u.victoryLength(), 0);
});

test('a hit taken while armed hurts and puts him in the guard; a cinematic reset keeps the sword but clears the stance', () => {
  const { f, world } = setup(true);
  const hp = f.hp;
  assert.ok(f.takeHit(25, 0, 5, world));
  assert.equal(f.hp, hp - 25);
  assert.ok(f.combatT > 0);
  run(f, world, secs(1));
  assert.ok(f.stanceW > 0.5);
  f.cineReset();
  assert.ok(f.armed && f.stanceW === 0 && f.combatT === 0 && f.swing === null);
});

/** The off fist's distance from the sword's secondary grip (world m). */
function offFistGap(f) {
  const W = f.weapon, grip = W.grip || W.grips.default;
  f.inst.root.updateMatrixWorld(true);
  return f.inst.bones.LeftHand.localToWorld(grip.off.centre.clone()).distanceTo(W.secondaryGrip());
}

test('walking and running armed he plays the captured walk and run (both hands baked on the handle), at the rate of the ground; standing still, the captured shoulder rest', () => {
  const { f, world } = setup(true);
  run(f, world, secs(1));
  assert.ok(f.stanceW < 0.05 && f.weights.GSRest > 0.9, 'the shoulder rest (GS_Rest: one hand)');
  // walking, then running: the captured gait, its hands baked - no live hold
  run(f, world, secs(0.8), {}, { moveY: 0.4 });
  assert.ok(f.weights.GSWalk > 0.5 && f.baked && !f.holdInfo, `walking: GS_Walk (${f.weights.GSWalk.toFixed(2)}), both hands in the clip`);
  const hs = Math.hypot(f.vel.x, f.vel.z), L = S.locomotion;
  assert.ok(Math.abs(f.inst.actions.GSWalk.timeScale - Math.max(0.2, hs / L.walkClipSpeed)) < 1e-9, 'played at the rate the ground moves under his feet');
  run(f, world, secs(1.2), {}, { moveY: 1 });
  assert.ok(f.weights.GSRun > 0.5 && f.baked && !f.holdInfo, `running: GS_Run (${f.weights.GSRun.toFixed(2)})`);
  // stopping: back in a stance, eased (the weights cross-fade, nothing snaps)
  const w = [];
  for (let i = 0; i < secs(1.5); i++) { f.update(dt, idle, Math.PI, world); w.push(f.weights.GSRun); }
  assert.ok(w[w.length - 1] < 0.05, 'stopped');
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1]) < 0.25, 'the run eases out, no snap');
});

test('the moveset holds the sword itself: every armed clip carries both hands (or lets go) - no IK at run time, from the rest into a move, through it, walking', () => {
  const { f, world } = setup(true);
  run(f, world, secs(0.5));
  f.update(dt, { ...idle, punch: true }, Math.PI, world);
  const ik = [], baked = [];
  for (let i = 0; i < secs(0.6) && f.state === 'combo'; i++) { f.update(dt, idle, Math.PI, world); ik.push(!!f.holdInfo); baked.push(!!f.baked); }
  assert.ok(baked.every(Boolean) && ik.every((x) => !x), 'from the shoulder rest into the sweep: both clips baked, no live hold');
  run(f, world, secs(1.5));
  run(f, world, secs(0.8), {}, { moveY: 0.4 });
  assert.ok(f.baked && !f.holdInfo, 'walking: the captured walk holds it');
});

test('armed cross-fades ease in (no first-frame jump: a capture seldom starts on the pose he leaves); the sweep from the guard is in fast (entryBlend), from the rest or the walk at the combo\'s own rate', () => {
  // (the transitions probe in the real build found a fade\'s first frame jumping 21-49% of the way: a blade tip 4 m in a frame)
  const inAfter = (f, world, state, clip, held) => {
    let n = 1;
    while (f.state === state && f.weights[clip] < 0.95 && n < secs(0.6)) { f.update(dt, { ...idle, ...held }, Math.PI, world); n++; }
    return f.weights[clip] >= 0.95 ? n * dt : Infinity;
  };
  const inGuard = () => {
    const { f, world } = setup(true);
    run(f, world, secs(2.0)); // the shoulder rest
    run(f, world, 1, { punch: true }); // a sweep...
    until(f, world, () => f.state !== 'combo');
    run(f, world, secs(S.cooldowns.punch + 0.05)); // ...over: the combat stance holds for stance.combatFor s, the light cooldown spent
    assert.ok(f.state === 'idle' && f.weights.GSIdle >= S.entryFrom, `in the combat stance (GSIdle ${f.weights.GSIdle.toFixed(2)})`);
    return { f, world };
  };
  // every armed move: its first frame takes a small share of the fade, the next ones more (eased in)
  for (const [state, clip, press, held] of [['combo', 'GSLight1', { punch: true }, {}], ['rejection', 'GSKick', { kick: true }, {}], ['dodge', 'GSRoll', { dodge: true, moveY: 1 }, { moveY: 1 }], ['block', 'GSBlockIn', { dodge: true, dodgeHeld: true }, { dodgeHeld: true }]]) {
    const { f, world } = inGuard();
    const w0 = f.weights[clip];
    f.update(dt, { ...idle, ...press }, Math.PI, world);
    assert.equal(f.state, state, `${state} started`);
    const w1 = f.weights[clip];
    f.update(dt, { ...idle, ...held }, Math.PI, world);
    const w2 = f.weights[clip];
    assert.ok(w1 - w0 <= 0.12, `${state}: its first frame takes ${(w1 - w0).toFixed(3)} of the fade (eased in)`);
    assert.ok(w2 - w1 > w1 - w0, `${state}: the fade accelerates (${(w1 - w0).toFixed(3)} then ${(w2 - w1).toFixed(3)})`);
  }
  // the sweep from the guard: in fast; from the shoulder rest and from the walk: the combo's own, slower fade
  let fromGuard;
  {
    const { f, world } = inGuard();
    f.update(dt, { ...idle, punch: true }, Math.PI, world);
    fromGuard = inAfter(f, world, 'combo', 'GSLight1', {});
    assert.ok(fromGuard <= Math.log(20) / S.entryBlend + S.easeIn + 2 * dt, `the sweep from the guard: in after ${fromGuard.toFixed(3)} s`);
  }
  {
    const { f, world } = setup(true);
    run(f, world, secs(2.0));
    assert.ok(f.weights.GSIdle < 0.5, 'calm: the shoulder rest');
    f.update(dt, { ...idle, punch: true }, Math.PI, world);
    const t = inAfter(f, world, 'combo', 'GSLight1', {});
    assert.ok(t > fromGuard, `from the shoulder rest the sweep blends in slower (${t.toFixed(3)} s against ${fromGuard.toFixed(3)} s)`);
  }
  {
    const { f, world } = inGuard();
    run(f, world, secs(0.4), {}, { moveY: 0.5 });
    f.update(dt, { ...idle, moveY: 0.5, punch: true }, Math.PI, world);
    assert.equal(f.state, 'combo');
    const t = inAfter(f, world, 'combo', 'GSLight1', {});
    assert.ok(t > fromGuard, `from the walk the sweep blends in slower (${t.toFixed(3)} s against ${fromGuard.toFixed(3)} s)`);
  }
});

test('no arm ever stretches: on a scaled rig every arm bone keeps a unit rotation and the rig\'s scale through every armed move', () => {
  const { f, world } = setup(true);
  f.inst.model.scale.setScalar(2.75); // the real model is scaled 2.75x: rotations read off scaled matrices are not rotations
  const arms = ['Arm', 'ForeArm', 'Hand'].flatMap((n) => ['Left' + n, 'Right' + n]).map((n) => f.inst.bones[n]);
  const check = (label) => {
    f.inst.root.updateMatrixWorld(true);
    for (const b of arms) {
      const q = b.quaternion, n = Math.hypot(q.x, q.y, q.z, q.w);
      assert.ok(Math.abs(n - 1) < 1e-6, `${label}: ${b.name} rotation of length ${n}`);
      const s = b.getWorldScale(new THREE.Vector3());
      assert.ok(Math.abs(s.x - 2.75) < 1e-3 && Math.abs(s.y - 2.75) < 1e-3 && Math.abs(s.z - 2.75) < 1e-3, `${label}: ${b.name} world scale ${s.toArray().map((x) => x.toFixed(3))}`);
    }
  };
  const seq = [['combo', { punch: true }, {}, 0.3], ['combo 2', { punch: true }, {}, 0.5], ['combo 3', { punch: true }, {}, 1.2], ['run', {}, { moveY: 1 }, 1.0], ['rejection', { kick: true }, {}, 1.3],
    ['block', { dodge: true, dodgeHeld: true }, { dodgeHeld: true }, 1.0], ['slam', { punch: true, punchHeld: true }, { punchHeld: true }, 0.7], ['slam on', {}, {}, 1.6], ['roll', { dodge: true, moveY: 1 }, { moveY: 1 }, 0.9]];
  for (const [label, first, held, s] of seq) for (let i = 0; i < secs(s); i++) { f.update(dt, { ...idle, ...held, ...(i === 0 ? first : {}) }, Math.PI, world); if (i % 6 === 0) check(`${label} ${i}`); }
});

// ------------------------------------------------------------ the captured moveset (the Great Sword Pack)

test('armed, a blow that staggers him plays the captured reaction (the heavy one for a heavy blow) through the stagger, and after it while he stands; the stick cuts it', () => {
  const H = S.hit;
  const { f, world } = setup(true);
  run(f, world, secs(0.5));
  assert.ok(f.takeHit(10, 0, 5, world));
  assert.equal(f.state, 'hurt');
  assert.ok(f.overlay && f.overlay.clip === H.light, 'the light reaction');
  assert.equal(f.hurtK, 0, 'no procedural flinch on top of it');
  run(f, world, secs(0.12));
  assert.ok(f.weights[H.light] > 0.5, `its clip carries his pose through the stagger (${f.weights[H.light].toFixed(2)})`);
  until(f, world, () => f.state !== 'hurt');
  assert.equal(f.state, 'idle', 'the stagger is the game\'s own length');
  run(f, world, secs(0.15));
  assert.ok(f.overlay && f.overlay.clip === H.light && f.weights[H.light] > 0.5, 'standing, he finishes the reaction');
  until(f, world, () => !f.overlay, 200);
  assert.equal(f.overlay, null, 'and it ends');
  // a heavy blow: the heavy reaction, cut by the stick once the stagger is over
  f.invuln = 0;
  f.takeHit(10, 0, 5, world, { heavy: true });
  assert.ok(f.overlay && f.overlay.clip === H.heavy, 'the heavy reaction');
  until(f, world, () => f.state !== 'hurt');
  run(f, world, secs(0.3), {}, { moveY: 1 });
  assert.equal(f.overlay, null, 'the stick cut it');
  // unarmed: no captured reaction
  const u = setup(false);
  u.f.takeHit(10, 0, 5, u.world);
  assert.equal(u.f.overlay, null);
});

test('the captured guard: raised (GS_BlockIn at its speed), held (GS_Block), jolted by a blow taken on it (GS_BlockHit), lowered when let go (GS_BlockOut)', () => {
  const B = S.block, K = B.clips;
  const { f, world } = setup(true);
  run(f, world, 1, { dodge: true }, { dodgeHeld: true });
  assert.equal(f.state, 'block');
  run(f, world, 4, {}, { dodgeHeld: true });
  assert.ok(f.weights[K.in] > f.weights[K.hold], 'raised first');
  const inEnd = f.inst.actions[K.in].getClip().duration / B.inSpeed;
  run(f, world, secs(inEnd + 0.3), {}, { dodgeHeld: true });
  assert.ok(f.weights[K.hold] > 0.9, 'then held');
  f.takeHit(10, 0, 5, world); // a frontal blow (he faces +z)
  assert.equal(f.state, 'block', 'taken on the blade');
  run(f, world, 3, {}, { dodgeHeld: true });
  assert.ok(f.blockHitT > 0 && f.weights[K.hit] > 0.1, 'jolted');
  until(f, world, () => f.blockHitT < 0, 120, { dodgeHeld: true });
  run(f, world, secs(0.3), {}, { dodgeHeld: true });
  assert.ok(f.weights[K.hold] > 0.9, 'held again');
  run(f, world, 2);
  assert.equal(f.state, 'idle', 'let go');
  assert.ok(f.overlay && f.overlay.clip === K.out, 'lowered');
});

test('WARLORD RAGE armed is the captured power-up (GS_PowerUp, played to its end at its speed); unarmed the scream', () => {
  const R = S.rage;
  const { f, world } = setup(true);
  f.meter = C.rage.max;
  run(f, world, 1, { special: true });
  assert.equal(f.state, 'scream');
  run(f, world, 8);
  assert.ok(f.weights[R.clip] > 0.4, `the power-up (${f.weights[R.clip].toFixed(2)})`);
  const len = (R.end + (R.hold || 0)) / R.speed;
  const st = run(f, world, secs(len + 0.3));
  assert.ok(st.filter((s) => s === 'scream').length >= secs(len) - 10, 'played to its end');
  assert.equal(f.state, 'idle');
  assert.ok(f.raging, 'raging');
  const u = setup(false);
  u.f.meter = C.rage.max;
  run(u.f, u.world, 1, { special: true });
  run(u.f, u.world, 8);
  assert.ok(u.f.weights.Scream > 0.4, 'unarmed: the scream');
});

test('CATACLYSM SLAM: the stick never cuts the strike or the kneel; from `moveFrom` it cuts the rise short', () => {
  const U = S.slam;
  const { f, world } = setup(true);
  run(f, world, secs(U.hold + 0.1), { punch: true, punchHeld: true }, { punchHeld: true });
  assert.equal(f.state, 'cataclysm');
  until(f, world, () => f.clipT >= U.moveFrom - 0.2 || f.state !== 'cataclysm', 600, { moveY: 1 });
  assert.equal(f.state, 'cataclysm', 'the stick does nothing before the rise');
  until(f, world, () => f.state !== 'cataclysm', 300, { moveY: 1 });
  assert.ok(f.clipT >= U.moveFrom && f.clipT < U.end - 0.2, `the rise cut at ${f.clipT.toFixed(2)} s`);
});

test('the combo links: the second hit reaches a man-sized target before him while the first hit\'s hitstun (Toaku\'s) still holds it', () => {
  // (the captures' longer wind-ups once put the second blow ~0.5 s after the first: a target got away every time)
  const H = S.combo.hits;
  const { f, world } = setup(true);
  world.enemies.push(enemy(0, 3.6, 3.6));
  let frame = 0;
  const hitAt = [];
  const hitEnemy = world.hitEnemy.bind(world);
  world.hitEnemy = (...a) => { hitAt.push(frame); return hitEnemy(...a); };
  const step = (inp = {}) => { f.update(dt, { ...idle, ...inp }, Math.PI, world); frame++; };
  step({ punch: true });
  while (f.clipT < H[0].queue[0] + 0.02 && frame < 400) step();
  step({ punch: true });
  while (!(f.comboIdx === 1 && f.clipT > H[1].active[1]) && f.state === 'combo' && frame < 600) step();
  assert.equal(hitAt.length, 2, 'both blows land');
  const gap = (hitAt[1] - hitAt[0]) * dt;
  assert.ok(gap <= CONFIG.toaku.hurtTime, `${gap.toFixed(3)} s between the blows (Toaku's hitstun: ${CONFIG.toaku.hurtTime} s)`);
});
