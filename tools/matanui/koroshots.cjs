// MATA NUI - a village in the built game (dist/, headless Chromium + SwiftShader): pictures of it from set places,
// and a walk through it on the game's own controls.
//
//   node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro|ga_koro|po_koro|ko_koro|le_koro|kini_nui] [--size=1280x720] [--only=name,...] [--walk] [--fighter=toaku] [--dist=<build>]
//
// --dist: the build to take them in (dist/ unless given; another build to set beside it, as the corrective pass's before)
//
// Places are given in the site's own frame, so that a village moved or resized by the pipeline is still found:
// metres `out` from its middle along its way out (toward its gate and bridge), `side` across that, `up` above its
// ground. Prints one JSON line per picture (what is drawn, at which level of detail, how many triangles) and, with
// --walk, where the fighter was every half second - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// per site: its pictures. `player`: where the fighter stands [out, side] and what he looks at [out, side];
// `eye` / `target`: the camera [out, side, up] (absent: the game's own chase camera); `figures`: also Dreadnought
// and the villager-sized robot beside him; `far`: metres to which the haze is pushed back for the picture.
// `uv`: the places are in the site's plan instead ([u, v] and [u, v, y], y over the site's `base` height; out = -v,
// side = u); `hour`: the time of day, snapped; `view`: 'wire' (every mesh as its wireframe) or 'collision' (the
// developer's collision view drawn over it).
const SITES = {
  ta_koro: {
    // (the fortress on the Lake of Fire, kits/plan_koro_ta.py: `uv` places are in its plan - u across the bridge's
    // line, v along it toward the sanctum, y over the plateau (14.0 m); out = -v, side = u)
    base: 14.0,
    shots: [
      { name: 'aerial', uv: true, player: [0, -12], look: [0, 20], eye: [-175, -235, 150], target: [0, 0, 8], far: 20000, hour: 11 },
      { name: 'approach-from-the-shore', uv: true, player: [0, -172], look: [0, -100], eye: [9, -192, 5], target: [0, -90, 14], far: 20000, hour: 11 },
      { name: 'the-bridge-from-the-lake', uv: true, player: [0, -118], look: [0, -80], eye: [58, -136, -3], target: [0, -114, 0], far: 20000, hour: 11 },
      { name: 'on-the-bridge-dreadnought-and-toaku', uv: true, player: [-2, -112], look: [0, -80], eye: [1, -132, 4.5], target: [0, -100, 2.5], figures: true, hour: 11 },
      { name: 'the-gate', uv: true, player: [1.5, -92], look: [0, -60], eye: [2.5, -108, 3.2], target: [0, -71, 7], figures: true, hour: 11 },
      { name: 'the-gate-court-and-main-stair', uv: true, player: [0, -52], look: [0, -30], eye: [-9, -64, 4.5], target: [0, -30, 3], hour: 11 },
      { name: 'the-plaza-and-hearth', uv: true, player: [4, -24], look: [0, -10], eye: [-22, -36, 10], target: [0, -8, 4], figures: true, hour: 11 },
      { name: 'the-west-ward-streets', uv: true, player: [-30, -38], look: [-55, -40], eye: [-20, -36, 2.2], target: [-58, -42, 3], figures: true, hour: 11 },
      { name: 'the-ramparts', uv: true, player: [-30, -38], look: [-55, -40], eye: [-71, -40, 10.5], target: [-24, -67, 9], hour: 11 },
      { name: 'a-watchtower', uv: true, player: [55, -20], look: [80, -15], eye: [52, -30, 12], target: [84, -15, 15], hour: 11 },
      { name: 'the-arena', uv: true, player: [40, 6], look: [52, 6], eye: [26, -8, 7], target: [56, 8, 0], hour: 11 },
      { name: 'the-forge', uv: true, player: [40, 32], look: [50, 40], eye: [36, 28, 3.5], target: [50.5, 40, 2], figures: true, hour: 11 },
      { name: 'the-sanctum-of-vakama', uv: true, player: [0, 42], look: [0, 60], eye: [0, 30, 10], target: [0, 63, 15], figures: true, hour: 11 },
      { name: 'the-foundations-on-the-lake', uv: true, player: [0, -118], look: [0, -80], eye: [96, -112, -4], target: [30, -72, -1], far: 20000, hour: 11 },
      { name: 'a-lavafall', uv: true, player: [40, 32], look: [60, 45], eye: [97, 56, 1], target: [66, 45.6, -3.5], far: 20000, hour: 11 },
      { name: 'the-lavafall-under-the-donjon', uv: true, player: [0, 42], look: [0, 60], eye: [9, 104, 1.5], target: [0, 75, -2], far: 20000, hour: 11 },
      { name: 'masonry-close', uv: true, player: [0, -90], look: [0, -60], eye: [-4.5, -82, 2.2], target: [-12.5, -73, 3], hour: 11 },
      { name: 'lava-close', uv: true, player: [0, -118], look: [0, -80], eye: [24, -106, 0], target: [30, -88, -4.5], hour: 11 },
      { name: 'sunset', uv: true, player: [0, -12], look: [0, 20], eye: [-150, -205, 42], target: [0, 0, 10], far: 20000, hour: 18.6 },
      { name: 'night-the-plaza', uv: true, player: [4, -24], look: [0, -10], eye: [-22, -36, 10], target: [0, -8, 4], hour: 22.5 },
      { name: 'night-from-the-shore', uv: true, player: [0, -172], look: [0, -100], eye: [9, -192, 5], target: [0, -90, 14], far: 20000, hour: 22.5 },
      { name: 'wireframe', uv: true, player: [0, -12], look: [0, 20], eye: [-175, -235, 150], target: [0, 0, 8], far: 20000, hour: 11, view: 'wire' },
      { name: 'collision-the-gate', uv: true, player: [1.5, -92], look: [0, -60], eye: [2.5, -108, 3.2], target: [0, -71, 7], hour: 11, view: 'collision' },
      { name: 'collision-the-plaza', uv: true, player: [4, -24], look: [0, -10], eye: [-22, -36, 10], target: [0, -8, 4], hour: 11, view: 'collision' },
      { name: 'from-600-m', player: [150, 0], look: [80, 0], eyeAway: 600, up: 60, far: 30000, hour: 11 },
      { name: 'from-1600-m', player: [150, 0], look: [80, 0], eyeAway: 1600, up: 160, far: 60000, lens: 28, hour: 11 },
    ],
    // the walk: from outside the bridge head, straight in until the court; then into the wall; then off the bridge's side
    walk: { from: [182, 0], until: 12, wall: [0, 1], bridge: [112, 0] },
  },
  ga_koro: {
    shots: [
      { name: 'from-the-beach-gate', player: [124, 2], look: [60, 0], eye: [136, -5, 4.6], target: [60, 2, 4.5] },
      { name: 'on-the-shore-walkway', player: [86, 0], look: [44, 0] },
      { name: 'the-great-pad', player: [5, -3], look: [44, 0], eye: [-23, -15, 7], target: [30, 8, 2], figures: true },
      { name: 'a-leaf-hut', piece: 'koro_ga/hut_leaf_a', eye: [5, -15, 3.6], target: [0, 0, 2.6], figures: true },
      { name: 'a-ribbed-hut', piece: 'koro_ga/hut_rib_a', eye: [7, -13, 3.2], target: [0, 0, 1.8], figures: true },
      { name: 'between-the-pads', player: [44, 0], look: [80, 46], eye: [22, -12, 6], target: [60, 28, 1] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [150, -110, 150], target: [10, 0, 0], far: 20000 },
      { name: 'from-the-bay', player: [0, 0], look: [40, 0], eyeAway: -300, up: 26, far: 30000 },
      { name: 'from-1300-m', player: [0, 0], look: [40, 0], eyeAway: -1300, up: 150, far: 60000, lens: 28 },
    ],
    // the walk: from the sand outside the gate along the shore walkway to the great pad; then at the pad's edge; then at the walkway's
    walk: { from: [126, 0], until: 4, wall: [0, 1], bridge: [84, 0] },
  },
  po_koro: {
    shots: [
      { name: 'the-way-in', player: [150, 0], look: [100, 0], eye: [166, -7, 6], target: [100, 1, 8] },
      { name: 'in-the-gap', player: [118, 0], look: [60, 0] },
      { name: 'the-middle', player: [4, 3], look: [-40, 0], eye: [26, 16, 6], target: [-30, -8, 3], figures: true },
      { name: 'a-great-dome', piece: 'koro_po/dome_a', eye: [6, -15, 3.4], target: [0, 0, 2.2], figures: true },
      { name: 'domes-grown-together', piece: 'koro_po/dome_stack_a', eye: [-6, -14, 3.2], target: [-1, 0, 2.0], figures: true },
      { name: 'the-koli-field', player: [-56, 0], look: [-56, 30], eye: [-30, -34, 9], target: [-60, 4, 1], figures: true },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [190, -150, 170], target: [-10, 0, 0], far: 20000 },
      { name: 'from-the-desert', player: [0, 0], look: [40, 0], eyeAway: 420, up: 40, far: 30000 },
      { name: 'from-1500-m', player: [0, 0], look: [40, 0], eyeAway: 1500, up: 150, far: 60000, lens: 28 },
    ],
    // the walk: from the road through the gap to the middle; then at the ring of rock; (no bridge here: the third leg walks at a terrace)
    walk: { from: [160, 0], until: 6, wall: [0, 1], bridge: [-56, 0] },
  },
  le_koro: {
    // (the village stands on decks 24 m over the ground: `up` is counted from the plaza's top)
    shots: [
      { name: 'arriving-under-the-village', player: [74, 0], look: [0, 0], ground: true },
      { name: 'the-great-tree-and-its-ramp', piece: 'koro_le/tree_great', player: [0, 0], eye: [26, -40, 15], target: [0, 0, 13] },
      { name: 'on-the-ramp', player: { deck: 'le_ramp', at: 8 }, look: { deck: 'le_ramp', at: 10 } },
      { name: 'the-plaza', player: [4, 3], look: [-40, 0], eye: [15, 13, 5.5], target: [-30, -8, 4], figures: true },
      { name: 'a-beehive-hut', piece: 'koro_le/hut_a', eye: [5, -13, 3.4], target: [0, 0, 3.6], figures: true },
      { name: 'on-a-walkway', player: { deck: 'le_walk_3', at: 'mid' }, look: { deck: 'le_walk_3', at: 1 } },
      { name: 'huts-hanging-under-the-plaza', player: [0, 0], look: [40, 0], eye: [44, 26, -20], target: [0, 0, -5] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [120, -95, 85], target: [0, 0, -8], far: 20000 },
      { name: 'from-over-the-canopy', player: [0, 0], look: [40, 0], eyeAway: 240, up: 46, far: 30000 },
      { name: 'from-900-m-over-the-forest', player: [0, 0], look: [40, 0], eyeAway: -900, up: 150, far: 60000, lens: 28 },
    ],
    // the walk: on the ground under the village; from the ramp's landing over the walkway to the plaza; at the plaza's rim; at a walkway's side
    walk: {
      legs: [
        { label: 'on the ground from the north way to under the plaza', from: [76, 0], look: [0, 0], seconds: 30, until: 4, ground: true, shot: 'walk-under-the-village' },
        { label: 'from the ramp\'s landing over the walkway to the plaza\'s middle', from: { deck: 'le_landing' }, look: [0, 0], seconds: 14, until: { near: 3 }, shot: 'walk-landing-to-plaza' },
        { label: 'on the plaza straight at its rim, between a trunk and a walkway', from: [0, 0], look: [104, 388], seconds: 8, shot: 'walk-at-the-plaza-rim' },
        { label: 'on a walkway straight at its side', from: { deck: 'le_walk_3', at: 'mid' }, look: { deck: 'le_walk_3', at: 'side' }, seconds: 6, shot: 'walk-at-a-walkway-side' },
      ],
    },
  },
  kini_nui: {
    // (the site's middle is the platform's top; `up` is counted from it; its way out looks down the stair, south across the stream)
    shots: [
      { name: 'across-the-stream', player: [58, 0], look: [0, 0], ground: true, eye: [78, -10, 2], target: [0, 0, 2] },
      { name: 'at-the-foot-of-the-stair', player: [32, 3], look: [0, 0], ground: true, figures: true, eye: [48, -12, -2.5], target: [0, 2, 3] },
      { name: 'on-the-stair', player: [20, 0], look: [0, 0] },
      { name: 'on-the-platform', player: [3, 2], look: [-30, 0], eye: [13, 9, 5], target: [-10, -3, 2.5], figures: true },
      { name: 'a-front-pillar', piece: 'kini_nui/pillar_a', player: [34, 12], ground: true, eye: [-9, -17, 5], target: [0, 0, 11] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [90, -70, 70], target: [4, 0, -4], far: 20000 },
      { name: 'from-the-valley', player: [0, 0], look: [40, 0], eyeAway: 140, up: 16, far: 30000 },
      // (it looks south: the far picture is taken from the lowland to the south-south-west, the mountains behind it)
      { name: 'from-800-m-to-the-south', player: [0, 0], look: [40, 0], eye: [773, 207, 10], target: [0, 0, 8], far: 60000, lens: 28 },
    ],
    walk: {
      legs: [
        { label: 'from across the stream up the stair onto the platform', from: [64, 0], look: [0, 0], seconds: 30, until: { near: 3 }, ground: true, shot: 'walk-up-the-stair' },
        { label: 'on the platform straight at its edge', from: [0, 0], look: [0, 400], seconds: 6, shot: 'walk-at-the-platform-edge' },
        { label: 'on the ground straight at the platform\'s side', from: [-6, 44], look: [-6, -400], seconds: 8, ground: true, shot: 'walk-at-the-platform-side' },
      ],
    },
  },
  ko_koro: {
    shots: [
      { name: 'up-the-gully-to-the-gate', player: [104, 0], look: [50, 0], eye: [122, -8, 9], target: [50, 1, 10] },
      { name: 'in-the-gate', player: [76, 0], look: [30, 0] },
      { name: 'the-plaza', player: [4, 3], look: [-40, 0], eye: [26, 16, 6], target: [-30, -8, 5], figures: true },
      { name: 'an-ice-hut', piece: 'koro_ko/hut_a', eye: [6, -14, 3.2], target: [0, 0, 2.2], figures: true },
      { name: 'the-stair-to-the-sanctum', piece: 'koro_ko/stair_a', eye: [9, -24, 4.5], target: [0, 16, 8], figures: true },
      { name: 'on-the-terrace', piece: 'koro_ko/hall_a', eye: [8, -18, 3.5], target: [0, 0, 5.5], figures: true },
      { name: 'the-back-way', piece: 'koro_ko/vault_a', eye: [5, -22, 4.5], target: [0, 0, 4.5], figures: true },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [150, -120, 150], target: [0, 0, 0], far: 20000 },
      { name: 'from-the-gully', player: [0, 0], look: [40, 0], eyeAway: 300, up: 20, far: 30000 },
      { name: 'from-1400-m', player: [0, 0], look: [40, 0], eyeAway: 1400, up: 160, far: 60000, lens: 28 },
    ],
    // the walk: up the gully through the gate to the plaza; at the ring of ice; up the stair onto the terrace; out by the back way
    walk: {
      legs: [
        { label: 'from the gully through the gate to the plaza', from: [106, 0], look: [0, 0], seconds: 40, until: 6, shot: 'walk-arrived' },
        { label: 'from the plaza straight at the ring of ice', from: [0, 0], look: [0, 400], seconds: 30, shot: 'walk-at-the-ring' },
        { label: 'from the plaza up the stair onto the terrace', from: { piece: 'koro_ko/stair_a', local: [0, -10] }, look: { piece: 'koro_ko/stair_a', local: [0, 60] }, seconds: 7, shot: 'walk-up-the-stair' },
        { label: 'on the terrace straight at its edge', from: { piece: 'koro_ko/terrace_a', local: [9, -6] }, look: { piece: 'koro_ko/terrace_a', local: [60, -6] }, seconds: 6, shot: 'walk-at-the-terrace-edge' },
        { label: 'from the plaza out by the back way', from: [0, 0], look: { piece: 'koro_ko/vault_a', local: [0, 0] }, seconds: 24, shot: 'walk-out-by-the-back-way' },
      ],
    },
  },
};

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro] [--size=WxH] [--only=name,...] [--walk] [--fighter=toaku]'); process.exit(2); }
  const siteId = flags.site || 'ta_koro', plan = SITES[siteId];
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.type()}: ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async (fighter) => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld(fighter, 'ta_beach'), loadMs: g.G.worldLoadMs }; }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  // the site's frame in the page: its middle, its way out, helpers
  await page.evaluate((id) => {
    const g = window.__game, map = g.G.map, meta = map.world.meta;
    const s = meta.structures.sites.find((q) => q.id === id), c = s.at;
    const out = s.out || [0, -1];                                      // (its way out: 09_structures.py gives it)
    const side = [-out[1], out[0]];
    const y0 = map.ground.height(c[0], c[1], Infinity);              // (its ground: a deck, where the village stands on the water)
    // a place: [out, side] in the site's frame; { piece, local: [x, z] } in the frame of the first piece of that model;
    // { deck: id, at } on a deck: a path's point by its number, 'mid' its middle, 'side' 400 m to its side; a disc's middle
    const place = (q) => {
      if (Array.isArray(q)) return [c[0] + out[0] * q[0] + side[0] * q[1], c[1] + out[1] * q[0] + side[1] * q[1]];
      if (q.piece) {
        const pc = s.pieces.find((m) => m.m === q.piece), co = Math.cos(pc.yaw), sn = Math.sin(pc.yaw);
        return [pc.x + q.local[0] * co + q.local[1] * sn, pc.z - q.local[0] * sn + q.local[1] * co];
      }
      const d = s.decks.find((m) => m.id === q.deck);
      if (!d.points) return [d.x, d.z];
      const P = d.points, a = P[0], b = P[P.length - 1];
      if (q.at === 'mid') return [(a.x + b.x) / 2, (a.z + b.z) / 2];
      if (q.at === 'side') { const l = Math.hypot(b.x - a.x, b.z - a.z); return [(a.x + b.x) / 2 - (b.z - a.z) / l * 400, (a.z + b.z) / 2 + (b.x - a.x) / l * 400]; }
      return [P[q.at].x, P[q.at].z];
    };
    window.__koro = {
      site: s, c, out, side, y0, place,
      at: (o, d) => [c[0] + out[0] * o + side[0] * d, c[1] + out[1] * o + side[1] * d],
      frame: (x, z) => [(x - c[0]) * out[0] + (z - c[1]) * out[1], (x - c[0]) * side[0] + (z - c[1]) * side[1]],
    };
    document.getElementById('hud').style.display = 'none';
  }, siteId);

  for (const shot of plan.shots) {
    if (flags.walk && !only) break;                                // (--walk alone: the walk only; with --only: those pictures, then the walk)
    if (only && !only.includes(shot.name)) continue;
    if (plan.base !== undefined) shot.base = plan.base;
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, K = window.__koro, T = g.THREE;
      g.stage.clear();
      const uv = (q) => K.at(-q[1], q[0]);                            // (a plan place: [u, v] -> out = -v, side = u)
      let base = s.player ? (s.uv ? uv(s.player) : K.place(s.player)) : null, yaw = 0, frameAt = [0, 0, 0];
      if (s.piece) {
        // in front of the first piece of that kind: the picture's frame is the piece's own (its -z is its front)
        const p = K.site.pieces.find((q) => q.m === s.piece);
        yaw = p.yaw;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const local = (lx, lz) => [p.x + lx * c + lz * sn, p.z - lx * sn + lz * c];
        if (!base) base = local(-3.5, -11);
        frameAt = (lx, ly, lz) => { const q = local(lx, lz); return [q[0], p.y + ly, q[1]]; };
      }
      const look = s.look ? (s.uv ? uv(s.look) : K.place(s.look)) : s.piece ? [K.site.pieces.find((q) => q.m === s.piece).x, K.site.pieces.find((q) => q.m === s.piece).z] : K.c;
      const facing = Math.atan2(look[0] - base[0], look[1] - base[1]);
      g.travel({ x: base[0], z: base[1], facing });
      const p = G.player;
      if (s.ground) { p.pos.y = map.ground.terrain(base[0], base[1]); p.sync(); }       // (under the decks, not on them)
      const out = { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], frame: K.frame(p.pos.x, p.pos.z).map((v) => +v.toFixed(1)) };
      if (s.figures) {
        const fx = Math.cos(facing), fz = -Math.sin(facing);                 // to his right
        g.stage.figure('dreadnought', p.pos.x - fx * 5.0, p.pos.z - fz * 5.0, facing);
        g.stage.figure('tonua', p.pos.x + fx * 3.6, p.pos.z + fz * 3.6, facing);
      }
      if (s.hour !== undefined && map.sky) map.sky.setHour(s.hour, true);   // (the time of day: snapped, the light at once)
      for (let i = 0; i < 24; i++) g.step(1);
      const c = g.camera;
      if (s.lens) { c.fov = s.lens; c.updateProjectionMatrix(); }
      if (s.eyeAway) {
        // from far off, on the side its way out leaves by (the other side if negative), a little to one side
        const e = K.at(s.eyeAway * 0.94, s.eyeAway * 0.34);
        c.position.set(e[0], Math.max(map.ground.terrain(e[0], e[1]) + 12, K.y0 + s.up), e[1]);
        c.lookAt(K.c[0], K.y0 + 8, K.c[1]);
      } else if (s.eye) {
        if (s.uv) { const e = uv(s.eye), t = uv(s.target); c.position.set(e[0], s.base + s.eye[2], e[1]); c.lookAt(t[0], s.base + s.target[2], t[1]); } else
        if (s.piece) { const e = frameAt(s.eye[0], s.eye[2], s.eye[1]), t = frameAt(s.target[0], s.target[2], s.target[1]); c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]); } else {
          const e = K.at(s.eye[0], s.eye[1]), t = K.at(s.target[0], s.target[1]);
          c.position.set(e[0], K.y0 + s.eye[2], e[1]); c.lookAt(t[0], K.y0 + s.target[2], t[1]);
        }
      }
      if (s.eye || s.eyeAway) map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
      if (s.far) map.atmosphere.fog.far = s.far;
      // `view`: 'wire' - every mesh drawn as its wireframe; 'collision' - the developer's collision view over the picture
      const wired = [];
      if (s.view === 'wire') g.scene.traverse((o) => { if (o.isMesh && o.material && !o.material.wireframe) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (!m.wireframe) { m.wireframe = true; wired.push(m); } } });
      if (s.view === 'collision') { g.collisionView.set(true); g.step(1); }
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      const st = map.structures;
      out.camera = [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)];
      out.away = +Math.hypot(c.position.x - K.c[0], c.position.z - K.c[1]).toFixed(0);
      out.structures = { ...st.stats, levels: st.sites.map((q) => q.level) };
      out.frameStats = g.renderStats();
      out.hour = map.sky ? +map.sky.hour.toFixed(2) : null;
      window.__undo = () => { for (const m of wired) m.wireframe = false; if (s.view === 'collision') g.collisionView.set(false); };
      return out;
    }, shot);
    await page.screenshot({ path: path.join(outDir, `${siteId}-${shot.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
    await page.evaluate(() => window.__undo && window.__undo());
    console.log(JSON.stringify(info));
  }

  if (flags.walk && plan.walk) {
    const walk = async (label, from, look, seconds, stopInside, onGround) => {
      const trace = await page.evaluate(({ from, look, seconds, stopInside, onGround }) => {
        const g = window.__game, G = g.G, map = G.map, K = window.__koro, p = G.player;
        g.stage.clear();
        const a = K.place(from), b = K.place(look);
        g.travel({ x: a[0], z: a[1], facing: Math.atan2(b[0] - a[0], b[1] - a[1]) });
        if (onGround) { p.pos.y = map.ground.terrain(a[0], a[1]); p.sync(); }
        const rows = [], radius = p.radius || (p.cfg && p.cfg.radius) || 0;
        const row = (t) => {
          const f = K.frame(p.pos.x, p.pos.z), fl = map.fluidKind(p.pos);
          rows.push({ t: +t.toFixed(1), out: +f[0].toFixed(1), side: +f[1].toFixed(1), y: +p.pos.y.toFixed(2), terrain: +map.ground.terrain(p.pos.x, p.pos.z).toFixed(2), fluid: fl, hp: Math.round(p.health ?? p.hp ?? -1) });
        };
        row(0);
        for (let i = 1; i <= seconds * 2; i++) {
          g.step(30, { moveY: 1 });
          row(i / 2);
          // (a number: until he is that near the middle along the way in; { near }: until he is that near the middle by any way)
          if (stopInside !== null && (typeof stopInside === 'number' ? K.frame(p.pos.x, p.pos.z)[0] < stopInside : Math.hypot(p.pos.x - K.c[0], p.pos.z - K.c[1]) < stopInside.near)) break;
        }
        return { radius, rows };
      }, { from, look, seconds, stopInside, onGround: !!onGround });
      console.log(JSON.stringify({ walk: label, radius: trace.radius, steps: trace.rows.length }));
      for (const r of trace.rows) console.log('  ' + JSON.stringify(r));
      return trace.rows;
    };
    const W = plan.walk;
    if (W.legs) {
      for (const leg of W.legs) {
        await walk(leg.label, leg.from, leg.look, leg.seconds, leg.until === undefined ? null : leg.until, leg.ground);
        await page.screenshot({ path: path.join(outDir, `${siteId}-${leg.shot}.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
      }
      W.from = null;
    }
    if (W.from) {
    await walk('from the shore through the gate into the court', W.from, [0, 0], 60, W.until);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-arrived.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    await walk('from the court straight at the wall', [0, 0], [W.wall[0] * 400, W.wall[1] * 400], 40, null);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-at-the-wall.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    await walk('on the bridge, straight at its side', W.bridge, [W.bridge[0], 400], 8, null);
    await page.screenshot({ path: path.join(outDir, `${siteId}-walk-bridge-side.jpg`), type: 'jpeg', quality: 88, timeout: 240000 });
    }
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
