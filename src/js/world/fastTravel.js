/**
 * FAST TRAVEL on an open world, through its map (the owner's Ta-Koro brief, "ADDITIONAL REQUIREMENT - FAST TRAVEL
 * SYSTEM"; design/mata-nui/FAST_TRAVEL.md). Its plain logic, pure (tests/unit/world/fast-travel.test.mjs):
 *
 *   destinations  the places that can be travelled to: a list in the configuration (CONFIG.matanui.travel.places),
 *                 each a landmark of the island - its name, region and mark on the map are the landmark's - with
 *                 where a fighter arrives (its own `arrive` [x, z] and `facing`, else the landmark's standing place).
 *                 A village overhauled later, or any landmark, is one more line there (or `book.register()`).
 *   the book      which destinations he has unlocked: one is unlocked the first time he is at it (the island names
 *                 the landmark he is at: matanui.js whereIs), and the record is kept between sessions (localStorage,
 *                 one line of versioned JSON a world).
 *   the block     what keeps him from travelling now: a fight, enemies about him, being hurt a moment ago, not being
 *                 on his feet (climbing, swimming, falling, in lava), a cinematic - each with the words the map shows.
 *
 * The travel itself (the fade, building the destination before he is put there, keeping his health and fighter) is
 * main.js fastTravel(); the map's card and marks are worldMap.js.
 */

/** The record of the destinations unlocked on a world: a line of versioned JSON (anything else reads as none). */
export const travelRecord = {
  version: 1,
  /** The storage key of world `world`'s record. */
  key: (world) => `toaku.travel.${world}`,
  /** @param {Iterable<string>} ids */
  write(ids) { return JSON.stringify({ v: travelRecord.version, open: [...new Set(ids)].sort() }); },
  /** @returns {string[]|null} the ids unlocked, or null (no record, a broken one, another version's) */
  read(text) {
    if (typeof text !== 'string' || !text) return null;
    let o;
    try { o = JSON.parse(text); } catch (_) { return null; }
    if (!o || typeof o !== 'object' || o.v !== travelRecord.version || !Array.isArray(o.open)) return null;
    return o.open.filter((id) => typeof id === 'string' && id.length > 0 && id.length < 64);
  },
};

const finite2 = (a) => Array.isArray(a) && a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]);

/**
 * A destination from its line in the configuration and its landmark (null when the world has no such landmark, or
 * nowhere to arrive).
 * @param {{id:string, arrive?:number[], facing?:number, name?:string}} line
 * @param {{id:string, name:string, region?:string, layer?:string, at:number[], stand?:number[]}|undefined} mark
 */
export function destinationOf(line, mark) {
  if (!line || typeof line.id !== 'string' || !mark || !finite2(mark.at)) return null;
  const arrive = finite2(line.arrive) ? line.arrive : finite2(mark.stand) ? mark.stand : mark.at;
  return {
    id: line.id,
    name: line.name || mark.name,
    region: mark.region || null,
    layer: mark.layer || 'surface',
    at: [mark.at[0], mark.at[1]],
    // where he is put: the nearest ground a fighter stands on to (x, z), under `y` where levels share the spot (a
    // landmark's standing place carries its height third)
    arrive: { x: arrive[0], z: arrive[1], y: Number.isFinite(arrive[2]) ? arrive[2] : undefined, facing: Number.isFinite(line.facing) ? line.facing : null },
  };
}

/**
 * The destinations of a world: the configuration's lines joined to its landmarks, in the lines' order; a line whose
 * landmark the world does not have is left out.
 * @param {object[]} lines CONFIG.matanui.travel.places
 * @param {object[]} landmarks island.json `landmarks`
 */
export function travelDestinations(lines, landmarks) {
  const byId = new Map((landmarks || []).map((m) => [m.id, m]));
  return (lines || []).map((l) => destinationOf(l, byId.get(l.id))).filter(Boolean);
}

/**
 * Which destinations of a world he can travel to: the ones he has been to. Kept in `store` (localStorage, or anything
 * with its getItem / setItem; null: kept for the session only).
 */
export class TravelBook {
  /**
   * @param {object} o
   * @param {string} [o.world] the world's id (its record's key)
   * @param {object[]} [o.destinations] travelDestinations()
   * @param {{getItem:Function, setItem:Function}|null} [o.store]
   */
  constructor({ world = 'matanui', destinations = [], store = null } = {}) {
    this.world = world;
    this.store = store;
    this.places = new Map();
    for (const d of destinations) this.register(d);
    this.open = new Set();
    this.load();
  }

  /** Add a destination (or replace one of the same id): a village overhauled later, a landmark. */
  register(d) {
    if (d && typeof d.id === 'string') this.places.set(d.id, d);
    return this;
  }

  /** @returns {object|null} destination `id` */
  get(id) { return this.places.get(id) || null; }

  /** Every destination, in the order they were registered. */
  get list() { return [...this.places.values()]; }

  /** Whether `id` is a destination he has unlocked. */
  isOpen(id) { return this.places.has(id) && this.open.has(id); }

  /** 'open', 'locked', or null (not a destination). */
  state(id) { return this.places.has(id) ? (this.open.has(id) ? 'open' : 'locked') : null; }

  /**
   * He is at landmark `id` (or at none: null). A destination not yet unlocked is now, and kept; returns it (the
   * caller tells him), else null.
   */
  visit(id) {
    if (!id || !this.places.has(id) || this.open.has(id)) return null;
    this.open.add(id);
    this.save();
    return this.places.get(id);
  }

  /** Read the record kept for this world (unknown ids are kept too: a destination of a later build). */
  load() {
    this.open.clear();
    if (!this.store) return this;
    let ids = null;
    try { ids = travelRecord.read(this.store.getItem(travelRecord.key(this.world))); } catch (_) { ids = null; }
    if (ids) for (const id of ids) this.open.add(id);
    return this;
  }

  /** Keep the record (storage full or missing: kept for the session only). */
  save() {
    if (!this.store) return false;
    try { this.store.setItem(travelRecord.key(this.world), travelRecord.write(this.open)); return true; } catch (_) { return false; }
  }
}

/**
 * Why he cannot travel now - { code, text } (the text is what the map's card says) - or null: he can.
 * @param {object} s the game as the caller reads it
 * @param {boolean} s.alive
 * @param {boolean} [s.engaged] a fight's HUD is up (traversal/modeSwitch.js)
 * @param {number} [s.enemyNear] m to the nearest living enemy (Infinity: none)
 * @param {number} [s.sinceHurt] s since he was last hurt (Infinity: not this visit)
 * @param {boolean} [s.grounded] on his feet on the ground: not climbing, hanging, swimming, falling, vaulting, sliding
 * @param {string|null} [s.fluid] what he stands in: 'lava', 'water', 'sea' or null
 * @param {boolean} [s.cinematic] an ultimate or a cinematic is playing
 * @param {object} rules CONFIG.matanui.travel: `enemyNear` m, `calmAfter` s
 * @returns {{code:string, text:string}|null}
 */
export function travelBlock(s, rules) {
  if (!s || !s.alive) return { code: 'down', text: 'NOT WHILE DEFEATED' };
  if (s.cinematic) return { code: 'cinematic', text: 'NOT NOW' };
  if (s.engaged) return { code: 'combat', text: 'NOT DURING A FIGHT' };
  if ((s.enemyNear ?? Infinity) < rules.enemyNear) return { code: 'enemies', text: 'ENEMIES NEARBY' };
  if ((s.sinceHurt ?? Infinity) < rules.calmAfter) return { code: 'hurt', text: 'NOT DURING A FIGHT' };
  if (s.fluid === 'lava') return { code: 'lava', text: 'NOT IN LAVA' };
  if (s.fluid) return { code: 'water', text: 'NOT WHILE SWIMMING' };
  if (s.grounded === false) return { code: 'footing', text: 'STAND ON SOLID GROUND' };
  return null;
}
