// The island's own traversal, surveyed (assets/world/matanui/traverse.json; design/mata-nui/env-overhaul/ROUTES.md).
// Nothing on the island is built for climbing or vaulting: its steep rock is climbed and its rocks, logs and stumps are
// vaulted as they are. tools/matanui/traversecheck.mjs found, for each place the island needs a way up, the natural
// climb nearest it, and natural obstacles in every region, and tried each with every playable fighter - the game's own
// traversal controller on the island's own ground. They are tried again here: a survey that no longer matches what the
// island's ground, its props or the traversal do is stale - re-run `node tools/matanui/traversecheck.mjs --write`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadIsland, groundAround, benchAt, validateClimb, validateVault, verdict, FIGHTERS, REGIONS, TRAVERSE_JSON, islandStamp, vaultOrder } from '../../../tools/matanui/traversecheck.mjs';
import { networkData, networkSpots, routeList } from '../../../src/js/traversal/network.js';
import { TRAVERSAL_ROUTES, TRAVERSAL_TEST_ROUTES } from '../../../src/js/traversal/routesData.js';
import { groundAlong } from '../../../src/js/traversal/surface.js';
import { DT } from './fixture.mjs';

const trav = JSON.parse(readFileSync(TRAVERSE_JSON, 'utf8'));
let isl = null;
/** The island as the pipeline wrote it (loaded once, by the first test that needs it). */
const island = () => isl || (isl = loadIsland());

test('the survey has natural climbs in every region and natural obstacles in every region but Kini-Nui, every one gone over by every fighter', () => {
  // Arrange / Act: the survey as written
  const bad = [...trav.climbs, ...trav.vaults].filter((e) => e.validation.status !== 'pass').map((e) => `${e.id} ${verdict(e.validation)}`);
  // Assert
  for (const r of REGIONS) {
    assert.ok(trav.climbs.some((c) => c.region === r), `a natural climb in ${r}`);
    if (r !== 'kini') assert.ok(trav.vaults.some((v) => v.region === r), `a natural obstacle in ${r}`);
  }
  assert.deepEqual(bad, [], 'every recorded climb and obstacle passes for every fighter');
  for (const u of trav.unclimbed || []) assert.ok(u.why, `${u.id}: the survey says why it has no natural climb`);
});

test('every recorded climb is still climbed by every fighter, over its lip onto the top, on the island as it is', () => {
  // Arrange
  const I = island(), bad = [];
  for (const c of trav.climbs) {
    // Act: the ground round the place it was found for, as the survey built it
    const val = validateClimb(groundAround(I, c.seed.x, c.seed.z), c);
    if (verdict(val) !== verdict(c.validation)) bad.push(`${c.id}: recorded ${verdict(c.validation)}, now ${verdict(val)} (${FIGHTERS.map((k) => `${k} ${val.fighters[k].stage}`).join('; ')})`);
  }
  // Assert
  assert.deepEqual(bad, [], 'stale or failing climbs (re-run node tools/matanui/traversecheck.mjs --write)');
});

test('every recorded natural obstacle is still vaulted or jumped over by every fighter', () => {
  // Arrange
  const I = island(), bad = [];
  for (const v of trav.vaults) {
    // Act
    const val = validateVault(groundAround(I, v.cx, v.cz, 25), v);
    if (verdict(val) !== verdict(v.validation)) bad.push(`${v.id}: recorded ${verdict(v.validation)}, now ${verdict(val)} (${FIGHTERS.map((k) => `${k} ${val.fighters[k].stage}`).join('; ')})`);
  }
  // Assert
  assert.deepEqual(bad, [], 'stale or failing obstacles (re-run node tools/matanui/traversecheck.mjs --write)');
});

test('nothing is built for climbing or vaulting in normal play but the climbs a village draws itself', () => {
  // Arrange / Act
  const play = networkData(TRAVERSAL_ROUTES), dev = networkData(TRAVERSAL_ROUTES, TRAVERSAL_TEST_ROUTES);
  // Assert: no vault box, and no block (a climbable face, a ledge) but one a village's own model draws (`look: 'site'`:
  // Le-Koro's strangler roots up the great tree, MATA_NUI_VILLAGE_MEASUREMENTS.md section 5.6) - no trial course
  for (const r of play.routes) {
    for (const b of r.blocks || []) assert.equal(b.look, 'site', `${r.id}/${b.id}: drawn by its village, not a trial block`);
    assert.equal((r.vaults || []).length, 0, `${r.id}: no vault box`);
  }
  assert.ok(play.routes.some((r) => (r.blocks || []).some((b) => b.id === 'le_climb' && b.climb)), "Le-Koro's climb is there")
  // (no ladder is left in normal play: Le-Koro's vine ladder gave way to the climb in 0.44.0, Onu-Koro's mine is a map of its own)
  // the old trial courses only in the developer's test area
  assert.ok(dev.routes.length > play.routes.length && dev.routes.some((r) => (r.blocks || []).length));
});

test("the survey tries the island's obstacles in an order of their own places, not of their places in the props' store", () => {
  // Arrange: four rocks, then the same rocks with ten more instances before them in props.bin (a village's trees
  // planted in a cell the file lists first): nothing about the rocks themselves changed
  const rocks = [{ i: 0, x: 10.24, z: -3.2 }, { i: 1, x: -869.76, z: 201.92 }, { i: 2, x: 603.6, z: 34.56 }, { i: 3, x: 14.08, z: -23.28 }];
  const later = rocks.map((c) => ({ ...c, i: c.i + 10 }));
  const order = (l) => vaultOrder(l).map((c) => `${c.x},${c.z}`);
  // Act / Assert: tried in the same order, so the survey picks the same ones
  assert.deepEqual(order(later), order(rocks));
  assert.notDeepEqual(order(rocks), rocks.map((c) => `${c.x},${c.z}`), 'and spread, not in the store\'s order');
});

test('the survey was made on the island as it is: its ground, its props and the kits of its rocks, logs and stumps', () => {
  // Arrange / Act: the digest of the data the ground rules read, now and when the survey was written
  const now = islandStamp();
  // Assert: a scatter, an export or a kit changed since makes every place in it stale
  assert.equal(trav.island, now, 'traverse.json was surveyed on other island data: node tools/matanui/traversecheck.mjs --write');
});

test('the teleport spots and the developer\'s route list are the survey\'s climbs and obstacles', () => {
  // Arrange / Act
  const spots = networkSpots(trav, TRAVERSAL_ROUTES), L = routeList(trav);
  // Assert: a spot at each climb's foot, facing it, and before each obstacle
  for (const e of [...trav.climbs, ...trav.vaults]) {
    assert.ok(spots[e.id], `${e.id}: a spot`);
    assert.deepEqual([spots[e.id].x, spots[e.id].z, spots[e.id].facing], [e.x, e.z, e.facing], `${e.id}: where the survey stood him`);
    // there exactly: a climb's foot is commonly scree too steep to walk, and the nearest walking ground can be off
    // the face (ko_c01: 2 m off it, CLIMB never lit there)
    assert.equal(spots[e.id].exact, true, `${e.id}: put there exactly, as the survey stood him`);
  }
  for (const id of Object.keys(TRAVERSAL_ROUTES.spots)) assert.ok(spots[id], `${id}: the base spots stay`);
  // every climb, then every obstacle
  assert.equal(L.length, trav.climbs.length + trav.vaults.length);
  assert.ok(L.slice(0, trav.climbs.length).every((e) => e.kind === 'route') && L.slice(trav.climbs.length).every((e) => e.kind === 'vault'));
  assert.ok(L.every((e) => e.status === 'pass'));
});

test("the survey names each climb's rock by the island's own materials: no climb is of a bare number", () => {
  // Arrange: the names island.json gives its materials (the terrain overhaul added three; the survey's own list, kept
  // apart, lacked them, and three climbs up Mount Ihu's new scree were "15 m of 32" in the developer's route list)
  const names = new Set([...island().meta.materials.map((m) => m.name), 'rock']);
  // Act
  const unnamed = trav.climbs.filter((c) => !names.has(c.material) || /\bof \d+\b/.test(c.name)).map((c) => `${c.id}: ${c.name}`);
  const others = [...trav.unclimbed.flatMap((u) => Object.keys(u.unclimbable || {})), ...Object.values(trav.steep).flatMap((o) => Object.keys(o.unclimbable || {}))];
  // Assert
  assert.deepEqual(unnamed, []);
  assert.deepEqual(others.filter((n) => !names.has(n)), [], 'the unclimbable grounds it counts are named too');
});

// ---- a regression on the island's own ground: no synthetic face reproduced it ----
test('climbing a boulder, a ledge in its face at his middle is no lip: his hands never snap him down to it', () => {
  // Arrange: Toaku at the foot of an Onu-Wahi cliff, at (-482, -860), facing it (0.61.0: whole cliff faces; before, a
  // crag on Naho's shore, at (263.5, -588); 0.53.0: Po-Koro's rebuild laid the
  // island's rocks anew; before, a boulder at (-1124, -712), and one in Ta-Wahi, at (-32, 252)). Its face has a ledge 1.4 m up,
  // about his middle: the ground along his way is flat over 0.3 m with steep rock under and over it. (The fixture was
  // the basalt hump south of Ta-Koro, where the old route ta_r08 stood, until the corrective pass's rocks rested on
  // their outlines and that one sank, then a boulder at (-13, 255) until Ga-Koro's rebuild laid the island's rocks anew;
  // that was the one face of Ta-Wahi's rocks with a ledge at his middle that the old
  // lip - the highest ground within reach - still held him under: 1.4 m up in 8 s, against 5.5 m climbed past it; this one, its ledge as high, he climbs 5.2 m)
  const I = island(), at = { x: -482, z: -859.7, facing: 5.498 };
  const env = groundAround(I, at.x, at.z), g = env.ground, fx = Math.sin(at.facing), fz = Math.cos(at.facing);
  const along = (u) => groundAlong(g, at.x, at.z, fx, fz, u), steep = (u) => along(u + 0.3) - along(u) > 0.3 * g.c.slowSlope;
  let ledge = null;
  for (let u = 0.5; u < 8 && ledge === null; u += 0.1) if (steep(u - 0.4) && !steep(u) && steep(u + 0.6)) ledge = u;
  assert.ok(ledge !== null, 'the fixture: a ledge in the face ahead (if the island changed here, find another such place)');
  const { f, tr, world } = benchAt('toaku', env, at);
  for (let i = 0; i < 15; i++) tr.update(DT, { input: { moveX: 0, moveY: 0 }, mag: 0, wishYaw: 0 }, world);
  // Act: CLIMB, the stick held up, for 8 s
  let worst = 0, frames = 0, gained = 0;
  const y0 = f.pos.y;
  for (let i = 0; i < 8 * 60; i++) {
    const before = f.pos.y, was = tr.mode;
    tr.update(DT, { input: { moveX: 0, moveY: 1, ...(i === 0 ? { climb: true } : {}) }, mag: 1, wishYaw: at.facing }, world);
    if (was === 'climb' && tr.mode === 'climb') { frames++; worst = Math.max(worst, before - f.pos.y); }
    gained = Math.max(gained, f.pos.y - y0);
  }
  // Assert: he climbed, and no frame on the face put him more than 0.1 m lower than the frame before
  assert.ok(frames > 60, `he climbs (${frames} frames on the face)`);
  assert.ok(gained > 2, `he goes up it (${gained.toFixed(2)} m)`);
  assert.ok(worst < 0.1, `never snapped down: the largest drop in a frame on the face is ${worst.toFixed(2)} m`);
});
