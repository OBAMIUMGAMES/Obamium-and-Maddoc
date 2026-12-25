/**
 * THE ISLAND'S TRAVERSAL, SURVEYED (design/mata-nui/env-overhaul/ROUTES.md). Nothing is built for climbing or vaulting:
 * the island's own steep rock is climbed (surface.js) and its rocks, logs and stumps vaulted (probes.js vaultProbe).
 * assets/world/matanui/traverse.json - written by tools/matanui/traversecheck.mjs - is a survey of that ground: for
 * each place the island needs a way up (a plateau, an overlook, the ascent to a village or a pass) the natural climb
 * found there, and in every region natural obstacles of the heights the fighters vault or jump over, each tried by
 * every playable fighter with the game's own traversal controller. The game uses it for the developer's tools only -
 * the teleport spots, the route tour, the map's developer layer - never for what can be climbed.
 *
 * What routes.js still registers: the ladders of routesData.js (Le-Koro's vine, Onu-Koro's mine) and, only when asked
 * for, the old trial courses (TRAVERSAL_TEST_ROUTES: a developer's regression area, CONFIG.traversal.network.testCourses).
 *
 * Pure (no three.js): the survey, the checks and the tests read the same data the game does.
 */

/**
 * The routes for buildRoutes: the base routes (ladders) and, if given, the test courses.
 * @param {{routes?:object[], ladderPieces?:object[]}} base routesData.js TRAVERSAL_ROUTES
 * @param {{routes?:object[], ladderPieces?:object[]}|null} [test] routesData.js TRAVERSAL_TEST_ROUTES (null: none)
 * @returns {{routes:object[], ladderPieces:object[]}}
 */
export function networkData(base, test = null) {
  return {
    routes: [...(base.routes || []), ...((test && test.routes) || [])],
    ladderPieces: [...(base.ladderPieces || []), ...((test && test.ladderPieces) || [])],
  };
}

/**
 * The teleport spots (main.js __game.trav.teleport): the base spots (and the test courses' when given), and the
 * survey's - where each climb starts (before its face, facing it) and before each obstacle (facing it). The survey's
 * are `exact`: he is put on that very spot (ground.js footAt), as the survey stood him there - a climb's foot is
 * commonly scree too steep to walk on, and the nearest ground he walks on can be off the face.
 * @param {{climbs?:object[], vaults?:object[]}|null} trav traverse.json
 * @returns {Object<string, object>}
 */
export function networkSpots(trav, base, test = null) {
  const spots = { ...(base.spots || {}), ...((test && test.spots) || {}) };
  for (const c of (trav && trav.climbs) || []) {
    spots[c.id] = { x: c.x, z: c.z, facing: c.facing, exact: true, note: `${c.name} (${c.purpose}, ${c.h.toFixed(1)} m of ${c.material})` };
  }
  for (const v of (trav && trav.vaults) || []) {
    spots[v.id] = { x: v.x, z: v.z, facing: v.facing, exact: true, note: `${v.name} (${v.h.toFixed(1)} m high${v.depth ? `, ${v.depth.toFixed(1)} m deep` : ''})` };
  }
  return spots;
}

/**
 * The developer's list of the survey (the debug view's route tour, __game.trav.routeList, the map's developer layer):
 * every climb ('route'), then every obstacle ('vault'), by region and id; a climb's `top` is where it comes out.
 * @returns {{id:string, kind:'route'|'vault', region:string, purpose:string, name:string, x:number, y:number, z:number,
 *   h:number, tiers:number, status:string, top:{x:number, y:number, z:number}|null}[]}
 */
export function routeList(trav) {
  const out = [];
  const status = (e) => (e.validation ? e.validation.status : 'unchecked');
  for (const c of (trav && trav.climbs) || []) {
    out.push({ id: c.id, kind: 'route', region: c.region, purpose: c.purpose, name: c.name, x: c.x, y: c.y, z: c.z, h: c.h, tiers: 1,
      status: status(c), top: c.top ? { x: c.top.x, y: c.top.y, z: c.top.z } : null });
  }
  for (const v of (trav && trav.vaults) || []) {
    out.push({ id: v.id, kind: 'vault', region: v.region, purpose: v.kind, name: v.name, x: v.x, y: v.y + v.h, z: v.z, h: v.h, tiers: 0,
      status: status(v), top: null });
  }
  const order = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini'];
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'route' ? -1 : 1) || order.indexOf(a.region) - order.indexOf(b.region) || (a.id < b.id ? -1 : 1));
}
