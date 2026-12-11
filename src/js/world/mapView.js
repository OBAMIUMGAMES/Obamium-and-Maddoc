/**
 * The world map's arithmetic (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 4; the screen is worldMap.js).
 * Pure: no DOM, no three.js (tests/unit/world/map-view.test.mjs).
 *
 * Three frames:
 *   world    metres, x east, z south (the game's own)
 *   chart    pixels of the chart image (tools/matanui/08_chart.py): a pixel per `mpp` metres, north up, pixel (0, 0)
 *            at world (x0, z0)
 *   screen   CSS pixels of the map screen
 * A view is { u, v, s }: the chart point at the middle of the screen and the scale (screen pixels per chart pixel).
 */

/** @param {{x0:number, z0:number, mpp:number}} f the chart's frame */
export const worldToChart = (f, x, z) => [(x - f.x0) / f.mpp, (z - f.z0) / f.mpp];
export const chartToWorld = (f, u, v) => [f.x0 + u * f.mpp, f.z0 + v * f.mpp];

/** @param {{w:number, h:number}} vp the screen */
export const toScreen = (view, vp, u, v) => [vp.w / 2 + (u - view.u) * view.s, vp.h / 2 + (v - view.v) * view.s];
export const toChart = (view, vp, sx, sy) => [view.u + (sx - vp.w / 2) / view.s, view.v + (sy - vp.h / 2) / view.s];

/** The scale at which the whole chart fits the screen, `margin` pixels kept free all round. */
export const fitScale = (vp, chart, margin = 0) => Math.min((vp.w - 2 * margin) / chart.w, (vp.h - 2 * margin) / chart.h);

/**
 * The view held on the chart: its scale within `limits`, and the middle of the screen never off the chart (sea
 * beyond the chart's edge may show: a player on the coast can still be centred). Along an axis where the whole
 * chart fits the screen it is centred.
 * @param {{min:number, max:number}} limits scales
 */
export function clampView(view, vp, chart, limits) {
  const s = Math.min(limits.max, Math.max(limits.min, view.s));
  const hold = (c, size, room) => (size * s <= room ? size / 2 : Math.min(size, Math.max(0, c)));
  return { u: hold(view.u, chart.w, vp.w), v: hold(view.v, chart.h, vp.h), s };
}

/** Zoom by `factor`, the chart point under screen point (sx, sy) staying under it. */
export function zoomAbout(view, vp, factor, sx, sy, limits) {
  const s = Math.min(limits.max, Math.max(limits.min, view.s * factor));
  const [u, v] = toChart(view, vp, sx, sy);
  return { u: u - (sx - vp.w / 2) / s, v: v - (sy - vp.h / 2) / s, s };
}

/**
 * Two fingers moved from (a0, b0) to (a1, b1), from the view they started on: the chart point between them
 * follows them, their spread is the zoom.
 */
export function pinch(view0, vp, a0, b0, a1, b1, limits) {
  const d0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), d1 = Math.hypot(b1[0] - a1[0], b1[1] - a1[1]);
  const s = Math.min(limits.max, Math.max(limits.min, view0.s * (d0 > 1 ? d1 / d0 : 1)));
  const [u, v] = toChart(view0, vp, (a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2);
  const mx = (a1[0] + b1[0]) / 2, my = (a1[1] + b1[1]) / 2;
  return { u: u - (mx - vp.w / 2) / s, v: v - (my - vp.h / 2) / s, s };
}

/** The view moved so that chart point (u, v) is in the middle. */
export const centreOn = (view, u, v) => ({ u, v, s: view.s });

/** The view the map opens on: world point (x, z) in the middle, `across` metres from the screen's left to its right. */
export function viewAround(f, vp, x, z, across) {
  const [u, v] = worldToChart(f, x, z);
  return { u, v, s: vp.w / (across / f.mpp) };
}

/**
 * Which names are written, and where: the most important first; each tries its places in order and takes the
 * first that is clear of the names already written and of what is already on the screen.
 * @param {{rank:number, boxes:{x:number, y:number, w:number, h:number}[]}[]} items each name's possible boxes, best first
 * @param {number} pad pixels kept between two names
 * @param {{x:number, y:number, w:number, h:number}[]} [taken] boxes no name may cover (signs, the player's arrow)
 * @returns {number[]} per item, in the order given: which of its boxes it took, or -1 if none was free
 */
export function placeLabels(items, pad = 0, taken = []) {
  const order = items.map((_, i) => i).sort((a, b) => items[b].rank - items[a].rank);
  const kept = taken.slice(), out = items.map(() => -1);
  const hits = (a, b) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
  for (const i of order) {
    const k = items[i].boxes.findIndex((a) => !kept.some((b) => hits(a, b)));
    if (k < 0) continue;
    kept.push(items[i].boxes[k]);
    out[i] = k;
  }
  return out;
}

/** The marker nearest to screen point (sx, sy) within `reach` pixels, or null. */
export function pickMarker(marks, sx, sy, reach) {
  let best = null, d2 = reach * reach;
  for (const m of marks) {
    const d = (m.sx - sx) * (m.sx - sx) + (m.sy - sy) * (m.sy - sy);
    if (d <= d2) { d2 = d; best = m; }
  }
  return best;
}

const ROUND = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
/** The scale bar: the longest round number of metres no wider than `room` pixels, at `mpsp` metres per screen pixel. */
export function scaleBar(mpsp, room) {
  let metres = ROUND[0];
  for (const r of ROUND) if (r / mpsp <= room) metres = r;
  return { metres, px: metres / mpsp };
}

/**
 * The player's arrow on the screen: its tip, a barb, the notch, the other barb. `facing` is the fighter's own
 * angle: 0 looks along +z (south, down the chart), a quarter turn looks east.
 */
export function arrowPoints(sx, sy, facing, size) {
  const fx = Math.sin(facing), fy = Math.cos(facing);            // forward on the screen
  const rx = fy, ry = -fx;                                       // to its right
  return [
    [sx + fx * size, sy + fy * size],
    [sx - fx * size * 0.8 + rx * size * 0.68, sy - fy * size * 0.8 + ry * size * 0.68],
    [sx - fx * size * 0.35, sy - fy * size * 0.35],
    [sx - fx * size * 0.8 - rx * size * 0.68, sy - fy * size * 0.8 - ry * size * 0.68],
  ];
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** How far world point (x1, z1) lies from (x0, z0), and toward which of eight points of the compass (north is -z). */
export function bearing(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0;
  const turn = Math.atan2(dx, -dz);                              // 0 north, a quarter turn east
  return { metres: Math.hypot(dx, dz), compass: COMPASS[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8] };
}

/**
 * The markers a layer shows at a zoom: each kind from the zoom it is worth (`rules[kind].from`, a factor on the
 * scale at which the whole chart fits), carrying its rank for the names.
 * @param {{id:string, kind:string, layer:string}[]} marks the island's landmarks
 * @param {Object<string, {rank:number, from:number}>} rules by kind (a kind without a rule is not shown)
 * @param {number} zoom the view's scale over the fitting scale
 * @param {string} layer 'surface' or 'under'
 */
export function markersFor(marks, rules, zoom, layer) {
  const out = [];
  for (const m of marks) {
    const r = rules[m.kind];
    if (!r || (m.layer || 'surface') !== layer || zoom < r.from) continue;
    out.push({ ...m, rank: r.rank + (m.rank || 0) });
  }
  return out;
}

/**
 * The floors of the caves that are dug, for the map's underground layer: every floor under the ground of the
 * island's sites (island.json `structures`), as shapes in world metres. What nobody walks (a mine's pit) is left
 * out. `site`: whose it is.
 * @returns {{site:string, kind:'poly'|'path'|'disc', points?:number[][], width?:number, x?:number, z?:number, r?:number}[]}
 */
export function caveShapes(structures) {
  const out = [];
  for (const s of (structures && structures.sites) || []) {
    for (const d of s.decks || []) {
      if (!d.under || /pit$/.test(d.id || '')) continue;
      if (d.shape === 'poly') out.push({ site: s.id, kind: 'poly', points: d.outline.map((q) => [q[0], q[1]]) });
      else if (d.shape === 'path') out.push({ site: s.id, kind: 'path', points: d.points.map((q) => [q.x, q.z]), width: d.width });
      else if (d.shape === 'disc') out.push({ site: s.id, kind: 'disc', x: d.x, z: d.z, r: d.r });
      else if (d.shape === 'box') {
        const c = Math.cos(d.yaw || 0), sn = Math.sin(d.yaw || 0);      // (turned as the layout turns its pieces)
        out.push({ site: s.id, kind: 'poly', points: [[-d.hx, -d.hz], [d.hx, -d.hz], [d.hx, d.hz], [-d.hx, d.hz]].map(([lx, lz]) => [d.x + lx * c + lz * sn, d.z - lx * sn + lz * c]) });
      }
    }
  }
  return out;
}

/**
 * The developer's layer of the map (the owner's specification, section 20: "a developer-only island map displaying
 * permanent climbing routes and major traversal locations"): the island's surveyed natural climbs (at their foot, with
 * the way to the top they lead to), its natural obstacles to vault and the ladders, as marks on the chart (pure; tested).
 * @param {{id:string, kind:'route'|'vault', region:string, purpose:string, name?:string, x:number, z:number, h:number,
 *   status:string, top?:{x:number, z:number}|null, tiers?:number}[]} list the network's route list (network.js routeList)
 * @param {{id:string, x:number, z:number, h:number, region?:string, under?:boolean, top?:{x:number, z:number}}[]} [ladders]
 *   the ladders (their foot; under: in a cavern)
 * @returns {{id:string, kind:'route'|'vault'|'ladder', region:string, purpose:string, name:string, at:number[],
 *   to:number[]|null, h:number, status:string, tiers:number, layer:'surface'|'under'}[]}
 */
export function devMarks(list, ladders = []) {
  const out = [];
  for (const r of list || []) {
    out.push({ id: r.id, kind: r.kind, region: r.region, purpose: r.purpose, name: r.name || r.id, at: [r.x, r.z],
      to: r.top ? [r.top.x, r.top.z] : null, h: r.h, status: r.status || 'unchecked', tiers: r.tiers || 0, layer: 'surface' });
  }
  for (const l of ladders) {
    out.push({ id: l.id, kind: 'ladder', region: l.region || '', purpose: 'ladder', name: l.id, at: [l.x, l.z],
      to: l.top ? [l.top.x, l.top.z] : null, h: l.h, status: 'pass', tiers: 0, layer: l.under ? 'under' : 'surface' });
  }
  return out;
}

/**
 * How many of each kind the developer's layer shows, how many routes and vaults passed their check, how many failed
 * or were never checked (the legend).
 * @returns {{route:number, vault:number, ladder:number, routePass:number, vaultPass:number, fail:number, unchecked:number}}
 */
export function devCounts(marks) {
  const c = { route: 0, vault: 0, ladder: 0, routePass: 0, vaultPass: 0, fail: 0, unchecked: 0 };
  for (const m of marks) {
    c[m.kind] = (c[m.kind] || 0) + 1;
    if (m.kind === 'ladder') continue;
    if (m.status === 'pass') c[`${m.kind}Pass`]++;
    else if (m.status === 'fail') c.fail++;
    else c.unchecked++;
  }
  return c;
}
