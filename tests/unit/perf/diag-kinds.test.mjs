// The kinds the diagnostic hides (src/js/perf/diag.js classifyWater, resolveKind; the Stage 0 plan §2): the water's
// children split by perflab's rule (tools/matanui/perflab.cjs), each kind resolved to its root objects, and a map
// with parts missing giving empty lists, never an error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyWater, resolveKind, KINDS } from '../../../src/js/perf/diag.js';

const obj = (name, o = {}) => ({ name, visible: true, ...o });
/** A mesh with the flow attribute (water.js's fresh water and lava surfaces). */
const flow = (name, renderOrder) => obj(name, { renderOrder, geometry: { getAttribute: (a) => (a === 'aFlow' ? {} : undefined) } });
const plain = (name) => obj(name, { renderOrder: 0, geometry: { getAttribute: () => undefined } });
const names = (list) => list.map((o) => o.name);

test('the water classifier: the first child is the sea, aFlow at render order -19 fresh water, other aFlow lava, the rest particles', () => {
  // (water.js adds the sea, then the flow surfaces, then the falls' splash, mist, steam and lava splash sprites)
  const kids = [plain('sea'), flow('fresh', -19), flow('lava', -18), plain('splash'), plain('mist'), obj('steam'), flow('lava2', 0)];
  const c = classifyWater(kids);
  assert.deepEqual(names(c.sea), ['sea']);
  assert.deepEqual(names(c.fresh), ['fresh']);
  assert.deepEqual(names(c.lava), ['lava', 'lava2']);
  assert.deepEqual(names(c.particles), ['splash', 'mist', 'steam']);
  const flowFirst = classifyWater([flow('fresh', -19), plain('sea?')]);
  assert.deepEqual([names(flowFirst.sea), names(flowFirst.fresh), names(flowFirst.particles)], [[], ['fresh'], ['sea?']], 'perflab tests aFlow first');
  for (const none of [undefined, null, []]) assert.deepEqual(classifyWater(none), { sea: [], fresh: [], lava: [], particles: [] });
});

/** A world with every part the kinds reach. */
function world() {
  const v1 = { group: obj('v1'), fx: { falls: obj('v1:lavafalls'), flames: obj('v1:flames'), smoke: { mesh: obj('v1:smoke') } } };
  const v2 = { group: obj('v2') };
  const player = { root: obj('player') };
  return {
    map: {
      tiles: { group: obj('tiles') }, villages: [v1, v2], cover: { group: obj('cover') }, props: { group: obj('props') },
      structures: { group: obj('structures') }, atmosphere: { sky: obj('sky') },
      water: { group: { children: [plain('sea'), flow('fresh', -19), flow('lava', -18), plain('splash')] } },
    },
    player, enemies: [{ root: obj('e1') }, { group: obj('e2') }], fighters: [{ mesh: obj('vs') }, player],
    effects: [obj('fx'), null, obj('fire')],
  };
}

test('each kind resolves to its root objects, without nulls or duplicates', () => {
  const w = world();
  const got = Object.fromEntries(KINDS.map((k) => [k, names(resolveKind(k, w))]));
  assert.deepEqual(got, {
    terrain: ['tiles'], village: ['v1', 'v2'], plants: ['cover'], props: ['props'], structures: ['structures'],
    water: ['sea', 'fresh'], lava: ['lava'], falls: ['v1:lavafalls'],
    particles: ['v1:flames', 'v1:smoke', 'splash', 'fx', 'fire'],
    sky: ['sky'], fighters: ['player', 'e1', 'e2', 'vs'], hud: [],
  });
  assert.deepEqual(resolveKind('cover', w), [], 'not a kind: nothing');
});

test('a map with parts missing gives empty lists, not an error', () => {
  const partial = [undefined, null, {}, { map: null }, { map: {} },
    { map: { tiles: {}, villages: [{}, null], water: {}, cover: null, atmosphere: {}, props: {}, structures: {} }, enemies: [null], effects: [] }];
  for (const w of partial) for (const k of KINDS) assert.deepEqual(resolveKind(k, w), [], `${k} of ${JSON.stringify(w)}`);
});
