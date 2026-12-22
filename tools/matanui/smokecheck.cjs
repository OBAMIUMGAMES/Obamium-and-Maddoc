// The game as a whole, smoke-tested in the built bundle (headless Chromium, the game's own harness):
//
//   horde     a horde game in the Glatorian Arena: waves come, punches land, nothing throws
//   vs        a CPU VS CPU duel: both fighters act, someone loses health, nothing throws
//   island    a run across the island with jumps: the ground under the fighter all the way, tiles streamed, the
//             longest step; then a visit to every site (what a jump across the island costs, what is drawn)
//   map       the map screen on the surface and under the ground: its layer, the player's mark, that the mark moves
//   perf      the developer performance overlay: on, it shows a reading; off, it is gone
//
//   node tools/matanui/smokecheck.cjs [--only=horde,vs,island,map,perf] [--shots=dir] [--size=640x360]
//
// Observations; a line beginning PROBLEM where something is wrong. Exit 1 if any.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const flags = {};
  for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; }
  const only = flags.only ? flags.only.split(',') : ['horde', 'vs', 'island', 'map', 'perf'];
  const [w, h] = (flags.size || '640x360').split('x').map(Number);
  if (flags.shots) fs.mkdirSync(flags.shots, { recursive: true });
  const dist = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.stack || e).slice(0, 600)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  let problems = 0;
  const problem = (text) => { problems++; console.log('PROBLEM ' + text); };
  const shot = async (name) => { if (flags.shots) await page.screenshot({ path: path.join(flags.shots, name + '.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }).catch(() => {}); };
  const section = async (name, fn) => {
    if (!only.includes(name)) return;
    const seen = errors.length;
    try { await fn(); } catch (e) { problem(`${name}: ${String(e).slice(0, 300)}`); }
    for (const e of errors.slice(seen)) problem(`${name}: ${e}`);
  };

  await section('horde', async () => {
    const r = await page.evaluate(() => {
      const g = window.__game, G = g.G;
      g.manual = true;
      g.newGame('toaku', 'glatorian'); g.skipIntro();
      let peak = 0, hits = 0;
      const hp0 = G.player.health ?? G.player.hp;
      for (let t = 0; t < 60 * 30; t += 10) {
        const e = G.enemies.find((q) => q.alive);
        if (e) { const p = G.player; p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); }
        g.step(1, { punch: t % 30 === 0, kick: t % 110 === 50, moveY: e ? 1 : 0 });
        g.step(9, { moveY: e ? 1 : 0 });
        peak = Math.max(peak, G.enemies.filter((q) => q.alive).length);
      }
      return { mode: G.mode, wave: G.wave, score: G.score, enemiesAtOnce: peak, health: [hp0, G.player.health ?? G.player.hp], map: G.map.id, openWorld: !!G.openWorld };
    });
    console.log('horde   ' + JSON.stringify(r));
    if (r.openWorld || r.map !== 'glatorian') problem('horde: not in the Glatorian Arena');
    if (!(r.wave >= 1) || r.enemiesAtOnce < 1) problem('horde: no wave came');
    if (!(r.score > 0)) problem('horde: thirty seconds of punches scored nothing');
    await shot('horde');
  });

  await section('vs', async () => {
    const r = await page.evaluate(() => {
      const g = window.__game, G = g.G;
      g.manual = true;
      g.vs.setSeed(7);
      g.vs.open(); g.vs.chooseType('cvc');                          // (CPU VS CPU, the default pairing)
      const ok = g.vs.go();
      g.vs.skip();
      const hp = (f) => f.health ?? f.hp;
      for (let i = 0; i < 12; i++) g.step(10);
      const m0 = g.vs.match, h0 = m0 ? m0.fighters.map(hp) : null, states = [new Set(), new Set()];
      for (let t = 0; t < 60 * 30; t += 10) { g.step(10); const m = g.vs.match; if (m) m.fighters.forEach((f, i) => states[i].add(f.state)); }
      const m = g.vs.match;
      return { started: ok !== false, mode: G.mode, state: g.vs.state, health: [h0, m ? m.fighters.map(hp) : null], statesSeen: states.map((s) => s.size), error: g.vs.error || null };
    });
    console.log('vs      ' + JSON.stringify(r));
    if (!r.health[0] || !r.health[1]) problem('vs: no match');
    else if (r.health[0][0] === r.health[1][0] && r.health[0][1] === r.health[1][1]) problem('vs: thirty seconds and nobody was hit');
    if (r.statesSeen.some((n) => n < 3)) problem('vs: a fighter did nothing');
    await shot('vs');
    await page.evaluate(() => { const g = window.__game; if (g.vs.active) g.vs.toMenu(); });
  });

  await section('island', async () => {
    const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
    if (!entered) { problem('island: could not be entered'); return; }
    const run = await page.evaluate(() => {
      const g = window.__game, G = g.G, map = G.map, p = G.player, ground = map.ground;
      const x0 = p.pos.x, z0 = p.pos.z, times = [];
      let under = 0, top = 0, air = 0, jumps = 0, maxTiles = 0;
      p.facing = Math.PI * 1.5;                                       // inland, west
      for (let t = 0; t < 60 * 40; t += 5) {
        const jump = t % 150 === 0;
        if (jump) jumps++;
        const t0 = performance.now();
        g.step(5, { moveY: 1, jump });
        times.push((performance.now() - t0 - G.lastRenderMs) / 5);
        const gy = ground.height(p.pos.x, p.pos.z, p.pos.y);
        if (p.pos.y < gy - 0.3) under++;
        if (p.pos.y > gy + 0.5) air++;
        top = Math.max(top, p.pos.y - gy);
        maxTiles = Math.max(maxTiles, map.tiles.group.children.length);
      }
      times.sort((a, b) => a - b);
      return { ran: +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(0), jumps, highest: +top.toFixed(2), samplesInTheAir: air, samplesUnderTheGround: under, tiles: maxTiles,
        stepMs: { median: +times[times.length >> 1].toFixed(2), worst: +times[times.length - 1].toFixed(1) }, alive: p.alive, finite: Number.isFinite(p.pos.x + p.pos.y + p.pos.z), frame: g.renderStats() };
    });
    console.log('island  run ' + JSON.stringify(run));
    if (run.samplesUnderTheGround) problem(`island: the fighter was under the ground in ${run.samplesUnderTheGround} samples`);
    if (run.ran < 60) problem('island: forty seconds forward moved him ' + run.ran + ' m');
    if (run.highest < 1) problem('island: a jump did not lift him');
    if (!run.finite || !run.alive) problem('island: the fighter did not survive a run');
    const visits = await page.evaluate(() => {
      const g = window.__game, G = g.G, map = G.map, p = G.player, out = [];
      for (const s of map.world.meta.structures.sites) {
        const t0 = performance.now();
        const ok = g.travel({ x: s.at[0], z: s.at[1], y: s.floor !== undefined ? s.floor + 0.1 : undefined, facing: 0 });
        g.step(1);
        const arrive = performance.now() - t0;
        for (let i = 0; i < 6; i++) g.step(10);
        const st = g.renderStats(), gy = map.ground.height(p.pos.x, p.pos.z, p.pos.y);
        out.push({ site: s.id, ok, arriveMs: Math.round(arrive), triangles: st.triangles, calls: st.calls, standing: Math.abs(p.pos.y - gy) < 0.4, cave: !!map.ground.caveAt(p.pos.x, p.pos.z, p.pos.y), surfaceDrawn: map.tiles.group.visible });
      }
      return out;
    });
    for (const v of visits) {
      console.log('island  at ' + JSON.stringify(v));
      if (!v.ok || !v.standing) problem(`island: at ${v.site} the fighter does not stand on the ground`);
    }
  });

  await section('map', async () => {
    if (!(await page.evaluate(() => !!(window.__game.G.map && window.__game.G.map.openWorld)))) await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
    const look = async (label, to, move) => page.evaluate(async ({ to, move }) => {
      const g = window.__game, G = g.G, map = G.map, p = G.player;
      if (to) g.travel(to);
      for (let i = 0; i < 3; i++) g.step(10);
      // (`at`: where he stood while the map was open - frames are the harness's own, so nothing moves meanwhile. The
      // mark is held against that. Since the traversal (0.25.0) he eases to a stop after a run, so he is no longer
      // where the mark showed him two steps after the map has closed (`ranOnAfterClosing`), as he was while he
      // stopped dead - which the check compared against until 0.26.4.)
      const open = async () => { await g.openMap(); await new Promise((r) => setTimeout(r, 400)); const s = g.worldMap.state(); s.at = { x: p.pos.x, z: p.pos.z }; g.closeMap(); for (let i = 0; i < 2; i++) g.step(5); return s; };
      const a = await open();
      p.facing = move; for (let i = 0; i < 30; i++) g.step(10, { moveY: 1 });
      const b = await open();
      const inside = (s) => !!s.me && s.me.here && s.me.sx >= 0 && s.me.sy >= 0 && s.me.sx <= s.viewport.w && s.me.sy <= s.viewport.h;
      return { layer: a.layer, markOnScreen: inside(a), placesDrawn: a.drawn.length, named: a.named.length, markIsAtTheFighter: !!b.me && Math.hypot(b.me.x - b.at.x, b.me.z - b.at.z) < 0.5, markOff: b.me ? +Math.hypot(b.me.x - b.at.x, b.me.z - b.at.z).toFixed(2) : null, ranOnAfterClosing: +Math.hypot(p.pos.x - b.at.x, p.pos.z - b.at.z).toFixed(2), fighterWalked: a.me && b.me ? +Math.hypot(b.me.x - a.me.x, b.me.z - a.me.z).toFixed(1) : null, mode: G.mode };
    }, { to, move });
    const sites = await page.evaluate(() => { const m = window.__game.G.map.world.meta.structures.sites; const o = m.find((q) => q.id === 'onu_koro'); return { onu: o ? [o.at[0], o.at[1], o.floor] : null }; });
    const surface = await look('surface', 'ta_beach', Math.PI * 1.5);
    console.log('map     on the surface ' + JSON.stringify(surface));
    if (surface.layer !== 'surface' || !surface.markOnScreen || !surface.markIsAtTheFighter) problem('map: on the surface the player is not marked on the surface layer where he stands');
    if (!(surface.fighterWalked > 5)) problem('map: the mark did not follow the fighter');
    if (surface.mode !== 'playing') problem('map: closing it did not return to the game');
    if (sites.onu) {        // (the island's own caverns: none since Onu-Koro became a map of its own, 0.38.0)
      const under = await look('under', { x: sites.onu[0] + 2, z: sites.onu[1] + 14, y: sites.onu[2] + 0.1, facing: 0 }, Math.PI / 2);
      console.log('map     under the ground ' + JSON.stringify(under));
      if (under.layer !== 'under' || !under.markOnScreen || !under.markIsAtTheFighter) problem('map: under the ground the map does not open on its underground layer with the player marked');
    }
    await page.evaluate(async () => { const g = window.__game; await g.openMap(); await new Promise((r) => setTimeout(r, 900)); });
    await shot('map-underground');
    await page.evaluate(() => { const g = window.__game; g.closeMap(); });
  });

  await section('perf', async () => {
    if (!(await page.evaluate(() => !!(window.__game.G.map && window.__game.G.map.openWorld)))) await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
    const r = await page.evaluate(async () => {
      const g = window.__game;
      const off0 = !document.getElementById('perf-overlay') && !g.perf.on;
      g.perf.set(true);
      g.manual = false;                                             // (the game's own frame loop: real frames)
      await new Promise((res) => setTimeout(res, 6000));
      const el = document.getElementById('perf-overlay'), text = el ? el.textContent : null;
      const remembered = (() => { try { return localStorage.getItem('bib.perf'); } catch (_) { return 'no storage'; } })();
      return { offAtFirst: off0, text, remembered, button: document.getElementById('btn-perf').textContent };
    });
    console.log('perf    ' + JSON.stringify(r));
    await shot('perf-overlay');
    const gone = await page.evaluate(() => { const g = window.__game; g.manual = true; g.perf.set(false); return !document.getElementById('perf-overlay'); });
    if (!r.offAtFirst) problem('perf: the overlay is on before anyone asked');
    // (the overlay since the performance manager: FPS, mean, p95, p99, worst, stalls, late; the CPU; the main and the
    // shadow pass. Its worst frame cannot be longer than the 6 s the game's loop ran: one that is was a gap - the time
    // the harness held the loop, or the app spent hidden - counted as a frame)
    const m = r.text && /(\d+) FPS\s+[\d.]+ ms\s+p95 \d+\s+p99 \d+\s+worst (\d+)\s+stalls \d+\s+late \d+%\nCPU [\d.]+ ms \(p95 [\d.]+\)\n\d+k tris \d+ calls\s+shadow \d+k \/ \d+/.exec(r.text);
    if (!m) problem('perf: the overlay shows no reading: ' + JSON.stringify(r.text));
    else if (+m[2] > 6000) problem(`perf: the overlay's worst frame (${m[2]} ms) is longer than the 6 s it was on: a gap counted as a frame`);
    if (!gone) problem('perf: turned off, the overlay is still there');
  });

  console.log(problems ? `${problems} problem(s)` : 'no problems');
  await browser.close();
  process.exit(problems ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
