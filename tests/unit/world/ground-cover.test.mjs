// The ground cover's layout (src/js/world/groundCoverData.js; the geology overhaul: MATA_NUI_GEOLOGY_OVERHAUL.md, "Grass"
// and "Ferns"): where every tuft and fern stands follows from the place alone, the grass thins with the distance
// tuft by tuft, nothing grows where the ground does not let it, and the adaptive quality drifts instead of switching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverHash, keptAt, goneAt, pickWeighted, coverPatch, gatherFerns, adaptQuality, sortCardsByGone, cardsReaching, coverPatchSteps, CARD_STRIDE, FERN_STRIDE } from '../../../src/js/world/groundCoverData.js';
import { CONFIG } from '../../../src/js/config.js';

const COVER = CONFIG.matanui.cover, KEEP = COVER.grass.keep;
const CARDS = [
  { rect: [0, 0, 0.25, 0.125], size: [1, 0.5], root: 0.05 }, { rect: [0.25, 0, 0.25, 0.125], size: [1, 0.5], root: 0.05 },
  { rect: [0.5, 0, 0.25, 0.125], size: [1, 0.5], root: 0.05 }, { rect: [0.75, 0, 0.25, 0.125], size: [1, 0.5], root: 0.05 },
  { rect: [0, 0.25, 0.25, 0.125], size: [0.9, 0.4], root: 0.3 },
];
const KINDS = { green: [0], lush: [1], seed: [2], sparse: [0], dry: [3], fern: [4] };
/** A meadow: grass everywhere at `grass`, ferns at `fern`, on level ground at height 5 that lets everything grow. */
const layout = (grass = 0.6, fern = 0.3, dry = 0, ground = null) => ({
  size: COVER.patch, grass: COVER.grass, fern: COVER.fern, kinds: KINDS, cards: CARDS, ferns: [{ size: [1, 0.4] }],
  mask: (c) => [grass, dry, fern][c],
  ground: ground || ((x, z, out) => { out.y = 5; out.gx = 0; out.gz = 0; out.grass = 1; out.fern = 1; return true; }),
});
// (room for a patch twice the game's across at full masks, whatever its size and spacings are)
const ROOM = { cards: Math.ceil((2 * COVER.patch / COVER.grass.spacing + 2) ** 2 + (2 * COVER.patch / COVER.fern.spacing + 2) ** 2), ferns: Math.ceil((2 * COVER.patch / COVER.fern.spacing + 2) ** 2) };
const buffers = () => ({ cards: new Float32Array(ROOM.cards * CARD_STRIDE), ferns: new Float32Array(ROOM.ferns * FERN_STRIDE) });
const lay = (ix, iz, o) => { const b = buffers(); const n = coverPatch(ix * COVER.patch, iz * COVER.patch, o, b); return { ...n, b }; };

test('a place has the same random number every time, and different places and uses have different ones', () => {
  assert.equal(coverHash(12, -7, 3), coverHash(12, -7, 3));
  const seen = new Set();
  for (let i = -40; i < 40; i++) for (let k = -40; k < 40; k++) { const h = coverHash(i, k, 1); assert.ok(h >= 0 && h < 1); seen.add(Math.floor(h * 1e6)); }
  assert.ok(seen.size > 6300, `6,400 lattice points gave ${seen.size} different numbers`);
  // (even over the island: no drift toward one end of the range)
  let sum = 0;
  for (let i = 0; i < 4000; i++) sum += coverHash(i * 7 - 900, i * 13 + 300, 4);
  assert.ok(Math.abs(sum / 4000 - 0.5) < 0.02, `mean ${sum / 4000}`);
  assert.notEqual(coverHash(5, 5, 1), coverHash(5, 5, 2));
});

test('the grass thins with the distance as the config says: all of it near, none at its reach, never more farther off', () => {
  assert.equal(keptAt(0, KEEP), 1);
  assert.equal(keptAt(KEEP[0][0], KEEP), 1, 'all the tufts out to the first distance');
  assert.equal(keptAt(KEEP[KEEP.length - 1][0], KEEP), 0);
  assert.equal(keptAt(500, KEEP), 0);
  let last = 1;
  for (let d = 0; d <= 80; d += 0.5) { const s = keptAt(d, KEEP); assert.ok(s <= last + 1e-12, `at ${d} m`); last = s; }
  // (the brief's first target: detailed grass to 25-40 m)
  assert.ok(keptAt(25, KEEP) >= 0.45 && keptAt(40, KEEP) > 0.1, 'grass still stands at 25 m and at 40 m');
});

test('each tuft goes at its own distance: the share still standing at any distance is what the config says', () => {
  const N = 20000, gone = Array.from({ length: N }, (_, i) => goneAt((i + 0.5) / N, KEEP));
  for (const d of [5, 12, 18, 26, 33, 40, 48, 55]) {
    const standing = gone.filter((g) => g > d).length / N;
    assert.ok(Math.abs(standing - keptAt(d, KEEP)) < 0.002, `at ${d} m ${standing} stand, the config says ${keptAt(d, KEEP)}`);
  }
  assert.ok(gone.every((g) => g >= KEEP[0][0] && g <= KEEP[KEEP.length - 1][0]));
  // (a lower rank is seen farther: no tuft reappears behind one that has gone)
  for (let i = 1; i < N; i += 97) assert.ok(gone[i] <= gone[i - 1] + 1e-9);
});

test('a list is picked from by its weights', () => {
  const n = [0, 0, 0];
  for (let i = 0; i < 6000; i++) n[pickWeighted((i + 0.5) / 6000, [1, 2, 3])]++;
  assert.deepEqual(n, [1000, 2000, 3000]);
  assert.equal(pickWeighted(0.999999, [1, 0]), 0, 'a weight of 0 is never picked');
});

test('the same patch has the same plants whenever it is laid, and its neighbours do not change them', () => {
  const o = layout();
  const a = lay(3, -2, o);
  lay(4, -2, o); lay(3, -1, o);                                    // (other patches made in between)
  const b = lay(3, -2, o);
  assert.equal(a.cards, b.cards);
  assert.equal(a.ferns, b.ferns);
  assert.deepEqual(Array.from(a.b.cards.subarray(0, a.cards * CARD_STRIDE)), Array.from(b.b.cards.subarray(0, b.cards * CARD_STRIDE)));
  assert.ok(a.cards > 100 && a.ferns > 5, `a meadow patch carries plants (${a.cards} cards, ${a.ferns} ferns)`);
});

test('every plant stands inside its own patch: two patches never lay the same tuft', () => {
  const o = layout(1, 1), P = COVER.patch;
  for (const [ix, iz] of [[0, 0], [-3, 5], [7, -1]]) {
    const r = lay(ix, iz, o);
    for (let i = 0; i < r.cards; i++) {
      const x = r.b.cards[i * CARD_STRIDE], z = r.b.cards[i * CARD_STRIDE + 2];
      // (a lattice point belongs to the patch its unmoved place is in; its jitter is under half a spacing)
      const reach = COVER.fern.spacing * 0.5;
      assert.ok(x > ix * P - reach && x < (ix + 1) * P + reach && z > iz * P - reach && z < (iz + 1) * P + reach, `card at ${x}, ${z} of patch ${ix}, ${iz}`);
    }
  }
  // the lattice points of two neighbours are different points: together they lay as many as one patch twice as wide would
  const one = lay(0, 0, o).cards, two = lay(1, 0, o).cards;
  const wide = coverPatch(0, 0, { ...o, size: P * 2 }, buffers()).cards, below = coverPatch(0, P, { ...o, size: P }, buffers()).cards;
  const rest = coverPatch(P, P, { ...o, size: P }, buffers()).cards;
  assert.equal(one + two + below + rest, wide);
});

test('the grass is as thick as its mask says: half the mask, half the tufts; no mask, none', () => {
  const full = lay(0, 0, layout(1, 0)).cards, half = lay(0, 0, layout(0.5, 0)).cards, none = lay(0, 0, layout(0, 0)).cards;
  assert.equal(none, 0);
  assert.ok(Math.abs(half / full - 0.5) < 0.08, `${half} of ${full}`);
  const perSquareMetre = full / (COVER.patch * COVER.patch);
  assert.ok(Math.abs(perSquareMetre - 1 / (COVER.grass.spacing ** 2)) < 0.3, `${perSquareMetre.toFixed(2)} tufts a square metre at full mask`);
});

test('nothing grows where the ground does not let it: water, rock, a steep face', () => {
  const refuses = lay(0, 0, layout(1, 1, 0, () => false));
  assert.equal(refuses.cards + refuses.ferns, 0);
  // grass only on the west half; ferns nowhere
  const west = lay(0, 0, layout(1, 1, 0, (x, z, out) => { out.y = 2; out.gx = 0; out.gz = 0; out.grass = x < COVER.patch / 2 ? 1 : 0; out.fern = 0; return true; }));
  assert.equal(west.ferns, 0);
  assert.ok(west.cards > 50);
  for (let i = 0; i < west.cards; i++) assert.ok(west.b.cards[i * CARD_STRIDE] < COVER.patch / 2);
});

test('a tuft stands on the ground it was given and carries its slope; a dry mask gives dry cards', () => {
  const slope = lay(2, 2, layout(1, 0, 0, (x, z, out) => { out.y = 10 + x * 0.2; out.gx = 0.2; out.gz = 0; out.grass = 1; out.fern = 0; return true; }));
  for (let i = 0; i < slope.cards; i++) {
    const q = i * CARD_STRIDE;
    assert.ok(Math.abs(slope.b.cards[q + 1] - (10 + slope.b.cards[q] * 0.2)) < 1e-3, 'its foot on the ground');
    assert.ok(Math.abs(slope.b.cards[q + 14] - 0.2) < 1e-6, 'the ground\'s gradient with it');
    assert.equal(slope.b.cards[q + 12], 0, 'grass is there from the nearest');
    assert.ok(slope.b.cards[q + 13] > 0 && slope.b.cards[q + 13] <= KEEP[KEEP.length - 1][0], 'and gone by the grass\'s reach');
  }
  assert.ok(slope.minY >= 10 + 2 * COVER.patch * 0.2 - 0.5 && slope.maxY > slope.minY);
  const dry = lay(0, 0, layout(1, 0, 1));
  for (let i = 0; i < dry.cards; i++) assert.equal(dry.b.cards[i * CARD_STRIDE + 8], CARDS[3].rect[0], 'a dry card\'s cell');
});

test('a fern is a mesh near the camera and a card from where its middle mesh ends to the cards\' reach', () => {
  const r = lay(0, 0, layout(0, 1));
  assert.equal(r.cards, r.ferns, 'one card a fern');
  for (let i = 0; i < r.ferns; i++) {
    const c = i * CARD_STRIDE, f = i * FERN_STRIDE;
    assert.equal(r.b.cards[c + 12], COVER.fern.reach[1]);
    assert.ok(r.b.cards[c + 13] >= COVER.fern.keep[0][0] && r.b.cards[c + 13] <= COVER.fern.reach[2]);
    assert.equal(r.b.cards[c], r.b.ferns[f], 'the card stands where the fern does');
    const s = r.b.ferns[f + 3];
    assert.ok(s >= COVER.fern.scale[0] && s <= COVER.fern.scale[1]);
    assert.ok(Math.abs(Math.hypot(r.b.ferns[f + 4], r.b.ferns[f + 5]) - 1) < 1e-5, 'a turn');
  }
  assert.ok(COVER.fern.reach[0] < COVER.fern.reach[1] && COVER.fern.reach[1] < COVER.fern.reach[2]);
});

test('the ferns drawn as meshes are those in reach, and past the nearest only those the camera can face', () => {
  const ferns = new Float32Array(4 * FERN_STRIDE);
  [[0, 3], [0, 30], [0, -30], [0, 200]].forEach(([x, z], i) => { ferns.set([x, 0, z, 1, 1, 0, 0, 0], i * FERN_STRIDE); });
  const out = [new Float32Array(8 * FERN_STRIDE)], counts = [0];
  const see = { reach: 60, always: 9, cos: Math.cos((62 * Math.PI) / 180) };
  gatherFerns([{ ferns, fernCount: 4 }], 0, 0, 0, 1, see, out, counts);      // looking toward +z
  assert.equal(counts[0], 2, 'the near one and the one ahead; not the one behind, not the one out of reach');
  assert.deepEqual([out[0][2], out[0][FERN_STRIDE + 2]], [3, 30]);
  gatherFerns([{ ferns, fernCount: 4 }], 0, 0, 0, -1, see, out, counts);     // turned round: the near one stays
  assert.deepEqual([out[0][2], out[0][FERN_STRIDE + 2]], [3, -30]);
  gatherFerns([{ ferns, fernCount: 4 }], 0, 0, 0, 0, see, out, counts);      // looking straight down: every way
  assert.equal(counts[0], 3);
});

test('the adaptive quality drifts: one long frame changes nothing, sustained slow frames lower it, fast ones bring it back', () => {
  const A = CONFIG.matanui.quality;
  assert.ok(Math.abs(A.slow - 33.3) < 0.1 && A.fast < 20 && A.fast > 16.67, 'slow is 30 FPS; fast is 60 FPS with a little room');
  assert.ok(A.min >= 0.5 && A.min < 1 && A.detail > 0.5 && A.detail <= 1, 'the lowest quality still draws most of it');
  const s = { q: 1, ms: 16.7 };
  for (let i = 0; i < 600; i++) adaptQuality(s, 1 / 60, A);
  assert.equal(s.q, 1, 'at 60 FPS it stays full');
  adaptQuality(s, 0.2, A);                                                   // one hitch of 200 ms
  for (let i = 0; i < 120; i++) adaptQuality(s, 1 / 60, A);
  assert.equal(s.q, 1, 'a single hitch costs nothing');
  // a second at 25 FPS is not yet sustained (the frame time is smoothed over the window)
  for (let i = 0; i < 25; i++) adaptQuality(s, 0.04, A);
  assert.equal(s.q, 1);
  // a long stretch at 25 FPS: it falls, slowly, and never under its floor
  for (let i = 0; i < 25 * 4 && s.q === 1; i++) adaptQuality(s, 0.04, A);
  assert.ok(s.q < 1, 'four more seconds at 25 FPS and it has begun to fall');
  const before = s.q;
  for (let i = 0; i < 25; i++) adaptQuality(s, 0.04, A);                     // one second
  assert.ok(Math.abs(before - s.q - A.down) < 1e-9, `fell ${(before - s.q).toFixed(3)} in a second (${A.down} a second)`);
  for (let i = 0; i < 25 * 60; i++) adaptQuality(s, 0.04, A);
  assert.equal(s.q, A.min);
  // 45 FPS, between the two thresholds: it holds where it is (no hunting)
  const hold = (A.min + 1) / 2, s2 = { q: hold, ms: 22 };
  for (let i = 0; i < 2000; i++) adaptQuality(s2, 1 / 45, A);
  assert.equal(s2.q, hold);
  // back at 60 FPS it returns once that has lasted, more slowly than it fell
  for (let i = 0; i < 60 * 8; i++) adaptQuality(s, 1 / 60, A);
  const mid = s.q;
  assert.ok(mid > A.min && mid < 1);
  for (let i = 0; i < 60; i++) adaptQuality(s, 1 / 60, A);
  assert.ok(Math.abs(s.q - mid - A.up) < 1e-9 && A.up < A.down, `rose ${(s.q - mid).toFixed(3)} in a second`);
  adaptQuality(s, 0, A); adaptQuality(s, NaN, A);
  assert.ok(Number.isFinite(s.q));
});

test('the config names what grows on each ground: no grass on sand below the tide, rock, snow, ash or paving; no ferns on desert or volcanic ground', () => {
  for (const bare of ['sand_wet', 'rock_alpine', 'basalt', 'snow', 'ice', 'ash', 'lava_crust', 'paving', 'cave_rock', 'crust_cracked']) {
    assert.ok(!COVER.grass.on[bare], `no grass on ${bare}`);
    assert.ok(!COVER.fern.on[bare], `no ferns on ${bare}`);
  }
  for (const dry of ['sand_dune', 'sandstone', 'desert_gravel', 'sand_beach', 'sand_coast', 'scoria', 'basalt_scree', 'scree', 'snow_rock']) assert.ok(!COVER.fern.on[dry], `no ferns on ${dry}`);
  assert.equal(COVER.grass.on.grass, 1);
  assert.ok(COVER.fern.on.jungle_floor === 1 && COVER.fern.on.moss === 1);
});

test('a patch keeps its tufts farthest-going first, so the ones gone at a distance are a tail the draw leaves off', () => {
  // (audit 04 B4: a patch draws only the tufts whose gone distance reaches its nearest point, not every tuft)
  const { cards, b } = lay(3, -2, layout(0.8, 0.4));
  assert.ok(cards > 50, 'a patch with tufts in it');
  const before = [];
  for (let i = 0; i < cards; i++) before.push(Array.from(b.cards.subarray(i * CARD_STRIDE, (i + 1) * CARD_STRIDE)).join(','));
  const keys = new Float64Array(cards), tmp = new Float32Array(cards * CARD_STRIDE);
  sortCardsByGone(b.cards, cards, keys, tmp);
  const after = [];
  for (let i = 0; i < cards; i++) after.push(Array.from(b.cards.subarray(i * CARD_STRIDE, (i + 1) * CARD_STRIDE)).join(','));
  assert.deepEqual([...after].sort(), [...before].sort(), 'the same tufts, each whole');
  for (let i = 1; i < cards; i++) assert.ok(b.cards[i * CARD_STRIDE + 13] <= b.cards[(i - 1) * CARD_STRIDE + 13], `tuft ${i} goes farther than the one before it`);
  // the count to draw from a distance: every tuft that is still there at it, none that is not
  for (const d of [0, 5, 12, 30, 60, 90, 200]) {
    const n = cardsReaching(b.cards, cards, d);
    let want = 0;
    for (let i = 0; i < cards; i++) if (b.cards[i * CARD_STRIDE + 13] > d) want++;
    assert.equal(n, want, `at ${d} m`);
  }
  assert.equal(cardsReaching(b.cards, cards, -1), cards);
  assert.equal(cardsReaching(b.cards, 0, 0), 0);
});

test('a patch laid a few rows a frame is the same patch as one laid at once', () => {
  // (audit 04 B6: the game resumes coverPatchSteps over frames so laying a patch never takes more than the budget)
  const o = layout(0.8, 0.4);
  const whole = lay(-4, 7, o);
  const b = buffers(), it = coverPatchSteps(-4 * COVER.patch, 7 * COVER.patch, o, b, 3);
  let r, yields = 0;
  while (!(r = it.next()).done) yields++;
  assert.ok(yields >= 3, `it gave the frame back ${yields} times`);
  assert.deepEqual(r.value, { cards: whole.cards, ferns: whole.ferns, minY: whole.minY, maxY: whole.maxY });
  assert.deepEqual(b.cards.subarray(0, whole.cards * CARD_STRIDE), whole.b.cards.subarray(0, whole.cards * CARD_STRIDE));
  assert.deepEqual(b.ferns.subarray(0, whole.ferns * FERN_STRIDE), whole.b.ferns.subarray(0, whole.ferns * FERN_STRIDE));
});
