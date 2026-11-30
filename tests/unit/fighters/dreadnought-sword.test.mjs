// DREADNOUGHT armed with the GREATSWORD (src/js/dreadnought.js `sword`, src/js/weapons.js): equipping keeps his
// health and meter; no grab while armed; SWORD tap = the spin (one attack per press, never the slam too), SWORD
// held = the slam; the blade is swept frame by frame (several enemies, once each; a still blade never hurts);
// the armed cooldowns; the kick kept; the armed dodge is a guard hop back with an evasion window; the stances
// ease; INSATIABLE DOMINION multiplies sword damage; the armed victory; a fresh fighter is unarmed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { fakeDreadnought, fakeGreatsword, arm, dt } from '../vs/fixture.mjs';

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
    hitEnemy(e, dmg, dx, dz, knock, lift, stun, heavy) { log.hits.push({ e, dmg, dx, dz, knock, lift, heavy }); e.hits++; e.hp -= dmg; if (e.hp <= 0) e.alive = false; return !e.alive; },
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
  assert.deepEqual(f.armedMoves, { grab: false, dodge: false, block: true });
  const st = run(f, world, secs(2), { grab: true });
  assert.ok(!st.includes('grab'), 'never the grab state');
  assert.equal(f.held, null);
  const u = setup(false);
  u.world.enemies.push(enemy(0, 2.4));
  assert.ok(u.f.canAttack('grab') && u.f.armedMoves === null);
  assert.ok(run(u.f, u.world, secs(1), { grab: true }).includes('grab'), 'unarmed: the grab');
});

test('SWORD tapped: the chop (Attack clip), one attack per press; held: the slam, and never a chop first', () => {
  const { f, world } = setup(true);
  const st = run(f, world, secs(2.5), { punch: true });
  assert.equal(st[0], 'punch');
  assert.ok(f.weights.SwordAttack > 0.5 || st.filter((s) => s === 'punch').length > 30, 'the sword clip plays');
  assert.ok(!st.includes('uppercut') && !st.includes('charge'), 'a tap is the chop alone');
  const punches = st.reduce((n, s, i) => n + (s === 'punch' && st[i - 1] !== 'punch' ? 1 : 0), 0);
  assert.equal(punches, 1, 'one attack');
  const h = setup(true);
  const hs = run(h.f, h.world, secs(2.6), { punch: true, punchHeld: true }, { punchHeld: true });
  assert.ok(hs.includes('charge') && hs.includes('uppercut'), 'held: the wind-up, then the slam');
  assert.ok(!hs.includes('punch'), 'no chop before the slam');
  assert.ok(h.f.weights.SwordHeavy > 0 || hs.filter((s) => s === 'uppercut').length > 10);
});

test('the spin sweeps the blade: enemies in its path are struck once each, with the weapon\'s damage; a still blade hurts nobody', () => {
  const { f, world } = setup(true);
  // the fake spin turns his body a full circle with the blade held out at his chest's height (Toaku-sized targets: the
  // fake's arms are not the model's; the model's own coverage of short Bohrok is measured on the real mesh)
  const near = enemy(-0.5, 3.0, 3.6), far = enemy(1.1, 3.4, 3.6), aside = enemy(0, 7.5, 3.6);
  world.enemies.push(near, far, aside);
  run(f, world, secs(1.2), { punch: true }); // the blade's active sweep (the combo counter lapses 2.2 s after the last hit)
  assert.ok(f.combo >= 2, `the hits count for the combo (${f.combo})`);
  run(f, world, secs(1.3));
  assert.equal(near.hits, 1, 'the near one, once');
  assert.equal(far.hits, 1, 'the one on the other side of the sweep, once');
  assert.equal(aside.hits, 0, 'the one beyond the blade');
  assert.equal(world.log.hits[0].dmg, S.light.hits[0].damage);
  // standing against an enemy with the sword out: nothing
  const s2 = setup(true);
  s2.world.enemies.push(enemy(0, 2.2));
  run(s2.f, s2.world, secs(3));
  assert.equal(s2.world.log.hits.length, 0);
});

test('the slam: heavier, launching, with a ground impact that strikes around the point of impact', () => {
  const { f, world } = setup(true);
  const e1 = enemy(0, 4.0), e2 = enemy(2.6, 4.6);
  world.enemies.push(e1, e2);
  run(f, world, secs(3), { punch: true, punchHeld: true }, { punchHeld: true });
  const heavy = world.log.hits.filter((h) => h.heavy);
  assert.ok(heavy.length >= 2, `heavy hits: ${heavy.length}`);
  assert.ok(e1.hits >= 1, 'in the blade\'s line');
  assert.ok(e2.hits >= 1, 'beside the impact: the shockwave');
  const big = world.log.hits.find((h) => h.e === e1);
  assert.ok(big.dmg >= S.heavy.slam.damage, `damage ${big.dmg}`);
  assert.ok(world.log.hits.some((h) => h.lift >= S.heavy.slam.lift), 'launched');
});

test('the armed cooldowns are the sword\'s: the chop again only after its cooldown; the kick is kept', () => {
  const { f, world } = setup(true);
  run(f, world, 1, { punch: true });
  let n = 0;
  while (f.state === 'punch' && n++ < 300) run(f, world, 1);
  assert.equal(f.state, 'idle');
  assert.ok(!f.canAttack('punch') && f.cooldown('punch') > S.cooldowns.punch - 0.05 && f.cooldown('punch') <= S.cooldowns.punch + 1e-9, `cooling ${f.cooldown('punch')}`);
  run(f, world, secs(S.cooldowns.punch + 0.05));
  assert.ok(f.canAttack('punch'));
  world.enemies.push(enemy(0, 3.2));
  const st = run(f, world, secs(1.6), { kick: true });
  assert.ok(st.includes('kick'), 'the kick');
  assert.ok(world.log.hits.some((h) => h.dmg === C.kick.damage), 'the kick\'s own damage');
});

test('BLOCK while armed: a hold raises the guard (never a roll), release or the time limit lowers it, then its cooldown; a tap is no toggle', () => {
  const B = S.block;
  const { f, world } = setup(true);
  // held: up for as long as the button is down
  const st = run(f, world, secs(1.0), { dodge: true }, { dodgeHeld: true });
  assert.ok(!st.includes('dodge'), 'no roll while armed');
  assert.equal(st[0], 'block', 'the guard comes up at once');
  assert.equal(f.state, 'block');
  assert.ok(f.weapon.grip === f.weapon.grips.block, 'the block grip');
  assert.ok(f.dodgeCooldownFrac() > 0.2 && f.dodgeCooldownFrac() < 0.3, 'the button shows the hold used');
  // released: down within a few frames, the cooldown running, the button wedge now the cooldown's
  run(f, world, secs(0.2));
  assert.equal(f.state, 'idle');
  assert.ok(f.blockCool > B.cooldown - 0.25 && f.blockCool <= B.cooldown, `cooling ${f.blockCool.toFixed(2)}`);
  assert.ok(f.dodgeCooldownFrac() > 0.9);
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
  for (let i = 0; i < secs(2.5); i++) { f.update(dt, { ...idle, ...(i === 0 ? { punch: true } : {}) }, Math.PI, world); deltas.push(Math.abs(f.stanceW - prev)); prev = f.stanceW; }
  assert.ok(f.stanceW > 0.95, `in the guard (${f.stanceW.toFixed(2)})`);
  assert.ok(f.weapon.grip === f.weapon.grips.default, 'the ready grip');
  run(f, world, secs(S.stance.combatFor + 2.5));
  assert.ok(f.stanceW < 0.05, `at rest again (${f.stanceW.toFixed(2)})`);
  assert.ok(f.weapon.grip === f.weapon.grips.rest, 'the resting grip');
  assert.ok(Math.max(...deltas) < 0.12, `eased: largest step ${Math.max(...deltas).toFixed(3)}`);
  // an enemy near does not hold him in the guard; a hit taken does
  world.enemies.push(enemy(0, 6));
  run(f, world, secs(1.5));
  assert.ok(f.stanceW < 0.05, 'still at rest beside an enemy');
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
  assert.equal(world.log.hits[0].dmg, Math.round(S.light.hits[0].damage * C.rage.damageMul));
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

test('walking and running armed he carries the sword in BOTH hands, either stance; standing still in the shoulder rest the off hand lets go', () => {
  const { f, world } = setup(true);
  run(f, world, secs(1));
  assert.ok(f.stanceW < 0.05 && f.ikW < 0.05, 'the shoulder rest: one hand');
  // walking, then running, from the shoulder rest: the off hand comes onto the handle and stays there
  run(f, world, secs(0.8), {}, { moveY: 0.4 });
  assert.ok(f.weights.Walk > 0.5 && f.ikW > 0.95, `walking: both hands (off hand weight ${f.ikW.toFixed(2)})`);
  assert.ok(offFistGap(f) < 0.05, `walking: the off fist on the handle (${offFistGap(f).toFixed(3)} m off)`);
  let worst = 0;
  for (let i = 0; i < secs(1.2); i++) { f.update(dt, { ...idle, moveY: 1 }, Math.PI, world); if (i > secs(0.4)) worst = Math.max(worst, offFistGap(f)); }
  assert.ok(f.weights.Run > 0.5 && f.ikW > 0.95, 'running: both hands');
  assert.ok(worst < 0.05, `running: the off fist never leaves the handle (worst ${worst.toFixed(3)} m)`);
  // stopping: back in the shoulder rest, the off hand lets go - eased, not dropped
  const w = [];
  for (let i = 0; i < secs(1.5); i++) { f.update(dt, idle, Math.PI, world); w.push(f.ikW); }
  assert.ok(w[w.length - 1] < 0.05, 'stopped in the rest: one hand again');
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1]) < 0.2, 'the off hand eases off, no snap');
});

test('the spin is two-handed from the wind-up to the recovery: the off fist stays on the handle, both arms within reach', () => {
  const { f, world } = setup(true);
  run(f, world, secs(0.5));
  f.update(dt, { ...idle, punch: true }, Math.PI, world);
  let worst = 0, frames = 0, minW = 1;
  for (let i = 0; i < secs(1.6) && f.state === 'punch'; i++) {
    f.update(dt, idle, Math.PI, world);
    if (f.clipT < 0.5) continue; // the off hand travelling onto the handle from the shoulder rest (~0.2 s)
    frames++; minW = Math.min(minW, f.ikW);
    worst = Math.max(worst, offFistGap(f));
    assert.ok(f.holdInfo && f.holdInfo.reachL < 0.99 && f.holdInfo.reachR < 0.99, `both arms within reach, never locked straight, at ${f.clipT.toFixed(2)} (${f.holdInfo && f.holdInfo.reachL.toFixed(2)} / ${f.holdInfo && f.holdInfo.reachR.toFixed(2)})`);
  }
  assert.ok(frames > 30, 'the spin played');
  assert.ok(minW > 0.95, `the off hand never lets go (least weight ${minW.toFixed(2)})`);
  assert.ok(worst < 0.05, `the off fist on the handle throughout (worst ${worst.toFixed(3)} m)`);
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
  const seq = [['spin', { punch: true }, {}, 2.0], ['run', {}, { moveY: 1 }, 1.0], ['kick', { kick: true }, {}, 1.6], ['block', { dodge: true, dodgeHeld: true }, { dodgeHeld: true }, 1.0], ['slam', { punch: true, punchHeld: true }, { punchHeld: true }, 0.7], ['slam release', {}, {}, 1.6]];
  for (const [label, first, held, s] of seq) for (let i = 0; i < secs(s); i++) { f.update(dt, { ...idle, ...held, ...(i === 0 ? first : {}) }, Math.PI, world); if (i % 6 === 0) check(`${label} ${i}`); }
});
