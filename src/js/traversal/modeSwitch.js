/**
 * WHICH HUD MATA NUI SHOWS (docs/TRAVERSAL_SYSTEM.md, "The two HUDs"): the exploration HUD while nothing threatens the
 * fighter, the combat HUD from the moment a fight starts - an enemy within `engage` m, or a blow from anything but the
 * island itself (falls and lava are counted apart: traverser.js takeSelfDamage) - until no enemy has come within
 * `disengage` m for `exitDelay` s. Pure: it reads the fighter and the enemies and changes nothing in them - health,
 * meters and cooldowns belong to the fight and are never reset by a change of HUD.
 */
export class ModeSwitch {
  /** @param {{engage:number, disengage:number, exitDelay:number, hurt:number}} cfg CONFIG.traversal.mode */
  constructor(cfg) {
    this.cfg = cfg;
    /** Whether the fight's HUD is up. */
    this.engaged = false;
    /** s since an enemy was last within `disengage` m (while engaged). */
    this.quietT = 0;
    /** His health at the last update (a drop not explained by the island's own hurt starts a fight). */
    this.hp = null;
    /** Why the fight's HUD last came up: 'near', 'hurt' (tests, the debug view). */
    this.why = null;
  }

  /** A fresh start (a new game, a new body after a defeat): exploring. */
  reset(p = null) {
    this.engaged = false;
    this.quietT = 0;
    this.hp = p ? p.hp : null;
    this.why = null;
  }

  /**
   * One frame.
   * @param {number} dt
   * @param {{pos:{x:number,y:number,z:number}, hp:number, alive:boolean}} p the player
   * @param {Array<{pos:{x:number,y:number,z:number}, alive:boolean, removed?:boolean}>} enemies
   * @param {number} [selfDmg] health he lost to the island since the last call (not a fight)
   * @returns {boolean} whether the fight's HUD is up
   */
  update(dt, p, enemies, selfDmg = 0) {
    const C = this.cfg;
    const near = nearestEnemy(p, enemies);
    const lost = this.hp === null ? 0 : this.hp - p.hp - selfDmg;
    this.hp = p.hp;
    if (!p.alive) return this.engaged;
    if (near <= C.engage || lost > C.hurt) {
      if (!this.engaged) this.why = near <= C.engage ? 'near' : 'hurt';
      this.engaged = true;
      this.quietT = 0;
    } else if (this.engaged) {
      if (near <= C.disengage) this.quietT = 0;
      else if ((this.quietT += dt) >= C.exitDelay) this.engaged = false;
    }
    return this.engaged;
  }
}

/** The distance to the nearest enemy still in the fight (Infinity: none). */
export function nearestEnemy(p, enemies) {
  let best = Infinity;
  for (const e of enemies || []) {
    if (!e || !e.alive || e.removed || e === p) continue;
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z);
    if (d < best) best = d;
  }
  return best;
}
