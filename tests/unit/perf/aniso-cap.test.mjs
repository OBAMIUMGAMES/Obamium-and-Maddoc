// The shader rung's cap on anisotropic filtering, held at the WebGL call (src/js/perf/anisoCap.js): three.js sets a
// texture's filtering at every upload, a clone's re-upload of a shared texture included, so the cap is applied where
// the value is set. Design: design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md section 8.4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capAnisotropy } from '../../../src/js/perf/anisoCap.js';

const MAX_ANISOTROPY = 0x84fe;      // EXT_texture_filter_anisotropic's TEXTURE_MAX_ANISOTROPY_EXT
const MIN_FILTER = 0x2801;          // another parameter set the same way
const TEXTURE_2D = 0x0de1;

/** A fake WebGL context that records what reaches its texParameterf. */
function fakeGl() {
  const calls = [];
  return { calls, texParameterf(target, pname, value) { calls.push([target, pname, value]); } };
}

test('a filtering value set while the cap is in force reaches the GPU held to the cap', () => {
  const gl = fakeGl();
  capAnisotropy(gl, MAX_ANISOTROPY, () => 2);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 4);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 1);
  assert.deepEqual(gl.calls.map((c) => c[2]), [2, 2, 1]);
});

test('other parameters and a value under the cap pass as given', () => {
  const gl = fakeGl();
  capAnisotropy(gl, MAX_ANISOTROPY, () => 2);
  gl.texParameterf(TEXTURE_2D, MIN_FILTER, 9987);
  assert.deepEqual(gl.calls, [[TEXTURE_2D, MIN_FILTER, 9987]]);
});

test('with no cap in force (0) every value passes as given', () => {
  const gl = fakeGl();
  capAnisotropy(gl, MAX_ANISOTROPY, () => 0);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  assert.deepEqual(gl.calls, [[TEXTURE_2D, MAX_ANISOTROPY, 8]]);
});

test('the cap is read at each call: it follows the ladder up and down', () => {
  const gl = fakeGl();
  let cap = 0;
  capAnisotropy(gl, MAX_ANISOTROPY, () => cap);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  cap = 2;
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  cap = 0;
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  assert.deepEqual(gl.calls.map((c) => c[2]), [8, 2, 8]);
});

test('the call keeps its context as this, and undo puts the context\'s own method back', () => {
  const seen = [];
  const proto = { texParameterf(target, pname, value) { seen.push([this, value]); } };
  const gl = Object.create(proto);
  const undo = capAnisotropy(gl, MAX_ANISOTROPY, () => 2);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  assert.equal(seen[0][0], gl);
  assert.equal(seen[0][1], 2);
  undo();
  assert.equal(Object.prototype.hasOwnProperty.call(gl, 'texParameterf'), false);
  gl.texParameterf(TEXTURE_2D, MAX_ANISOTROPY, 8);
  assert.equal(seen[1][1], 8);
});
