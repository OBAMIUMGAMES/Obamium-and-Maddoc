// The low class's shader patches (src/js/perf/lowShaders.js): the sun's shadow read 4 times a pixel instead of 17,
// and point sprites capped on screen. Device evidence: production/qa/evidence/0.39.5-* (Tab S9 FE, Mali-G68).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ShaderChunk, ShaderLib } from 'three';
import { cheapShadowFilter, capPointSize } from '../../../src/js/perf/lowShaders.js';

const count = (s, sub) => s.split(sub).length - 1;

test('the PCF filter for directional and spot shadows reads 4 texels instead of 17', () => {
  const src = ShaderChunk.shadowmap_pars_fragment, out = cheapShadowFilter(src);
  assert.notEqual(out, src, 'the PCF branch was found in this three');
  assert.ok(src.includes('( 1.0 / 17.0 )') && !out.includes('( 1.0 / 17.0 )'), 'the 17-tap sum is gone');
  const pcf = out.slice(out.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), out.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'));
  assert.equal(count(pcf, 'texture2DCompare('), 4, 'four reads in the PCF branch');
  assert.ok(out.includes('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'), 'the soft filter (mid and high classes) is untouched');
  assert.equal(count(out, '( 1.0 / 9.0 )'), count(src, '( 1.0 / 9.0 )'), 'the soft and point-light filters keep their taps');
  assert.equal(cheapShadowFilter(out), out, 'applying it twice changes nothing more');
});

test('a chunk without the PCF branch is left as it is', () => {
  assert.equal(cheapShadowFilter('float x;'), 'float x;');
});

test('point sprites are capped on screen, once', () => {
  const v = capPointSize(ShaderLib.points.vertexShader, 48);
  assert.ok(v.includes('gl_PointSize = min( gl_PointSize, 48.0 );'));
  assert.ok(v.indexOf('min( gl_PointSize') > v.indexOf('scale / - mvPosition.z'), 'after the size by distance');
  assert.equal(capPointSize(v, 48), v);
});

test('a shadow map thins out toward its edges, once, in either filter\'s chunk', async () => {
  const { fadeShadowEdge } = await import('../../../src/js/perf/lowShaders.js');
  const THREE = await import('three');
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, faded = fadeShadowEdge(chunk);
  assert.notEqual(faded, chunk);
  assert.equal(faded.split('mnEdge = ').length - 1, 1, 'the sun\'s alone, not the point lights\'');
  assert.equal(fadeShadowEdge(faded), faded, 'not twice');
  assert.equal(fadeShadowEdge('another three'), 'another three');
});
