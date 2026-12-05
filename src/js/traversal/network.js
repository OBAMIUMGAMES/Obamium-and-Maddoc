/**
 * THE PERMANENT CLIMBING NETWORK (design/mata-nui/env-overhaul/ROUTES.md): assets/world/matanui/routes.json - written by
 * tools/matanui/10_routes.mjs, every entry tried by each playable fighter by tools/matanui/routecheck.mjs - turned into
 * what routes.js buildRoutes registers. A ROUTE is a cliff module set into a natural slope: one or two tiers (blocks),
 * each with a climbable face and the ledge at its top; its anchors are where a climber starts (entry) and where the
 * pull-up leaves him (mantle). A VAULT is a natural obstacle (a fallen trunk, a boulder, a low rock ridge, roots, an
 * ice block) whose size the VAULT probe reads like any obstacle's. The ladders of routesData.js (Le-Koro's vines,
 * Onu-Koro's mine) are added as they are; the old trial courses (TRAVERSAL_TEST_ROUTES) only when asked for (a
 * developer's regression area, CONFIG.traversal.network.testCourses).
 *
 * Pure (no three.js): the placer, the check and the tests read the same data the game does.
 */

/**
 * The routes for buildRoutes: the network's routes (their blocks and anchors), its vaults grouped by region, the base
 * routes (ladders) and, if given, the test courses.
 * @param {{routes?:object[], vaults?:object[]}|null} net routes.json
 * @param {{routes?:object[], ladderPieces?:object[]}} base routesData.js TRAVERSAL_ROUTES
 * @param {{routes?:object[], ladderPieces?:object[]}|null} [test] routesData.js TRAVERSAL_TEST_ROUTES (null: none)
 * @returns {{routes:object[], ladderPieces:object[]}}
 */
export function networkData(net, base, test = null) {
  const routes = [];
  for (const r of (net && net.routes) || []) {
    routes.push({
      id: r.id, region: r.region, name: r.name, blocks: r.blocks,
      anchors: [...(r.entry || []).map((e) => ({ ...e, what: 'entry' })), ...(r.mantle ? [{ ...r.mantle, what: 'mantle' }] : [])],
      info: routeInfo(r),
    });
  }
  const byRegion = new Map();
  for (const v of (net && net.vaults) || []) {
    if (!byRegion.has(v.region)) byRegion.set(v.region, []);
    byRegion.get(v.region).push({ ...v, look: v.kind });
  }
  for (const [region, vaults] of byRegion) routes.push({ id: `${region}_vaults`, region, name: `${region} vaultable obstacles`, vaults });
  for (const r of base.routes || []) routes.push(r);
  if (test) for (const r of test.routes || []) routes.push(r);
  return { routes, ladderPieces: [...(base.ladderPieces || []), ...((test && test.ladderPieces) || [])] };
}

/** What the debug view and the route list show of a route: its id, region, purpose, place, height and validation. */
export function routeInfo(r) {
  return {
    id: r.id, region: r.region, name: r.name, purpose: r.purpose, toward: r.toward || null, form: r.form || 'scarp',
    x: r.at[0], y: r.at[1], z: r.at[2], h: r.h, tiers: r.blocks.filter((b) => b.climb).length,
    status: r.validation ? r.validation.status : 'unchecked',
  };
}

/**
 * The teleport spots of the network (main.js __game.trav.teleport): before each route's first face, and before each
 * vault (`back` m in front of it, facing it); merged over the base spots (and the test courses' when given).
 * @returns {Object<string, object>}
 */
export function networkSpots(net, base, test = null) {
  const spots = { ...(base.spots || {}), ...((test && test.spots) || {}) };
  for (const r of (net && net.routes) || []) {
    const first = r.blocks.find((b) => b.climb);
    if (first) spots[r.id] = { face: `${first.id}:face`, back: 4, note: `${r.name} (${r.purpose}, ${r.h.toFixed(1)} m)` };
  }
  for (const v of (net && net.vaults) || []) {
    const back = v.d / 2 + 4, nx = Math.sin(v.yaw), nz = Math.cos(v.yaw);
    spots[v.id] = { x: v.x + nx * back, z: v.z + nz * back, facing: v.yaw + Math.PI, note: `${v.name} (${v.h.toFixed(1)} m high, ${v.d.toFixed(1)} m deep)` };
  }
  return spots;
}

/**
 * The developer's list of the network (the debug view's route tour, __game.trav.routeList): every route, then every
 * vault, by region and id; a route's `top` is where its last mantle stands a climber (the developer's map draws the way).
 * @returns {{id:string, kind:'route'|'vault', region:string, purpose:string, name:string, x:number, y:number, z:number, h:number,
 *   tiers:number, status:string, top:{x:number, y:number, z:number}|null}[]}
 */
export function routeList(net) {
  const out = [];
  for (const r of (net && net.routes) || []) {
    const i = routeInfo(r);
    out.push({ id: i.id, kind: 'route', region: i.region, purpose: i.purpose, name: i.name, x: i.x, y: i.y, z: i.z, h: i.h, tiers: i.tiers, status: i.status,
      top: r.mantle ? { x: r.mantle.x, y: r.mantle.y, z: r.mantle.z } : null });
  }
  for (const v of (net && net.vaults) || []) {
    out.push({ id: v.id, kind: 'vault', region: v.region, purpose: v.kind, name: v.name, x: v.x, y: v.base + v.h, z: v.z, h: v.h, tiers: 0,
      status: v.validation ? v.validation.status : 'unchecked', top: null });
  }
  const order = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini'];
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'route' ? -1 : 1) || order.indexOf(a.region) - order.indexOf(b.region) || (a.id < b.id ? -1 : 1));
}
