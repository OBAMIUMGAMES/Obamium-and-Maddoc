// The diagnostic switches (src/js/perf/diag.js; production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md §0, §2):
// the one switch object the frame reads, its exclusive groups, the lab's A/B that keeps the owner's own settings, the
// ladder's auto-freeze, the persisted MSAA flag and the four scissor quadrants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiag, KINDS, PROBES, msaaWanted, writeMsaa, quadrantRect } from '../../../src/js/perf/diag.js';

const MSAA_KEY = 'bib.diag.msaa';
const RENDER_KINDS = KINDS.filter((k) => k !== 'hud');

/** A ladder freezer that records what the switches ask of it; `free`: whether a hold is granted. */
function freezer(free = true) {
  const f = { holds: 0, releases: 0, free };
  f.hold = () => { f.holds++; return f.free; };
  f.release = () => { f.releases++; };
  return f;
}
/** localStorage's shape, in memory. */
function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}

test('every switch starts off: the frame hooks read false and the state says all off', () => {
  const D = createDiag();
  for (const f of ['draw', 'measure', 'marks', 'probeDraw', 'discard', 'shadowPass', 'shadowsOff', 'hud', 'lines', 'comparing', 'autoHeld', 'discardArmed']) assert.equal(D[f], false, f);
  assert.equal(D.quadrant, -1); assert.equal(D.twin, null);
  for (const k of KINDS) assert.equal(D.get(k), 'off', k);
  assert.equal(D.get('probe'), null); assert.equal(D.get('shadows'), 'on'); assert.equal(D.get('pace'), 0);
  assert.equal(D.get('freeze'), null); assert.equal(D.get('hour'), null); assert.equal(D.get('msaa'), true);
  assert.deepEqual(D.hideMain, []); assert.deepEqual(D.hideShadow, []);
  assert.equal(D.describe(), 'DIAG: all off');
  assert.equal(D.snapshot().allOff, true);
  assert.deepEqual(KINDS, ['terrain', 'village', 'plants', 'props', 'structures', 'water', 'lava', 'falls', 'particles', 'sky', 'fighters', 'hud']);
});

test('each kind turned on asks for the draw hook and the last one off clears it; the HUD is DOM only', () => {
  const D = createDiag();
  for (const k of RENDER_KINDS) {
    assert.ok(D.set(k, 'both'), k); assert.equal(D.draw, true, k);
    assert.ok(D.set(k, 'off'), k); assert.equal(D.draw, false, k);
  }
  D.set('village', 'both'); D.set('water', 'main');
  D.set('village', 'off');
  assert.equal(D.draw, true, 'water is still hidden');
  D.set('water', 'off');
  assert.equal(D.draw, false);
  D.set('hud', 'both');
  assert.equal(D.hud, true);
  assert.equal(D.draw, false, 'the HUD is hidden by a class, not in the frame');
  assert.equal(D.set('hud', 'main'), false, 'the HUD has no render passes');
  assert.equal(D.get('hud'), 'both');
});

test('a kind hidden from one pass only is listed for that pass alone; booleans mean both and off', () => {
  const D = createDiag();
  D.set('village', 'both'); D.set('water', 'main'); D.set('sky', 'shadow');
  assert.deepEqual(D.hideMain, ['village', 'water']);
  assert.deepEqual(D.hideShadow, ['village', 'sky']);
  D.set('village', false); D.set('lava', true);
  assert.equal(D.get('lava'), 'both');
  assert.deepEqual(D.hideMain, ['water', 'lava']);
  assert.deepEqual(D.hideShadow, ['lava', 'sky']);
});

test('probes are exclusive: setting one replaces the other, and each raises only its own hook', () => {
  const D = createDiag();
  D.set('probe', 'flat');
  assert.equal(D.twin, 'flat'); assert.equal(D.draw, true);
  D.set('probe', 'tri');
  assert.equal(D.get('probe'), 'tri'); assert.equal(D.twin, null); assert.equal(D.probeDraw, true);
  const hooks = (p) => { assert.ok(D.set('probe', p), p); return [D.twin, D.probeDraw, D.discard, D.quadrant]; };
  assert.deepEqual(hooks('noise'), ['noise', false, false, -1]);
  assert.deepEqual(hooks('discard'), [null, false, true, -1]);
  for (let i = 0; i < 4; i++) assert.deepEqual(hooks(`q${i}`), [null, false, false, i]);
  assert.deepEqual(hooks('clear'), [null, true, false, -1]);
  assert.deepEqual(hooks('shadowonly'), [null, true, false, -1]);
  assert.equal(D.set('probe', 'quarter'), false, 'the centred quarter is gone: four quadrants instead');
  assert.equal(D.get('probe'), 'shadowonly');
  D.set('probe', null);
  assert.equal(D.draw, false); assert.equal(D.probeDraw, false);
  assert.deepEqual(PROBES, ['flat', 'noise', 'discard', 'q0', 'q1', 'q2', 'q3', 'clear', 'tri', 'shadowonly']);
});

test('shadows take only on, pass or off', () => {
  const D = createDiag();
  assert.ok(D.set('shadows', 'pass'));
  assert.equal(D.shadowPass, true); assert.equal(D.shadowsOff, false);
  assert.ok(D.set('shadows', 'off'));
  assert.equal(D.shadowPass, false); assert.equal(D.shadowsOff, true);
  assert.equal(D.set('shadows', 'none'), false);
  assert.equal(D.set('shadows', true), false);
  assert.equal(D.get('shadows'), 'off');
  D.set('shadows', 'on');
  assert.equal(D.shadowsOff, false);
});

test('an unknown switch, or a value a switch does not take, is refused and changes nothing', () => {
  const D = createDiag();
  const seen = [];
  D.onChange((id, v, was) => seen.push([id, v, was]));
  assert.equal(D.set('wireframe', true), false);
  assert.equal(D.get('wireframe'), undefined);
  assert.equal(D.set('village', 'half'), false);
  assert.equal(D.set('pace', -20), false); assert.equal(D.set('pace', 'fast'), false);
  assert.equal(D.set('freeze', -1), false); assert.equal(D.set('freeze', 'x'), false);
  assert.equal(D.set('hour', 'noon'), false); assert.equal(D.set('counters', 1), false);
  assert.deepEqual(seen, []);
  assert.equal(D.describe(), 'DIAG: all off');
  assert.ok(D.set('pace', 20)); assert.ok(D.set('pace', 'max')); assert.ok(D.set('pace', 0));
  assert.ok(D.set('freeze', 7.4)); assert.equal(D.get('freeze'), 7, 'a rung is whole');
  assert.ok(D.set('hour', 34)); assert.equal(D.get('hour'), 10, 'the hour wraps into the day');
});

test('the lab A/B turns a switch on and then puts back what it was, an owner\'s own setting included', () => {
  const D = createDiag();
  D.set('probe', 'flat'); D.set('water', 'main');
  assert.equal(D.ab('p:clear', true), true); assert.equal(D.get('probe'), 'clear');
  assert.equal(D.ab('p:clear', false), true); assert.equal(D.get('probe'), 'flat', 'the owner\'s probe is back');
  assert.equal(D.ab('k:water', true), true); assert.equal(D.get('water'), 'both');
  D.ab('k:water', false);
  assert.equal(D.get('water'), 'main', 'the owner\'s main-only hide is back');
  D.ab('k:lava:shadow', true); assert.equal(D.get('lava'), 'shadow');
  D.ab('k:lava:shadow', false); assert.equal(D.get('lava'), 'off');
  D.ab('s:off', true); assert.equal(D.get('shadows'), 'off');
  D.ab('s:off', false); assert.equal(D.get('shadows'), 'on');
  D.ab('p:q2', true); assert.equal(D.quadrant, 2);
  D.ab('p:q2', false); assert.equal(D.get('probe'), 'flat');
  for (const name of ['res60', 'base', 'p:quarter', 'k:cover', 's:maybe', 'k:water:half', 'k:water:off', 'p:flat:x']) assert.equal(D.ab(name, true), false, name);
  assert.equal(D.get('probe'), 'flat');
  assert.equal(D.ab('p:tri', false), true, 'an off without an on before it: handled, nothing to put back');
  assert.equal(D.get('probe'), 'flat');
});

test('reset turns everything off at once, and the listeners hear it', () => {
  const D = createDiag();
  D.set('village', 'both'); D.set('probe', 'noise'); D.set('shadows', 'pass'); D.set('pace', 30); D.set('freeze', 4);
  D.set('hour', 10); D.set('counters', true); D.set('longTasks', true); D.set('marks', true); D.set('lines', true);
  const seen = [];
  D.onChange((id) => seen.push(id));
  D.reset();
  assert.equal(D.describe(), 'DIAG: all off');
  assert.equal(D.snapshot().allOff, true);
  for (const f of ['draw', 'measure', 'marks', 'lines', 'shadowPass', 'comparing']) assert.equal(D[f], false, f);
  for (const id of ['village', 'probe', 'shadows', 'pace', 'freeze', 'hour', 'counters', 'longTasks', 'marks', 'lines']) assert.ok(seen.includes(id), id);
  assert.equal(D.get('msaa'), true, 'the persisted MSAA flag is not a reset\'s to change');
});

test('describe and snapshot say what is on, in the overlay\'s words and as plain data', () => {
  const D = createDiag();
  D.set('village', 'both'); D.set('water', 'main'); D.set('probe', 'flat'); D.set('pace', 20); D.set('freeze', 10);
  D.set('hour', 10); D.set('longTasks', true);
  assert.equal(D.describe(), 'DIAG: village hidden · water hidden (main) · probe flat · pace 20 · rung held 10 · hour 10 · long tasks');
  const s = D.snapshot();
  assert.equal(s.allOff, false);
  assert.deepEqual(s.kinds, { village: 'both', water: 'main' });
  assert.deepEqual([s.probe, s.shadows, s.pace, s.freeze, s.hour, s.longTasks, s.msaa], ['flat', 'on', 20, 10, 10, true, true]);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'plain data, for the DIAG report');
  assert.equal(createDiag({ msaa: false }).describe(), 'DIAG: msaa off');
});

test('the ladder is frozen with the first comparison switch and released after the last, never over the owner\'s freeze', () => {
  const f = freezer();
  const D = createDiag({ freezer: f });
  D.set('counters', true); D.set('hour', 10); D.set('marks', true); D.set('lines', true);
  assert.equal(f.holds, 0, 'measurements and the hour compare nothing');
  D.set('village', 'both');
  assert.equal(f.holds, 1); assert.equal(D.autoHeld, true);
  assert.match(D.describe(), /rung auto-held/);
  D.set('probe', 'flat'); D.set('shadows', 'pass'); D.set('pace', 20);
  assert.equal(f.holds, 1, 'held once');
  D.set('village', 'off'); D.set('probe', null); D.set('shadows', 'on');
  assert.equal(f.releases, 0, 'the pace is still on');
  D.set('pace', 0);
  assert.equal(f.releases, 1); assert.equal(D.autoHeld, false);

  const g = freezer(), E = createDiag({ freezer: g });
  E.set('freeze', 7); E.set('sky', 'both'); E.set('sky', 'off');
  assert.deepEqual([g.holds, g.releases], [0, 0], 'the owner had frozen it already');

  const h = freezer(), F = createDiag({ freezer: h });
  F.set('probe', 'tri'); F.set('freeze', 3); F.set('probe', null);
  assert.deepEqual([h.holds, h.releases], [1, 0], 'the owner\'s freeze took over: the last switch does not release it');

  const b = freezer(false), G = createDiag({ freezer: b });
  G.set('hud', 'both'); G.set('hud', 'off');
  assert.deepEqual([b.holds, b.releases], [1, 0], 'a ladder that was not free: nothing to give back');

  const n = freezer(), H = createDiag({ freezer: n, autoFreeze: false });
  H.set('terrain', 'both'); H.set('terrain', 'off');
  assert.deepEqual([n.holds, n.releases], [0, 0], 'autoFreeze off');

  const r = freezer(), R = createDiag({ freezer: r });
  R.set('probe', 'clear'); R.reset();
  assert.deepEqual([r.holds, r.releases], [1, 1], 'reset gives the ladder back');
});

test('MSAA is wanted unless the flag says off; a store that throws changes nothing', () => {
  const st = memStore();
  assert.equal(msaaWanted(st, MSAA_KEY), true, 'absent');
  assert.equal(writeMsaa(st, MSAA_KEY, false), true);
  assert.equal(st.getItem(MSAA_KEY), 'off');
  assert.equal(msaaWanted(st, MSAA_KEY), false);
  assert.equal(writeMsaa(st, MSAA_KEY, true), true);
  assert.equal(st.getItem(MSAA_KEY), null, 'removed, not set: the context attributes are today\'s');
  assert.equal(msaaWanted(memStore({ [MSAA_KEY]: 'on' }), MSAA_KEY), true);
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(msaaWanted(throwing, MSAA_KEY), true);
  assert.equal(writeMsaa(throwing, MSAA_KEY, false), false);
  assert.equal(msaaWanted(null, MSAA_KEY), true);
});

test('the four quadrants tile the whole buffer exactly, odd sizes included, in whole buffer pixels', () => {
  for (const [w, h] of [[7, 5], [2, 2], [3, 3], [8, 6], [9, 2]]) {
    const hits = new Uint8Array(w * h);
    for (let i = 0; i < 4; i++) {
      const r = quadrantRect(w, h, i);
      for (const v of [r.x, r.y, r.width, r.height]) assert.ok(Number.isInteger(v), `${w}x${h} q${i}`);
      assert.ok(r.width >= 1 && r.height >= 1, `${w}x${h} q${i} has pixels`);
      for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) hits[y * w + x]++;
    }
    assert.ok(hits.every((c) => c === 1), `${w}x${h}: every pixel in exactly one quadrant`);
  }
  for (const [w, h] of [[1920, 1080], [2303, 1441]]) {
    const q = [0, 1, 2, 3].map((i) => ({ ...quadrantRect(w, h, i) }));
    assert.equal(q.reduce((s, r) => s + r.width * r.height, 0), w * h, `${w}x${h}: the areas add up`);
    assert.equal(q[0].width + q[1].width, w); assert.equal(q[2].height + q[0].height, h);
    assert.equal(q[1].x, q[0].width); assert.equal(q[0].y, q[2].height);
  }
  const top = quadrantRect(8, 6, 0), bottom = quadrantRect(8, 6, 3);
  assert.deepEqual([top.x, top.y > 0], [0, true], 'q0 is the top left (GL counts y up from the bottom)');
  assert.deepEqual([bottom.x > 0, bottom.y], [true, 0], 'q3 is the bottom right');
  const out = { x: 0, y: 0, width: 0, height: 0 };
  assert.equal(quadrantRect(8, 6, 1, out), out, 'the result written into the object given');
});

test('cycling a switch walks its values in order and comes back to off', () => {
  const D = createDiag({ paces: [0, 20, 30, 'max'], hour: 10 });
  assert.deepEqual([D.cycle('water'), D.cycle('water'), D.cycle('water'), D.cycle('water')], ['both', 'main', 'shadow', 'off']);
  assert.deepEqual([D.cycle('hud'), D.cycle('hud')], ['both', 'off']);
  const probes = [];
  for (let i = 0; i <= PROBES.length; i++) probes.push(D.cycle('probe'));
  assert.deepEqual(probes, [...PROBES, null]);
  assert.deepEqual([D.cycle('shadows'), D.cycle('shadows'), D.cycle('shadows')], ['pass', 'off', 'on']);
  assert.deepEqual([D.cycle('pace'), D.cycle('pace'), D.cycle('pace'), D.cycle('pace')], [20, 30, 'max', 0]);
  assert.deepEqual([D.cycle('hour'), D.cycle('hour')], [10, null]);
  assert.deepEqual([D.cycle('marks'), D.cycle('marks')], [true, false]);
  assert.equal(D.cycle('freeze'), undefined, 'the rung to hold is the host\'s to say');
  assert.equal(D.cycle('nope'), undefined);
});

test('listeners hear each change once, with the value before; an unchanged value is not news', () => {
  const D = createDiag();
  const seen = [];
  const stop = D.onChange((id, v, was) => seen.push([id, v, was]));
  D.set('probe', 'flat'); D.set('probe', 'flat'); D.set('probe', 'tri');
  stop();
  D.set('probe', null);
  assert.deepEqual(seen, [['probe', 'flat', null], ['probe', 'tri', 'flat']]);
});
