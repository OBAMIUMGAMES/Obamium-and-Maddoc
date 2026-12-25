// Climbing what is registered, and only that (src/js/traversal/climbing.js): CLIMB before a registered face climbs
// it, hangs from its ledge and pulls up onto its top; walking into a wall never climbs; a ledge is caught in the air
// with CLIMB when the hands pass it; a vine ladder is climbed from its foot out onto the floor above; the sword is put
// away while the hands hold on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { buildRoutes, Routes } from '../../../src/js/traversal/routes.js';
import { bench, groundOf, run, control, DT } from './fixture.mjs';

const NORTH = Math.PI;      // facing -z: toward the faces below
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** Flat ground at 10: a 9 m wall (climb + ledge) and a 4.5 m step (ledge only), their faces looking +z at z = 2.5. */
function course(h = 9) {
  const g = groundOf(() => 10);
  const routes = buildRoutes(g, { routes: [{ id: 't', blocks: [
    { id: 'wall', x: 0, z: 0, yaw: 0, w: 12, d: 5, h, climb: true, ledge: true },
    { id: 'step', x: 14, z: 0, yaw: 0, w: 6, d: 5, h: 4.5, climb: false, ledge: true },
  ] }] });
  return { g, routes };
}
/** Modes in the order they came, each once. */
const trail = () => { const m = []; return { m, see: (mode) => { if (m[m.length - 1] !== mode) m.push(mode); } }; };

test('CLIMB before a registered wall climbs it, hangs from its ledge and pulls up onto its top', () => {
  for (const kind of FIGHTERS) {
    const { g, routes } = course();
    const { f, tr, world } = bench(kind, g, { x: 0, z: 2.5 + CONFIG[kind].radius + 0.4, facing: NORTH }, { routes });
    f.weapon = { prop: { visible: true } };
    run(tr, world, 0.2);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit before the wall`);
    const t = trail();
    let swordOut = false;
    run(tr, world, 16, 1, NORTH, { climb: true }, () => { t.see(tr.mode); if (tr.mode === 'climb' && f.weapon.prop.visible) swordOut = true; return t.m.length > 2 && tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['climbOn', 'climb', 'mantle', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y - 19) < 1e-6 && f.pos.z < 2.5, `${kind}: on top (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
    assert.equal(swordOut, false, `${kind}: no sword in a climber's hands`);
    assert.equal(f.weapon.prop.visible, true, `${kind}: back in hand on top`);
  }
});

test('walking into a wall never climbs it, and CLIMB with nothing registered there does nothing', () => {
  const { g, routes } = course();
  const { f, tr, world } = bench('toaku', g, { x: 0, z: 8, facing: NORTH }, { routes });
  const seen = new Set();
  run(tr, world, 3, 1, NORTH, {}, () => { seen.add(tr.mode); });
  assert.deepEqual([...seen], ['ground']);
  assert.ok(Math.abs(f.pos.z - (2.5 + f.radius)) < 0.05, 'stopped against it');
  // the same wall with nothing registered: a wall like any other
  const bare = bench('toaku', groundOf(() => 10), { x: 0, z: 4, facing: NORTH });
  bare.world.map.ground.addObstacle({ shape: 'box', x: 0, z: 0, hx: 6, hz: 2.5, yaw: 0, y0: 9, y1: 19, top: 19 });
  run(bare.tr, bare.world, 0.3, 0, NORTH, { climb: true });
  assert.equal(bare.tr.mode, 'ground');
  assert.equal(bare.tr.dbg.plan, null);
});

test('falling past a ledge, CLIMB catches it when the hands reach it; without CLIMB he falls past', () => {
  for (const kind of FIGHTERS) {
    const drop = (pressAt, my = 0) => {
      const { g, routes } = course();
      const { f, tr, world } = bench(kind, g, { x: 14, z: 2.5 + CONFIG[kind].radius + 0.35, y: 14.4, facing: NORTH }, { routes });
      f.onGround = false; f.groundY = 10;
      const t = trail();
      for (let i = 0; i < 260; i++) {
        const c = control(0, NORTH, i === Math.round(pressAt / DT) ? { climb: true } : {});
        if (my && tr.mode !== 'air' && !t.m.includes('hang')) c.input.moveY = my;
        tr.update(DT, c, world);
        t.see(tr.mode);
      }
      return { f, tr, modes: t.m };
    };
    const caught = drop(0.42);
    assert.deepEqual(caught.modes, ['air', 'mantle', 'ground'], `${kind}: caught, and up over it`);
    assert.ok(Math.abs(caught.f.pos.y - 14.5) < 1e-6, `${kind}: on top of it`);
    const held = drop(0.42, -1);
    assert.deepEqual(held.modes, ['air', 'mantle', 'hang', 'climb'].slice(0, held.modes.length), `${kind}: the stick held down, he hangs there (${held.modes.join('>')})`);
    assert.ok(held.modes.includes('hang'), `${kind}: ${held.modes.join('>')}`);
    const missed = drop(-1);
    assert.deepEqual(missed.modes.slice(0, 1), ['air'], kind);
    assert.ok(!missed.modes.includes('hang') && missed.f.pos.y === 10, `${kind}: fell past it to the ground`);
  }
});

test('a vine ladder is climbed from its foot out onto the floor above', () => {
  const g = groundOf(() => 5);
  // a deck 12 m up whose rim the vines hang from (the climber faces -z, into the deck)
  g.addDeck({ shape: 'box', x: 0, z: -6, hx: 4, hz: 6, yaw: 0, top: 17 });
  const routes = buildRoutes(g, { routes: [{ id: 'v', ladders: [{ id: 'vines', rim: [0, 0], top: 17, facing: NORTH, hang: 0.18, exitIn: 1.6, width: 1.1 }] }] });
  assert.equal(routes.ladders.length, 1);
  const { f, tr, world } = bench('toaku', g, { x: 0, z: 1.6, facing: NORTH }, { routes });
  run(tr, world, 0.2);
  assert.equal(tr.avail.climb, true, 'CLIMB lit at its foot');
  const t = trail();
  run(tr, world, 20, 1, NORTH, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
  assert.deepEqual(t.m, ['ease', 'ladder', 'mantle', 'ground']);
  assert.ok(Math.abs(f.pos.y - 17) < 1e-6 && f.pos.z < 0, `on the floor above (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
});

test('walked in under a leaning ladder, up to the wall it rests on, CLIMB is still lit and takes him up it', () => {
  for (const kind of FIGHTERS) {
    // a terrace 4 m up, its wall facing +z at z = 0; a ladder leaning on its edge, its foot 2 m out (as in Onu-Koro's
    // mine, where the terrace's wall stands about 2 m behind a ladder's foot)
    const g = groundOf(() => 5);
    g.addObstacle({ shape: 'box', x: 0, z: -4, hx: 4, hz: 4, yaw: 0, y0: 4, y1: 9, top: 9 });
    g.addDeck({ shape: 'box', x: 0, z: -4, hx: 4, hz: 4, yaw: 0, top: 9 });
    const routes = new Routes();
    routes.addLadder({ id: 'lad', foot: { x: 0, y: 5, z: 2 }, top: { x: 0, y: 9, z: 0 }, facing: NORTH, exit: { x: 0, y: 9, z: -0.9 }, width: 0.8 });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 4.5, facing: NORTH }, { routes });
    run(tr, world, 2.5, 1, NORTH);
    assert.ok(f.pos.z < 2 - 0.3 && f.pos.z > 0, `${kind}: under it, against the wall (z ${f.pos.z.toFixed(2)})`);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit under it`);
    const t = trail();
    run(tr, world, 20, 1, NORTH, { climb: true }, () => { t.see(tr.mode); return t.m.length > 2 && tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['ease', 'ladder', 'mantle', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y - 9) < 1e-6 && f.pos.z < 0, `${kind}: on the terrace (${f.pos.z.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
  }
});

test('on a face, the stick held to the side climbs across it between its sides (lateral climbing), shown with the braced shimmy', () => {
  const EAST = Math.PI / 2, WEST = -Math.PI / 2;
  for (const kind of FIGHTERS) {
    const { g, routes } = course(16);
    const { f, tr, world } = bench(kind, g, { x: 0, z: 2.5 + CONFIG[kind].radius + 0.4, facing: NORTH }, { routes });
    run(tr, world, 0.2);
    run(tr, world, 3, 1, NORTH, { climb: true }, () => tr.mode === 'climb' && !tr.on && f.pos.y > 12);
    run(tr, world, 1.5);                                   // (the stick let go: his first pulls done, he holds on where he is)
    assert.equal(tr.mode, 'climb', `${kind}: on the face`);
    // (the stick to one side: its raw x, toward `yaw` as the camera sees it)
    const across = (mx, yaw, secs, each) => {
      for (let i = 0; i < Math.round(secs / DT); i++) { tr.update(DT, { input: { moveX: mx, moveY: 0 }, mag: Math.abs(mx), wishYaw: yaw }, world); if (each) each(); }
    };
    const T = {}, pose = () => { for (const n of f.channels) T[n] = 0; tr.animTargets(T, f.inst.actions); return T; };
    const y0 = f.pos.y, x0 = f.pos.x;
    let right = 0;
    across(1, EAST, 1, () => { right = Math.max(right, pose().TR_ShimmyR || 0); });
    assert.equal(tr.mode, 'climb', `${kind}: still on the face`);
    assert.ok(f.pos.x > x0 + 0.4, `${kind}: across to his right (${x0.toFixed(2)} -> ${f.pos.x.toFixed(2)})`);
    assert.ok(Math.abs(f.pos.y - y0) < 1e-6, `${kind}: at the same height`);
    assert.ok(right > 0.9, `${kind}: the braced shimmy shown (${right.toFixed(2)})`);
    // to the face's side and no farther (its lateral bound), then back the other way
    across(1, EAST, 20);
    assert.ok(Math.abs(f.pos.x - (6 - tr.R * 0.5)) < 1e-6, `${kind}: stopped at its east side (${f.pos.x.toFixed(3)})`);
    across(1, WEST, 1);
    assert.ok(f.pos.x < 6 - tr.R * 0.5 - 0.4, `${kind}: back west (${f.pos.x.toFixed(2)})`);
    run(tr, world, 0.5);
    // the stick held more up than to the side: up the face, not across it
    const x1 = f.pos.x, y1 = f.pos.y;
    for (let i = 0; i < 30; i++) tr.update(DT, { input: { moveX: 0.4, moveY: 0.9 }, mag: 0.98, wishYaw: NORTH }, world);
    assert.ok(Math.abs(f.pos.x - x1) < 1e-6 && f.pos.y > y1 + 0.2, `${kind}: up, not across`);
    // on a ladder nothing goes across (poseClimb shows no shimmy without a face)
    tr.side = 0.5; const face = tr.face; tr.face = null;
    const p = pose();
    assert.ok(!(p.TR_ShimmyR > 0) && !(p.TR_ShimmyL > 0), `${kind}: no shimmy off a face`);
    tr.face = face; tr.side = 0;
  }
});

test('JUMP on a wall or a ledge dives off it, away from it, headlong into the roll; with no room to land he only lets go', () => {
  for (const kind of FIGHTERS) {
    const { g, routes } = course(16);
    const { f, tr, world } = bench(kind, g, { x: 0, z: 2.5 + CONFIG[kind].radius + 0.4, facing: NORTH }, { routes });
    run(tr, world, 0.2);
    run(tr, world, 4, 1, NORTH, { climb: true }, () => tr.mode === 'climb' && !tr.on && f.pos.y > 12);
    assert.equal(tr.mode, 'climb', kind);
    const t = trail(), z0 = f.pos.z;
    let rolled = false;
    run(tr, world, 4, 0, NORTH, { jump: true }, () => { t.see(tr.mode); if (tr.mode === 'land' && tr.land.kind === 'roll') rolled = true; return tr.mode === 'ground'; });
    assert.deepEqual(t.m, ['wallDive', 'air', 'land', 'ground'], `${kind}: ${t.m.join('>')}`);
    assert.ok(rolled, `${kind}: down in the roll`);
    assert.ok(f.pos.z > z0 + 3 && f.pos.y === 10, `${kind}: ${(f.pos.z - z0).toFixed(1)} m out from it`);
    assert.ok(Math.abs(Math.sin(f.facing)) < 0.1 && Math.cos(f.facing) > 0.9, `${kind}: facing the way he went`);
    // a wall 3 m behind him
    const b = course(16);
    b.g.addObstacle({ shape: 'box', x: 0, z: 7.5 + CONFIG[kind].radius, hx: 6, hz: 1, yaw: 0, y0: 9, y1: 30, top: 30 });
    const w = bench(kind, b.g, { x: 0, z: 2.5 + CONFIG[kind].radius + 0.4, facing: NORTH }, { routes: b.routes });
    run(w.tr, w.world, 0.2);
    run(w.tr, w.world, 4, 1, NORTH, { climb: true }, () => w.tr.mode === 'climb' && !w.tr.on && w.f.pos.y > 12);
    const t2 = trail();
    run(w.tr, w.world, 0.3, 0, NORTH, { jump: true }, () => { t2.see(w.tr.mode); });
    assert.equal(t2.m[0], 'air', `${kind}: only let go (${t2.m.join('>')})`);
  }
});

test('the edge of a wall is taken as soon as the hands reach it: no cycle more than the wall needs', () => {
  for (const kind of FIGHTERS) {
    for (const h of [7.5, 9, 12]) {
      const g = groundOf(() => 10);
      const routes = buildRoutes(g, { routes: [{ id: 't', blocks: [{ id: 'wall', x: 0, z: 0, yaw: 0, w: 12, d: 5, h, climb: true, ledge: true }] }] });
      const { f, tr, world } = bench(kind, g, { x: 0, z: 2.5 + CONFIG[kind].radius + 0.4, facing: NORTH }, { routes });
      run(tr, world, 0.2);
      let from = null;
      run(tr, world, 20, 1, NORTH, { climb: true }, () => { if (tr.mode === 'climb') from = f.pos.y; return tr.mode === 'ground'; });
      if (from === null) continue;                                            // (within a jump's reach: no climb at all)
      assert.ok(10 + h - from >= tr.M.reach - 0.15, `${kind}, ${h} m: taken with the edge ${(10 + h - from).toFixed(2)} m over his feet (his reach ${tr.M.reach.toFixed(2)})`);
      assert.equal(f.pos.y, 10 + h, `${kind}: on top`);
    }
  }
});
