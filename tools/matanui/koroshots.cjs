// MATA NUI - a village in the built game (dist/, headless Chromium + SwiftShader): pictures of it from set places,
// and a walk through it on the game's own controls.
//
//   node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro|ga_koro|po_koro|po_quarry|ko_koro|le_koro|kini_nui] [--size=1280x720] [--only=name,...] [--walk [--legs=words of their labels]] [--fighter=toaku] [--dist=<build>] [--bare]
//
// --bare: the place alone, without the fighter (pictures to show it by)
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
      { name: 'the-name-on-the-shore-gate', player: [168, 1], look: [150, 0], eye: [172, 3, 8], target: [160, 0, 9.4] },
      { name: 'approach-from-the-shore', player: [178, 0], look: [80, 0], eye: [196, -9, 5], target: [120, 1, 9], figures: true },
      { name: 'the-shore-gate', player: [168, 1], look: [150, 0], eye: [181, 5, 3], target: [160, 0, 8], figures: true },
      { name: 'on-the-bridge', player: [128, 0], look: [70, 0], eye: [140, -4, 6], target: [70, 1, 14] },
      { name: 'at-the-gate', player: [86, 0], look: [60, 0], eye: [101, 6.5, 4.2], target: [72, -1, 9.5], figures: true },
      { name: 'the-square', player: [45, 2], look: [0, 0], eye: [60, 3, 4], target: [0, -2, 11], figures: true },
      { name: 'a-hut-close', player: [45, 2], look: [40, 0], eye: [45, 6, 3.2], target: [52, 9, 2] },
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
      // (0.59.0: the rim outside the walls, and what stands about in the city)
      { name: 'the-rim-from-the-wall', player: [55, 0], look: [26, 0], eye: [57.0, 59.9, 7], target: [66.2, 51.7, 0] },
      { name: 'the-rim-west', player: [55, 0], look: [26, 0], eye: [-54.2, 63.5, 7], target: [-48.5, 74.5, 0] },
      { name: 'the-rim-east', player: [55, 0], look: [26, 0], eye: [29.0, -83.8, 7], target: [19.2, -91.4, 0] },
      { name: 'inside-the-gate', player: [66, -2], look: [52, -0], eye: [71.5, -0, 3.4], target: [52, -0, 4.2] },
      { name: 'the-square-and-toa-tahu', player: [44, -4], look: [20, -1], eye: [62, 3, 4.2], target: [20, -1, 4] },
      { name: 'the-guards-map', player: [60, -13], look: [66.5, -18.2], eye: [52.5, -13.5, 5.2], target: [66.5, -18.2, 2.6] },
      { name: 'toa-tahus-statue', player: [34, 3], look: [26, -0.1], eye: [36.5, 5.2, 3.6], target: [26, -0.1, 5] },
      { name: 'the-square-from-a-roof', player: [46, -3], look: [22, -2], eye: [46, 24, 11], target: [22, -2, 2.5] },
      { name: 'a-stall', player: [19, 12], look: [14.8, 13.6], eye: [18.6, 15.4, 2.7], target: [14.8, 13.6, 1] },
      { name: 'the-story-circle', player: [-47, -1.5], look: [-54.5, -0], eye: [-45.2, -0, 18.2], target: [-54.5, -0, 16.1] },
      { name: 'the-story-circle-close', player: [-46, -3], look: [-57.6, 1.2], eye: [-51.3, -0.9, 16.6], target: [-57.6, 1.2, 15.9] },
      { name: 'the-gardens', player: [-3, 13], look: [4.2, 18.4], eye: [-2.6, 12.5, 7.6], target: [4.2, 18.4, 4.6] },
      { name: 'the-forges', player: [-46, -35], look: [-53, -29], eye: [-33, -44, 26], target: [-53, -29, 19] },
      { name: 'the-forge-close', player: [-46, -48], look: [-51.4, -54.5], eye: [-45.6, -50, 10.8], target: [-51.4, -54.5, 9.7] },
      { name: 'the-disc-yard', player: [-48, 46], look: [-54.5, 41], eye: [-46, 49, 12], target: [-54.5, 41, 9] },
      { name: 'the-level-bridge', player: [120, -2], look: [80, -0], eye: [146, -0, 2.8], target: [80, -0, 6] },
      { name: 'the-castle-front', player: [-24, -3], look: [-42, -0], eye: [-14, -0, 19], target: [-42, -0, 13] },
    ],
    // the walk: from outside the bridge head, straight in until the court; then into the wall; then off the bridge's side
    walk: { from: [182, 0], until: 14, wall: [0, 1], bridge: [112, 0] },
  },
  ga_koro: {
    // (the square is the middle, `up` counted from its top; the walks are walkcheck.mjs's)
    shots: [
      { name: 'a-long-bridge', player: [14, -24], look: [22, -40], eye: [2, -17, 6], target: [20, -38, 2.5] },
      { name: 'the-stands-of-the-field', player: [52, -62], look: [60, -70], eye: [47, -63, 3], target: [59, -75, 2] },
      { name: 'the-four-goals', player: [36, -64], look: [46, -64], eye: [78, -64, 34], target: [34, -64, 0] },
      { name: 'a-short-bridge', player: [-4, -20], look: [-8, -36], eye: [2, -19, 4], target: [-10, -38, 2.5] },
      { name: 'the-name-on-the-beach-gate', player: [108, -3], look: [88, 3], eye: [98, -1, 9], target: [88, 3, 9] },
      { name: 'the-name-on-the-field-gate', player: [15, -27], look: [23.3, -41.5], eye: [17.5, -31, 6.2], target: [23.3, -41.5, 7.6] },
      { name: 'the-beach-gate', player: [108, -3], look: [88, 3], eye: [108, -3, 4], target: [88, 3, 4] },
      { name: 'the-square', player: [14, -18], look: [-4, 4], eye: [14, -18, 5], target: [-4, 4, 1.5] },
      { name: 'nokama-s-house', player: [-24, 38], look: [-37, 50], eye: [-24, 38, 8], target: [-37, 50, 7.5] },
      { name: 'kolhii-field', player: [66, -40], look: [36, -64], eye: [66, -40, 14], target: [36, -64, 1] },
      { name: 'the-telescope', player: [-68, -62], look: [-74, -76], eye: [-68, -62, 12.5], target: [-74, -76, 12] },
      { name: 'a-leaf-hut', player: [-72, 54], look: [-82, 66], eye: [-72, 54, 12], target: [-82, 66, 10] },
      { name: 'a-reed-hut', player: [4, 112], look: [14, 123], eye: [4, 112, 6.5], target: [14, 123, 4] },
      { name: 'the-water-wheel', player: [26, 76], look: [37, 90], eye: [26, 76, 5.5], target: [37, 90, 1] },
      { name: 'under-a-leaf', player: [-30, 70], look: [-36, 50], eye: [-30, 70, 1.5], target: [-36, 50, 3] },
      { name: 'from-above', player: [150, 10], look: [0, 0], eye: [150, 10, 75], target: [0, 0, 0], far: 20000 },
    ],
  },
  po_koro: {
    mirror: true,
    // (the plan's own X and Y, metres over the plaza; the first are the views of the model page the owner approved)
    shots: [
      { name: 'from-above', player: [4, 0], look: [4.0, 4.0], eye: [60.0, -165.0, 135.0], target: [4.0, 4.0, 0.0], lens: 46, far: 20000 },
      { name: 'the-gate', player: [157.0, -2.2], look: [110.0, 0.0], eye: [173.0, 0.0, 4.5], target: [110.0, 0.0, 21.0], lens: 58, figures: true },
      { name: 'the-sign', player: [215.2, 6.5], look: [204.0, 14.0], eye: [226.0, 4.0, -2.1], target: [204.0, 14.0, 0.3], lens: 60 },
      { name: 'the-name', player: [210.5, 10.0], look: [203.5, 16.1], eye: [212.5, 12.6, -0.6], target: [203.5, 16.1, -1.0], lens: 58 },
      { name: 'the-six-heads', player: [191.0, -2.9], look: [150.0, 0.0], eye: [207.0, -1.0, 3.8], target: [150.0, 0.0, 8.0], lens: 50, figures: true },
      { name: 'through-the-gate', player: [82.9, -1.4], look: [60.0, 2.0], eye: [99.0, 0.0, 3.2], target: [60.0, 2.0, 3.0], lens: 66 },
      { name: 'market', player: [72.3, -0.6], look: [44.0, -1.0], eye: [88.0, 3.0, 5.2], target: [44.0, -1.0, 2.4], lens: 66, figures: true },
      { name: 'market-stalls', player: [78.2, -18.9], look: [66.0, -17.0], eye: [88.0, -16.4, 2.7], target: [66.0, -17.0, 1.7], lens: 66 },
      { name: 'market-from-above', player: [79.9, -3.5], look: [52.0, 0.0], eye: [96.0, -2.0, 20.0], target: [52.0, 0.0, 0.0], lens: 62 },
      // every fighter at a counter, from the smallest to the greatest; the seller's own view; the greatest under a great cloth
      { name: 'at-the-counters', player: [74.5, -3.2], look: [74.4, -6], eye: [79.5, 7.5, 3.2], target: [70.5, -4.6, 2.5], lens: 66, stand: [['tonua', 81.2, -4.0, 81.1, -6.2], ['dreadnought', 67.95, -2.35, 67.8, -5.6], ['tahu', 59.6, -3.1, 60.2, -6.1]] },
      { name: 'the-seller-s-view', player: [74.5, -3.2], look: [74.4, -6], eye: [67.75, -6.75, 2.15], target: [67.95, -2.4, 3.3], lens: 78, stand: [['dreadnought', 67.95, -2.35, 67.8, -5.6]] },
      { name: 'under-the-cloth', player: [64.0, 0.6], look: [90, 2], eye: [75.0, -1.6, 2.4], target: [60.0, 2.6, 4.6], lens: 70, stand: [['dreadnought', 60.3, 2.6, 90, 2]] },
      { name: 'suva', player: [10.7, -3.9], look: [0.0, -9.0], eye: [17.0, 3.5, 3.0], target: [0.0, -9.0, 3.0], lens: 70 },
      { name: 'onewa-s-house', player: [16.1, -30.0], look: [23.0, -46.0], eye: [7.0, -19.0, 5.0], target: [23.0, -46.0, 6.5], lens: 60 },
      { name: 'houses', player: [-31.9, -37.4], look: [-42.0, -50.0], eye: [-27.0, -25.0, 13.0], target: [-42.0, -50.0, 4.0], lens: 62, figures: true },
      { name: 'upper-street', player: [-17.9, -61.2], look: [12.0, -70.0], eye: [-34.0, -60.0, 15.5], target: [12.0, -70.0, 7.0], lens: 62 },
      { name: 'koli-field', player: [-22.5, 24.0], look: [-41.0, 39.0], eye: [-8.0, 17.0, 8.0], target: [-41.0, 39.0, -2.0], lens: 60 },
      { name: 'carvers-yard', player: [-42.2, -12.9], look: [-48.0, -19.0], eye: [-41.0, -6.0, 4.6], target: [-48.0, -19.0, 1.6], lens: 64 },
      { name: 'the-way-west', player: [-74.8, 1.6], look: [-96.0, -2.0], eye: [-60.0, 8.0, 7.0], target: [-96.0, -2.0, 5.0], lens: 62 },
      { name: 'the-great-pile', player: [5.0, 66.7], look: [-1.0, 78.0], eye: [13.0, 60.0, 5.0], target: [-1.0, 78.0, 6.5], lens: 70 },
      { name: 'huki-s-house', player: [-70.0, 39.0], look: [-75.1, 41.4], eye: [-65.6, 41.0, 3.0], target: [-75.1, 41.4, 2.4], lens: 58 },
      { name: 'straight-down', player: [4, 0], look: [0, 0], eye: [4, 0, 330], target: [0, 0, 0], far: 20000 },
      { name: 'up-the-road', player: [262, 14], look: [230, 6], eye: [292, 22, -11], target: [120, 0, 8], far: 20000 },
      { name: 'the-cliffs-foot', player: [100, 90], look: [80, 80], eye: [120, 112, 8], target: [80, 90, 4] },
      { name: 'behind', player: [0, 0], look: [40, 0], eye: [-230, 90, 60], target: [0, 0, 10], far: 20000 },
      { name: 'from-the-desert', player: [0, 0], look: [40, 0], eyeAway: 420, up: 40, far: 30000 },
      { name: 'from-1500-m', player: [0, 0], look: [40, 0], eyeAway: 1500, up: 150, far: 60000, lens: 28 },
    ],
    // the walk: up the road, through the gate and the market to the middle; up every stair; down into the field and out
    walk: {
      legs: [
        { label: 'up the road to the gate', from: [250, 12], look: [204, 3], arrive: true },
        { label: 'through the gate', from: [150, 0], look: [84, 2], arrive: true },
        { label: 'through the market', from: [84, 2], look: [24, -1], arrive: true },
        { label: 'into the Suva\'s hollow', from: [22, 0], look: [9, 0], arrive: true },
        { label: 'west along the carvers\' street', from: [-18, -2.5], look: [-72, -3], arrive: true },
        // (a goal stands in the middle of each side: the steps are 9.5 m beside it)
        { label: 'down into the Koli field by its steps', from: [-14, 48.5], look: [-34, 48.5], arrive: true }, { label: 'down into the Koli field by its other side', from: [-14, 29.5], look: [-34, 29.5], arrive: true },
        { label: 'out of the field by its steps', from: [-31.5, 39], look: [-31.5, 63], arrive: true }, { label: 'out of the field by its other side', from: [-50.5, 39], look: [-50.5, 63], arrive: true },
        { label: 'up: onewas stair', from: [14.5, -19.0], look: [18.4, -32.0], arrive: true },
        { label: 'down: onewas stair', from: [18.4, -32.0], look: [14.5, -19.0], arrive: true },
        { label: 'up: south stair', from: [-29.3, -44.7], look: [-28.2, -58.2], arrive: true },
        { label: 'down: south stair', from: [-28.2, -58.2], look: [-29.3, -44.7], arrive: true },
        { label: 'up: east stair', from: [57.2, -41.4], look: [56.5, -55.0], arrive: true },
        { label: 'down: east stair', from: [56.5, -55.0], look: [57.2, -41.4], arrive: true },
        { label: 'up: upper stair', from: [-13.0, -59.5], look: [-13.7, -73.5], arrive: true },
        { label: 'down: upper stair', from: [-13.7, -73.5], look: [-13.0, -59.5], arrive: true },
        { label: 'up: upper stair east', from: [30.6, -55.1], look: [29.9, -69.1], arrive: true },
        { label: 'down: upper stair east', from: [29.9, -69.1], look: [30.6, -55.1], arrive: true },
        { label: 'up: west stair', from: [-76.1, -3.9], look: [-89.2, -4.5], arrive: true },
        { label: 'down: west stair', from: [-89.2, -4.5], look: [-76.1, -3.9], arrive: true },
        { label: 'up: north stair', from: [54.8, 52.0], look: [56.3, 64.5], arrive: true },
        { label: 'down: north stair', from: [56.3, 64.5], look: [54.8, 52.0], arrive: true },
      ] },
  },
  po_quarry: {
    mirror: true,
    // (its way out is the gorge; [out, side] is [y, -x] of tools/landmarks/po/po_quarry.py, heights over the yard)
    shots: [
      { name: 'quarry', player: [62.3, 2.4], look: [0, -1], eye: [78, 6, 6], target: [0, -1, 7], lens: 68 },
      { name: 'quarry-workings', player: [33.6, 9.6], look: [8, -4], eye: [46, 20, 4], target: [8, -4, 4], lens: 66 },
      { name: 'the-gorge', player: [150, 14], look: [120, 8], eye: [172, 20, 4], target: [100, 4, 8] },
      { name: 'out-of-the-gorge', player: [240, 30], look: [200, 28], eye: [262, 34, 5], target: [190, 26, 8] },
      { name: 'from-above', player: [0, 0], look: [40, 0], eye: [130, -110, 120], target: [10, 0, 0], far: 20000 },
      { name: 'behind', player: [0, 0], look: [40, 0], eye: [-190, 40, 90], target: [0, 0, 10], far: 20000 },
    ],
    walk: { legs: [{ label: 'up the gorge into the yard', from: [150, 13], look: [60, 0], arrive: true }, { label: 'across the yard to the statues\' foot', from: [50, 0], look: [10, 20], arrive: true }] },
  },
  le_koro: {
    // (the plaza is the middle, `up` counted from its top; the walks are walkcheck.mjs's, the lift liftcheck.cjs's)
    shots: [
      { name: 'the-plaza', player: [-12, -6], look: [6, 4], eye: [-12, -6, 4], target: [6, 4, 3] },
      { name: 'matau-s-house', player: [24, -38], look: [15, -30], eye: [24, -38, 12.5], target: [15, -30, 14] },
      { name: 'a-beehive-hut', player: [50, -30], look: [64, -42], eye: [50, -30, 8], target: [64, -42, 5] },
      { name: 'gukko-roost', player: [14, 48], look: [23, 61], eye: [14, 48, 12], target: [23, 61, 7] },
      { name: 'gukko-roost-high', player: [46, 58], look: [57, 68], eye: [46, 58, 16], target: [57, 68, 12] },
      { name: 'two-levels', player: [46, 4], look: [57, 15], eye: [46, 4, 10], target: [57, 15, 7] },
      { name: 'low-platforms', player: [-14, -46], look: [2, -36], eye: [-14, -46, -4], target: [2, -36, -9] },
      { name: 'disc-range', player: [-34, 50], look: [-46, 63], eye: [-34, 50, 1], target: [-46, 63, -3] },
      { name: 'a-twin-hut', player: [-46, 14], look: [-59, 25], eye: [-46, 14, -1], target: [-59, 25, -4] },
      { name: 'from-above', player: [-90, 60], look: [5, -5], eye: [-90, 60, 48], target: [5, -5, 0], far: 20000 },
    ],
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
    // (its way out is south, over the chasm: [out, side] is [-y, -x] of data/ko_koro_plan.json; heights over the plaza, Z 3.5 there.
    // The first are the views of the model page the owner approved)
    shots: [
      { name: 'from-above', player: [0, 0], look: [-2, -10], eye: [150, 35, 121.5], target: [-2, -10, 1.5], far: 20000 },
      { name: 'the-bridge', player: [66, -9], look: [42, -9], eye: [96, 6, 3.5], target: [42, -9, 6.5] },
      { name: 'the-gate', player: [54, -8], look: [46, -8], eye: [65, -10, -0.9], target: [46, -8, 5] },
      { name: 'the-low-quarter', player: [36, 2], look: [20, -20], eye: [42, 20, -0.5], target: [20, -20, 1.5] },
      { name: 'the-low-quarter-east', player: [23, -44], look: [22, -62], eye: [29, -28, 3], target: [22, -62, -1] },
      { name: 'the-plaza', player: [-4, -6], look: [-15, -24], eye: [6, 17, 4.5], target: [-15, -24, 4.5] },
      { name: 'the-houses', player: [-7, 30], look: [-10, 34], eye: [9, 9, 9.5], target: [-10, 34, 0.5] },
      { name: 'nuju-s-house', player: [-29, -44.5], look: [-38.5, -43], eye: [-19, -41.5, 9], target: [-38.5, -43, 9.5] },
      { name: 'the-great-stair', player: [-17, -22], look: [-19, -52], eye: [-9, -12, 3.5], target: [-19, -52, 10.5] },
      { name: 'the-sanctum', player: [-18, -66], look: [-19, -84], eye: [-14, -50, 14], target: [-19, -84, 19.5] },
      { name: 'in-the-sanctum', player: [-14.4, -80], look: [-18, -95], eye: [-17.6, -77.2, 13.1], target: [-18, -95, 17.5] },
      { name: 'the-fire', player: [-18, -77], look: [-18, -86], eye: [-15.5, -80.5, 12.9], target: [-18, -86, 11.5] },
      { name: 'from-inside-the-door', player: [-20, -90], look: [-18, -75], eye: [-18.5, -93.5, 13.5], target: [-18, -75, 16.5] },
      { name: 'the-gallery', player: [-44, 0], look: [-56, 14], eye: [-38, -24, 11.5], target: [-56, 14, 10.5] },
      { name: 'the-west-terrace', player: [-2, 71], look: [-6, 78], eye: [26, 50, 13.5], target: [-6, 78, 6.5] },
      { name: 'under-the-ice', player: [-8, -42.6], look: [-20, -102], eye: [-4, -40, 6.5], target: [-20, -102, 42.5] },
      { name: 'the-tunnel-mouth', player: [-52, -47], look: [-60, -46], eye: [-46, -48, 12.2], target: [-60, -46, 14.5] },
      { name: 'from-the-sanctum', player: [-20, -62], look: [-8, 0], eye: [-18, -64, 14.5], target: [-8, 0, 0.5] },
      { name: 'up-the-tunnel', player: [-63, -47], look: [-60, -46.7], eye: [-85, -49.8, 2.6], target: [-66, -47.3, 11.5] },
      { name: 'down-the-tunnel', player: [-80, -49.2], look: [-88, -50.2], eye: [-64, -47, 14], target: [-88, -50.2, 1.5] },
      { name: 'the-drifts-arch', player: [-80, -49.2], look: [-88, -50.2], eye: [-101, -55, 1.5], target: [-88, -50.2, 1.2] },
      { name: 'the-drifts-arch-s-foot', player: [-80, -49.2], look: [-88, -50.2], eye: [-95.5, -54.5, 0.6], target: [-88, -46.6, -1.6] },
      { name: 'fallen-ice-by-the-gate', player: [40, 0], look: [30, 0], eye: [46, 4, 1.2], target: [34, 11, 0.2] },
      { name: 'the-drifts-mouth-west', player: [-100, -50], look: [-88, -49], eye: [-95, -41, -4.6], target: [-86.5, -49.5, -4.5] },
      { name: 'the-drifts-mouth-east', player: [-100, -50], look: [-88, -49], eye: [-97, -60, 0.5], target: [-86.5, -50.5, -4.5] },
      { name: 'the-drifts-mouth', player: [-100, -50], look: [-88, -49], eye: [-112, -50, -4.5], target: [-88, -49, -3.5] },
      { name: 'straight-down', player: [0, 0], look: [0, 0], eye: [6, 0, 256.5], target: [0, 0, -3.5], far: 20000 },
      { name: 'from-the-valley', player: [0, 0], look: [0, 0], eye: [230, -60, 41.5], target: [0, 0, 16.5], far: 20000 },
      { name: 'behind', player: [0, 0], look: [0, 0], eye: [-190, -30, 56.5], target: [0, 0, 16.5], far: 20000 },
      { name: 'a-hut-close', piece: 'lm/ko_hut_c', eye: [4, 8, 2.4], target: [0, 0, 2.2] },
      { name: 'rooms-in-the-ice', player: [-52, 6], look: [-56, 14], eye: [-46, 2, 13.2], target: [-58, 14, 13.5] },
      { name: 'rooms-in-the-ice-low', player: [-34, 6], look: [-44, 10], eye: [-32, 8, 3.4], target: [-46, 14, 3.5] },
      { name: 'the-spruces', player: [-27, -12], look: [-35, -22], eye: [-22, -10, 2.8], target: [-36, -23, 3.6] },
      { name: 'spruces-from-afar', player: [0, 20], look: [-35, -22], eye: [14, 34, 12], target: [-30, -12, 3] },
      { name: 'a-spruce-by-the-sanctum', player: [-6, -52], look: [3, -64], eye: [-14, -48, 13.4], target: [3, -65, 14.5] },
      { name: 'the-gallery-stair', player: [-30, 46], look: [-40, 57], eye: [-24, 44, 3.6], target: [-40, 58, 2.6] },
      { name: 'the-west-wall-s-joint', player: [8, 74], look: [3, 90], eye: [14, 72, 9.5], target: [2, 91, 6.5] },
      { name: 'behind-the-west-glacier', player: [12, 100], look: [3, 93], eye: [9, 96, 0.8], target: [3, 93, 5] },
      { name: 'the-wall-s-foot', player: [30, 26], look: [40, 30], eye: [31, 24, 2.2], target: [44, 40, -3.2] },
      { name: 'the-three-telescopes', player: [0, 0], look: [-2, -10], eye: [92, 0, 40], target: [2, -4, 2], far: 20000 },
      { name: 'a-tower-hut-close', piece: 'lm/ko_hut_d', eye: [-2, 9, 2.6], target: [0, 0, 3.2] },
      { name: 'a-roof-telescope', piece: 'lm/ko_roof_scope', eye: [-7, 15, 8], target: [0, 0, 7.5] },
      { name: 'from-1400-m', player: [0, 0], look: [40, 0], eyeAway: 1400, up: 160, far: 60000, lens: 28 },
    ],
    walk: {
      legs: [
        { label: 'over the bridge to the gate', from: [112, -14], look: [46, -8], arrive: true },
        { label: 'through the gate to the plaza stair', from: [50, -8], look: [14, -6], arrive: true },
        { label: 'from the plaza up the lower stair', from: [-14, -16], look: [-18, -42], arrive: true },
        { label: 'up the upper stair to the court', from: [-18, -43], look: [-18, -64], arrive: true },
        { label: 'from the court into the Sanctum', from: [-18, -62], look: [-18, -80], arrive: true },
        { label: 'round the fire to the Wall of Prophecy', from: [-11.6, -80], look: [-11.6, -92], arrive: true },
        { label: 'from the court by the tunnel out to the Drifts', from: [-60, -46.7], look: [-96, -51.2], arrive: true },
        { label: 'over the thin bridge', from: [-55, -32], look: [-57, 4], arrive: true },
        { label: 'up the west stair', from: [-6, 44], look: [-6, 68], arrive: true },
        { label: 'up the gallery stair', from: [-35, 62.4], look: [-51, 60], arrive: true },
        { label: 'up the low stair', from: [27, 48], look: [15, 48], arrive: true },
        { label: 'up the east stair', from: [27, -24], look: [15, -24], arrive: true },
        { label: 'along the Foot street', from: [25, -28], look: [22.6, -64], arrive: true },
        { label: 'straight at the glacier', from: [-46, 16], look: [-120, 16], seconds: 7, shot: 'walk-at-the-glacier' },
      ],
    },
  },
};

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/matanui/koroshots.cjs <out-dir> [--site=ta_koro] [--size=WxH] [--only=name,...] [--hours=12,21] [--walk] [--fighter=toaku]'); process.exit(2); }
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

  // (--hours=12,18.4,21: each picture at each of these hours of the island's day)
  const hours = flags.hours ? String(flags.hours).split(',').map(Number) : [null];
  for (const base of plan.shots) for (const hour of hours) {
    const shot = hour === null ? base : { ...base, name: `${base.name}-${String(hour).replace('.', '_')}h` };
    if (flags.walk && !only) break;                                // (--walk alone: the walk only; with --only: those pictures, then the walk)
    if (only && !only.includes(base.name)) continue;
    if (hour !== null) await page.evaluate((h) => { const d = window.__game.G.map.day; d.pause(true); d.setHour(h, true); }, hour);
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
      for (const [who, x, y, lx, ly] of s.stand || []) { const at = K.at(x, y), to = K.at(lx, ly); g.stage.figure(who, at[0], at[1], Math.atan2(to[0] - at[0], to[1] - at[1])); }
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
      if (s.bare) p.root.visible = false;
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      if (s.bare) p.root.visible = true;
      const st = map.structures;
      out.camera = [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)];
      out.away = +Math.hypot(c.position.x - K.c[0], c.position.z - K.c[1]).toFixed(0);
      out.structures = { ...st.stats, levels: st.sites.map((q) => q.level) };
      out.frameStats = g.renderStats();
      return out;
    }, { ...shot, bare: !!flags.bare });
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
        if (flags.legs && !String(flags.legs).split(',').some((q) => leg.label.includes(q))) continue;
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
