// The diagnostic counters (src/js/perf/diagCounters.js; the Stage 0 plan §3.4): GL calls counted by wrappers put on the
// context instance itself (the capAnisotropy precedent, anisoCap.js), undone exactly; and the overlay's rolling window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countGlCalls, createCounts, CounterWindow, GL_COUNTED } from '../../../src/js/perf/diagCounters.js';

/** A WebGL context's shape: its methods on the prototype, as a real context's are. */
class FakeGL {
  constructor() { this.calls = []; }
  createTexture() { this.calls.push(['createTexture', this]); return { tex: this.calls.length }; }
  createBuffer() { return { buf: true }; }
  linkProgram(p) { this.calls.push(['linkProgram', p]); }
  texImage2D() { return arguments.length; }   // (the real one picks its overload by the argument count)
  texParameterf() { return 'filtered'; }
}

test('each named method is counted; the arguments, this and the return value pass through', () => {
  const gl = new FakeGL();
  const names = ['createTexture', 'linkProgram', 'texImage2D'];
  const counts = createCounts(names);
  const undo = countGlCalls(gl, names, counts);
  const t = gl.createTexture();
  gl.createTexture();
  gl.linkProgram('prog');
  assert.deepEqual(t, { tex: 1 });
  assert.equal(gl.calls[0][1], gl, 'this is the context');
  assert.deepEqual(gl.calls[2], ['linkProgram', 'prog']);
  assert.equal(gl.texImage2D(1, 2, 3, 4, 5, 6), 6);
  assert.equal(gl.texImage2D(1, 2, 3, 4, 5, 6, 7, 8, 9), 9, 'the argument count reaches the method as given');
  assert.deepEqual(counts, { createTexture: 2, linkProgram: 1, texImage2D: 2 });
  undo();
});

test('undo deletes the wrappers of inherited methods and puts back the context\'s own methods', () => {
  const gl = new FakeGL();
  const own = function createBuffer() { return 'own'; };
  gl.createBuffer = own;
  const counts = {};
  const undo = countGlCalls(gl, ['createTexture', 'createBuffer'], counts);
  assert.ok(Object.hasOwn(gl, 'createTexture'));
  assert.equal(gl.createBuffer(), 'own');
  assert.equal(counts.createBuffer, 1);
  undo();
  assert.equal(Object.hasOwn(gl, 'createTexture'), false, 'the prototype\'s method shows through again');
  assert.equal(gl.createBuffer, own, 'the own method is back, the same function');
  gl.createTexture();
  assert.equal(counts.createTexture, 0);
  undo();
  assert.equal(gl.createBuffer, own, 'undo twice is harmless');
});

test('a second install counts nothing twice; a method the context lacks is skipped; texParameterf is never wrapped', () => {
  const gl = new FakeGL();
  const counts = {};
  const a = countGlCalls(gl, ['createTexture', 'createQuery', 'texParameterf'], counts);
  const b = countGlCalls(gl, ['createTexture'], counts);
  gl.createTexture();
  assert.equal(counts.createTexture, 1);
  assert.equal('createQuery' in gl, false);
  assert.equal(counts.createQuery, undefined);
  assert.equal(Object.hasOwn(gl, 'texParameterf'), false, 'the anisotropy cap\'s method is left alone');
  b();
  gl.createTexture();
  assert.equal(counts.createTexture, 2, 'the first install still counts');
  a();
  assert.equal(Object.hasOwn(gl, 'createTexture'), false);
  assert.deepEqual(GL_COUNTED, ['createFramebuffer', 'createRenderbuffer', 'renderbufferStorage', 'renderbufferStorageMultisample', 'createTexture', 'createBuffer', 'linkProgram']);
});

test('the window says what grew over the last n seconds, the totals what grew since the start', () => {
  const names = ['resize', 'fb'];
  const c = createCounts(names), w = new CounterWindow(names, { window: 10, slots: 64 });
  for (let t = 0; t <= 30; t += 0.5) {
    if (t > 0 && t % 1 === 0) c.resize++;               // one a second
    if (t === 3) c.fb += 5;                             // a burst at 3 s
    w.sample(c, t);
  }
  assert.equal(w.total('resize'), 30);
  assert.equal(w.delta('resize'), 10);
  assert.equal(w.total('fb'), 5);
  assert.equal(w.delta('fb'), 0, 'the burst is out of the window');
  assert.equal(w.delta('nope'), 0);
  assert.equal(w.total('nope'), 0);

  const v = new CounterWindow(names, { window: 10 }), d = createCounts(names);
  assert.equal(v.delta('fb'), 0, 'no sample yet');
  d.fb = 2; v.sample(d, 0);
  d.fb = 7; v.sample(d, 4);
  assert.equal(v.delta('fb'), 5, 'a short history: back to the first sample');
  assert.equal(v.total('fb'), 7);

  const small = new CounterWindow(names, { window: 10, slots: 8 }), e = createCounts(names);
  for (let t = 0; t <= 30; t++) { e.resize = t; small.sample(e, t); }
  assert.equal(small.delta('resize'), 7, 'a window longer than the ring reaches back to the oldest sample held');
});
