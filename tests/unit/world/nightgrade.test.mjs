// The island's night grade (src/js/world/nightGrade.js; the owner's specification, section 17; design/mata-nui/
// MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and night"): the numbers the shaders read, and the shader chunks it adds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setGrade, clearGrade, installNightGrade, gradeUniforms, GRADE, TINT } from '../../../src/js/world/nightGrade.js';

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('setGrade clamps the amount, keeps the lift, orders the keep range and scales the tint to luminance 1', () => {
  // Arrange
  const grade = new Float32Array(4), tint = new Float32Array(3);
  // Act
  setGrade(1.4, 0.004, [0.3, 0.1], [0.28, 0.38, 0.75], grade, tint);
  // Assert
  near(grade[0], 1, 1e-6, 'amount at most 1');
  near(grade[1], 0.004, 1e-6, 'lift as given');
  near(grade[2], 0.3, 1e-6, 'keep from');
  assert.ok(grade[3] > grade[2], 'keep to above keep from');
  near(lum(tint), 1, 1e-5, 'tint at luminance 1');
  assert.ok(tint[2] > tint[1] && tint[1] > tint[0], 'the tint stays blue');
  setGrade(-1, -1, [0.06, 0.4], [1, 1, 1], grade, tint);
  near(grade[0], 0, 1e-9, 'amount at least 0'); near(grade[1], 0, 1e-9, 'lift at least 0');
});

test('clearGrade leaves nothing graded (other maps look as they always did)', () => {
  const grade = new Float32Array([0.6, 0.004, 0.06, 0.4]);
  clearGrade(grade);
  assert.equal(grade[0], 0); assert.equal(grade[1], 0);
});

test('installNightGrade adds the grade to the tone-mapping chunks once and shares one uniform with every material type', () => {
  installNightGrade();
  installNightGrade();
  const pars = THREE.ShaderChunk.tonemapping_pars_fragment;
  assert.equal(pars.split('uniform vec4 mnGrade;').length - 1, 1, 'declared once');
  const body = THREE.ShaderChunk.tonemapping_fragment;
  assert.ok(body.includes('#if defined( TONE_MAPPING )') && body.includes('toneMapping( gl_FragColor.rgb )'), 'still tone-maps, only where tone mapping is on');
  assert.ok(body.indexOf('mnGradeIn') < body.indexOf('toneMapping( gl_FragColor.rgb )'), 'graded before the curve, lifted after');
  // a built-in material copies its uniforms from ShaderLib: the typed array stays the one shared object
  const copy = THREE.UniformsUtils.clone(THREE.ShaderLib.physical.uniforms);
  assert.equal(copy.mnGrade.value, GRADE, 'standard and physical materials read the shared grade');
  assert.equal(THREE.UniformsUtils.clone(THREE.ShaderLib.lambert.uniforms).mnTint.value, TINT, 'lambert reads the shared tint');
  assert.equal(gradeUniforms().mnGrade.value, GRADE, 'ShaderMaterials that ask get the same arrays');
});
