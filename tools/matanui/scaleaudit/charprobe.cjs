// Runtime character probe: rendered bounds (skinned, posed in the idle stance), collider, traversal measures
// (catch height, mantle, vault limits), and the jump apex measured by stepping the game with the jump pressed.
// node charprobe.cjs <dist-dir> <out.json>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const dist = process.argv[2], out = process.argv[3];
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 400)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const res = {};
  for (const id of ['toaku', 'tahu', 'dreadnought']) {
    const ok = await page.evaluate(async (id) => { const g = window.__game; g.manual = true; if (g.G.mode !== 'title') { g.G.mode = 'title'; } return await g.enterWorld(id, 'ta_beach'); }, id);
    if (!ok) { res[id] = { error: 'enter failed', problems }; continue; }
    // let it settle on the ground
    await page.evaluate(() => window.__game.step(90));
    const r = await page.evaluate((id) => {
      const g = window.__game, G = g.G, T = g.THREE, p = G.player, tr = p.trav;
      p.root.updateMatrixWorld(true);
      const box = new T.Box3(), tmp = new T.Box3();
      let meshes = 0;
      p.root.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        let vis = true; for (let q = o; q; q = q.parent) if (q.visible === false) vis = false;
        if (!vis) return;
        meshes++;
        if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); tmp.copy(o.boundingBox).applyMatrix4(o.matrixWorld); }
        else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); }
        box.union(tmp);
      });
      const ground = G.map.groundHeight ? G.map.groundHeight(p.pos.x, p.pos.z) : null;
      const cfg = g.CONFIG[id];
      // rotate-invariant footprint: measure facing along +z by reading the box relative to facing
      const M = tr.M;
      return {
        configHeight: cfg.height, configRadius: cfg.radius, sourceHeight: cfg.sourceHeight || null,
        rigScale: M.scale, metaHeightScaled: M.height,
        pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, facing: p.facing, ground,
        renderedBox: { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new T.Vector3()).toArray() },
        meshes,
        collider: { R: tr.R, height: cfg.height },
        prof: tr.prof,
        catch: M.catch || null, mantle: M.mantle || null, hang: M.hang || null,
        groundCfg: g.CONFIG.matanui.ground, climbCfg: { hangJump: g.CONFIG.traversal.climb.hangJump, jumpReach: g.CONFIG.traversal.climb.jumpReach, topClear: g.CONFIG.traversal.climb.topClear, surface: g.CONFIG.traversal.climb.surface },
        vaultCfg: g.CONFIG.traversal.vault, gravity: g.CONFIG.arena.gravity,
        ownJump: tr.ownJump,
      };
    }, id);
    // the standing jump: press jump once, step 1/60 s ticks, record the highest y over the start
    const jump = await page.evaluate(() => {
      const g = window.__game, p = g.G.player; const y0 = p.pos.y; let top = y0, t = 0, tTop = 0;
      g.step(1, { jump: true });
      for (let i = 0; i < 240; i++) { g.step(1, {}); t += 1 / 60; if (p.pos.y > top) { top = p.pos.y; tTop = t; } if (i > 20 && p.onGround) break; }
      return { y0, apex: top - y0, tApex: tTop };
    });
    await page.evaluate(() => window.__game.step(60));
    // double jump: second press at the first jump's apex (Toaku's thrusters); others: a second press does nothing
    const dbl = await page.evaluate((tApex) => {
      const g = window.__game, p = g.G.player; const y0 = p.pos.y; let top = y0, t = 0;
      g.step(1, { jump: true });
      const n = Math.round(tApex * 60);
      for (let i = 0; i < n; i++) { g.step(1, {}); t += 1 / 60; top = Math.max(top, p.pos.y); }
      g.step(1, { jump: true });
      for (let i = 0; i < 300; i++) { g.step(1, {}); t += 1 / 60; top = Math.max(top, p.pos.y); if (i > 20 && p.onGround) break; }
      return { y0, apex: top - y0 };
    }, jump.tApex);
    await page.evaluate(() => window.__game.step(60));
    // the running jump: run forward 1.5 s then jump
    const run = await page.evaluate(() => {
      const g = window.__game, p = g.G.player;
      for (let i = 0; i < 90; i++) g.step(1, { moveY: 1 });
      const y0 = p.pos.y, x0 = p.pos.x, z0 = p.pos.z; let top = y0, lastY = y0, maxRise = -1e9;
      const v0 = Math.hypot(p.vel.x, p.vel.z);
      g.step(1, { moveY: 1, jump: true });
      let i = 0; for (; i < 240; i++) { g.step(1, { moveY: 1 }); top = Math.max(top, p.pos.y); if (i > 20 && p.onGround) break; }
      return { y0, apex: top - y0, runSpeed: v0, dist: Math.hypot(p.pos.x - x0, p.pos.z - z0), landDy: p.pos.y - y0 };
    });
    res[id] = { ...r, jumpStanding: jump, jumpDouble: dbl, jumpRunning: run };
    await page.evaluate(() => { const g = window.__game; g.G.mode = 'title'; });
  }
  res.problems = problems;
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(Object.fromEntries(Object.entries(res).filter(([k]) => k !== 'problems').map(([k, v]) => [k, { box: v.renderedBox && v.renderedBox.size, R: v.collider && v.collider.R, catch: v.catch, j: v.jumpStanding, d: v.jumpDouble, r: v.jumpRunning, err: v.error }]))));
  console.log('problems', problems.length, problems.slice(0, 3));
  await browser.close();
})();
