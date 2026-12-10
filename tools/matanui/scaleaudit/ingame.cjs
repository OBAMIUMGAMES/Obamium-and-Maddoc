// MATA NUI scale audit - in-game pictures of the fighters beside a typical building of each village (read-only).
//
//   node tools/matanui/scaleaudit/ingame.cjs <measure.json> <views-dir> <out-dir> [village,...] > ingame.jsonl
//
// Runs the built game (dist/, headless Chromium + SwiftShader). For each village it reads the scale group that
// render_views.py chose (<views-dir>/<village>_detail.json: the dwelling nearest the village's middle, and the spots
// in front of its door) and takes three pictures from the same camera (in front of the door, 20-60 degrees off its axis, the
// angle with the fewest pieces between the camera and the figures): Toaku (the player) beside the building,
// Dreadnought beside it, and both with the villager-sized robot. The only thing added to the game's own scene is a
// ruler (a pole 10 m tall banded every metre, 6.5 m beside the group at the group's depth from the camera) and, in the third picture, a 1 m floor grid
// 24 m across round the group. Prints one JSON line per picture with the
// screen positions of the feet, heads, building and ruler (annotate_ingame.py draws the labels from them).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [measurePath, viewsDir, outDir, onlyArg] = process.argv.slice(2);
  const measure = JSON.parse(fs.readFileSync(measurePath, 'utf8'));
  const only = onlyArg ? onlyArg.split(',') : null;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(__dirname, '../../../dist');
  const island = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../assets/world/matanui/island.json'), 'utf8'));
  const villages = ['ta_koro', 'ga_koro', 'le_koro', 'po_koro', 'ko_koro', 'onu_koro'].filter((v) => !only || only.includes(v));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 400)));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const ok = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  if (!ok) { console.error('enterWorld failed', problems); process.exit(1); }
  const pieces = {};
  for (const s of island.structures.sites) pieces[s.id] = s.pieces;

  for (const vid of villages) {
    const det = JSON.parse(fs.readFileSync(path.join(viewsDir, `${vid}_detail.json`), 'utf8'));
    const rd = det.reference_dwelling, F = Object.fromEntries(det.figures.map((f) => [f.name, f]));
    const all = vid === 'onu_koro' ? [...pieces.onu_gate, ...pieces.onu_koro] : pieces[vid];
    // the camera: in front of the dwelling's door, 30 degrees off its axis, 20 m from the group, 2.5 m over the floor -
    // the figures side by side, the building behind them
    const [fx, fz] = det.group.dir, [px, pz] = det.group.right;     // the way from the dwelling to the group, and across it
    const T = F.Toaku.at, D = F.Dreadnought.at;
    const gx = (T[0] + D[0] + F.Tonua.at[0]) / 3, gz = (T[2] + D[2] + F.Tonua.at[2]) / 3;
    const mx = (rd.x + gx) / 2, mz = (rd.z + gz) / 2;
    // candidates: 20 m from the group, 20 to 60 degrees off the dwelling's door axis, either side; the one with the
    // fewest pieces standing between it and the figures (nearer the camera than the figure, even right beside him) (a piece's reach: half its solid footprint's larger side x its
    // scale; floors, rails and the cavern's shell are not in the way)
    const FLAT = new Set(['platform', 'walkway', 'rail', 'deck mat', 'ramp', 'cavern', 'mine', 'kerb', 'sanctum terrace', 'stair', 'terrace', 'temple platform', 'bridge']);
    const roleOf = {};
    for (const [vk, V] of Object.entries(measure.villages)) for (const [m, r] of Object.entries(V.models)) roleOf[m] = r;
    const solid = all.filter((p) => p !== undefined && !(p.x === rd.x && p.z === rd.z && p.m === rd.m)).map((p) => {
      const r = roleOf[p.m]; if (!r || FLAT.has(r.role)) return null;
      const k = p.s || 1, sz = r.kit_solid_size_m;
      if (sz[1] * k < 1.0) return null;
      return { x: p.x, z: p.z, r: 0.5 * Math.max(sz[0], sz[2]) * k };
    }).filter(Boolean);
    const T0 = F.Toaku.at, D0 = F.Dreadnought.at;
    const segD = (x, z, ax, az, bx, bz) => { const L2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1; const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2)); return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)); };
    const dist = 20, cand = [];
    for (const deg of [30, 20, 45, 60]) for (const side of [1, -1]) {
      const a = deg * Math.PI / 180;
      const dx = fx * Math.cos(a) + side * px * Math.sin(a), dz = fz * Math.cos(a) + side * pz * Math.sin(a);
      const cx = gx + dx * dist, cz = gz + dz * dist;
      const room = Math.min(...all.map((p) => Math.hypot(p.x - cx, p.z - cz)));
      let block = 0;
      for (const q of solid) for (const f of [T0, D0]) if (segD(q.x, q.z, cx, cz, f[0], f[2]) < q.r + 0.6 && Math.hypot(q.x - cx, q.z - cz) < Math.hypot(f[0] - cx, f[2] - cz)) { block++; break; }
      const inside = solid.some((q) => Math.hypot(q.x - cx, q.z - cz) < q.r + 1);
      cand.push({ cx, cz, room, block: block + (inside ? 100 : 0), deg, side });
    }
    // fewest pieces in the way; then the angle preferred in this order (30 degrees keeps the figures apart on screen:
    // seen more from the side, they line up behind each other); then the side with more room
    const pref = [30, 20, 45, 60];
    cand.sort((u, v) => u.block - v.block || pref.indexOf(u.deg) - pref.indexOf(v.deg) || v.room - u.room);
    const cam = cand[0];
    console.error(vid, 'camera', JSON.stringify(cand.slice(0, 3)));
    // the ruler: beside the group at the group's depth from the camera (6.5 m along the camera's right, on the side away
    // from the building), so that it reads at the figures' scale in the perspective picture
    const vd = Math.hypot(mx - cam.cx, mz - cam.cz), rX = -(mz - cam.cz) / vd, rZ = (mx - cam.cx) / vd;
    const side = rX * (gx - rd.x) + rZ * (gz - rd.z) >= 0 ? 1 : -1;
    const pole10 = [gx + side * rX * 6.5, rd.y, gz + side * rZ * 6.5];
    const floor = rd.y;
    const [kit, model] = rd.m.split('/');
    const kb = measure.kits[kit].models[model];
    const top = rd.y + kb.max_lod0[1] * (rd.s || 1);           // the building's highest point (lod0 bounds x the piece's scale)
    const grid = [gx, gz];
    for (const shot of ['toaku', 'dreadnought', 'both']) {
      const info = await page.evaluate(({ vid, shot, rd, F, cam, mx, mz, floor, pole10, top, grid }) => {
        const g = window.__game, G = g.G, map = G.map, TH = g.THREE;
        g.stage.clear();
        document.getElementById('hud').style.display = 'none';
        const T = F.Toaku.at, D = F.Dreadnought.at, V = F.Tonua.at;
        g.travel({ x: T[0], z: T[2], y: floor + 0.5, facing: 0 });
        const p = G.player;
        const face = Math.atan2(cam.cx - T[0], cam.cz - T[2]);   // the figures look toward the camera
        p.facing = face; p.sync();
        const show = { toaku: shot !== 'dreadnought', dreadnought: shot !== 'toaku', tonua: shot === 'both' };
        p.root.visible = show.toaku;
        const put = (f, at) => { f.pos.y = at[1]; f.root.position.y = at[1]; };
        let dre = null, ton = null;
        if (show.dreadnought) { dre = g.stage.figure('dreadnought', D[0], D[2], face); put(dre, [D[0], floor, D[2]]); }
        if (show.tonua) { ton = g.stage.figure('tonua', V[0], V[2], face); put(ton, [V[0], floor, V[2]]); }
        // the ruler: 10 m, banded every metre, beside the group (on the far side from the building)
        const grp = new TH.Group();
        for (let i = 0; i < 10; i++) { const m = new TH.Mesh(new TH.CylinderGeometry(0.16, 0.16, 1, 10), new TH.MeshLambertMaterial({ color: i % 2 ? 0xd01010 : 0xf2f2f2 })); m.position.y = i + 0.5; grp.add(m); }
        const rx = pole10[0], rz = pole10[2];
        grp.position.set(rx, floor, rz); g.stage.add(grp);
        if (shot === 'both') {                                   // a 1 m grid on the floor, 24 m across, round the group
          const gh = new TH.GridHelper(24, 24, 0xffe400, 0xffe400);
          gh.material.transparent = true; gh.material.opacity = 0.75; gh.material.depthWrite = false;
          gh.position.set(grid[0], floor + 0.06, grid[1]); g.stage.add(gh);
        }
        for (let i = 0; i < 20; i++) g.step(1);
        p.facing = face; p.sync();
        p.root.visible = show.toaku;
        if (dre) put(dre, [D[0], floor, D[2]]);
        if (ton) put(ton, [V[0], floor, V[2]]);
        const c = g.camera, eyeY = floor + 2.5;
        c.position.set(cam.cx, eyeY, cam.cz);
        c.lookAt(mx, floor + 3.2, mz);
        c.fov = 50; c.updateProjectionMatrix();
        map.update(0, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, true);
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        const W = window.innerWidth, H = window.innerHeight;
        const scr = (x, y, z) => { const v = new TH.Vector3(x, y, z).project(c); return [Math.round((v.x + 1) / 2 * W), Math.round((1 - v.y) / 2 * H), v.z < 1]; };
        const box = new TH.Box3();
        const fig = (f, h) => ({ feet: scr(f.root.position.x, f.root.position.y, f.root.position.z), head: scr(f.root.position.x, f.root.position.y + h, f.root.position.z),
          at: [f.root.position.x, f.root.position.y, f.root.position.z].map((v) => +v.toFixed(2)), rendered: (() => { box.setFromObject(f.root); return box.getSize(new TH.Vector3()).toArray().map((v) => +v.toFixed(2)); })() });
        return {
          vid, shot, camera: { at: [cam.cx, eyeY, cam.cz].map((v) => +v.toFixed(2)), look: [mx, floor + 3.2, mz].map((v) => +v.toFixed(2)), fov: 50, off_axis_deg: cam.deg * cam.side, occluders: cam.block },
          floor, toaku: show.toaku ? fig(p, g.CONFIG.toaku.height) : null, dreadnought: dre ? fig(dre, g.CONFIG.dreadnought.height) : null,
          tonua: ton ? fig(ton, g.CONFIG.tonua.height) : null,
          ruler: { foot: scr(rx, floor, rz), top: scr(rx, floor + 10, rz), five: scr(rx, floor + 5, rz), at: [+rx.toFixed(2), floor, +rz.toFixed(2)] },
          building: { model: rd.m, at: [rd.x, rd.y, rd.z], foot: scr(rd.x, rd.y, rd.z), top_y: +top.toFixed(2), height_m: +(top - rd.y).toFixed(2), top: scr(rd.x, top, rd.z) },
          axes: { o: scr(rx, floor, rz), east: scr(rx + 3, floor, rz), north: scr(rx, floor, rz - 3), up: scr(rx, floor + 3, rz) },
          stats: g.renderStats(),
        };
      }, { vid, shot, rd, F, cam, mx, mz, floor, pole10, top, grid });
      const file = path.join(outDir, `${vid}_ingame_${shot}.png`);
      await page.screenshot({ path: file, type: 'png', timeout: 240000 });
      info.image = path.basename(file);
      console.log(JSON.stringify(info));
    }
  }
  await page.evaluate(() => { const g = window.__game; g.stage.clear(); if (g.G.player) g.G.player.root.visible = true; });
  if (problems.length) console.log('PROBLEMS ' + JSON.stringify([...new Set(problems)].slice(0, 10)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
