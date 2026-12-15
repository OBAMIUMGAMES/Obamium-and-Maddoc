// MATA NUI - fast travel's plain logic (src/js/world/fastTravel.js): the destinations (configuration lines joined to
// the island's landmarks), the book of the ones unlocked (kept between sessions), and what keeps him from travelling.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { TravelBook, travelBlock, travelDestinations, travelRecord } from '../../../src/js/world/fastTravel.js';

const LANDMARKS = [
  { id: 'ta_koro', name: 'Ta-Koro', region: 'ta', at: [858.4, 103.6], stand: [858.5, 83.0, 30] },
  { id: 'ga_koro', name: 'Ga-Koro', region: 'ga', at: [473.6, -669], stand: [486, -750, 0.2] },
  { id: 'onu_koro', name: 'Onu-Koro', region: 'onu', at: [-592, -843.6], layer: 'under' },
  { id: 'lake_of_fire', name: 'Lake of Fire', region: 'ta', at: [888, 219] },
];
const LINES = [
  { id: 'ta_koro', arrive: [876.7, -51.7], facing: -0.25 },
  { id: 'ga_koro' },
  { id: 'onu_koro' },
  { id: 'kini_nui' },          // (a landmark this island does not have)
];
const RULES = { enemyNear: 45, calmAfter: 4 };
const CALM = { alive: true, engaged: false, enemyNear: Infinity, sinceHurt: Infinity, grounded: true, fluid: null, cinematic: false };
const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };

test('destinations are the configuration lines whose landmark the island has, in their order', () => {
  const d = travelDestinations(LINES, LANDMARKS);
  assert.deepEqual(d.map((q) => q.id), ['ta_koro', 'ga_koro', 'onu_koro']);
  assert.equal(d[0].name, 'Ta-Koro');
  assert.equal(d[2].layer, 'under', 'an underground village is shown on the underground layer');
});

test('a destination arrives at its own point when given, else at its landmark\'s standing place, else at the landmark', () => {
  const [ta, ga, onu] = travelDestinations(LINES, LANDMARKS);
  assert.deepEqual(ta.arrive, { x: 876.7, z: -51.7, y: undefined, facing: -0.25 });
  assert.deepEqual(ga.arrive, { x: 486, z: -750, y: 0.2, facing: null }, 'the standing place carries its height');
  assert.deepEqual(onu.arrive, { x: -592, z: -843.6, y: undefined, facing: null });
});

test('a destination is locked until he has been at it; being at it unlocks it once', () => {
  const book = new TravelBook({ destinations: travelDestinations(LINES, LANDMARKS) });
  assert.equal(book.state('ta_koro'), 'locked');
  assert.equal(book.visit('lake_of_fire'), null, 'a landmark that is not a destination unlocks nothing');
  assert.equal(book.visit(null), null);
  assert.equal(book.visit('ta_koro').id, 'ta_koro', 'the first visit unlocks it');
  assert.equal(book.state('ta_koro'), 'open');
  assert.equal(book.visit('ta_koro'), null, 'a second visit is not news');
  assert.equal(book.state('lake_of_fire'), null, 'not a destination');
});

test('the unlocked destinations are kept between sessions', () => {
  const store = memory();
  const first = new TravelBook({ world: 'matanui', destinations: travelDestinations(LINES, LANDMARKS), store });
  first.visit('ga_koro');
  first.visit('ta_koro');
  assert.equal(store.m.get('toaku.travel.matanui'), '{"v":1,"open":["ga_koro","ta_koro"]}');
  const next = new TravelBook({ world: 'matanui', destinations: travelDestinations(LINES, LANDMARKS), store });
  assert.equal(next.isOpen('ta_koro'), true);
  assert.equal(next.isOpen('ga_koro'), true);
  assert.equal(next.isOpen('onu_koro'), false);
});

test('a broken or older record reads as nothing unlocked, and storage that fails does not stop the game', () => {
  for (const text of ['', 'not json', '{"v":0,"open":["ta_koro"]}', '{"v":1}', '{"v":1,"open":"ta_koro"}', 'null']) {
    assert.equal(travelRecord.read(text), null, text);
  }
  assert.deepEqual(travelRecord.read('{"v":1,"open":["ta_koro",7,"",null]}'), ['ta_koro'], 'only names are kept');
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  const book = new TravelBook({ destinations: travelDestinations(LINES, LANDMARKS), store: broken });
  assert.equal(book.isOpen('ta_koro'), false);
  assert.equal(book.visit('ta_koro').id, 'ta_koro', 'unlocked for the session');
  assert.equal(book.save(), false);
});

test('a destination added later (a village overhauled after this one) can be registered and unlocked', () => {
  const book = new TravelBook({ destinations: travelDestinations(LINES, LANDMARKS) });
  book.register({ id: 'kini_nui', name: 'Kini-Nui', region: 'le', layer: 'surface', at: [-325.6, 414.4], arrive: { x: -327, z: 417, y: 61.8, facing: null } });
  assert.equal(book.state('kini_nui'), 'locked');
  assert.equal(book.list.length, 4);
  assert.equal(book.visit('kini_nui').name, 'Kini-Nui');
});

test('he can travel when calm, on his feet and out of any fight', () => {
  assert.equal(travelBlock(CALM, RULES), null);
  assert.equal(travelBlock({ ...CALM, enemyNear: RULES.enemyNear + 0.1, sinceHurt: RULES.calmAfter + 0.1 }, RULES), null, 'just past both margins');
});

test('a fight, enemies about him or a blow a moment ago keep him from travelling', () => {
  assert.equal(travelBlock({ ...CALM, engaged: true }, RULES).code, 'combat');
  assert.equal(travelBlock({ ...CALM, enemyNear: RULES.enemyNear - 0.1 }, RULES).code, 'enemies');
  assert.equal(travelBlock({ ...CALM, sinceHurt: RULES.calmAfter - 0.1 }, RULES).code, 'hurt');
});

test('not while defeated, in a cinematic, in lava or water, or off his feet', () => {
  assert.equal(travelBlock({ ...CALM, alive: false }, RULES).code, 'down');
  assert.equal(travelBlock({ ...CALM, cinematic: true }, RULES).code, 'cinematic');
  assert.equal(travelBlock({ ...CALM, fluid: 'lava' }, RULES).code, 'lava');
  assert.equal(travelBlock({ ...CALM, fluid: 'water' }, RULES).code, 'water');
  assert.equal(travelBlock({ ...CALM, grounded: false }, RULES).code, 'footing');
  assert.equal(travelBlock(null, RULES).code, 'down');
  for (const s of [{ ...CALM, engaged: true }, { ...CALM, fluid: 'sea' }]) assert.ok(travelBlock(s, RULES).text.length > 0, 'every block says why');
});
