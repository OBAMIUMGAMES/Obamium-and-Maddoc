// The drawing buffer's size (src/js/perf/resolution.js): a pixel budget at full quality, the resolution rungs below it.
// The regression it fixes (production/perf-regression/): the Tab S9 FE at the ladder's top rung still drew its whole
// CSS size, 1316x823 (1.08 MP), because the rungs only capped devicePixelRatio and the last cap was 1.0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawRatio, bufferAt, RESOLUTION_DEFAULTS } from '../../../src/js/perf/resolution.js';
import { CONFIG } from '../../../src/js/config.js';

// the two screens of the report, as the WebView reports them (CSS px, devicePixelRatio)
const TAB_S9_FE = Object.freeze({ cssW: 1316, cssH: 823, dpr: 1.75 });   // a 2304x1440 panel
const S24 = Object.freeze({ cssW: 780, cssH: 360, dpr: 3 });             // a 2340x1080 panel
const R = CONFIG.perf.resolution;
const SCALES = CONFIG.perf.levels.scale;
const buf = (screen, scale = 1) => bufferAt(screen, drawRatio(screen, R, scale));

test('the S24 keeps the 1170x540 buffer the game was tuned at', () => {
  const b = buf(S24);
  assert.deepEqual([b.w, b.h], [1170, 540]);
});

test('a bigger screen is drawn within the pixel budget at full quality, not at 1.5 x its CSS size', () => {
  const b = buf(TAB_S9_FE);
  assert.ok(b.mp <= R.budget + 1e-9, `${b.w}x${b.h} = ${b.mp.toFixed(3)} MP over the budget ${R.budget}`);
  assert.ok(b.mp > R.budget * 0.98, `${b.mp.toFixed(3)} MP: the budget should be used, not undershot`);
  assert.ok(Math.abs(b.w / b.h - TAB_S9_FE.cssW / TAB_S9_FE.cssH) < 0.01, 'the aspect is kept');
});

test('each resolution rung shrinks the tablet buffer: 72, 52 and 36 % of the full-quality pixels', () => {
  const full = buf(TAB_S9_FE).mp;
  const want = [0.72, 0.52, 0.36];
  SCALES.forEach((s, i) => {
    const share = buf(TAB_S9_FE, s).mp / full;
    assert.ok(Math.abs(share - want[i]) < 0.02, `rung ${i + 1} (x${s}): ${(share * 100).toFixed(1)} % of the pixels`);
  });
});

test('at the top resolution rung the tablet draws well under its CSS size (the reported 1316x823 at ladder 9/9)', () => {
  const top = buf(TAB_S9_FE, SCALES[SCALES.length - 1]);
  const css = TAB_S9_FE.cssW * TAB_S9_FE.cssH / 1e6;
  assert.ok(top.mp < css * 0.3, `${top.w}x${top.h} = ${top.mp.toFixed(3)} MP against the CSS size's ${css.toFixed(3)} MP`);
  assert.ok(top.h >= R.minHeight, `${top.h} px tall: under the floor of ${R.minHeight}`);
});

test('the buffer never goes below minHeight px tall nor above the panel or maxRatio', () => {
  for (const screen of [TAB_S9_FE, S24, { cssW: 412, cssH: 915, dpr: 2.625 }, { cssW: 1920, cssH: 1080, dpr: 1 }]) {
    for (const s of [1, ...SCALES, 0.2, 0]) {
      const r = drawRatio(screen, R, s), b = bufferAt(screen, r);
      assert.ok(r <= Math.min(screen.dpr, R.maxRatio) + 1e-9, `ratio ${r} over the panel's ${screen.dpr} or ${R.maxRatio}`);
      assert.ok(b.h >= Math.min(R.minHeight, Math.floor(screen.cssH * Math.min(screen.dpr, R.maxRatio))) - 1, `${b.w}x${b.h} under the floor`);
    }
  }
});

test('a smaller scale never draws more pixels than a larger one', () => {
  let last = Infinity;
  for (const s of [1, 0.95, 0.85, 0.8, 0.72, 0.7, 0.6, 0.5, 0.3]) {
    const mp = buf(TAB_S9_FE, s).mp;
    assert.ok(mp <= last + 1e-9, `x${s}: ${mp} MP after ${last}`);
    last = mp;
  }
});

test('a window with no size yet gets a finite ratio, and the defaults stand in for a missing config', () => {
  assert.equal(drawRatio({ cssW: 0, cssH: 0, dpr: 2 }, R, 1), Math.min(2, R.maxRatio));
  assert.ok(Number.isFinite(drawRatio(TAB_S9_FE, undefined, 0.6)));
  assert.equal(drawRatio(S24, {}, 1), drawRatio(S24, RESOLUTION_DEFAULTS, 1));
});

test('a portrait screen keeps the floor on its short side, its width, not its height', () => {
  // (the review of the fix: the floor was minHeight / cssH, so a portrait phone went down to 162 px wide)
  const PORTRAIT = Object.freeze({ cssW: 412, cssH: 915, dpr: 2.625 });
  for (const s of [...SCALES, 0.2, 0]) {
    const b = buf(PORTRAIT, s);
    assert.ok(Math.min(b.w, b.h) >= R.minHeight - 1, `x${s}: ${b.w}x${b.h}, its short side under the floor of ${R.minHeight}`);
  }
  // (landscape, the game's own orientation, is unchanged: its short side is its height)
  const top = buf(TAB_S9_FE, 0);
  assert.equal(top.h, R.minHeight);
});
