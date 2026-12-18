// The semi-stylized look's switch (src/js/world/style.js; design/mata-nui/STYLIZED_POC.md): its levels, what it
// remembers, the materials that follow it and the grade it sets only at level 3 and only while the island is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STYLE_NAMES, clampStyle, nextStyle, initialStyle, createStyle, styleUniforms, STYLE_GLSL } from '../../../src/js/world/style.js';
import { CONFIG } from '../../../src/js/config.js';

/** A store like localStorage, in memory. */
function memoryStore(start = {}) {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

test('four levels, OFF first; anything out of range is OFF', () => {
  assert.equal(STYLE_NAMES.length, 4);
  assert.equal(STYLE_NAMES[0], 'OFF');
  for (const v of [-1, 4, 1.5, NaN, '2', null, undefined]) assert.equal(clampStyle(v), 0);
  for (const v of [0, 1, 2, 3]) assert.equal(clampStyle(v), v);
});

test('the button goes round the levels in turn', () => {
  assert.deepEqual([0, 1, 2, 3].map(nextStyle), [1, 2, 3, 0]);
});

test('the game starts at the config level unless the owner chose another (stored)', () => {
  const cfg = { variant: 0, storeKey: 'k' };
  assert.equal(initialStyle(cfg, null), 0);
  assert.equal(initialStyle({ ...cfg, variant: 2 }, null), 2);
  assert.equal(initialStyle(cfg, memoryStore({ k: '3' })), 3);
  assert.equal(initialStyle(cfg, memoryStore({ k: 'junk' })), 0);
  assert.equal(initialStyle(cfg, { getItem() { throw new Error('refused'); } }), 0);
});

test('the shipped config starts at a real level, and OFF (the game as released) is always one of them', () => {
  // (3 on the proof of concept's branch: its APK opens on the new look; the pause menu's STYLE button reaches 0)
  assert.ok(STYLE_NAMES.includes(STYLE_NAMES[CONFIG.matanui.style.variant]));
  assert.equal(clampStyle(CONFIG.matanui.style.variant), CONFIG.matanui.style.variant);
  assert.equal(STYLE_NAMES[0], 'OFF');
});

test('a registered material follows the level and is marked for recompiling; the level is remembered', () => {
  const store = memoryStore();
  const st = createStyle({ variant: 0, storeKey: 'k' }, store);
  const mat = { defines: { OTHER: 1 }, needsUpdate: false };
  st.register(mat);
  assert.equal(mat.defines.MN_STYLE, 0);
  assert.equal(mat.defines.OTHER, 1);
  assert.equal(st.set(2), 2);
  assert.equal(mat.defines.MN_STYLE, 2);
  assert.equal(mat.needsUpdate, true);
  assert.equal(store.m.get('k'), '2');
  st.unregister(mat);
  mat.needsUpdate = false;
  st.set(1);
  assert.equal(mat.defines.MN_STYLE, 2);
  assert.equal(mat.needsUpdate, false);
});

test('the colour grade is set at level 3 only, and only while the island is drawn', () => {
  const grade = new Float32Array(4);
  const st = createStyle({ variant: 2, grade: { saturation: 0.2, split: 0.4 } }, null, grade);
  assert.deepEqual([grade[0], grade[1]], [0, 0]);
  st.set(3);
  assert.ok(Math.abs(grade[0] - 0.2) < 1e-6 && Math.abs(grade[1] - 0.4) < 1e-6);
  st.showGrade(false);
  assert.deepEqual([grade[0], grade[1]], [0, 0]);
  st.showGrade(true);
  assert.ok(grade[0] > 0);
  st.set(0);
  assert.deepEqual([grade[0], grade[1]], [0, 0]);
});

test('the uniforms carry the config numbers, and every one the GLSL declares is supplied', () => {
  const u = styleUniforms(CONFIG.matanui.style);
  const p = CONFIG.matanui.style.paint;
  assert.deepEqual(u.uStyP.value.toArray(), [p.blur, p.spread, p.soft, p.keep]);
  const l = CONFIG.matanui.style.light;
  assert.deepEqual(u.uStyL.value.toArray().slice(0, 3), [l.wrap, l.sunMin, l.canopyLift]);
  for (const k of ['sunMin', 'canopyLift']) assert.ok(l[k] >= 0 && l[k] <= 1, `${k} in [0, 1]`);
  const declared = [...STYLE_GLSL.matchAll(/uniform\s+vec[34]\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
  assert.ok(declared.length >= 8);
  for (const name of declared) assert.ok(u[name], `${name} supplied`);
});
