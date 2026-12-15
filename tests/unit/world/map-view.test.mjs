// The world map's arithmetic (src/js/world/mapView.js): the chart's frame on the world, the view, gestures, names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  worldToChart, chartToWorld, toScreen, toChart, fitScale, clampView, zoomAbout, pinch, centreOn, viewAround,
  placeLabels, pickMarker, scaleBar, arrowPoints, bearing, markersFor, caveShapes, devMarks, devCounts } from '../../../src/js/world/mapView.js';

// the island's own chart: a pixel per 3 m sample, the grid's north-west corner at pixel (0, 0)
const FRAME = { x0: -1536, z0: -2352, mpp: 3, w: 1024, h: 1568 };
const PHONE = { w: 844, h: 390 };                 // a phone held sideways
const LIMITS = { min: 0.2, max: 4 };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

test('a place in the world is one pixel of the chart and back', () => {
  assert.deepEqual(worldToChart(FRAME, -1536, -2352), [0, 0]);
  assert.deepEqual(worldToChart(FRAME, 0, 0), [512, 784]);
  const [u, v] = worldToChart(FRAME, 858.4, 103.6);                        // Ta-Koro
  const [x, z] = chartToWorld(FRAME, u, v);
  near(x, 858.4, 1e-9); near(z, 103.6, 1e-9);
  assert.ok(u > 512 && v > 784, 'east of the middle is right of it, south of it is below: north is up');
});

test('the view puts its own chart point at the middle of the screen, and a screen point back on the chart', () => {
  const view = { u: 300, v: 900, s: 2 };
  assert.deepEqual(toScreen(view, PHONE, 300, 900), [422, 195]);
  assert.deepEqual(toScreen(view, PHONE, 310, 900), [442, 195]);
  const [u, v] = toChart(view, PHONE, 500, 100);
  const [sx, sy] = toScreen(view, PHONE, u, v);
  near(sx, 500); near(sy, 100);
});

test('the whole chart fits the screen at the fitting scale, with the margin asked for', () => {
  near(fitScale(PHONE, FRAME, 0), 390 / 1568);
  near(fitScale({ w: 390, h: 844 }, FRAME, 0), 390 / 1024, 1e-9);          // upright: the width decides
  near(fitScale(PHONE, FRAME, 20), 350 / 1568);
});

test('the middle of the screen is held on the chart; an axis along which the whole chart fits is centred', () => {
  const far = clampView({ u: -500, v: 5000, s: 2 }, PHONE, FRAME, LIMITS);
  near(far.u, 0); near(far.v, 1568);                                       // dragged past a corner: the corner comes to the middle, no further
  const coast = clampView({ u: 1000, v: 700, s: 2 }, PHONE, FRAME, LIMITS);
  near(coast.u, 1000); near(coast.v, 700);                                 // a player on the east coast can be centred: sea beyond the chart is allowed
  const small = clampView({ u: 10, v: 10, s: 0.2 }, PHONE, FRAME, LIMITS);
  near(small.u, 512); near(small.v, 784);                                  // the whole chart fits both ways: centred
  const tall = clampView({ u: 10, v: 300, s: 0.5 }, PHONE, FRAME, LIMITS);
  near(tall.u, 512); near(tall.v, 300);                                    // it fits across but not down: centred across, free down
  assert.equal(clampView({ u: 500, v: 700, s: 99 }, PHONE, FRAME, LIMITS).s, 4, 'no closer than the limit');
  assert.equal(clampView({ u: 500, v: 700, s: 0.01 }, PHONE, FRAME, LIMITS).s, 0.2, 'no further than the limit');
});

test('zooming keeps the point under the finger where it is', () => {
  const view = { u: 600, v: 800, s: 1 };
  const [u0, v0] = toChart(view, PHONE, 700, 120);
  const zoomed = zoomAbout(view, PHONE, 1.8, 700, 120, { min: 0.1, max: 8 });
  near(zoomed.s, 1.8);
  const [sx, sy] = toScreen(zoomed, PHONE, u0, v0);
  near(sx, 700, 1e-6); near(sy, 120, 1e-6);
  assert.equal(zoomAbout(view, PHONE, 100, 700, 120, { min: 0.1, max: 8 }).s, 8, 'stops at the limit');
});

test('two fingers: the chart point between them follows them, and their spread is the zoom', () => {
  const view = { u: 600, v: 800, s: 1 };
  const a0 = [300, 150], b0 = [500, 250], a1 = [250, 100], b1 = [650, 300];   // spread doubled, middle moved 50 px right
  const [mu, mv] = toChart(view, PHONE, 400, 200);
  const next = pinch(view, PHONE, a0, b0, a1, b1, { min: 0.1, max: 8 });
  near(next.s, 2, 1e-9);
  const [sx, sy] = toScreen(next, PHONE, mu, mv);
  near(sx, 450, 1e-6); near(sy, 200, 1e-6);
  // fingers that only move together drag the chart and leave the zoom alone
  const drag = pinch(view, PHONE, a0, b0, [330, 190], [530, 290], { min: 0.1, max: 8 });
  near(drag.s, 1); near(drag.u, 570); near(drag.v, 760);
});

test('centring puts a place in the middle; the opening view shows a stretch of land around the player', () => {
  const c = centreOn({ u: 1, v: 2, s: 1.5 }, 700, 300);
  assert.deepEqual(c, { u: 700, v: 300, s: 1.5 });
  const v = viewAround(FRAME, PHONE, 858.4, 103.6, 1200);                  // 1200 m across the screen's width
  near(v.s, 844 / (1200 / 3), 1e-9);
  const [sx, sy] = toScreen(v, PHONE, ...worldToChart(FRAME, 858.4, 103.6));
  near(sx, 422, 1e-6); near(sy, 195, 1e-6);
});

test('names are kept by importance and never overlap; a name tries its other places before it gives up', () => {
  const box = (x, y, w = 80) => ({ x, y, w, h: 16 });
  const items = [
    { rank: 50, boxes: [box(100, 100)] },                                   // loses to the village over it, and has nowhere else
    { rank: 100, boxes: [box(110, 104, 90)] },
    { rank: 10, boxes: [box(400, 100, 60)] },                               // alone: kept where it wants to be
    { rank: 70, boxes: [box(190, 110, 40), box(190, 140, 40)] },            // its first place is taken: it takes its second
    { rank: 60, boxes: [box(195, 136, 40), box(120, 98, 40)] },             // both of its places are taken by now
  ];
  assert.deepEqual(placeLabels(items, 2), [-1, 0, 0, 1, -1]);
  assert.deepEqual(placeLabels([], 2), []);
  // what is already on the screen (a marker's sign, the player's arrow) is kept clear of
  assert.deepEqual(placeLabels([{ rank: 1, boxes: [box(0, 0), box(0, 40)] }], 2, [{ x: 10, y: 5, w: 10, h: 10 }]), [1]);
});

test('a tap picks the nearest marker within reach, or none', () => {
  const marks = [{ id: 'a', sx: 100, sy: 100 }, { id: 'b', sx: 130, sy: 100 }, { id: 'c', sx: 400, sy: 300 }];
  assert.equal(pickMarker(marks, 122, 104, 24).id, 'b');
  assert.equal(pickMarker(marks, 108, 96, 24).id, 'a');
  assert.equal(pickMarker(marks, 250, 200, 24), null);
});

test('the scale bar is a round number of metres that fits its room', () => {
  assert.deepEqual(scaleBar(3, 120), { metres: 250, px: 250 / 3 });        // 3 m to the screen pixel
  assert.deepEqual(scaleBar(0.75, 120), { metres: 50, px: 50 / 0.75 });
  assert.deepEqual(scaleBar(12, 120), { metres: 1000, px: 1000 / 12 });
});

test('the player arrow points where he faces: facing 0 is south, down the chart', () => {
  const south = arrowPoints(100, 100, 0, 10);
  near(south[0][0], 100); near(south[0][1], 110);                           // the tip
  const east = arrowPoints(100, 100, Math.PI / 2, 10);
  near(east[0][0], 110, 1e-9); near(east[0][1], 100, 1e-9);
  const north = arrowPoints(100, 100, Math.PI, 10);
  near(north[0][1], 90, 1e-9);
  assert.equal(south.length, 4, 'a tip, two barbs and the notch between them');
});

test('how far and which way a place lies from the player', () => {
  assert.deepEqual(bearing(0, 0, 0, -500), { metres: 500, compass: 'N' });
  assert.deepEqual(bearing(0, 0, 300, 0), { metres: 300, compass: 'E' });
  assert.deepEqual(bearing(0, 0, -200, 200).compass, 'SW');
  assert.equal(Math.round(bearing(10, 10, 13, 14).metres), 5);
});

test('markers: each kind from the zoom it is worth; a layer shows only its own places', () => {
  const rules = { koro: { rank: 100, from: 0 }, lake: { rank: 60, from: 1.6 }, shore: { rank: 20, from: 3 } };
  const marks = [
    { id: 'ta_koro', kind: 'koro', layer: 'surface', at: [858, 104] },
    { id: 'lake_pala', kind: 'lake', layer: 'surface', at: [462, 586] },
    { id: 'ta_beach', kind: 'shore', layer: 'surface', at: [953, -139] },
    { id: 'onu_koro', kind: 'koro', layer: 'under', at: [-592, -844] },
    { id: 'odd', kind: 'unknown', layer: 'surface', at: [0, 0] },
  ];
  const ids = (zoom, layer) => markersFor(marks, rules, zoom, layer).map((m) => m.id);
  assert.deepEqual(ids(1, 'surface'), ['ta_koro']);
  assert.deepEqual(ids(2, 'surface'), ['ta_koro', 'lake_pala']);
  assert.deepEqual(ids(3, 'surface'), ['ta_koro', 'lake_pala', 'ta_beach']);
  assert.deepEqual(ids(3, 'under'), ['onu_koro']);
  assert.equal(markersFor(marks, rules, 3, 'surface')[0].rank, 100, 'ranked for the names');
});

test('the underground layer draws the caves that are dug: floors under the ground, as they lie, and nothing else', () => {
  const structures = { sites: [
    { id: 'village', decks: [{ shape: 'disc', x: 0, z: 0, r: 5, top: 3, id: 'pad' }] },                 // (on the surface: not a cave)
    { id: 'gate', decks: [{ shape: 'path', points: [{ x: 0, y: 4, z: 0 }, { x: -50, y: 4, z: 0 }], width: 7, under: true, id: 'leg' },
      { shape: 'box', x: -54.5, z: 0, hx: 4.5, hz: 2, yaw: Math.PI / 2, top: 4, under: true, id: 'room' }] },
    { id: 'cavern', decks: [{ shape: 'poly', outline: [[-60, 0], [-100, -30], [-100, 30]], top: 4, under: true, id: 'hall' },
      { shape: 'disc', x: -200, z: 0, r: 4.4, top: 4, under: true, id: 'lift' }, { shape: 'disc', x: -200, z: 0, r: 18, top: 1, under: true, id: 'mine_pit' }] },
  ] };
  const c = caveShapes(structures);
  assert.deepEqual(c.map((q) => `${q.site}:${q.kind}`), ['gate:path', 'gate:poly', 'cavern:poly', 'cavern:disc']);
  assert.deepEqual(c[0].points, [[0, 0], [-50, 0]]);
  assert.equal(c[0].width, 7);
  // the room, turned a quarter: its long side (9 m) now runs north-south
  const xs = c[1].points.map((q) => q[0]), zs = c[1].points.map((q) => q[1]);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 4) < 1e-9 && Math.abs(Math.max(...zs) - Math.min(...zs) - 9) < 1e-9);
  assert.equal(c[3].r, 4.4);
  assert.deepEqual(caveShapes(undefined), []);
});

// the developer's layer: two routes (one of them failed its check), a vault, and two ladders (one in a cavern)
const devList = () => [
  { id: 'ta_r01', kind: 'route', region: 'ta', purpose: 'plateau', name: 'Ta-Wahi way up', x: 197, y: 125, z: 86, h: 14.8, tiers: 2, status: 'pass', top: { x: 201, y: 140, z: 90 } },
  { id: 'ko_r02', kind: 'route', region: 'ko', purpose: 'overlook', name: 'Ko-Wahi way up', x: -400, y: 300, z: -1500, h: 9.1, tiers: 1, status: 'fail', top: { x: -398, y: 309, z: -1496 } },
  { id: 'po_v01', kind: 'vault', region: 'po', purpose: 'boulder', name: 'Po-Wahi low boulder', x: 307, y: 23, z: -1317, h: 1.3, tiers: 0, status: 'pass', top: null },
];
const devLadders = () => [
  { id: 'le_vines', x: -600, z: -300, h: 12, region: 'le', top: { x: -601, z: -301 } },
  { id: 'onu_koro:ladder0', x: -900, z: -1200, h: 6, region: 'onu', under: true },
];

test('the developer layer marks each route at its foot with the way to its top, each vault, and the ladders on their layer', () => {
  const m = devMarks(devList(), devLadders());
  assert.deepEqual(m.map((d) => `${d.id}:${d.kind}:${d.layer}`), ['ta_r01:route:surface', 'ko_r02:route:surface', 'po_v01:vault:surface',
    'le_vines:ladder:surface', 'onu_koro:ladder0:ladder:under']);
  assert.deepEqual(m[0].at, [197, 86], 'a route stands at its foot (world x, z)');
  assert.deepEqual(m[0].to, [201, 90], 'and leads to the top its last mantle stands a climber on');
  assert.equal(m[2].to, null, 'a vault leads nowhere');
  assert.equal(m[1].status, 'fail', 'the check kept');
  assert.equal(m[4].to, null, 'a ladder without its top: no way drawn');
  assert.deepEqual(devMarks(undefined), [], 'no network: nothing');
});

test('the developer legend counts each kind and how many routes and vaults passed or failed', () => {
  const c = devCounts(devMarks(devList(), devLadders()));
  assert.deepEqual(c, { route: 2, vault: 1, ladder: 2, routePass: 1, vaultPass: 1, fail: 1, unchecked: 0 });
  const unchecked = devCounts(devMarks([{ ...devList()[2], status: undefined }]));
  assert.equal(unchecked.unchecked, 1, 'a vault never checked is counted as such, not as passed');
});
