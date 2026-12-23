// ONU-KORO AND ITS TUNNELS in the built game (dist/, headless Chromium + SwiftShader): pictures from set places and
// walks on the game's own controls - through the tunnels, across the cavern, out of a mouth up onto the island and back.
//
//   node tools/onu/onushots.cjs <out-dir> [--shots] [--walk] [--only=name,...] [--size=1280x720] [--dist=<dir>]
//
// Places in Blender's metres as tools/onu/ builds them ([bx, by, bz]: z up); the game's are (bx, bz, -by). Prints one
// JSON line per picture and per walk - observations only.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const G3 = (b) => [b[0], b[2], -b[1]];
const SHOTS = [   // (0.53.0: the caves of tools/onu/plan.py)
  { name: 'the-city', player: [-30, -3, null], look: [0, 0], eye: [-39, -10, 8], target: [16, 14, 7] },
  { name: 'city-from-the-ledge', player: [30, 34, null], look: [0, 0], eye: [40, 28, 13], target: [-10, -8, 1] },
  { name: 'fountain', player: [9, -6, null], look: [0, 0], eye: [13, -9, 3.4], target: [-4, 4, 4.6] },
  { name: 'market', player: [22, -18, null], look: [34, -26], eye: [15, -13, 4.6], target: [32, -25, 1.5] },
  { name: 'dwellings', player: [34, 21, null], look: [42, 34], eye: [27, 13, 4], target: [43, 34, 5] },
  { name: 'north-gate', player: [0, 40, null], look: [0, 57], eye: [-3, 34, 4], target: [0, 57, 5.5] },
  { name: 'park-gate', player: [0, 76, null], look: [0, 60], eye: [2, 82, 3.2], target: [0, 58, 6.5] },
  { name: 'park', player: [-8, 88, null], look: [6, 104], eye: [-22, 80, 5], target: [10, 106, 4] },
  { name: 'whenua-hall', player: [-80, 12, null], look: [-100, 14], eye: [-72, 6, 8.5], target: [-104, 16, 8] },
  { name: 'ussalry', player: [-8, -76, null], look: [-14, -92], eye: [14, -78, 7], target: [-24, -94, 0] },
  { name: 'stable', player: [-30, -84, null], look: [-38, -78], eye: [-24, -90, 3.6], target: [-38, -77, 1.6] },
  { name: 'great-mine', player: [78, -62, null], look: [94, -80], eye: [80, -57, 5.4], target: [96, -84, -9] },
  { name: 'mine-foot', player: [96, -84, null], look: [88, -75], eye: [101, -87, -8.4], target: [88, -75, -5] },
  { name: 'gold-mask', player: [122, -117, null], look: [132, -120], eye: [125.6, -119.4, -9.6], target: [133, -120, -9.6] },
  { name: 'lava-pump', player: [104, 40, null], look: [118, 48], eye: [100, 37, 3.4], target: [118, 49, 0.5] },
  { name: 'cavern-of-light', player: [110, 90, null], look: [117, 98], eye: [114.6, 84, 2.2], target: [118, 99, 7] },
  { name: 'nests', player: [-124, 78, null], look: [-120, 73], eye: [-129, 71, 2.8], target: [-118, 73, 1.4] },
  { name: 'ko-bridge', player: [-146, -24, null], look: [-146, -50], eye: [-144.6, -19, 7.4], target: [-146, -46, 4.5] },
  { name: 'highway', player: [-6, -120, null], look: [6, -150], eye: [-8, -117, 2.6], target: [7, -152, 0] },
  { name: 'fork', player: [80, 8.6, null], look: [96, 10], eye: [77, 8, 2.6], target: [98, 11, 2.4] },
  { name: 'po-tunnel', player: [-2, 138, null], look: [2, 156], eye: [-1.6, 134, 3.2], target: [2, 160, 4.4] },
  { name: 'po-mouth', player: [2, 176, null], look: [2, 184], eye: [2, 169, 6.8], target: [2, 186, 7.2] },
  { name: 'player-city', player: [6, 12, null], look: [-12, 2] },
  { name: 'player-market', player: [18, -14, null], look: [30, -23] },
];
// walks: `path` [bx, by] points (the first is where he starts); `to`: the world he should end in
const WALKS = [
  { name: 'po-mouth-to-the-fountain', path: [[2, 177], [2, 156], [-3, 136], [0, 121], [-8, 117], [-21, 106], [-19, 93], [0, 82], [0, 60], [0, 32], [0, 12]], seconds: 90, stride: 10 },
  { name: 'fountain-to-whenua', path: [[-9, 1], [-40, 6], [-58, 9], [-76, 12], [-86, 13.4]], seconds: 60, stride: 10 },
  { name: 'terrace-to-the-ko-mouth', path: [[-84, 4], [-96, -4], [-108, 6], [-116, 18], [-132, 20], [-143, 2], [-146, -20], [-146, -56], [-142, -84], [-142, -95]], seconds: 90, stride: 10, to: 'matanui' },
  { name: 'map-to-the-papa-nihu-mouth', path: [[-128, 19.5], [-134, 24], [-142, 40], [-146, 66], [-150, 100], [-150, 114]], seconds: 60, stride: 10, to: 'matanui' },
  { name: 'fountain-to-the-ta-mouth', path: [[9, 1], [40, 4], [62, 6.4], [92, 9], [112, 4], [138, 0], [166, 0]], seconds: 80, stride: 10, to: 'matanui' },
  { name: 'fork-to-the-cavern-of-light', path: [[92, 10], [102, 22], [107, 33], [105, 40], [101, 50], [108, 58], [114, 66], [115, 88]], seconds: 60, stride: 10 },
  { name: 'market-to-the-mine-s-foot', path: [[26, -16], [40, -29], [56, -46], [69, -61], [76, -61.5], [84.8, -58.3], [90.3, -57.8], [95.5, -58.6], [100.2, -60.6], [104.0, -63.6], [106.9, -67.1], [108.6, -71.1], [109.3, -75.1], [108.9, -78.9], [107.7, -82.3], [105.8, -85.1], [103.4, -87.1], [100.8, -88.2], [97, -86], [104, -100], [112, -112], [122, -118]], seconds: 60, stride: 10 },
  { name: 'fountain-to-the-le-mouth', path: [[-2, -10], [-6, -42], [-8, -66], [-8, -80], [3, -92], [2, -104], [-7, -112], [-4, -128], [1, -139], [2, -150], [9, -160], [10, -176]], seconds: 90, stride: 10, to: 'matanui' },
  { name: 'up-to-the-dwellings', path: [[57.5, 6.1], [53.7, 16.1], [51.4, 17.4], [48.8, 21.5], [43.3, 27.8], [36.5, 33.3]], seconds: 30, stride: 5 },
  { name: 'out-of-the-po-mouth', path: [[2, 176], [2, 186]], seconds: 20, stride: 5, to: 'matanui' },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/onu/onushots.cjs <out-dir> [--shots] [--walk] [--only=a,b] [--size=WxH]'); process.exit(2); }
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const doShots = flags.shots || !flags.walk, doWalk = flags.walk;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async (fighter) => {
    const g = window.__game; g.manual = true;
    const ok = await g.enterWorld(fighter, null, 'onu');
    const m = g.G.map;
    return { ok, map: m.id, loadMs: g.G.onuLoadMs, stats: m.stats, place: m.place && m.place.landmark && m.place.landmark.name };
  }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }
  await page.evaluate(() => { document.getElementById('hud').style.display = 'none'; });

  if (doShots) {
    for (const s of SHOTS) {
      if (only && !only.includes(s.name)) continue;
      const info = await page.evaluate(({ s, at, look, eye, target }) => {
        const g = window.__game, G = g.G, map = G.map;
        const facing = Math.atan2(look[0] - at[0], look[2] - at[2]);
        g.travel({ x: at[0], z: at[2], facing });
        for (let i = 0; i < 24; i++) g.step(1);
        const c = g.camera, p = G.player;
        if (eye) {
          c.position.set(eye[0], eye[1], eye[2]); c.lookAt(target[0], target[1], target[2]);
          map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
        }
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        return { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], place: map.place.landmark ? map.place.landmark.name : map.place.name,
          drawn: map.stats.drawn, cellTris: map.stats.triangles, frame: g.renderStats() };
      }, { s, at: G3([s.player[0], s.player[1], 0]), look: G3([s.look[0], s.look[1], 0]), eye: s.eye ? G3(s.eye) : null, target: s.target ? G3(s.target) : null });
      await page.screenshot({ path: path.join(outDir, `${s.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
      console.log(JSON.stringify(info));
    }
  }

  if (doWalk) {
    for (const W of WALKS) {
      if (flags.every) W.every = +flags.every;            // (a finer trace: a row each so many frames)
      if (only && !only.includes(W.name)) continue;
      if (await page.evaluate(() => window.__game.G.map.id) !== 'onu') {
        await page.evaluate(async () => { await window.__game.enterWorld(window.__game.G.charId, null, 'onu'); document.getElementById('hud').style.display = 'none'; });
      }
      const pts = W.path.map((q) => G3([q[0], q[1], 0]));
      const r = await page.evaluate(async ({ W, pts }) => {
        const g = window.__game, G = g.G;
        let map = G.map, p = G.player;
        const first = pts[1] || pts[0];
        g.travel({ x: pts[0][0], z: pts[0][2], facing: Math.atan2(first[0] - pts[0][0], first[2] - pts[0][2]) });
        const rows = [];
        let k = 1, t = 0, crossed = null;
        const stride = W.stride || 5, frames = W.seconds * 60;
        for (let f = 0; f < frames; f += stride) {
          if (G.map !== map) { crossed = G.map.id; break; }
          const q = pts[Math.min(k, pts.length - 1)];
          const dx = q[0] - p.pos.x, dz = q[2] - p.pos.z, d = Math.hypot(dx, dz);
          if (d < 1.5 && k < pts.length - 1) k++;
          else if (d < 0.8 && k >= pts.length - 1 && !W.to) break;
          G.camYaw = G.camYawTarget = Math.atan2(dx, dz) + Math.PI;
          g.step(stride, { moveY: 1 });
          t += stride;
          if (t % (W.every || 60) < stride) rows.push({ t: +(t / 60).toFixed(1), k, x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(1) });
          if (G.mode === 'loading') { for (let i = 0; i < 600 && G.mode === 'loading'; i++) await new Promise((res) => setTimeout(res, 100)); crossed = G.map.id; break; }
        }
        p = G.player;
        const last = pts[pts.length - 1];
        const off = Math.hypot(last[0] - p.pos.x, last[2] - p.pos.z);
        g.renderOnly();
        return { walk: W.name, map: G.map.id, crossed, off: +off.toFixed(1), at: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], rows, picture: g.renderer.domElement.toDataURL('image/jpeg', 0.88) };
      }, { W, pts });
      const ok = W.to ? r.map === W.to : r.off < 3;
      console.log(JSON.stringify({ walk: r.walk, ok, map: r.map, crossed: r.crossed, off: r.off, at: r.at }));
      for (const row of r.rows) console.log('  ' + JSON.stringify(row));
      fs.writeFileSync(path.join(outDir, `walk-${W.name}.jpg`), Buffer.from(r.picture.split(',')[1], 'base64'));
    }
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
