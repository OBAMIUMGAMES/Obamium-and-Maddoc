// The permanent climbing network (assets/world/matanui/routes.json; design/mata-nui/env-overhaul/ROUTES.md): the
// routes and vaultable obstacles tools/matanui/10_routes.mjs placed on the island, each tried again here by every
// playable fighter with the game's own traversal controller on the island's own ground (tools/matanui/routecheck.mjs)
// - a route's or a vault's recorded validation must be what that check finds now. A failure here after the island,
// its props or the traversal changed means the registry is stale: re-run `node tools/matanui/10_routes.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadIsland, loadNetwork, validateRoute, validateVault, verdict, FIGHTERS } from '../../../tools/matanui/routecheck.mjs';
import { networkData, networkSpots, routeList } from '../../../src/js/traversal/network.js';
import { TRAVERSAL_ROUTES, TRAVERSAL_TEST_ROUTES } from '../../../src/js/traversal/routesData.js';
import { CONFIG } from '../../../src/js/config.js';
import { readFileSync } from 'node:fs';
import { ROUTES_MD, registryMarkdown, withRegistry } from '../../../tools/matanui/routesdoc.mjs';

const isl = loadIsland();
const net = loadNetwork();
/** Spec 12's budgets per region: [fewest, most]. */
const BUDGET = { ta: [5, 8], ga: [5, 8], po: [10, 15], le: [6, 10], ko: [15, 20], onu: [4, 6], kini: [3, 5] };

test('the network has 48-72 routes, every region within its budget', () => {
  assert.ok(net, 'routes.json exists');
  assert.ok(net.routes.length >= 48 && net.routes.length <= 72, `${net.routes.length} routes`);
  for (const [region, [lo, hi]] of Object.entries(BUDGET)) {
    const n = net.routes.filter((r) => r.region === region).length;
    assert.ok(n >= lo && n <= hi, `${region}: ${n} routes (budget ${lo}-${hi})`);
  }
});

test('every route carries the registry fields spec 12 lists, consistent with its blocks', () => {
  const ids = new Set();
  for (const r of net.routes) {
    assert.ok(!ids.has(r.id), `${r.id} unique`); ids.add(r.id);
    assert.ok(BUDGET[r.region], `${r.id}: region ${r.region}`);
    assert.equal(r.at.length, 3, `${r.id}: world coordinates`);
    assert.ok(Number.isFinite(r.yaw), `${r.id}: surface orientation`);
    const tiers = r.blocks.filter((b) => b.climb && b.ledge);
    assert.ok(tiers.length >= 1 && tiers.length === r.tiers, `${r.id}: its tiers`);
    for (const k of ['entry', 'volume', 'lateral', 'ledges']) assert.equal(r[k].length, tiers.length, `${r.id}: one ${k} per tier`);
    for (const e of r.entry) assert.ok(Number.isFinite(e.facing) && Number.isFinite(e.y), `${r.id}: entry anchor`);
    for (const l of r.lateral) assert.ok(l.s1 > l.s0 && l.len > 2 * CONFIG.traversal.climb.shimmyEnd, `${r.id}: lateral bounds`);
    assert.ok(r.mantle && Math.abs(r.mantle.y - (tiers[tiers.length - 1].base + tiers[tiers.length - 1].h)) < 0.02, `${r.id}: the mantle destination on its last top`);
    assert.ok(r.chunk && r.chunk.tile.length === 2, `${r.id}: its terrain chunk`);
    assert.deepEqual(Object.keys(r.supports.fighters).sort(), [...FIGHTERS].sort(), `${r.id}: supported character dimensions`);
    for (const k of FIGHTERS) assert.equal(r.supports.fighters[k].height, CONFIG[k].height, `${r.id}: ${k}'s height as configured`);
    assert.ok(r.validation && r.validation.status && r.validation.fighters, `${r.id}: validation status`);
    assert.ok(r.h >= 4.5 && r.h <= 21, `${r.id}: ${r.h} m`);
  }
});

test('the fighters checked are the three playable ones (no Tonua)', () => {
  assert.deepEqual(Object.keys(net.fighters).sort(), ['dreadnought', 'tahu', 'toaku']);
  for (const e of [...net.routes, ...net.vaults]) assert.deepEqual(Object.keys(e.validation.fighters).sort(), ['dreadnought', 'tahu', 'toaku'], e.id);
});

test('every route still climbs as recorded, and every fighter climbs every route to its mantle destination', () => {
  const bad = [];
  for (const r of net.routes) {
    const val = validateRoute(isl, net, r);
    if (verdict(val) !== verdict(r.validation) || val.status !== 'pass') {
      bad.push(`${r.id}: now ${verdict(val)}, recorded ${verdict(r.validation)} (${FIGHTERS.map((k) => `${k} ${val.fighters[k].stage}`).join('; ')})`);
    }
  }
  assert.deepEqual(bad, [], 'stale or failing routes (re-run node tools/matanui/10_routes.mjs)');
});

test('every vaultable obstacle is still vaulted as recorded, by every fighter', () => {
  assert.ok(net.vaults.length >= 30, `${net.vaults.length} vaults`);
  const bad = [];
  for (const v of net.vaults) {
    const val = validateVault(isl, net, v);
    if (verdict(val) !== verdict(v.validation) || val.status !== 'pass') bad.push(`${v.id}: now ${verdict(val)}, recorded ${verdict(v.validation)}`);
  }
  assert.deepEqual(bad, [], 'stale or failing vaults (re-run node tools/matanui/10_routes.mjs)');
});

test('every vault is a natural obstacle within every fighter\'s vault limits', () => {
  const kinds = new Set(['log', 'driftwood', 'root', 'boulder', 'ridge', 'ice', 'debris']);
  for (const v of net.vaults) {
    assert.ok(kinds.has(v.kind), `${v.id}: ${v.kind}`);
    for (const k of FIGHTERS) {
      const P = { ...CONFIG.traversal.characters.default, ...CONFIG.traversal.characters[k] }, H = CONFIG[k].height;
      assert.ok(v.h <= P.vaultMax * H, `${v.id}: ${v.h} m within ${k}'s vault (${(P.vaultMax * H).toFixed(2)})`);
      assert.ok(v.d <= Math.max(P.vaultDepth, P.leapDepth), `${v.id}: ${v.d} m deep, within ${k}'s reach over it`);
    }
  }
});

test('normal play registers the network and the ladders, never the old trial courses', () => {
  assert.equal(CONFIG.traversal.network.testCourses, false, 'the test area is off');
  const data = networkData(net, TRAVERSAL_ROUTES, null);
  const ids = data.routes.map((r) => r.id);
  for (const t of TRAVERSAL_TEST_ROUTES.routes) assert.ok(!ids.includes(t.id), `${t.id} not in normal play`);
  assert.ok(ids.includes('le_koro'), 'the vine ladder stays');
  assert.equal(data.ladderPieces.length, 1, "Onu-Koro's mine ladders stay");
  const spots = networkSpots(net, TRAVERSAL_ROUTES, null);
  for (const e of [...net.routes, ...net.vaults]) assert.ok(spots[e.id], `a teleport spot for ${e.id}`);
  assert.ok(!spots.po_wall, 'no spot of the test area');
  assert.equal(routeList(net).length, net.routes.length + net.vaults.length, 'the developer route list');
});

test('the developer route list leads each route to its top (the developer map draws the way) and no vault anywhere', () => {
  const list = routeList(net);
  for (const e of list.filter((q) => q.kind === 'route')) {
    const r = net.routes.find((q) => q.id === e.id);
    assert.deepEqual(e.top, { x: r.mantle.x, y: r.mantle.y, z: r.mantle.z }, `${e.id}: its top is its mantle destination`);
    assert.ok(e.top.y > e.y, `${e.id}: the top is above the foot`);
  }
  for (const e of list.filter((q) => q.kind === 'vault')) assert.equal(e.top, null, `${e.id}: a vault has no top`);
});

test('ROUTES.md\'s registry tables say what routes.json says', () => {
  const page = readFileSync(ROUTES_MD, 'utf8');
  assert.ok(withRegistry(page, registryMarkdown(net)) === page, 'design/mata-nui/env-overhaul/ROUTES.md is stale: run node tools/matanui/routesdoc.mjs');
});
