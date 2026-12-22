// MATA NUI - the free camera: an invisible eye that goes anywhere on the island and takes a picture, the fighter hidden.
// For looking at what was built (a village, a landmark) from where it reads best - over the roofs, in a gateway, from a
// cliff - with no fighter in the frame and no walk to get there (headless Chromium, SwiftShader: the pictures are true,
// any time is a desktop CPU's, never a phone's).
//
//   node tools/matanui/freecam.cjs --dist=<dist folder> --out=<folder> --shots=<shots.json> [--size=1280x720]
//        [--hour=14.8] [--quality=85] [--settle=10] [--wait=4000] [--only=name,...] [--profile] [--fast]
//   --fast     a preview to look at while working: 640x360, the sun's shadow pass off (__game.devPreview). Final
//              pictures are taken without it. Development only: the game itself is not changed by it
//   --wait     at most this long (ms) for what streams in round a picture's place to stop arriving
//   --profile  print where the time goes: the browser's launch, the game's load, entering the world, and per picture
//              the fighter's placing, the settling ticks, the updates and draws, the picture's encoding (ms)
//
// shots.json: a list of cameras, each one of
//   { "name": "po-gate", "cam": [x, y, z], "look": [x, y, z] }                  world points (m); a y left null is the
//                                                                                 ground's there, plus `up` (default 1.7)
//   { "name": "po-over", "target": [x, z], "az": 30, "el": 25, "dist": 120 }     round a point: azimuth (deg, 0 = from +z,
//                                                                                 90 = from +x), elevation (deg), distance
//                                                                                 (m), looking at the ground at the point
//                                                                                 (+ `lift` m)
// The fighter is set down at the point looked at (the island streams in and its ground is made there), hidden, and
// the island is brought up to date round the camera itself (its levels of detail are the camera's), then drawn.
// Writes <out>/<name>.jpg and prints a line per picture (triangles, draw calls). Observations only: it judges nothing.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v === undefined ? true : v]; }));
const dist = path.resolve(flags.dist || 'dist');
const out = path.resolve(flags.out || 'freecam');
const fast = !!flags.fast;
const [w, h] = String(flags.size || (fast ? '640x360' : '1280x720')).split('x').map(Number);
const quality = Number(flags.quality || 85);
const hour = flags.hour !== undefined ? Number(flags.hour) : 14.8;
const settle = Number(flags.settle ?? 10);
const waitMax = Number(flags.wait ?? 4000);
const only = flags.only ? String(flags.only).split(',') : null;
const profile = !!flags.profile;
const T0 = Date.now(), lap = (() => { let t = Date.now(); return () => { const n = Date.now(), d = n - t; t = n; return d; }; })();
const prof = {};
const shots = JSON.parse(fs.readFileSync(path.resolve(flags.shots), 'utf8')).filter((s) => !only || only.includes(s.name));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  lap();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 800)}`));
  prof.launch = lap();
  await page.goto('file://' + dist + '/index.html' + (flags.class ? `?class=${flags.class}` : ''));   // (--class=low|mid|high: as that device draws it)
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  prof.load = lap();
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  if (!ok) { console.log('could not enter the world\n' + problems.join('\n')); await browser.close(); process.exit(1); }
  prof.enter = lap();
  await page.evaluate((fast) => { document.getElementById('hud').style.display = 'none'; if (fast) window.__game.devPreview({ shadows: false }); }, fast);
  if (profile) console.log(JSON.stringify({ profile: 'start', ...prof }));

  for (const s of shots) {
    // 1. the fighter set down at what is looked at, the island built round the eye at once (map.update's snap)
    const placed = await page.evaluate(({ s, hour, settle }) => {
      const pt = {}, now = () => performance.now();
      let t = now();
      const mark = (k) => { const n = now(); pt[k] = Math.round(n - t); t = n; };
      const g = window.__game, G = g.G, map = G.map, cam = g.camera, deg = Math.PI / 180;
      if (map.sky && map.sky.setHour) map.sky.setHour(hour, true);
      const ground = (x, z) => map.ground.terrain(x, z);
      let eye, at;
      if (s.target) {
        const [tx, tz] = s.target, ty = (s.target[2] ?? ground(tx, tz)) + (s.lift || 0);
        const ce = Math.cos(s.el * deg);
        at = [tx, ty, tz];
        eye = [tx + Math.sin(s.az * deg) * ce * s.dist, ty + Math.sin(s.el * deg) * s.dist, tz + Math.cos(s.az * deg) * ce * s.dist];
      } else {
        const fill = (p) => [p[0], p[1] == null ? ground(p[0], p[2]) + (s.up ?? 1.7) : p[1], p[2]];
        eye = fill(s.cam); at = fill(s.look);
      }
      g.stage.clear();
      if (!g.travel({ x: at[0], z: at[2], facing: 0 })) return { shot: s.name, error: 'no ground at the point looked at' };
      mark('travel');
      for (let i = 0; i < settle; i++) g.step(1);
      mark('settle');
      G.player.root.visible = false;
      cam.position.set(eye[0], eye[1], eye[2]);
      cam.lookAt(at[0], at[1], at[2]);
      cam.updateMatrixWorld();
      map.update(0, { x: eye[0], y: eye[1], z: eye[2] }, true);
      mark('build');
      window.__fcEye = eye;
      return { shot: s.name, ms: pt, eye, at };
    }, { s, hour, settle });
    if (placed.error) { console.log(JSON.stringify(placed)); continue; }
    // 2. ready: nothing more streaming in (the page's resource count still for 3 looks, 250 ms apart), at most --wait
    let t1 = Date.now(), still = 0, last = -1;
    while (Date.now() - t1 < waitMax && still < 3) {
      await page.waitForTimeout(250);
      const n = await page.evaluate(() => { const e = window.__fcEye; window.__game.G.map.update(0, { x: e[0], y: e[1], z: e[2] }, true); return performance.getEntriesByType('resource').length; });
      still = n === last ? still + 1 : 0; last = n;
    }
    placed.ms.ready = Date.now() - t1;
    // 3. drawn once, read back (the read is where a GPU-less machine draws what was asked)
    const r = await page.evaluate(({ quality }) => {
      const now = () => performance.now(), g = window.__game, G = g.G;
      let t = now();
      g.renderOnly();
      const info = g.renderStats();
      const url = document.querySelector('canvas').toDataURL('image/jpeg', quality / 100);
      const draw = Math.round(now() - t);
      G.player.root.visible = true;
      return { url, draw, triangles: info.triangles, calls: info.calls };
    }, { quality });
    Object.assign(r, { shot: placed.shot, ms: { ...placed.ms, draw: r.draw }, camera: placed.eye.map((v) => +v.toFixed(1)), look: placed.at.map((v) => +v.toFixed(1)) });
    delete r.draw;
    r.ms && (r.ms.total = lap());
    if (!profile) delete r.ms;
    if (r.url) fs.writeFileSync(path.join(out, `${r.shot}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
    delete r.url;
    console.log(JSON.stringify(r));
  }
  if (problems.length) console.log('problems:\n' + problems.slice(0, 20).join('\n'));
  await browser.close();
  if (profile) console.log(JSON.stringify({ profile: 'end', totalMs: Date.now() - T0 }));
})();
