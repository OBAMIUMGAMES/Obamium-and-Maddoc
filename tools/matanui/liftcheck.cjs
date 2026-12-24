// The lift of a village (src/js/world/lift.js, on the island: Le-Koro's), ridden by each fighter as a player would: called from the landing,
// walked into, asked, up; out over the platform's edge; back in, down; out on the ground.
//
//   node tools/matanui/liftcheck.cjs dist [--fighters=toaku,tahu,dreadnought] [--shots=<dir>]
const { chromium } = require('playwright'), path = require('path');
const A = process.argv.slice(2), flag = (n, d) => (A.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).slice(n.length + 3);
const dist = path.resolve(A.find((a) => !a.startsWith('--')) || 'dist'), shots = flag('shots', '');
(async () => {
  let bad = 0;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const F of flag('fighters', 'toaku,tahu,dreadnought').split(',')) {
    const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    p.on('pageerror', (e) => { bad++; console.log('ERROR', String(e.stack || e).slice(0, 400)); });
    await p.goto(`file://${dist}/index.html`);
    await p.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 100000 });
    const has = await p.evaluate(async (F) => {
      const g = window.__game, G = g.G; g.manual = true;
      const ok = await g.enterWorld(F, 'le_koro');
      const r = g.renderer; window.REND = r.render.bind(r); r.render = () => {};
      return ok && !!G.map.lift;
    }, F);
    if (!has) { console.log(F, 'NO LIFT, or no such fighter'); bad++; await p.close(); continue; }
    const st = () => p.evaluate(() => { const G = window.__game.G, L = G.map.lift, q = G.player.pos; return { mode: G.mode, at: L.at, y: +L.y.toFixed(2), away: +Math.hypot(q.x - L.x, q.z - L.z).toFixed(2), up: +(q.y - L.y).toFixed(2), py: +q.y.toFixed(2), hp: G.player.hp }; });
    const pic = async (n) => { if (!shots) return; await p.evaluate(() => { const g = window.__game; g.renderer.render = window.REND; g.renderOnly(); g.finishGL(); g.renderOnly(); }); await p.screenshot({ path: `${shots}/lift_${F}_${n}.jpg`, type: 'jpeg', quality: 88 }); await p.evaluate(() => { window.__game.renderer.render = () => {}; }); };
    const step = (n, i) => p.evaluate(({ n, i }) => { for (let k = 0; k < n; k += 5) window.__game.step(5, i || {}); }, { n, i });
    // the way (rad) the plaza lies from the shaft, as the map has it
    const toward = (sign) => p.evaluate((sign) => { const G = window.__game.G, L = G.map.lift, s = L.spec.eye; const P = [-213.1, 1041.9]; const dx = P[0] - L.x, dz = P[1] - L.z, d = Math.hypot(dx, dz); return { x: L.x + (dx / d) * sign, z: L.z + (dz / d) * sign, y: L.y }; }, sign);
    const walkTo = async (tx, tz, until, most = 60) => { for (let k = 0; k < most; k++) { const m = await p.evaluate(({ tx, tz }) => { const G = window.__game.G, q = G.player.pos; G.camYaw = G.camYawTarget = Math.atan2(tx - q.x, tz - q.z) + Math.PI; return { d: Math.hypot(tx - q.x, tz - q.z), mode: G.mode }; }, { tx, tz }); if (m.mode === 'paused' || m.d < (until || 0.8)) return m; await step(10, { moveY: 1 }); } return null; };
    const line = [];
    for (const [from, to] of [[1, 0], [0, 1]]) {
      const y = await p.evaluate((i) => window.__game.G.map.lift.spec.stops[i], from);
      const at = await toward(from === 0 ? 7.4 : -7.4), mid = await toward(0);
      if (from === 1) {                                              // (sent up first, so that it must be called)
        await p.evaluate((i) => { const L = window.__game.G.map.lift; L.at = i; L.place(L.spec.stops[i]); }, to);
        await p.evaluate((q) => window.__game.travel({ x: q.x, z: q.z, y: q.y, facing: 0, exact: true }), { ...at, y });
      } else await walkTo(at.x, at.z);
      await step(40); await step(560);
      let s = await st(); const came = s.at === from && Math.abs(s.y - y) < 0.05;
      await pic(`${from}_waits`);
      await walkTo(mid.x, mid.z, 0.4); await step(60);
      s = await st(); const asked = s.mode === 'paused';
      if (asked) { await pic(`${from}_asked`); await p.click(`#lift-floors button:nth-child(${to + 1})`, { force: true }); await step(120); await pic(`${from}_rides`); await step(480); }
      s = await st(); const there = s.at === to && Math.abs(s.up) < 0.3;
      const off = await toward(to === 0 ? 7.4 : -7.4); await walkTo(off.x, off.z); await step(30);
      s = await st(); const out = s.away > 5.5 && Math.abs(s.up) < 1.2;
      await pic(`${from}_out`);
      line.push(`${from ? 'up' : 'down'}: ${came ? 'comes when called' : 'DOES NOT COME'}, ${asked ? 'asks' : 'DOES NOT ASK'}, ${there ? 'arrives' : 'DOES NOT ARRIVE'}, ${out ? 'walked out of' : `NOT LEFT ${JSON.stringify(s)}`}`);
      if (!(came && asked && there && out)) bad++;
    }
    console.log(F.padEnd(12), line.join(' | '));
    await p.close();
  }
  await b.close();
  console.log(bad ? `${bad} PROBLEMS` : 'the lift carries everybody');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
