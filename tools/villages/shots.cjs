// IMPORTED VILLAGES - pictures of one in the built game (dist/, headless Chromium + SwiftShader) from the places its
// config lists (tools/villages/<id>.json `shots`), given in the village model's own frame, so that a village moved
// or turned by its placement is still found. Prints one JSON line per picture: where the fighter and the camera were,
// what the village drew (cells, levels, triangles) and the frame's totals. Observations only: SwiftShader's timings
// compare builds; they are no phone's.
//
//   node tools/villages/shots.cjs <out-dir> [--village=ta_koro] [--only=name,...] [--size=1280x720] [--dist=<build>]
//                                 [--fighter=toaku] [--hour=<h>] [--prefix=<name>] [--again=<s>] [--frames=<n>]
//
// --again: a second picture of each shot <s> seconds of the island's clock later, from the same camera (`-b` after its
// name): what moves (lava, fire, smoke) has moved, what stands has not. With --frames=<n> (n > 1): n more pictures,
// each <s> seconds after the last (`-f01` ... after its name), the frames of a clip.
//
// A shot (metres in the model's frame: x, z across, y up from the model's 0; the config's `place` puts it in the world):
//   player [x, z]           where the fighter is put (on the highest ground he could stand on there; `ground: true`:
//                           the island's ground under everything)
//   look [x, z]             what he faces (default: the model's middle)
//   eye [x, y, z], target [x, y, z]   the camera (absent: the game's chase camera behind the fighter)
//   eyeWorld / targetWorld  the same in world metres (a camera off the village: the beach the bridge leads to)
//   figures                 Dreadnought and the villager-sized robot beside the fighter (the scale)
//   far                     metres the haze is pushed back to; lens: the camera's angle (degrees); hour: the clock
//   dev                     the developer's collision view on (src/js/world/collisionView.js)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const flags = {};
  const pos = process.argv.slice(2).filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/villages/shots.cjs <out-dir> [--village=ta_koro] [--only=name,...] [--size=WxH] [--dist=<build>] [--fighter=toaku] [--hour=h]'); process.exit(2); }
  const id = flags.village || 'ta_koro';
  const conf = JSON.parse(fs.readFileSync(path.resolve(__dirname, `${id}.json`), 'utf8'));
  const only = flags.only ? flags.only.split(',') : null;
  const shots = (conf.shots || []).filter((s) => !only || only.includes(s.name));
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async (fighter) => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld(fighter, 'ta_beach'), loadMs: g.G.worldLoadMs }; }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  // the village's frame in the page
  const found = await page.evaluate((id) => {
    const g = window.__game, map = g.G.map, v = (map.villages || []).find((q) => q.id === id);
    if (!v) return false;
    const P = v.meta.place, c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    window.__village = {
      v, P,
      world: (x, z) => [P.at[0] + x * c + z * s, P.at[1] - x * s + z * c],
      model: (x, z) => { const dx = x - P.at[0], dz = z - P.at[1]; return [dx * c - dz * s, dx * s + dz * c]; },
    };
    document.getElementById('hud').style.display = 'none';
    return true;
  }, id);
  if (!found) { console.log(JSON.stringify({ error: `no village ${id} in the build` })); await browser.close(); process.exit(1); }

  for (const shot of shots) {
    const info = await page.evaluate(({ s, hour }) => {
      const g = window.__game, G = g.G, map = G.map, V = window.__village, P = V.P;
      g.stage.clear();
      if (map.sky && (s.hour ?? hour) !== undefined) map.sky.setHour(+(s.hour ?? hour), true);
      const base = V.world(...(s.player || [0, 0])), look = V.world(...(s.look || [0, 0]));
      const facing = Math.atan2(look[0] - base[0], look[1] - base[1]);
      g.travel({ x: base[0], z: base[1], y: s.ground ? -Infinity : Infinity, facing });
      const p = G.player;
      if (s.ground) { p.pos.y = map.ground.terrain(base[0], base[1]); p.sync(); }
      if (s.figures) {
        const fx = Math.cos(facing), fz = -Math.sin(facing);            // (to his right)
        g.stage.figure('dreadnought', p.pos.x - fx * 5.0, p.pos.z - fz * 5.0, facing);
        g.stage.figure('tonua', p.pos.x + fx * 3.6, p.pos.z + fz * 3.6, facing);
      }
      if (s.dev !== undefined) g.collisionView.set(!!s.dev);
      for (let i = 0; i < 24; i++) g.step(1);
      const c = g.camera;
      c.fov = s.lens || 60; c.updateProjectionMatrix();
      const toWorld = (q, isWorld) => { if (isWorld) return q.slice(); const [x, z] = V.world(q[0], q[2]); return [x, P.y + q[1], z]; };
      if (s.eye || s.eyeWorld) {
        const e = toWorld(s.eye || s.eyeWorld, !!s.eyeWorld), t = toWorld(s.target || s.targetWorld || [0, 0, 0], !!s.targetWorld);
        e[1] = Math.max(e[1], map.ground.terrain(e[0], e[2]) + 1.5);    // (never under the island's ground)
        c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]);
        map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
      }
      if (s.far) map.atmosphere.fog.far = s.far;
      g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      const st = V.v.stats, m = V.model(p.pos.x, p.pos.z);
      return {
        name: s.name,
        player: { world: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], model: [+m[0].toFixed(1), +(p.pos.y - P.y).toFixed(2), +m[1].toFixed(1)] },
        camera: [+c.position.x.toFixed(1), +c.position.y.toFixed(1), +c.position.z.toFixed(1)],
        hour: map.sky ? +map.sky.hour.toFixed(1) : null,
        village: { drawn: st.drawn, triangles: st.triangles, levels: V.v.cells.map((q) => q.level).join('') },
        frame: g.renderStats(),
      };
    }, { s: shot, hour: flags.hour });
    const file = path.join(outDir, `${flags.prefix || id}-${shot.name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 90, timeout: 240000 });
    console.log(JSON.stringify(info));
    const frames = Math.max(1, Math.floor(+flags.frames || 1));
    for (let f = 1; flags.again && f <= frames; f++) {
      // the island's clock on by --again seconds, the camera kept where it is
      await page.evaluate((dt) => {
        const g = window.__game, c = g.camera, map = g.G.map;
        map.update(dt, { x: c.position.x, y: g.G.player.pos.y, z: c.position.z }, true);
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
      }, +flags.again);
      const tag = frames > 1 ? `-f${String(f).padStart(2, '0')}` : '-b';
      await page.screenshot({ path: file.replace(/\.jpg$/, `${tag}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
    }
  }
  if (problems.length) console.log(JSON.stringify({ problems }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
