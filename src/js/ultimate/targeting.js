/**
 * Targeting strategies for cinematic ultimates (design/ultimates.md). Pure functions over plain fighter
 * objects ({pos, alive, facing, height, radius, targetable, removed, boss}); unit-tested.
 *
 * Rule (`targeting` in an ultimate's definition, or a `damage` / `targets` event's `rule`):
 *   mode      'lockOn'   the attacker's lock-on target (falls back to `fallback`, default 'nearest')
 *             'nearest'  the closest valid enemy (within `radius` if given)
 *             'radius'   every valid enemy within `radius` m of the attacker (or of `center`)
 *             'arena'    every valid enemy in the arena
 *             'cone'     every valid enemy within `range` m and `angle` deg (full cone) of his facing
 *             'scripted' the ids / objects in `list` (resolved by the host)
 *             'opponents' every valid opponent (alias of 'arena')
 *   max       keep at most this many (nearest first)
 *   bosses    false: leave bosses out
 */

/** A body an ultimate can still affect. */
export function validTarget(e, attacker) {
  return !!e && e !== attacker && e.alive !== false && !e.removed && e.targetable !== false && e.state !== 'spawn';
}

const distXZ = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

/**
 * The targets a rule picks.
 * @param {object} rule see the file header
 * @param {object} attacker
 * @param {object[]} enemies the attacker's opponents (the host's list)
 * @param {{center?:{x:number,z:number}, resolve?:(list:any[])=>object[]}} [ctx]
 * @returns {object[]} nearest first
 */
export function selectTargets(rule, attacker, enemies, ctx = {}) {
  const R = rule || { mode: 'nearest' };
  let pool = (enemies || []).filter((e) => validTarget(e, attacker) && (R.bosses !== false || !e.boss));
  const c = R.center || ctx.center || attacker.pos;
  const dist = (e) => Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
  switch (R.mode) {
    case 'lockOn': {
      const t = attacker.lockTarget;
      if (t && validTarget(t, attacker) && pool.includes(t) && (R.radius === undefined || distXZ(attacker, t) <= R.radius)) { pool = [t]; break; }
      return R.fallback === 'none' ? [] : selectTargets({ ...R, mode: R.fallback || 'nearest' }, attacker, enemies, ctx);
    }
    case 'nearest':
      pool = pool.filter((e) => R.radius === undefined || dist(e) <= R.radius);
      pool.sort((a, b) => dist(a) - dist(b));
      pool = pool.slice(0, 1);
      break;
    case 'radius':
      pool = pool.filter((e) => dist(e) <= (R.radius ?? 10));
      break;
    case 'cone': {
      const half = ((R.angle ?? 90) * Math.PI) / 360, fx = Math.sin(attacker.facing), fz = Math.cos(attacker.facing);
      pool = pool.filter((e) => {
        const dx = e.pos.x - attacker.pos.x, dz = e.pos.z - attacker.pos.z, d = Math.hypot(dx, dz);
        if (d > (R.range ?? 10)) return false;
        if (d < 1e-3) return true;
        return Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) <= half;
      });
      break;
    }
    case 'scripted':
      pool = ctx.resolve ? ctx.resolve(R.list || []).filter((e) => validTarget(e, attacker)) : pool.filter((e) => (R.list || []).includes(e) || (R.list || []).includes(e.id));
      break;
    case 'arena':
    case 'opponents':
    default:
      break;
  }
  pool.sort((a, b) => dist(a) - dist(b));
  return R.max ? pool.slice(0, R.max) : pool;
}

/**
 * Damage multiplier for one target: `boss` for bosses, per-kind `kinds[kind]`, and `regular` for the rest.
 * @param {{boss?:number, regular?:number, kinds?:Object<string,number>}} mods
 */
export function damageScale(mods, e) {
  if (!mods) return 1;
  let k = e.boss ? mods.boss ?? 1 : mods.regular ?? 1;
  if (mods.kinds && e.kind && mods.kinds[e.kind] !== undefined) k *= mods.kinds[e.kind];
  return k;
}
