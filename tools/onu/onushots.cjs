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
const SHOTS = [   // (0.56.0: the city and its caves as tools/onu/city/ lays them out; `player` third number: his height, where floors lie over one another)
  { name: 'sign-to-po-koro', player: [1, 38, null], look: [5, 46], eye: [3.7, 42.2, 2.4], target: [5, 46.1, 1.3] },
  { name: 'sign-to-ta-koro', player: [57, 10, null], look: [65, 13.7], eye: [61.2, 12, 2.6], target: [65, 13.7, 1.5] },
  { name: 'the-city', player: [-30, 6, null], look: [0, 0], eye: [-46, 26, 13], target: [10, -8, 5] },
  { name: 'suva', player: [3, 24, null], look: [0, 0], eye: [6, 27, 4.4], target: [-1, 0, 4.6] },
  { name: 'market', player: [18, -14, null], look: [30, -24], eye: [12, -9, 5.4], target: [32, -26, 1.8] },
  { name: 'gems', player: [28, 14, null], look: [35, 21], eye: [27, 12, 4.8], target: [36, 23, .4] },
  { name: 'dwellings', player: [30, 34, null], look: [42, 44], eye: [18, 24, 6.4], target: [44, 46, 5] },
  { name: 'hall', player: [0, -40, null], look: [0, -72], eye: [3, -30, 6.5], target: [0, -70, 9] },
  { name: 'name-slab', player: [-2, 30, null], look: [-8, 21], eye: [-.5, 29, 4.6], target: [-8.5, 20, .2] },
  { name: 'city-stable', player: [-52, -2, null], look: [-57, -9], eye: [-49, 2, 4.4], target: [-58, -10, 1.8] },
  { name: 'mine-gate', player: [54, -36, null], look: [66, -52], eye: [48, -32, 5.6], target: [68, -54, 4] },
  { name: 'mineway', player: [74, -60, null], look: [90, -74], eye: [70, -57, 4.4], target: [92, -76, 2.6] },
  { name: 'great-mine', player: [98, -86, null], look: [120, -102], eye: [97, -83, 6.4], target: [122, -104, -6] },
  { name: 'mine-gallery', player: [120, -83, -5], look: [104, -96], eye: [124, -82.5, -3.2], target: [103, -98, -9] },
  { name: 'mine-foot', player: [116, -112, -44], look: [124, -92], eye: [113, -112, -40], target: [126, -90, -34] },
  { name: 'park', player: [-8, 84, null], look: [6, 104], eye: [-14, 78, 6], target: [8, 106, 4] },
  { name: 'ussalry', player: [-100, 2, null], look: [-121, 12], eye: [-96, -4, 8], target: [-122, 14, 1] },
  { name: 'fork', player: [84, 8.6, null], look: [100, 12], eye: [80, 8, 3.6], target: [102, 13, 3.4] },
  { name: 'lava-mine', player: [105, 38, null], look: [118, 48], eye: [102, 33, 4.4], target: [118, 50, .6] },
  { name: 'cavern-of-light', player: [114, 80, null], look: [117, 98], eye: [113, 77, 2.8], target: [118, 99, 9] },
  { name: 'nests', player: [-128, 73, null], look: [-112, 75], eye: [-131, 72, 3.6], target: [-112, 75, 2] },
  { name: 'ko-bridge', player: [-146.5, -28, null], look: [-146, -50], eye: [-141, -26, 7], target: [-148, -48, -2] },
  { name: 'highway', player: [5, -128, null], look: [7, -150], eye: [4, -124, 5.4], target: [8, -152, -1] },
  { name: 'po-tunnel', player: [8, 158, null], look: [28, 178], eye: [4, 154, 4.6], target: [30, 180, 4] },
  { name: 'po-mouth', player: [2, 300, null], look: [4, 312], eye: [1, 294, 8], target: [4, 316, 9] },
  { name: 'warren', player: [-40, 225, null], look: [-62, 222], eye: [-36, 226, 6], target: [-64, 221, 4] },
  { name: 'grotto', player: [-214, -127, null], look: [-230, -127], eye: [-209, -128, 9], target: [-234, -128, 7] },
  { name: 'drowned', player: [-36, -238, null], look: [-54, -238], eye: [-31, -238, 3.4], target: [-58, -239, 1] },
  { name: 'cinder', player: [219, 66, null], look: [222, 84], eye: [218, 60, 5], target: [224, 88, 2.6] },
  { name: 'dead-end', player: [70, 176, null], look: [74, 168], eye: [66, 183, 3.8], target: [75, 166, 2.2] },
  { name: 'player-city', player: [6, 22, null], look: [-12, 2] },
  { name: 'player-mine', player: [120, -83, -5], look: [104, -90] },
  { name: 'player-tunnel', player: [-150, 46, null], look: [-146, 68] },
];
// walks: the ways of tools/onu/city/plan/walks.json, with a time each; `to`: the world he should end in
const WALKS = JSON.parse(fs.readFileSync(path.join(__dirname, 'city/plan/walks.json'))).map((r) => ({
  name: r.name, path: r.path, seconds: 30 + Math.round(r.long / 4), stride: 5, to: r.name.endsWith('-mouth') ? 'matanui' : undefined }));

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
        g.travel({ x: at[0], z: at[2], y: at[1] === null ? undefined : at[1], facing, exact: at[1] !== null });
        for (let i = 0; i < 24; i++) g.step(1);
        const c = g.camera, p = G.player;
        if (eye) {
          c.position.set(eye[0], eye[1], eye[2]); c.lookAt(target[0], target[1], target[2]);
          map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
        }
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        return { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], place: map.place.landmark ? map.place.landmark.name : map.place.name,
          drawn: map.stats.drawn, cellTris: map.stats.triangles, frame: g.renderStats() };
      }, { s, at: [s.player[0], s.player[2], -s.player[1]], look: G3([s.look[0], s.look[1], 0]), eye: s.eye ? G3(s.eye) : null, target: s.target ? G3(s.target) : null });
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
      const pts = W.path.map((q) => G3([q[0], q[1], q[2]]));
      const r = await page.evaluate(async ({ W, pts }) => {
        const g = window.__game, G = g.G;
        let map = G.map, p = G.player;
        const first = pts[1] || pts[0];
        g.travel({ x: pts[0][0], z: pts[0][2], y: pts[0][1] + 0.3, exact: true, facing: Math.atan2(first[0] - pts[0][0], first[2] - pts[0][2]) });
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
