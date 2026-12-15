// The performance.measure spans (src/js/perf/traceMarks.js; the Stage 0 plan §3.5): nothing while off, one reused
// options object per span, unmatched ends ignored, the game's own measures cleared every N frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTraceMarks, SPANS } from '../../../src/js/perf/traceMarks.js';

/** The browser's performance object, recording what it is asked. */
function fakePerf() {
  const p = { t: 0, nows: 0, measures: [], clears: [] };
  p.now = () => { p.nows++; return p.t; };
  p.measure = (name, opts) => { p.measures.push({ name, opts, start: opts.start, end: opts.end }); };
  p.clearMeasures = (name) => { p.clears.push(name); };
  return p;
}
const plain = (p) => p.measures.map(({ name, start, end }) => ({ name, start, end }));

test('off: no call at all on performance', () => {
  const p = fakePerf(), m = createTraceMarks(p);
  m.begin('render', 1); m.end('render', 2);
  m.begin('frame'); m.end('frame');
  for (let i = 0; i < 500; i++) m.frame();
  assert.deepEqual([p.nows, p.measures.length, p.clears.length], [0, 0, 0]);
  assert.deepEqual(SPANS, ['frame', 'update', 'hud', 'render', 'shadow']);
});

test('a begin and its end make one measure named bib:x, with the times given or read', () => {
  const p = fakePerf(), m = createTraceMarks(p);
  assert.equal(m.setOn(true), true);
  m.begin('render', 5); m.end('render', 9);
  assert.deepEqual(plain(p), [{ name: 'bib:render', start: 5, end: 9 }]);
  p.t = 20; m.begin('update');
  p.t = 23.5; m.end('update');
  assert.deepEqual(plain(p)[1], { name: 'bib:update', start: 20, end: 23.5 });
});

test('each span reuses one options object: no allocation per measure', () => {
  const p = fakePerf(), m = createTraceMarks(p);
  m.setOn(true);
  m.begin('render', 1); m.end('render', 2);
  m.begin('render', 3); m.end('render', 4);
  m.begin('shadow', 1); m.end('shadow', 2);
  assert.equal(p.measures[0].opts, p.measures[1].opts);
  assert.notEqual(p.measures[0].opts, p.measures[2].opts, 'each span its own');
  assert.deepEqual(plain(p).map((x) => [x.start, x.end]), [[1, 2], [3, 4], [1, 2]]);
});

test('an end without its begin is ignored, and so is a span not in the list', () => {
  const p = fakePerf(), m = createTraceMarks(p);
  m.setOn(true);
  m.end('update', 4);
  m.begin('update', 5); m.end('update', 6); m.end('update', 7);
  m.begin('physics', 1); m.end('physics', 2);
  assert.deepEqual(plain(p), [{ name: 'bib:update', start: 5, end: 6 }]);
});

test('the game\'s own measures are cleared every N frames, and once more when turned off', () => {
  const p = fakePerf(), m = createTraceMarks(p, { clearEvery: 3 });
  m.setOn(true);
  m.frame(); m.frame();
  assert.equal(p.clears.length, 0);
  m.frame();
  assert.deepEqual(p.clears, SPANS.map((s) => `bib:${s}`), 'by name: other measures are not the game\'s to clear');
  p.clears.length = 0;
  m.frame(); m.frame();
  assert.equal(p.clears.length, 0);
  m.frame();
  assert.equal(p.clears.length, SPANS.length);
  p.clears.length = 0;
  m.begin('frame', 1);
  m.setOn(false);
  assert.equal(p.clears.length, SPANS.length, 'off: the measures go');
  m.setOn(false);
  assert.equal(p.clears.length, SPANS.length, 'already off: nothing more');
  m.setOn(true); m.end('frame', 2);
  assert.equal(p.measures.length, 0, 'a span open when turned off does not end after');
});

test('a performance without measure (an old WebView) cannot be turned on', () => {
  const m = createTraceMarks({ now: () => 0 });
  assert.equal(m.available, false);
  assert.equal(m.setOn(true), false);
  assert.equal(m.on, false);
  assert.equal(createTraceMarks(null).setOn(true), false);
});
