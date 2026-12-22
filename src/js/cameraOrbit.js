/**
 * THE GAMEPLAY CAMERA'S ORBIT (the horde and the open worlds; main.js step). The drag turns it all the way round the
 * fighter and up and down: `pitch` is what the player added to the camera's own height (rad; 0: the framing of
 * CONFIG.camera, + from above, - from below). Low down the camera stops a little over the ground and the view tilts up
 * from there, so that looking up at a tree or a cliff keeps the fighter in the picture. Under a low ceiling (a cave, the
 * turn of a stair over his head, a bridge) the arm is lowered until it is clear, before it is shortened: he sees where he
 * is going. Pure: no three.js, no DOM (tests/unit/ui/camera-orbit.test.mjs).
 */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The arm at rest and where the player's pitch puts it.
 * @param {number} dist horizontal m behind him, `rise` m over the point looked at, at pitch 0
 * @param {number} pitch rad the player added
 * @param {{down:number, up:number, low:number}} C the elevations (rad): highest over him, lowest view, lowest the arm goes
 * @returns {{R:number, base:number, view:number, elev:number}} R: the arm (m); base, view, elev: the elevations of the
 *   framing at rest, of the view asked for, and of the arm (view under `low`: the arm stays there, the view tilts on)
 */
export function orbitPose(dist, rise, pitch, C, out = {}) {
  out.R = Math.hypot(dist, rise);
  out.base = Math.atan2(rise, dist);
  out.view = clamp(out.base + pitch, C.up, C.down);
  out.elev = Math.max(out.view, Math.min(C.low, out.base));
  return out;
}

/** The pitch kept within what the view can show (so a drag past the end does not have to be dragged back). */
export const clampPitch = (pitch, base, C) => clamp(pitch, C.up - base, C.down - base);

/** How far (m) the point looked at rises for the view to tilt from the arm's elevation to the one asked for, `d` m away. */
export const tiltLift = (elev, view, d) => (view < elev ? d * (Math.tan(-view) - Math.tan(-elev)) : 0);

/**
 * The arm's elevation where the way at `elev` is blocked: the highest one under it (down to `C.duck`) that gives the arm
 * more room, each radian lowered counting against it by `C.duckCost` of the arm. `clear(elev)`: m of arm free of
 * everything there, at most R.
 * @returns {{elev:number, reach:number}}
 */
export function duckUnder(clear, elev, R, C, out = {}) {
  let best = out.reach = clear(elev);
  out.elev = elev;
  if (best >= R * C.duckBelow || elev <= C.duck) return out;
  const n = 6;
  for (let i = 1; i <= n; i++) {
    const e = elev + (C.duck - elev) * (i / n), r = clear(e), score = r - (elev - e) * C.duckCost * R;
    if (score > best + 0.02 * R) { best = score; out.elev = e; out.reach = r; }
  }
  return out;
}

/**
 * Which way (-1, 0, 1) the arm swings to get free of what stands behind him (a tree's trunk, a wall): toward the least
 * turn that gives it most of its length, else toward the turn that gives it the most.
 * @param {(yaw:number)=>number} clear m of arm free at a yaw, at most R
 * @param {number} reach what it has now
 */
export function clearSide(clear, yaw, reach, R, C) {
  let best = reach + 0.05 * R, side = 0;
  for (const a of [0.4, 0.8, 1.2, 1.7]) {
    const l = clear(yaw - a), r = clear(yaw + a), m = Math.max(l, r);
    if (m > best) { best = m; side = r > l ? 1 : l > r ? -1 : side || 1; }
    if (best >= R * C.duckBelow) break;
  }
  return side;
}
