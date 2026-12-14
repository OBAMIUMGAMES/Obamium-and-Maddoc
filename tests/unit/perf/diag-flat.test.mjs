// The flat and noise probes' twins (src/js/perf/diagFlat.js; the TA notes §2.4): the GLSL flattening, twins that keep
// the original's render state and compile step without touching the original, and the per-frame sync.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flatten, makeTwin, syncTwin, twinInfo, probeUniforms } from '../../../src/js/perf/diagFlat.js';

const FRAG = 'uniform vec3 diffuse;\nvoid main() {\n  vec4 c = vec4(diffuse, 1.0);\n  if (c.a < 0.5) discard;\n  gl_FragColor = c;\n}\n';
const VERT = 'void main() { gl_Position = vec4(0.0); }';
const count = (s, re) => (s.match(re) || []).length;
const MAIN = /\bvoid\s+main\s*\(/g;

test('flatten renames main and appends a main that calls it and writes the probe colour', () => {
  const f = flatten(FRAG, 'flat');
  assert.equal(count(f, MAIN), 1, 'one main: the new one');
  assert.match(f, /void probeMain\(\) \{/);
  assert.match(f, /void main\(\) \{ probeMain\(\); gl_FragColor = vec4\(PROBE_RGB, PROBE_A\); \}/);
  assert.ok(f.startsWith('uniform vec3 diffuse;'), 'the original stays where it was');
  assert.match(f, /discard/, 'its discards still apply');
  assert.match(f, /#define PROBE_RGB vec3\(0\.5020, 0\.5020, 0\.5020\)/);
  assert.match(f, /#define PROBE_A 1\.0000/);
});

test('flatten takes main(void) and any whitespace, never a function that only begins with main, nor a comment', () => {
  for (const head of ['void main(void)', 'void  main ( )', 'void\nmain\n(\n)', '  void main()']) {
    const f = flatten(`${head} { gl_FragColor = vec4(1.0); }`, 'flat');
    assert.ok(f.includes('probeMain'), head);
    assert.equal(count(f, MAIN), 1, head);
  }
  const helpers = 'vec3 mainColor() { return vec3(1.0); }\nvoid mainLight() {}\nvoid main() { gl_FragColor = vec4(mainColor(), 1.0); }';
  const g = flatten(helpers, 'flat');
  assert.ok(g.includes('vec3 mainColor() {') && g.includes('void mainLight() {}') && g.includes('vec4(mainColor(), 1.0)'));
  const commented = '// void main() { old }\n/* void main() */\nvoid main() { gl_FragColor = vec4(1.0); }';
  const h = flatten(commented, 'flat');
  assert.ok(h.startsWith('// void main() { old }\n/* void main() */\nvoid probeMain()'), 'comments untouched');
  assert.equal(flatten('float f() { return 1.0; }', 'flat'), null, 'no main: null, the caller leaves the material as it is');
  assert.equal(flatten('// void main() {}', 'flat'), null);
  assert.throws(() => flatten(FRAG, 'tri'), RangeError);
});

test('a GLSL 3 shader with its own output writes the probe colour to it', () => {
  const src3 = '#version 300 es\nprecision highp float;\nlayout(location = 0) out highp vec4 outColor;\nvoid main() { outColor = vec4(1.0); }';
  const f = flatten(src3, 'flat');
  assert.match(f, /probeMain\(\); outColor = vec4\(PROBE_RGB, PROBE_A\);/);
  assert.ok(!f.includes('gl_FragColor'));
  assert.match(flatten('out vec4 fragColor;\nvoid main() { fragColor = vec4(1.0); }', 'flat'), /fragColor = vec4\(PROBE_RGB/);
  assert.match(flatten('void f(out vec4 x) { x = vec4(1.0); }\nvoid main() { vec4 c; f(c); gl_FragColor = c; }', 'flat'), /probeMain\(\); gl_FragColor =/, 'an out parameter is not an output');
});

test('the noise flavour hashes the pixel and the frame: integers in GLSL 3, a float hash where there are none', () => {
  const n = flatten(FRAG, 'noise');
  assert.match(n, /uniform float uProbeFrame;/);
  assert.match(n, /uvec2\(gl_FragCoord\.xy\)/);
  assert.match(n, /#define PROBE_RGB probeNoise\(\)/);
  const n1 = flatten(FRAG, 'noise', { glsl3: false });
  assert.ok(!/\buint\b|\buvec/.test(n1), 'GLSL ES 1.00 has no unsigned integers');
  assert.match(n1, /gl_FragCoord/);
  assert.match(flatten(FRAG, 'flat', { rgb: 0xff8000, alpha: 0.5 }), /PROBE_RGB vec3\(1\.0000, 0\.5020, 0\.0000\)[\s\S]*PROBE_A 0\.5000/);
});

test('a twin of an ordinary material: its render state and defines, the original\'s compile step then the flattening, its own key', () => {
  const tex = new THREE.Texture();
  const shared = { uSway: { value: 0 } };
  const orig = new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3, depthWrite: false });
  orig.defines = { STANDARD: '', USE_SWAY: '' };
  const seen = [];
  orig.onBeforeCompile = (s) => { seen.push(s); Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n// sway'); };
  const mesh = { material: orig };
  orig.userData = { owner: mesh, uniforms: shared };
  assert.throws(() => orig.clone(), 'why the twin is not a plain clone: copy() JSON-copies userData');
  const ud = orig.userData;
  const u = probeUniforms();
  const twin = makeTwin(orig, 'noise', u);
  assert.equal(orig.userData, ud, 'the original keeps its own userData object');
  assert.equal(twin.userData.owner, mesh, 'the twin sees the same objects, not copies');
  assert.notEqual(twin.userData, ud);
  for (const k of ['map', 'transparent', 'side', 'alphaTest', 'depthWrite', 'blending']) assert.equal(twin[k], orig[k], k);
  assert.deepEqual(twin.defines, orig.defines, 'a plain clone would have dropped USE_SWAY');
  assert.notEqual(twin.defines, orig.defines);
  assert.equal(twinInfo(twin).flattened, null, 'not compiled yet');
  const s = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  twin.onBeforeCompile(s, null);
  assert.equal(seen[0], s, 'the original\'s step ran on the twin\'s shader');
  assert.equal(s.uniforms.uSway, shared.uSway);
  assert.equal(s.uniforms.uProbeFrame, u.uProbeFrame, 'the one shared frame counter');
  assert.match(s.vertexShader, /\/\/ sway/, 'the vertex code (sway, sink) kept');
  assert.ok(s.fragmentShader.includes('void probeMain('));
  assert.equal(twinInfo(twin).flattened, true);
  assert.equal(twinInfo(twin).orig, orig);
  const key = twin.customProgramCacheKey();
  assert.ok(key.startsWith(orig.customProgramCacheKey() + '|probe-noise-'), key);
  assert.ok(key.endsWith('-1'));
  assert.notEqual(makeTwin(orig, 'flat').customProgramCacheKey(), key, 'flat and noise compile apart');
  const other = new THREE.MeshStandardMaterial();
  other.onBeforeCompile = (sh) => { sh.fragmentShader += '\n// other'; };
  assert.notEqual(makeTwin(other, 'noise', u).customProgramCacheKey(), key, 'twins of different originals compile apart');
  assert.equal(orig.onBeforeCompile.length, 1, 'the original\'s own hook untouched');
});

test('a ShaderMaterial twin shares the uniform values without cloning a texture, and is flattened at once', () => {
  const tex = new THREE.Texture();
  const orig = new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uTime: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG, defines: { A: 1 }, transparent: true, fog: true, clipping: true, wireframe: true });
  orig.extensions.clipCullDistance = true;
  orig.userData.owner = { material: orig };
  const u = probeUniforms();
  const twin = makeTwin(orig, 'noise', u);
  assert.ok(twin instanceof THREE.ShaderMaterial);
  assert.notEqual(twin.uniforms, orig.uniforms, 'its own container');
  assert.equal(twin.uniforms.uMap, orig.uniforms.uMap, 'the same { value } objects: animated values stay live');
  assert.equal(twin.uniforms.uMap.value, tex, 'the same texture: no clone, nothing uploaded again');
  assert.equal(twin.uniforms.uProbeFrame, u.uProbeFrame);
  assert.equal('uProbeFrame' in orig.uniforms, false);
  assert.deepEqual(twin.defines, { A: 1 }); assert.notEqual(twin.defines, orig.defines);
  assert.equal(twin.vertexShader, VERT);
  assert.ok(twin.fragmentShader.includes('void probeMain('));
  assert.equal(orig.fragmentShader, FRAG, 'the original\'s shader untouched');
  for (const k of ['transparent', 'fog', 'lights', 'clipping', 'wireframe', 'glslVersion']) assert.equal(twin[k], orig[k], k);
  assert.equal(twin.extensions.clipCullDistance, true); assert.notEqual(twin.extensions, orig.extensions);
  assert.equal(twin.userData.owner, orig.userData.owner);
  assert.equal(twinInfo(twin).flattened, true);
});

test('raw shaders: GLSL 1 gets the float hash, GLSL 3 writes its own output; no main gives no twin', () => {
  const raw1 = new THREE.RawShaderMaterial({ vertexShader: VERT, fragmentShader: 'precision mediump float;\nvoid main() { gl_FragColor = vec4(1.0); }' });
  const t1 = makeTwin(raw1, 'noise', probeUniforms());
  assert.ok(t1 instanceof THREE.RawShaderMaterial);
  assert.ok(!/\buint\b/.test(t1.fragmentShader));
  const raw3 = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float;\nout vec4 color;\nvoid main() { color = vec4(1.0); }' });
  const t3 = makeTwin(raw3, 'noise', probeUniforms());
  assert.match(t3.fragmentShader, /color = vec4\(PROBE_RGB, PROBE_A\)/);
  assert.match(t3.fragmentShader, /uvec2/);
  assert.equal(makeTwin(new THREE.ShaderMaterial({ fragmentShader: 'void notMain() {}' }), 'flat'), null);
  assert.equal(makeTwin(new THREE.MeshBasicMaterial(), 'tri'), null, 'not a twin probe');
  class Picky extends THREE.ShaderMaterial { constructor(o) { super({ fragmentShader: o.frag, vertexShader: VERT }); } }
  const p = makeTwin(new Picky({ frag: FRAG }), 'flat');
  assert.ok(p instanceof THREE.ShaderMaterial && p.fragmentShader.includes('probeMain'), 'a constructor that needs arguments: the base class');
});

test('a compile step that leaves no main: the shader is left as it is and the twin says so', () => {
  const m = new THREE.MeshBasicMaterial();
  m.onBeforeCompile = (s) => { s.fragmentShader = 'void other() {}'; };
  const t = makeTwin(m, 'flat');
  const s = { fragmentShader: 'x', vertexShader: '', uniforms: {} };
  t.onBeforeCompile(s, null);
  assert.equal(s.fragmentShader, 'void other() {}');
  assert.equal(twinInfo(t).flattened, false);
});

test('the sync copies what the original changes each frame, and asks for a rebuild when it took a needsUpdate', () => {
  const orig = new THREE.MeshLambertMaterial({ alphaTest: 0.2 });
  const twin = makeTwin(orig, 'flat');
  Object.assign(orig, { visible: false, opacity: 0.4, alphaTest: 0.4, map: new THREE.Texture(), alphaMap: new THREE.Texture(), side: THREE.BackSide,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, colorWrite: false });
  assert.equal(syncTwin(twin, orig), false);
  for (const k of ['visible', 'opacity', 'alphaTest', 'map', 'alphaMap', 'side', 'transparent', 'blending', 'depthWrite', 'depthTest', 'colorWrite']) assert.equal(twin[k], orig[k], k);
  orig.needsUpdate = true;
  assert.equal(syncTwin(twin, orig), true);
  assert.equal(syncTwin(twin, new THREE.MeshBasicMaterial()), true, 'not a twin of ours: rebuild');
});

test('an original\'s onBeforeRender is forwarded; without one the twin keeps three\'s empty default', () => {
  const calls = [];
  const o = new THREE.MeshBasicMaterial();
  o.onBeforeRender = (r, scene, cam, geo, object) => calls.push([r, object]);
  makeTwin(o, 'flat').onBeforeRender('R', 'S', 'C', 'G', 'O', 'GR');
  assert.deepEqual(calls, [['R', 'O']]);
  assert.equal(makeTwin(new THREE.MeshBasicMaterial(), 'flat').onBeforeRender, THREE.Material.prototype.onBeforeRender);
});
