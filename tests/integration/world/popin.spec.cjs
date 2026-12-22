// MATA NUI - regression check: what stands on the island never appears, vanishes or changes its level of detail at
// once (post-alpha device test, issue 1: pop-in; src/js/world/props.js).
//
//   node tests/integration/world/popin.spec.cjs [--dist=dist] [--size=585x270] [--speeds=7,14,28] [--metres=150]
//                                               [--only=name,...]
//
// Headless Chromium (SwiftShader), the game's own code driven frame by frame. Two measures:
//
// RUNS  The viewer moves in a straight line at each speed (m/s: 7 is his run, 14 and 28 sprints to come), the chase
//       camera behind him, 30 frames a second. At every frame the props alone are drawn twice FROM THE SAME CAMERA:
//       with the island as it was (A), then after the island has updated for the next frame (B). The camera has
//       not moved, so a pixel that differs between A and B is something that appeared, vanished or changed its
//       level at once: a pop. (A crossfade by distance changes nothing between A and B: the distance is the same;
//       the wind is stilled so that leaves stay where they were.)
// TURNS The viewer stands still and the camera swings round him (180 and 720 degrees a second). Each frame drawn as
//       the game draws it, from whatever the camera's wedge has filled in, is compared with the same frame drawn
//       after the near ring was filled in every direction: anything missing at the edges of the view (a shadow
//       included) differs. The whole scene is drawn: shadows fall on the ground.
//
// Each check prints one line, its scenario and expected result in plain words, PASS or FAIL, and its numbers.
// A run FAILS when one of its frames changes more than RUN_FRAME_PX pixels between A and B; a turn when one of its
// frames differs from its reference in more than TURN_FRAME_PX pixels (at 585 x 270). Exit code 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path');

// (at 585 x 270 a whole tree at 100 m covers a few hundred pixels and a boulder at 60 m a few dozen; a handful of
// pixels is the most a sub-pixel sliver of one far thing can change)
const RUN_FRAME_PX = 12;
const TURN_FRAME_PX = 12;
const RUNS = [
  { name: 'le-wahi-forest', what: "running through Le-Wahi's forest", from: [600, 760], heading: 0.41 },
  { name: 'ga-wahi-harakeke', what: "running through Ga-Wahi's harakeke toward Ga-Koro", from: [700, -380], heading: -2.475 },
  { name: 'ta-wahi-rocks', what: 'running up the rocky slope from Ta-Wahi beach', from: [1010, -60], heading: -2.2 },
];
const TURNS = [
  { name: 'turn-le-wahi', what: "swinging the camera round in Le-Wahi's forest", at: [736, 1072], facing: 0.35 },
  { name: 'turn-ta-wahi', what: 'swinging the camera round on Ta-Wahi beach', at: [936, -135], facing: -Math.PI / 2 },
];
const SWINGS = [180, 720];                        // degrees a second

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '585x270').split('x').map(Number);
  const speeds = (flags.speeds || '7,14,28').split(',').map(Number);
  const metres = Number(flags.metres || 150);
  const only = flags.only ? flags.only.split(',') : null;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  console.log(JSON.stringify({ build: dist, size: `${w}x${h}`, entered: ok }));
  if (!ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  // ---- arrange: the page's helpers (read the canvas; draw the props alone; place the chase camera) ----
  await page.evaluate(() => {
    const g = window.__game, G = g.G, map = G.map, cam = g.camera, THREE = g.THREE;
    document.getElementById('hud').style.display = 'none';
    const cv = document.querySelector('canvas'), gl = cv.getContext('webgl2');
    const read = () => { const b = new Uint8Array(cv.width * cv.height * 4); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const key = new THREE.Color(1, 0, 1);
    const others = map.group.children.filter((o) => o !== map.props.group);
    // (the hole dithered through what stands between the camera and the hero follows him, not the camera: between A and B it
    // moves on a step, and every leaf it uncovers counted as a pop)
    Object.defineProperty(map.props.uniforms.uSee.value, 'x', { get: () => 0, set() {} });
    /** The props alone over a key colour: 1 where they cover a pixel. */
    const propsMask = () => {
      const was = others.map((o) => o.visible), bg = g.scene.background, pv = G.player.root.visible;
      others.forEach((o) => { o.visible = false; });
      G.player.root.visible = false;
      g.scene.background = key;
      g.renderOnly();
      const b = read();
      others.forEach((o, i) => { o.visible = was[i]; });
      G.player.root.visible = pv;
      g.scene.background = bg;
      const m = new Uint8Array(cv.width * cv.height);
      for (let i = 0, j = 0; i < m.length; i++, j += 4) m[i] = Math.abs(b[j] - 255) + b[j + 1] + Math.abs(b[j + 2] - 255) > 24 ? 1 : 0;
      return m;
    };
    /** The chase camera: `back` m behind (x, y, z) along `yaw`, 4.6 m up, looking at his chest. */
    const chase = (x, y, z, yaw, back = 9.5) => {
      cam.position.set(x - Math.sin(yaw) * back, y + 4.6, z - Math.cos(yaw) * back);
      cam.lookAt(x, y + 2.2, z);
      cam.updateMatrixWorld();
    };
    // a camera looking straight down: the near ring fills the whole circle for it (props.js view)
    const down = new THREE.PerspectiveCamera(cam.fov, cam.aspect, cam.near, cam.far);
    // (from 50 m away first: the ring is refilled where the camera is now, not kept from a few metres back)
    const look = (x, y, z) => { down.position.set(x, y, z); down.up.set(0, 0, -1); down.lookAt(x, y - 10, z); down.updateMatrixWorld(); map.beforeRender(down); };
    const fillAll = () => { look(cam.position.x + 50, cam.position.y, cam.position.z); look(cam.position.x, cam.position.y, cam.position.z); };
    window.__pop = { read, propsMask, chase, fillAll };
  });

  const results = [];
  const report = (r) => { results.push(r); console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.scenario}  ${JSON.stringify(r.numbers)}`); };

  // ---- RUNS ----
  for (const run of RUNS) {
    if (only && !only.includes(run.name)) continue;
    for (const v of speeds) {
      const n = await page.evaluate(({ run, v, metres }) => {
        const g = window.__game, G = g.G, map = G.map, P = window.__pop, U = map.props.uniforms, cam = g.camera;
        g.stage.clear();
        // (the props are drawn here without the ground: what a hill hides from him would count as gone. Whether the hills hide
        // only what they do hide is measured with everything drawn: tools/matanui/movecheck.cjs, and the TURNS below)
        if (map.occlusion) map.occlusion.enable(false);
        g.travel({ x: run.from[0], z: run.from[1], facing: run.heading });
        for (let i = 0; i < 60; i++) g.step(1);                       // (the island settles about him, as on arrival)
        const sway = U.uSway.value;
        U.uSway.value = 0;
        const dt = 1 / 30, steps = Math.round(metres / v / dt), sx = Math.sin(run.heading), sz = Math.cos(run.heading);
        const at = (k) => { const x = run.from[0] + sx * v * dt * k, z = run.from[1] + sz * v * dt * k; return { x, y: map.ground.height(x, z), z }; };
        let p = at(0);
        map.update(dt, p); P.chase(p.x, p.y, p.z, run.heading); map.beforeRender(cam);
        const frames = [];
        let worst = { px: 0 };
        for (let k = 0; k < steps; k++) {
          const a = P.propsMask();                                    // A: the island as it is, from camera k
          const t = U.uTime.value, q = at(k + 1);
          map.update(dt, q);                                          // the island moves on to frame k + 1 ...
          P.chase(q.x, q.y, q.z, run.heading); map.beforeRender(cam);
          U.uTime.value = t;
          P.chase(p.x, p.y, p.z, run.heading);
          const b = P.propsMask();                                    // ... B: drawn again from camera k
          let appeared = 0, vanished = 0;
          for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (b[i]) appeared++; else vanished++; }
          frames.push(appeared + vanished);
          if (appeared + vanished > worst.px) worst = { px: appeared + vanished, appeared, vanished, frame: k, at: [Math.round(p.x), Math.round(p.z)] };
          P.chase(q.x, q.y, q.z, run.heading);
          p = q;
        }
        U.uSway.value = sway;
        if (map.occlusion) map.occlusion.enable(true);
        return { frames: steps, framesChanged: frames.filter((f) => f > 0).length, changedPx: frames.reduce((s, f) => s + f, 0), worst, over: frames };
      }, { run, v, metres });
      const over = n.over.filter((f) => f > RUN_FRAME_PX).length;
      delete n.over;
      report({ scenario: `${run.what} at ${v} m/s nothing pops`, pass: over === 0, numbers: { ...n, framesOverLimit: over } });
    }
  }

  // ---- TURNS ----
  for (const turn of TURNS) {
    if (only && !only.includes(turn.name)) continue;
    for (const deg of SWINGS) {
      const n = await page.evaluate(({ turn, deg }) => {
        const g = window.__game, G = g.G, map = G.map, P = window.__pop, cam = g.camera;
        g.stage.clear();
        g.travel({ x: turn.at[0], z: turn.at[1], facing: turn.facing });
        for (let i = 0; i < 60; i++) g.step(1);
        const p = G.player.pos, dt = 1 / 30, steps = Math.round(360 / deg / dt), yaw0 = turn.facing;
        // act: as the game draws it - the camera swings, each frame's view() refills when it must
        const drawn = [];
        for (let k = 0; k < steps; k++) {
          P.chase(p.x, p.y, p.z, yaw0 + (deg * Math.PI / 180) * dt * k);
          g.renderOnly();
          drawn.push(P.read());
        }
        // the reference: the same frames, the near ring filled in every direction first
        const frames = [];
        let worst = { px: 0 };
        for (let k = 0; k < steps; k++) {
          P.chase(p.x, p.y, p.z, yaw0 + (deg * Math.PI / 180) * dt * k);
          P.fillAll();
          g.renderOnly();
          const ref = P.read(), a = drawn[k];
          let px = 0;
          for (let i = 0; i < ref.length; i += 4) if (Math.abs(ref[i] - a[i]) + Math.abs(ref[i + 1] - a[i + 1]) + Math.abs(ref[i + 2] - a[i + 2]) > 24) px++;
          frames.push(px);
          if (px > worst.px) worst = { px, frame: k, yawDeg: Math.round((deg * dt * k) % 360) };
        }
        return { frames: steps, framesDiffering: frames.filter((f) => f > 0).length, differingPx: frames.reduce((s, f) => s + f, 0), worst, over: frames };
      }, { turn, deg });
      const over = n.over.filter((f) => f > TURN_FRAME_PX).length;
      delete n.over;
      report({ scenario: `${turn.what} at ${deg} degrees a second nothing is missing at the edges`, pass: over === 0, numbers: { ...n, framesOverLimit: over } });
    }
  }

  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  const failed = results.filter((r) => !r.pass).length;
  console.log(`${results.length - failed} passed, ${failed} failed`);
  await browser.close();
  process.exit(failed || problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
