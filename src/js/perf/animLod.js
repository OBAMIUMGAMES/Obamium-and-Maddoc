/**
 * ANIMATION LEVEL OF DETAIL: how often a skinned character's mixer and bone matrices are updated, by how large it
 * is on the screen and whether it is in view (the performance overhaul, phase 9; CONFIG.perf.sim.anim;
 * design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, section 7.2). Groundwork: no character uses it yet.
 *
 * What it saves: three.js recomputes a visible skinned mesh's bone matrices and re-uploads its bone texture every
 * frame (WebGLObjects.update -> skeleton.update), and a mixer evaluates every enabled action's tracks each time it is
 * updated. A villager a few pixels tall does not need either every frame. The rule is by projected height in pixels
 * (a big figure far off still looks big; a small one near the edge of reach does not), with a hard distance past
 * which it is frozen, and a freeze once it has been off screen for `offscreen` s.
 *
 * Time is never lost or bunched: a skipped frame's dt is kept and handed to the next update (`AnimLodState.tick`), so
 * a walk cycle keeps its real speed at every rate. While frozen it keeps at most `catchUp` s, so a character that
 * comes back into view resumes near the phase it would have had, without a long one-shot replayed in one step.
 *
 * To use it (a future NPC system; see the budget document): own the skeleton update - replace the instance's
 * `skeleton.update` with one that runs only when `tick` returned a step this frame - and give the skinned mesh a fixed,
 * generous bounding sphere (three culls a skinned mesh by the sphere of the pose it first had).
 *
 * Pure: no three.js, no clock (tests/unit/perf/anim-lod.test.mjs).
 */

/** The defaults (CONFIG.perf.sim.anim overrides them). */
export const ANIM_DEFAULTS = { px: [80, 30, 12], every: [1, 2, 4, 8], freezeBeyond: 120, offscreen: 0.5, catchUp: 1.0 };

/**
 * How tall a thing of `heightM` metres is drawn at `distance` m, in drawing-buffer pixels.
 * @param {number} heightM its height (m)
 * @param {number} distance m from the camera (clamped to 0.1)
 * @param {number} tanHalfFov tan of half the camera's vertical field of view
 * @param {number} viewportPx the drawing buffer's height (px)
 */
export function screenPx(heightM, distance, tanHalfFov, viewportPx) {
  return (heightM / (2 * Math.max(0.1, distance) * tanHalfFov)) * viewportPx;
}

/**
 * Frames between animation updates for a character `px` tall, `distance` m away.
 * @param {number} px its projected height (screenPx)
 * @param {number} distance m from the viewer
 * @param {boolean} visible in view this frame
 * @param {number} offscreenFor s it has been out of view (0 while in view)
 * @param {object} cfg CONFIG.perf.sim.anim ({px:[a,b,c] descending, every:[4 intervals], freezeBeyond, offscreen})
 * @returns {number} 1 = every frame, n = every n-th, 0 = frozen
 */
export function animInterval(px, distance, visible, offscreenFor, cfg) {
  if (distance >= cfg.freezeBeyond) return 0;
  if (!visible && offscreenFor >= cfg.offscreen) return 0;
  const t = cfg.px, e = cfg.every;
  let k = px >= t[0] ? e[0] : px >= t[1] ? e[1] : px >= t[2] ? e[2] : e[3];
  // just out of view (not frozen yet): no faster than the second-coarsest rate (it may be seen again at once)
  if (!visible && k < e[2]) k = e[2];
  return k;
}

/**
 * One character's animation clock. Allocated once per character; `tick` allocates nothing.
 */
export class AnimLodState {
  constructor() {
    this.pending = 0;      // s not yet given to the mixer
    this.waited = 0;       // frames since the last update
    this.frozen = false;
    this.updates = 0;      // counters (the overlay)
    this.skips = 0;
  }

  /** Start over (a character spawned or teleported): the next tick updates at once. */
  reset() { this.pending = 0; this.waited = Infinity; this.frozen = false; }

  /**
   * A frame passed.
   * @param {number} dt the frame's game seconds
   * @param {number} interval animInterval()'s answer for this frame (0: frozen)
   * @param {object} cfg CONFIG.perf.sim.anim ({catchUp})
   * @returns {number} seconds to advance the mixer by now (and update the bone matrices), or 0 to skip this frame
   */
  tick(dt, interval, cfg) {
    this.pending += dt;
    this.waited++;
    if (interval === 0) {
      this.frozen = true;
      if (this.pending > cfg.catchUp) this.pending = cfg.catchUp;
      this.skips++;
      return 0;
    }
    // coming back from a freeze updates at once; otherwise every `interval`-th frame
    if (!this.frozen && this.waited < interval) { this.skips++; return 0; }
    this.frozen = false;
    const step = this.pending;
    this.pending = 0;
    this.waited = 0;
    this.updates++;
    return step;
  }
}
