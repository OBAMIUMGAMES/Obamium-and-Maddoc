/**
 * ONE STEP OF THE WALK AUDIT (tools/villages/walk.mjs): a body walked from where it is toward a point the way the game
 * walks one, so that the audit reaches what a player can and nothing more.
 *
 * The game moves a fighter once a frame, from where he is, by his velocity times the frame's time (fighters.js `move`):
 * at a sprint (10.6 m/s, Toaku) and 30 FPS, 0.35 m. A wall he meets pushes him back or slides him along it, and the
 * next frame he moves on from there in the direction the stick holds. So a step here is sub-steps of `max` m at most,
 * each from where the body is after the last, all in the step's own direction: a body held toward a wall slides along
 * it or stops, and never asks the ground to carry it further in one move than a frame of the game would.
 *
 * (The audit's first steps aimed each sub-step at a fixed point of the line from the step's start: once a wall had
 * pushed the body back, the next aim lay further off, up to 1.4 m - one move that put the body's middle inside a house's
 * wall, and the push out of the wall sent it through, into a room behind a shut door. TAKORO-CHECKPOINT TK 6.)
 */

/**
 * Walk a body with its feet at y from (ax, az) toward (bx, bz) (world): where it ends [x, z, y] - at the point, short of
 * it, or beside it, where a wall stopped it or slid it along - or null where it went into lava or deep water.
 * @param {{height:Function, resolve:Function}} ground the game's ground rules (src/js/world/ground.js Ground)
 * @param {number} radius the body's (m)
 * @param {number} ax start x (world)
 * @param {number} az start z
 * @param {number} y feet height at the start
 * @param {number} bx the point it is held toward
 * @param {number} bz
 * @param {(x:number, z:number, y:number) => boolean} [deep] whether a body there is in lava or deep water (none: never)
 * @param {number} [max] the longest move asked of the ground at once (m)
 * @returns {null|[number, number, number]}
 */
export function walkStep(ground, radius, ax, az, y, bx, bz, deep = null, max = 0.17) {
  const L = Math.hypot(bx - ax, bz - az);
  if (!(L > 0)) return [ax, az, y];
  const n = Math.ceil(L / max), ux = (bx - ax) / L, uz = (bz - az) / L, d = L / n;
  let x = ax, z = az;
  for (let s = 1; s <= n; s++) {
    const g0 = ground.height(x, z, y);
    const r = ground.resolve(x, z, x + ux * d, z + uz * d, radius, y, g0);
    x = r[0]; z = r[1];
    y = ground.height(x, z, y);
    if (deep && deep(x, z, y)) return null;
  }
  return [x, z, y];
}

/**
 * A HOP: the audit's stand-in for a fighter's jump (the walk audit's `walk.hop`). The body is moved as the game moves
 * one in the air - sub-steps of `max` m from where it is, the ground's rules applied at its feet, which are held `rise`
 * m over the floor it left (so what stands no higher than that and a step over it does not stop it, as a jumping body
 * lands on what it clears) - then lands on the highest floor under it no more than a step above its feet. The rise is
 * the caller's: the walk audit takes a share of the fighter's own jump (CONFIG.traversal.characters: jumpVel, the
 * arena's gravity), held for the whole move, so a hop clears less than the jump's top and covers no more ground than
 * a step of the walk. Its fall is the game's too: a little at a time, pushed off what it comes down beside.
 * @param {{height:Function, resolve:Function}} ground the game's ground rules (src/js/world/ground.js Ground)
 * @param {number} radius the body's (m)
 * @param {number} ax start x (world)
 * @param {number} az start z
 * @param {number} y feet height at the start (the floor it hops from)
 * @param {number} rise how high its feet are carried over that floor (m)
 * @param {number} bx the point it is held toward
 * @param {number} bz
 * @param {(x:number, z:number, y:number) => boolean} [deep] whether a body there is in lava or deep water (none: never)
 * @param {number} [max] the longest move asked of the ground at once (m)
 * @param {number} [fall] how far its feet drop between two looks at the ground on the way down (m): a frame of a fall
 * @returns {null|[number, number, number]} where it lands, or null in lava or deep water
 */
export function hopStep(ground, radius, ax, az, y, rise, bx, bz, deep = null, max = 0.17, fall = 0.25) {
  const L = Math.hypot(bx - ax, bz - az), air = y + rise;
  if (!(L > 0)) return [ax, az, y];
  const n = Math.ceil(L / max), ux = (bx - ax) / L, uz = (bz - az) / L, d = L / n;
  let x = ax, z = az;
  for (let s = 1; s <= n; s++) {
    const r = ground.resolve(x, z, x + ux * d, z + uz * d, radius, air, y);
    x = r[0]; z = r[1];
  }
  // the fall, as the game drops a body: a little at a time, the ground's rules at its feet each time (a wall it was over
  // pushes it off as its feet come down past the wall's top less a step), until it stands on the floor under it
  let feet = air;
  for (;;) {
    const floor = ground.height(x, z, feet);
    if (floor >= feet - 1e-6) { if (deep && deep(x, z, floor)) return null; return [x, z, floor]; }
    feet = Math.max(floor, feet - fall);
    const r = ground.resolve(x, z, x, z, radius, feet, floor);
    x = r[0]; z = r[1];
  }
}
