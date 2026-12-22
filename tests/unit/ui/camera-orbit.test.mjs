import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orbitPose, clampPitch, tiltLift, duckUnder, clearSide } from '../../../src/js/cameraOrbit.js';
import { CONFIG } from '../../../src/js/config.js';

const C = CONFIG.camera, L = C.look, RISE = C.height - C.lookHeight;

test('untouched, the free look is the framing the camera always had', () => {
  const o = orbitPose(C.distance, RISE, 0, L);
  assert.ok(Math.abs(o.R * Math.cos(o.elev) - C.distance) < 1e-9);
  assert.ok(Math.abs(o.R * Math.sin(o.elev) - RISE) < 1e-9);
  assert.equal(tiltLift(o.elev, o.view, C.distance), 0);
});

test('a drag looks up past the horizon and down from over his head, and stops at both ends', () => {
  const base = Math.atan2(RISE, C.distance);
  const up = orbitPose(C.distance, RISE, clampPitch(-9, base, L), L), down = orbitPose(C.distance, RISE, clampPitch(9, base, L), L);
  assert.ok(up.view < -0.5 && up.elev === L.low, 'the view tilts up, the arm stays over the ground');
  assert.ok(C.lookHeight + up.R * Math.sin(up.elev) > 0.5);
  assert.ok(tiltLift(up.elev, up.view, 9) > 4);
  assert.ok(down.elev > 1.2 && down.elev < Math.PI / 2);
});

test('under a low ceiling the arm goes down before it gets shorter', () => {
  const elev = 0.3, R = 10, roof = 1.2;                       // (a ceiling 1.2 m over the point looked at)
  const clear = (e) => (e <= 0 ? R : Math.min(R, roof / Math.sin(e)));
  const d = duckUnder(clear, elev, R, L);
  assert.ok(d.elev < 0.2 && d.reach > 7, `${d.elev} ${d.reach}`);
  const open = duckUnder(() => R, elev, R, L);
  assert.deepEqual({ ...open }, { elev, reach: R });
  // a wall behind him is no ceiling: going down gains nothing, the arm only gets shorter
  assert.equal(duckUnder(() => 3, elev, R, L).elev, elev);
});

test('with a trunk behind him the arm swings the short way round to open air', () => {
  const near = (y, at, w) => Math.abs(y - at) < w;
  assert.equal(clearSide((y) => (near(y, 0.3, 0.6) ? 1 : 10), 0, 1, 10, L), -1);
  assert.equal(clearSide((y) => (near(y, -0.3, 0.6) ? 1 : 10), 0, 1, 10, L), 1);
  assert.equal(clearSide(() => 1, 0, 1, 10, L), 0);
});

test('every endless animation of the HUD moves only what the GPU can move (no repaint on every frame)', () => {
  const css = readFileSync(new URL('../../../src/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set([...css.matchAll(/animation:[^;}]*?([\w-]+)\s[^;}]*infinite/g)].map((m) => m[1]));
  assert.ok(names.size > 8);
  for (const n of names) {
    const at = css.indexOf(`@keyframes ${n} `);
    assert.ok(at >= 0, `@keyframes ${n}`);
    let depth = 0, end = css.indexOf('{', at);
    do { if (css[end] === '{') depth++; else if (css[end] === '}') depth--; end++; } while (depth);
    const props = [...css.slice(at, end).matchAll(/[{;]\s*([\w-]+)\s*:/g)].map((m) => m[1]);
    for (const p of props) assert.ok(p === 'transform' || p === 'opacity', `${n} animates ${p}`);
  }
});
