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
const SITES = {
  ta_koro: {
    shots: [
      { name: 'approach-from-the-shore', player: [178, 0], look: [80, 0], eye: [196, -9, 5], target: [120, 1, 9], figures: true },
      { name: 'the-shore-gate', player: [168, 1], look: [150, 0], eye: [181, 5, 3], target: [160, 0, 8], figures: true },
      { name: 'on-the-bridge', player: [128, 0], look: [70, 0], eye: [140, -4, 6], target: [70, 1, 14] },
      { name: 'at-the-gate', player: [86, 0], look: [60, 0], eye: [101, 6.5, 4.2], target: [72, -1, 9.5], figures: true },
      { name: 'the-square', player: [45, 2], look: [0, 0], eye: [60, 3, 4], target: [0, -2, 11], figures: true },
      { name: 'the-arcades', player: [22, 14], look: [2, 14], eye: [30, 6, 3], target: [0, 20, 4] },
      { name: 'the-shrine-terrace', player: [-6, 16], look: [-8, 0], eye: [2, 24, 8], target: [-14, -10, 8] },
      { name: 'a-high-street', player: [2, 42], look: [-6, 60], eye: [4, 32, 7], target: [-8, 62, 6] },
      { name: 'castle-door', player: [-36, 0], look: [-46, 0], eye: [-26, 5, 11], target: [-50, 0, 20] },
      { name: 'from-the-castle', player: [-46, 0], look: [0, 0], eye: [-49, 3, 25.5], target: [30, 0, 0] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [170, -110, 110], target: [0, 0, 0], far: 20000 },
      { name: 'behind', player: [0, 0], look: [40, 0], eye: [-190, 90, 60], target: [0, 0, 8], far: 20000 },
      { name: 'the-castle-s-back', player: [-80, 14], look: [-60, 0], eye: [-116, 34, 27], target: [-58, 0, 13] },
      { name: 'a-stair-s-side', player: [-12, 18], look: [-20, 14], eye: [-9, 23, 7.5], target: [-21, 14, 5.5] },
      { name: 'the-rim-beside-the-wall', player: [16, -88], look: [0, -90], eye: [44, -118, 13], target: [6, -88, 0] },
      { name: 'the-cliffs-behind', player: [-66, 30], look: [-150, 30], eye: [-40, 62, 27], target: [-140, 18, 16], far: 20000 },
      { name: 'the-bridge-s-side', player: [120, 0], look: [60, 0], eye: [140, 42, 6], target: [104, 0, 0] },
      { name: 'from-the-lake-rim', player: [150, 0], look: [80, 0], eye: [120, 150, 26], target: [10, 0, 6], far: 20000 },
      { name: 'from-600-m', player: [150, 0], look: [80, 0], eyeAway: 600, up: 60, far: 30000 },
    ],
    // the walk: from outside the bridge head, straight in until the court; then into the wall; then off the bridge's side
    walk: { from: [182, 0], until: 14, wall: [0, 1], bridge: [112, 0] },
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
    mirror: true,
    shots: [
      { name: 'the-way-in', player: [168, 0], look: [100, 0], eye: [192, -3, 7], target: [113, 0, 11], figures: true },
      { name: 'the-market', player: [84, 1], look: [40, 0], eye: [92, 3, 5], target: [40, -2, 3], figures: true },
      { name: 'among-the-stalls', player: [58, 16], look: [40, 17], eye: [66, 17.5, 3.6], target: [36, 13, 2] },
      { name: 'the-carvers-yard', player: [66, -15], look: [69, -24], eye: [58, -10, 5], target: [71, -24, 2] },
      { name: 'the-suva', player: [22, 0], look: [0, 0], eye: [29, 5, 6], target: [-8, -3, 4], figures: true },
      { name: 'onewa-s-house', player: [16, -21], look: [19, -34], eye: [10, -13, 5], target: [20, -34, 4] },
      { name: 'the-koli-field', player: [-38, 38], look: [-50, 44], ground: true, eye: [-14, 40, 15], target: [-48, 41, -6], figures: true },
      { name: 'the-quarry', player: [-80, -2], look: [-106, -2], eye: [-66, -4, 6], target: [-108, -4, 8], figures: true },
      { name: 'the-upper-quarter', player: [-12, -40], look: [-12, -60], eye: [-6, -22, 7], target: [-14, -66, 8], figures: true },
      { name: 'on-the-upper-street', player: [-20, -66], look: [20, -67], eye: [-34, -63, 9], target: [20, -68, 6] },
      { name: 'a-street-of-huts', player: [17, 40], look: [18, 58], eye: [18, 37, 4.2], target: [18, 60, 2.6], figures: true },
      { name: 'over-the-roofs', player: [0, 0], look: [40, 0], eye: [40, -50, 26], target: [-20, 30, 0] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [170, -120, 150], target: [-5, 0, 0], far: 20000 },
      { name: 'from-the-desert', player: [0, 0], look: [40, 0], eyeAway: 420, up: 40, far: 30000 },
      { name: 'from-1500-m', player: [0, 0], look: [40, 0], eyeAway: 1500, up: 150, far: 60000, lens: 28 },
    ],
    // the walk: from the road between the six faces through the gate and the market to the middle; then at the canyon's wall
    walk: {
      legs: [
        { label: 'through the gate and the market to the middle', from: [160, 0], look: [9, 0], arrive: true },
        { label: 'down into the Koli field', from: [-17, 34], look: [-42, 38], arrive: true },
        { label: 'out of the field', from: [-36, 42], look: [-36, 62], arrive: true },
        { label: 'up to the upper quarter', from: [-12, -38], look: [-12, -60], arrive: true },
        { label: 'up the potters\' stair', from: [52, -43], look: [51, -53], arrive: true },
        { label: 'up the west stair', from: [-66.5, -45], look: [-60, -57], arrive: true },
        { label: 'to the quarry', from: [-20, 0], look: [-88, -3], arrive: true },
        { label: 'through a hall of the market', from: [43, 15], look: [43, 23.5], arrive: true },
      ] },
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
    // (its way out is south, over the chasm: [out, side] is [-y, -x] of data/ko_koro_plan.json)
    shots: [
      { name: 'the-valley-s-end', player: [104, -10], look: [50, -8], eye: [122, -14, 7], target: [45, -10, 11], figures: true },
      { name: 'on-the-bridge', player: [72, -8], look: [40, -8] },
      { name: 'the-gate', player: [54, -8], look: [40, -8], eye: [66, 2, 4], target: [45, -9, 7], figures: true },
      { name: 'gate-street', player: [32, -8], look: [0, 0], eye: [40, -8, 4], target: [0, -14, 9], figures: true },
      { name: 'the-plaza', player: [2, 12], look: [-14, -30], eye: [12, 24, 5], target: [-20, -40, 12], figures: true },
      { name: 'the-sanctum', player: [-18, -46], look: [-18, -72], eye: [-6, -24, 7], target: [-19, -74, 19], figures: true },
      { name: 'the-court', player: [-18, -60], look: [-18, -80], eye: [-8, -58, 11], target: [-20, -76, 15] },
      { name: 'in-the-sanctum', player: [-18, -77], look: [-18, -90], eye: [-15, -76, 11.5], target: [-19, -92, 12] },
      { name: 'nuju-s-house', piece: 'lm/ko_nuju', eye: [7, -14, 3.6], target: [0, 0, 3.4], figures: true },
      { name: 'a-street-of-huts', player: [-26, 44], look: [-41, 34], eye: [-14, 46, 4], target: [-44, 26, 5], figures: true },
      { name: 'the-gallery', player: [-55, 30], look: [-56, 0], eye: [-52.5, 38, 11.5], target: [-57, 0, 11] },
      { name: 'the-thin-bridge', player: [-57, 2], look: [-56, -30], eye: [-34, 2, 6], target: [-57, -16, 8] },
      { name: 'the-kolhii-field', player: [24, -44], look: [22, -80], eye: [38, -33, 8], target: [16, -72, 0], figures: true },
      { name: 'the-west-terrace', player: [-4, 60], look: [-2, 90], eye: [2, 52, 9], target: [2, 88, 8] },
      { name: 'the-wall-from-inside', player: [37, 2], look: [38, 60], eye: [33, -8, 3.4], target: [42, 40, 5.5] },
      { name: 'from-the-sanctum', player: [-18, -62], look: [-10, 0], eye: [-18, -66, 13], target: [0, 20, 4] },
      { name: 'the-tunnel', player: [-64, -47.2], look: [-90, -50.3] },
      { name: 'the-drifts-mouth', player: [-102, -48], look: [-86, -50], eye: [-112, -45, 3.5], target: [-86, -50, 2], figures: true },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [150, 70, 130], target: [-5, -10, 0], far: 20000 },
      { name: 'straight-down', player: [0, 0], look: [40, 0], eye: [6, -5, 260], target: [0, -5, 0], far: 20000 },
      { name: 'the-hanging-ice', player: [0, 0], look: [40, 0], eye: [30, -40, 96], target: [-13, -93, 68] },
      { name: 'from-the-valley', player: [104, -10], look: [50, 0], eye: [230, -60, 45], target: [0, 0, 20], far: 30000 },
      { name: 'behind', player: [0, 0], look: [40, 0], eye: [-190, -30, 60], target: [0, 0, 20], far: 20000 },
      { name: 'from-1400-m', player: [0, 0], look: [40, 0], eyeAway: 1400, up: 160, far: 60000, lens: 28 },
    ],
    walk: {
      legs: [
        { label: 'over the bridge through the gate to the plaza', from: [118, -14], look: [76, -8.2], seconds: 34, until: { near: 6 }, shot: 'walk-arrived' },
        { label: 'from the plaza up the great stair to the Sanctum\'s court', from: [-16, -16], look: [-18, -64], seconds: 16, until: { near: 3 }, shot: 'walk-on-the-court' },
        { label: 'from the court into the Sanctum', from: [-18, -62], look: [-18, -80], seconds: 7, until: { near: 3 }, shot: 'walk-in-the-sanctum' },
        { label: 'by the tunnel out to the Drifts', from: [-55, -46], look: [-94, -50.9], seconds: 18, until: { near: 3 }, shot: 'walk-out-in-the-drifts' },
        { label: 'over the thin bridge', from: [-55, -32], look: [-57, 2], seconds: 12, until: { near: 3 }, shot: 'walk-thin-bridge' },
        { label: 'up the west stair', from: [-6, 44], look: [-6, 66], seconds: 9, until: { near: 3 }, shot: 'walk-west-terrace' },
        { label: 'up the gallery stair', from: [-38, 61], look: [-51, 61], seconds: 8, until: { near: 3 }, shot: 'walk-gallery' },
        { label: 'down to the Kolhii field', from: [10.3, -36.6], look: [22, -36.6], seconds: 7, until: { near: 3 }, shot: 'walk-field' },
        { label: 'straight at the glacier', from: [-46, 16], look: [-120, 16], seconds: 8, shot: 'walk-at-the-glacier' },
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
  await page.evaluate(({ id: id, mirror }) => {
    const g = window.__game, map = g.G.map, meta = map.world.meta;
    const s = meta.structures.sites.find((q) => q.id === id), c = s.at;
    const out = s.out || [0, -1];                                      // (its way out: 09_structures.py gives it)
    const side = mirror ? [out[1], -out[0]] : [-out[1], out[0]];         // (po_koro_plan.json counts Y to the left of the way in)
    const y0 = id === 'ta_koro' ? meta.lakeOfFire.rockY : map.ground.height(c[0], c[1], Infinity);              // (its ground: a deck, where the village stands on the water)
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
  }, { id: siteId, mirror: !!plan.mirror });

  for (const shot of plan.shots) {
    if (flags.walk && !only) break;                                // (--walk alone: the walk only; with --only: those pictures, then the walk)
    if (only && !only.includes(shot.name)) continue;
    const info = await page.evaluate((s) => {
      const g = window.__game, G = g.G, map = G.map, K = window.__koro, T = g.THREE;
      g.stage.clear();
      let base = s.player ? K.place(s.player) : null, yaw = 0, frameAt = [0, 0, 0];
      if (s.piece) {
        // in front of the first piece of that kind: the picture's frame is the piece's own (its -z is its front)
        const p = K.site.pieces.find((q) => q.m === s.piece);
        yaw = p.yaw;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const local = (lx, lz) => [p.x + lx * c + lz * sn, p.z - lx * sn + lz * c];
        if (!base) base = local(-3.5, -11);
        frameAt = (lx, ly, lz) => { const q = local(lx, lz); return [q[0], p.y + ly, q[1]]; };
      }
      const look = s.look ? K.place(s.look) : s.piece ? [K.site.pieces.find((q) => q.m === s.piece).x, K.site.pieces.find((q) => q.m === s.piece).z] : K.c;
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
      for (let i = 0; i < 24; i++) g.step(1);
      const c = g.camera;
      if (s.lens) { c.fov = s.lens; c.updateProjectionMatrix(); }
      if (s.eyeAway) {
        // from far off, on the side its way out leaves by (the other side if negative), a little to one side
        const e = K.at(s.eyeAway * 0.94, s.eyeAway * 0.34);
        c.position.set(e[0], Math.max(map.ground.terrain(e[0], e[1]) + 12, K.y0 + s.up), e[1]);
        c.lookAt(K.c[0], K.y0 + 8, K.c[1]);
      } else if (s.eye) {
        if (s.piece) { const e = frameAt(s.eye[0], s.eye[2], s.eye[1]), t = frameAt(s.target[0], s.target[2], s.target[1]); c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]); } else {
          const e = K.at(s.eye[0], s.eye[1]), t = K.at(s.target[0], s.target[1]);
          c.position.set(e[0], K.y0 + s.eye[2], e[1]); c.lookAt(t[0], K.y0 + s.target[2], t[1]);
        }
      }
      if (s.eye || s.eyeAway) map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
      if (s.far) map.atmosphere.fog.far = s.far;
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      const st = map.structures;
      out.camera = [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)];
      out.away = +Math.hypot(c.position.x - K.c[0], c.position.z - K.c[1]).toFixed(0);
      out.structures = { ...st.stats, levels: st.sites.map((q) => q.level) };
      out.frameStats = g.renderStats();
      return out;
    }, shot);
    await page.screenshot({ path: path.join(outDir, `${siteId}-${shot.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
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
        if (leg.arrive) {                      // (to a place: does he get there?)
          const far = Math.hypot(leg.look[0] - leg.from[0], leg.look[1] - leg.from[1]);
          const rows = await walk(leg.label, leg.from, leg.look, Math.ceil(far / 3 + 4), null, leg.ground);
          const best = Math.min(...rows.map((r) => Math.hypot(r.out - leg.look[0], r.side - leg.look[1])));
          console.log(JSON.stringify({ leg: leg.label, ok: best < 3, nearest: +best.toFixed(1), up: +(rows[rows.length - 1].y - rows[0].y).toFixed(1) }));
          continue;
        }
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
