/**
 * THE DRAWING BUFFER'S SIZE (the performance regression brief, sections 3 and 13: the resolution rungs must really
 * lower the pixels drawn, on any screen; CONFIG.perf.resolution).
 *
 * The 3D scene is drawn into the canvas's drawing buffer and the browser scales that buffer to the screen; the HUD,
 * the menus and the map are HTML over it and stay at the screen's own resolution. How big the buffer is was decided
 * by capping the device's pixel ratio (1.5, then 1.25 and 1.0 on the ladder's resolution rungs). The lowest step of
 * that rule is the CSS size itself: 780 x 360 on the S24 (0.28 MP) but 1316 x 823 on a 10.9" tablet (1.08 MP), so the
 * tablet drew 3.9 times the S24's pixels at every rung, and at its last rung could go no lower.
 *
 * Here the buffer is sized by pixels, the same on any screen: at full quality it holds at most `budget` megapixels
 * (and never more than the screen has, nor a pixel ratio above `maxRatio`); the ladder's resolution rungs then scale
 * both sides by their `scale` (0.85 -> 72 % of the pixels, 0.72 -> 52 %, 0.6 -> 36 %), down to no fewer than
 * `minHeight` pixels on the screen's short side (the floor: past it the picture is mush on any phone; the height in the
 * game's landscape, the width of a portrait window). A scale of 1 on the S24 is the 1170 x 540 it has always drawn.
 *
 * Pure (tests/unit/perf/resolution.test.mjs).
 */

/** The defaults (CONFIG.perf.resolution overrides them). */
export const RESOLUTION_DEFAULTS = { budget: 0.66, maxRatio: 1.5, minHeight: 360 };

/**
 * The pixel ratio to draw at.
 * @param {{cssW:number, cssH:number, dpr?:number}} screen the canvas's CSS size and the device's pixel ratio
 * @param {{budget?:number, maxRatio?:number, minHeight?:number}} [cfg] CONFIG.perf.resolution (minHeight: the floor
 *   on the short side, in pixels)
 * @param {number} [scale] the ladder's scale of the full-quality buffer (1 = full quality)
 * @returns {number} the ratio for renderer.setPixelRatio
 */
export function drawRatio({ cssW, cssH, dpr = 1 }, cfg = {}, scale = 1) {
  const c = { ...RESOLUTION_DEFAULTS, ...cfg };
  if (!(cssW > 0) || !(cssH > 0)) return Math.min(dpr || 1, c.maxRatio);
  const full = Math.min(dpr || 1, c.maxRatio, Math.sqrt(c.budget * 1e6 / (cssW * cssH)));
  const floor = Math.min(full, c.minHeight / Math.min(cssW, cssH));
  return Math.max(floor, full * Math.min(1, Math.max(0, scale)));
}

/**
 * The drawing buffer that ratio gives (three.js rounds down: floor(css x ratio)), and what it is worth: megapixels
 * and its scale of the CSS size (for the overlay and the benchmark's report).
 * @returns {{w:number, h:number, mp:number, ofCss:number}}
 */
export function bufferAt({ cssW, cssH }, ratio) {
  const w = Math.floor(cssW * ratio), h = Math.floor(cssH * ratio);
  return { w, h, mp: w * h / 1e6, ofCss: ratio };
}
