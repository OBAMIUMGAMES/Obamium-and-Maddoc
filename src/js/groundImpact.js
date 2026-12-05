/**
 * GROUND IMPACTS that look like the ground they hit. A map may say what its ground is made of at a point
 * (`map.surfaceAt(x, z)`: 'sand', 'stone', ...); CONFIG.surfaces says how an impact on each looks - the colour of
 * the dust it raises, of the chunks it throws up and of the crack it leaves, whether stone sparks. The same blow
 * (DREADNOUGHT's CATACLYSM SLAM, his roll's landing) raises sand in the Glatorian Arena and grey grit and sparks on
 * the Sunset Terraces' stone. Pooled effects only (src/js/fx.js): nothing is allocated per impact.
 */
import { CONFIG } from './config.js';

/** The ground's material under (x, z): the map's own answer, else its default, else sand. */
export function surfaceAt(map, x, z) {
  const s = map && map.surfaceAt ? map.surfaceAt(x, z) : null;
  return s && CONFIG.surfaces[s] ? s : 'sand';
}

/** How an impact on `surface` looks (CONFIG.surfaces; sand for an unknown one). */
export function surfaceLook(surface) { return CONFIG.surfaces[surface] || CONFIG.surfaces.sand; }

/**
 * One impact on the ground at `at` (world, on the ground), `size` m across its crack, `strength` 0..1 (how much is
 * thrown up): dust in the ground's colour, chunks of it, the crack (tinted), and sparks off a hard ground.
 * @param {object} fx the effects (src/js/fx.js createFx)
 * @param {{x:number,y:number,z:number}} at
 * @param {string} surface CONFIG.surfaces key
 * @param {{size?:number, strength?:number, yaw?:number}} [o]
 */
export function groundImpact(fx, at, surface, o = {}) {
  const L = surfaceLook(surface), k = o.strength ?? 1, size = o.size ?? 2;
  fx.dust(at, Math.round(L.dust.count * k), L.dust.spread * (0.6 + 0.4 * k) * size / 2, L.dust.size, L.dust.color);
  if (fx.debris && L.debris.count > 0) fx.debris(at, Math.round(L.debris.count * k), L.debris.speed * (0.6 + 0.4 * k), L.debris.color, L.debris.size);
  if (fx.crack && size > 0) fx.crack(at, size, o.yaw || 0, L.crack);
  if (L.sparks > 0 && k > 0.3) fx.sparks({ x: at.x, y: at.y + 0.3, z: at.z }, Math.round(L.sparks * k), L.sparkColor, 8);
}

/**
 * The damage, knockback and lift a ground shockwave deals at distance `d` m from its centre (CONFIG.dreadnought.sword.
 * slam): `damage[0]` within `core` m, falling by `falloff` per m beyond it, never under `damage[1]`; within
 * `launchBand` m the target is launched (`launch`), beyond it thrown back by the wave (`wave`: knockback falling from
 * its near to its far value across the ring, a little lift). Outside `radius` (plus the target's own radius): null.
 * @returns {{damage:number, knockback:number, lift:number, launch:boolean}|null}
 */
export function shockwaveHit(S, d, targetRadius = 0) {
  if (d > S.radius + targetRadius) return null;
  const edge = Math.max(0, d - targetRadius); // the near side of its body
  const damage = Math.max(S.damage[1], Math.round(S.damage[0] - S.falloff * Math.max(0, edge - S.core)));
  if (edge <= S.launchBand) return { damage, knockback: S.launch.knockback, lift: S.launch.lift, launch: true };
  const f = Math.min(1, (edge - S.launchBand) / Math.max(1e-6, S.radius - S.launchBand));
  return { damage, knockback: S.wave.knockback[0] + (S.wave.knockback[1] - S.wave.knockback[0]) * f, lift: S.wave.lift, launch: false };
}

/**
 * Strike everyone a ground shockwave reaches (shockwaveHit), once each (`except`: those already struck by this
 * move, and it records them), on the impact point's level and on the ground (no higher than `S.airHeight` above it);
 * damage times the attacker's multiplier (WARLORD RAGE). A launch is forced (VS: `forceLaunch` - any body it can move
 * flies); the impact gives its own hit-stop, shake and sound (`ownFeedback`).
 * @returns {number} how many were struck
 */
export function shockwaveStrike(world, self, centre, S, except = null) {
  let hits = 0;
  for (const e of world.enemies) {
    if (!e.alive || !e.targetable || (except && except.has(e))) continue;
    // on the impact's own level (a step of the Terraces below him is struck where the blade lands), and on the
    // ground: a body in the air (launched, jumping) is above the wave
    if (world.map && world.map.sameLevel && !world.map.sameLevel(centre, e.pos)) continue;
    if (e.pos.y - centre.y > (S.airHeight ?? 1.5)) continue;
    const dx = e.pos.x - centre.x, dz = e.pos.z - centre.z, d = Math.hypot(dx, dz);
    const h = shockwaveHit(S, d, e.radius || 0);
    if (!h) continue;
    const l = d || 1;
    const fx = d ? dx / l : Math.sin(self.facing), fz = d ? dz / l : Math.cos(self.facing);
    world.hitEnemy(e, Math.round(h.damage * (self.dmgMul ?? 1)), fx, fz, h.knockback, h.lift, h.launch ? 0.9 : 0.6, true, { forceLaunch: h.launch, ownFeedback: true });
    if (except) except.add(e);
    hits++;
  }
  return hits;
}
