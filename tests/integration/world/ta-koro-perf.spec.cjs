// THE TA-KORO PERFORMANCE REGRESSION, in the built game (the owner's brief "CRITICAL PERFORMANCE REGRESSION - TA-KORO
// INTEGRATION"; production/perf-regression/; src/js/perf/resolution.js, qualityLadder.js, benchmark.js, main.js).
//
//   node tests/integration/world/ta-koro-perf.spec.cjs [--dist=dist] [--size=1316x823] [--dpr=1.75] [--lab[=full]]
//        [--labmeasure=s] [--labsettle=s]
//
// Headless Chromium (SwiftShader) at the Galaxy Tab S9 FE's screen as the owner's report gives it (1316 x 823 CSS px;
// 1.75 device pixels to one). Nothing here judges a frame time: SwiftShader's milliseconds are not a tablet's. In order:
//   buffer   at full quality the drawing buffer holds no more pixels than the configured budget, has the screen's shape
//            and is not the 1974 x 1234 (2.44 MP) 0.31.0 drew on this screen
//   rungs    each of the ladder's three resolution rungs makes the drawing buffer itself smaller - its width and height
//            in pixels, read from the canvas - to 72 %, 52 % and 36 % of the full-quality pixels, and no smaller than
//            the configured floor; the canvas's size on the page (CSS px) and the HUD's do not change
//   overlay  the PERF overlay's buffer line reports the buffer as the canvas holds it, at every rung
//   order    where fast travel puts him at Ta-Koro, every opaque mesh of the village is drawn before any of the
//            terrain's (three's render list as drawn); with the villages' order off (the lab's 'villageorder') the
//            terrain is drawn first, as 0.31.0 drew - the check can see the fault it guards against. The props are
//            drawn before the terrain, but for their rocks (stone and scanned rock), drawn after all of it. The
//            benchmark's and the lab's switches: 'order' turns all of the order off (three's own: the grass's, props',
//            rocks' and villages'), 'villageorder' the villages' alone, and each puts it back
//   lab      (--lab; minutes) the Ta-Koro lab, shortened (two stops, short views), runs to its end in the game's own
//            frame loop; its report has a block for each stop with a row for each of its switches, and afterwards
//            everything it changed is as it was. --lab=full: the whole lab as configured (four stops; each view drawn
//            --labmeasure s after --labsettle s, the configured times if not given), for its report's numbers
// Each check prints one line: its scenario and expected result in plain words, PASS or FAIL, and its numbers.
// Exit code 1 on any FAIL.
const { chromium } = require('playwright');
const path = require('path');

const RUNG_SHARE = [0.72, 0.52, 0.36];        // the pixels at each resolution rung, of the full-quality buffer's
const SHARE_SLACK = 0.03;                     // whole pixels round each side down: within 3 points
const OLD_FULL = 1974 * 1234;                 // what 0.31.0 drew at full quality on this screen (1.5 px a CSS px)

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1316x823').split('x').map(Number);
  const dpr = Number(flags.dpr || 1.75);
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  let failed = 0, passed = 0;
  const check = (name, ok, numbers) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(numbers)}`); if (ok) passed++; else failed++; };

  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return g.enterWorld('toaku', 'ta_beach'); });
  if (!entered) { console.log('FAIL  the island opens  {}'); await browser.close(); process.exit(1); }

  // ---- buffer, rungs, overlay ----
  const res = await page.evaluate(() => {
    const g = window.__game, R = g.renderer, c = R.domElement, P = g.perfManager, cfg = g.CONFIG.perf;
    const css = () => { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    const hud = () => { const e = document.getElementById('hud'); const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    // the overlay's text as it would be shown now (set: its window cleared and its text due at the next frame)
    const overlay = () => { g.perf.set(true); g.perf.drew(R.info.render, P.shadowInfo); g.perf.frame(16, 4, false); const e = document.getElementById('perf-overlay'); return e ? e.textContent : ''; };
    const out = { budget: (cfg.resolution || {}).budget, minHeight: (cfg.resolution || {}).minHeight, rungs: [], canApply: typeof P.applyLevels === 'function' };
    // (the buffer as the game set it at full quality when it started: the ladder at level 0)
    out.full = { w: c.width, h: c.height, css: css(), hud: hud(), scale: P.levels.scale };
    if (!out.canApply) return out;                     // (a build before the fix: its ladder cannot be stepped from here)
    P.pm.ladder.level = 0; P.applyLevels();
    // the ground's anisotropic filtering as the GPU holds it (read back: the ladder sets it on the texture object)
    const gl = R.getContext(), ext = R.extensions.get('EXT_texture_filter_anisotropic');
    const tl = g.G.map && g.G.map.material && g.G.map.material.userData.uniforms.tLayers && g.G.map.material.userData.uniforms.tLayers.value;
    const groundAniso = () => {
      if (!ext || !tl || !R.properties.get(tl).__webglTexture) return null;
      const target = tl.isDataArrayTexture || tl.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      R.state.bindTexture(target, R.properties.get(tl).__webglTexture);
      return gl.getTexParameter(target, ext.TEXTURE_MAX_ANISOTROPY_EXT);
    };
    out.aniso = [{ level: 0, ground: groundAniso(), cap: P.levels.aniso, shader: P.levels.shader }];
    // the ladder's levels: the resolution rungs are the levels at which `scale` changes
    let last = 1;
    for (let level = 1; level <= P.pm.ladder.top; level++) {
      P.pm.ladder.level = level; P.applyLevels();
      out.aniso.push({ level, ground: groundAniso(), cap: P.levels.aniso, shader: P.levels.shader });
      if (Math.abs(P.levels.scale - last) > 1e-6) { last = P.levels.scale; out.rungs.push({ level, scale: last, w: c.width, h: c.height, css: css(), hud: hud(), text: overlay() }); }
    }
    P.pm.ladder.level = 0; P.applyLevels();
    g.perf.set(false);
    out.back = { w: c.width, h: c.height, aniso: groundAniso() };
    return out;
  });
  const fullPx = res.full.w * res.full.h, aspect = res.full.w / res.full.h;
  if (!res.budget) res.budget = 0.66;                 // (a build before the fix has no resolution budget: the fix's)
  check('at full quality the drawing buffer holds no more than the budget and keeps the screen\'s shape', fullPx <= res.budget * 1e6 * 1.01 && fullPx >= res.budget * 1e6 * 0.9 && Math.abs(aspect - w / h) / (w / h) < 0.01 && fullPx < OLD_FULL / 3,
    { buffer: `${res.full.w}x${res.full.h}`, mp: +(fullPx / 1e6).toFixed(3), budget: res.budget, was: '1974x1234 (2.44 MP)' });
  check('the ladder has three resolution rungs', res.rungs.length === 3, { rungs: res.rungs.map((r) => `level ${r.level} x${r.scale}`), canApply: res.canApply });
  res.rungs.forEach((r, k) => {
    const share = (r.w * r.h) / fullPx;
    check(`resolution rung ${k + 1} (level ${r.level}) draws ${Math.round(RUNG_SHARE[k] * 100)} % of the full-quality pixels into a smaller buffer; the page's canvas and HUD keep their size`,
      Math.abs(share - RUNG_SHARE[k]) <= SHARE_SLACK && r.h >= Math.min(res.full.h, res.minHeight) && r.css[0] === res.full.css[0] && r.css[1] === res.full.css[1] && r.hud[0] === res.full.hud[0] && r.hud[1] === res.full.hud[1],
      { buffer: `${r.w}x${r.h}`, share: +share.toFixed(3), css: r.css.join('x'), hud: r.hud.join('x') });
    check(`the PERF overlay reports rung ${k + 1}'s buffer as the canvas holds it`, r.text.includes(`${r.w}x${r.h}`), { wants: `${r.w}x${r.h}`, overlay: r.text.split('\n').find((l) => /\d+x\d+/.test(l)) || r.text.slice(0, 120) });
  });
  if (res.canApply) check('back at level 0 the buffer is the full-quality one again', res.back.w === res.full.w && res.back.h === res.full.h, res.back);
  // the shader rung's filtering cap (CONFIG.perf.levels.aniso), on the ground's texture as the GPU holds it
  if (res.canApply) {                               // (a build with the fix's ladder but no cap fails it: nothing is capped)
    const full = res.aniso[0].ground, capped = res.aniso.filter((a) => a.cap > 0);
    const right = (a) => a.ground === (a.cap > 0 ? Math.min(full, a.cap) : full) && (a.cap > 0) === (a.shader < 1);
    check('the shader rung caps the ground\'s anisotropic filtering on the GPU (read back) and the rungs before it keep it; back at level 0 it is as uploaded',
      full > 2 && capped.length > 0 && res.aniso.every(right) && res.back.aniso === full,
      { levels: res.aniso.map((a) => `${a.level}:${a.ground}${a.cap ? '/cap' + a.cap : ''}`).join(' '), back: res.back.aniso });
  }

  // ---- a texture uploaded while the cap is in force takes it too (perf/anisoCap.js, held where three sets it) ----
  // (a fighter's texture cloned and drawn on him for one frame: three uploads it at its own anisotropy, 4 x)
  const late = await page.evaluate(() => {
    const g = window.__game, R = g.renderer, P = g.perfManager, gl = R.getContext(), ext = R.extensions.get('EXT_texture_filter_anisotropic');
    if (!ext || typeof P.applyLevels !== 'function') return null;
    let mesh = null;
    g.G.player.root.traverse((o) => { if (!mesh && o.isMesh && o.material && !Array.isArray(o.material) && o.material.map && o.material.map.anisotropy > 2) mesh = o; });
    if (!mesh) return { mesh: false };
    const read = (t) => { R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(t).__webglTexture); return gl.getTexParameter(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT); };
    const mat0 = mesh.material, mat = mat0.clone();
    mat.map = mat0.map.clone(); mat.map.needsUpdate = true;
    let level = 0;
    for (let k = 1; k <= P.pm.ladder.top && !level; k++) { P.pm.ladder.level = k; P.pm.levels(P.levels); if (P.levels.aniso > 0) level = k; }
    P.pm.ladder.level = level; P.applyLevels();
    mesh.material = mat;
    g.step(1);
    const out = { mesh: true, level, cap: P.levels.aniso, made: mat.map.anisotropy, uploaded: !!R.properties.get(mat.map).__webglTexture };
    out.capped = out.uploaded ? read(mat.map) : null;
    P.pm.ladder.level = 0; P.applyLevels();
    out.back = out.uploaded ? read(mat.map) : null;
    mesh.material = mat0; mat.map.dispose(); mat.dispose();
    g.step(1);
    return out;
  });
  if (late) check('a texture uploaded while the shader rung\'s cap is in force takes it too; back at full quality it has its own again',
    late.mesh && late.level > 0 && late.uploaded && late.capped === Math.min(late.made, late.cap) && late.back === late.made, late);

  // ---- order ----
  const order = await page.evaluate(() => {
    const g = window.__game, G = g.G, map = G.map, R = g.renderer, scene = g.scene;
    const arrive = g.CONFIG.matanui.travel.places.find((p) => p.id === 'ta_koro');
    g.travel({ x: arrive.arrive[0], z: arrive.arrive[1], facing: arrive.facing });
    g.step(30);
    const under = (o, root) => { for (let q = o; q; q = q.parent) if (q === root) return true; return false; };
    // (the props' rocks: their instanced meshes of stone and scanned rock, by the name props.js gives them; told apart
    // by name, not by where they hang, so a build that draws them before the terrain is seen doing it)
    const isRock = (o) => !!o.isInstancedMesh && /:(stone|scan)$/.test(o.name || '');
    const look = () => {
      g.renderOnly();
      const list = R.renderLists.get(scene, 0).opaque;
      const v = map.villages[0].group, t = map.tiles.group, p = map.props && map.props.group;
      let lastVillage = -1, firstTerrain = -1, lastTerrain = -1, lastProps = -1, firstRock = -1, nv = 0, nt = 0, np = 0, nested = 0, nr = 0;
      list.forEach((it, i) => {
        if (!it.object) return;
        if (under(it.object, v)) { lastVillage = i; nv++; } else if (under(it.object, t)) { if (firstTerrain < 0) firstTerrain = i; lastTerrain = i; nt++; }
        else if (p && under(it.object, p) && isRock(it.object)) { if (firstRock < 0) firstRock = i; nr++; }
        else if (p && under(it.object, p)) { lastProps = i; np++; if (it.object.parent !== p) nested++; }
      });
      return { lastVillage, firstTerrain, lastTerrain, lastProps, firstRock, village: nv, terrain: nt, props: np, nestedProps: nested, rocks: nr, items: list.length };
    };
    // (a props block of plain and leaves is a Group of its own: three draws what it holds by that Group's renderOrder;
    // the rocks' group is not one of these: it stays at the terrain's 0, and its meshes carry the rocks' own order)
    const groups = [];
    if (map.props) map.props.group.traverse((c) => { if (c !== map.props.group && c !== map.props.rocks && c.isGroup) groups.push(c.renderOrder); });
    const on = look();
    map.setDrawOrder(false, ['villages']);
    const off = look();
    map.setDrawOrder(true);
    return { on, off, groups: { n: groups.length, wrong: groups.filter((r) => r !== g.CONFIG.matanui.drawOrder.props).length } };
  });
  check('at Ta-Koro\'s arrival every opaque mesh of the village is drawn before any of the terrain\'s', order.on.village > 0 && order.on.terrain > 0 && order.on.lastVillage < order.on.firstTerrain, order.on);
  check('every props block of plain and leaves (a Group of its own) takes the props\' draw order', order.groups.n > 0 && order.groups.wrong === 0, order.groups);
  check('every opaque props mesh but the rocks, a block\'s plain and leaves too, is drawn before any of the terrain\'s', order.on.props > 0 && order.on.nestedProps > 0 && order.on.lastProps < order.on.firstTerrain, order.on);
  check('the props\' rocks are drawn after all of the terrain (their buried and hidden faces fail the depth test instead of being shaded)', order.on.rocks > 0 && order.on.firstRock > order.on.lastTerrain, order.on);
  check('with the villages\' order off the terrain is drawn first, as 0.31.0 drew (the check sees the fault); the props\' order stays', order.off.village > 0 && order.off.lastVillage > order.off.firstTerrain && order.off.lastProps < order.off.firstTerrain, order.off);
  // the A/B switches (main.js benchHost.ab, the benchmark's and the lab's): 'order' is the BENCHMARK's at the Naho
  // meadow, where no village stands - all of the order off; 'villageorder' the lab's, the villages' alone
  const views = await page.evaluate(() => {
    const g = window.__game, map = g.G.map, H = g.perfManager.benchHost, O = g.CONFIG.matanui.drawOrder;
    const villageMeshes = [];
    for (const v of map.villages) v.group.traverse((m) => { if (m.isMesh && m.material && !m.material.transparent) villageMeshes.push(m); });
    // (the rocks' order is their meshes' own renderOrder: all alike, or 'mixed')
    const rockMeshes = [];
    if (map.props) map.props.group.traverse((m) => { if (m.isInstancedMesh && /:(stone|scan)$/.test(m.name || '')) rockMeshes.push(m); });
    const state = () => ({
      cover: map.cover ? map.cover.group.renderOrder : null,
      props: map.props ? map.props.group.renderOrder : null,
      rocks: !rockMeshes.length ? null : rockMeshes.every((m) => m.renderOrder === rockMeshes[0].renderOrder) ? rockMeshes[0].renderOrder : 'mixed',
      village: villageMeshes.every((m) => m.renderOrder === O.villages) ? 'on' : villageMeshes.every((m) => m.renderOrder === 0) ? 'off' : 'mixed',
    });
    const r = { want: { cover: O.cover, props: O.props, rocks: O.rocks, villages: O.villages }, base: state() };
    r.orderTaken = H.ab('order', true); r.order = state(); H.ab('order', false); r.orderBack = state();
    r.villageTaken = H.ab('villageorder', true); r.villageorder = state(); H.ab('villageorder', false); r.villageBack = state();
    return r;
  });
  const asWanted = (s) => s.village === 'on' && (s.props === null || s.props === views.want.props) && (s.rocks === null || s.rocks === views.want.rocks) && (s.cover === null || s.cover === views.want.cover);
  check('the benchmark\'s \'order\' switch draws in three\'s own order: the grass\'s, the props\', the rocks\' and the villages\' order all off', views.orderTaken && views.order.village === 'off' && views.order.props === 0 && (views.order.rocks === null || views.order.rocks === 0) && (views.order.cover === null || views.order.cover === 0), views);
  check('the lab\'s \'villageorder\' switch turns off the villages\' order alone; the grass\'s, props\' and rocks\' stay', views.villageTaken && views.villageorder.village === 'off' && views.villageorder.props === views.want.props && (views.villageorder.rocks === null || views.villageorder.rocks === views.want.rocks) && (views.villageorder.cover === null || views.villageorder.cover === views.want.cover), views);
  check('both switches put the whole order back', asWanted(views.base) && asWanted(views.orderBack) && asWanted(views.villageBack), { base: views.base, orderBack: views.orderBack, villageBack: views.villageBack });

  // ---- lab ----
  if (flags.lab) {
    const full = flags.lab === 'full';
    const before = await page.evaluate(({ full, measure, settle }) => {
      const g = window.__game, P = g.perfManager, L = g.CONFIG.perf.bench.lab;
      g.manual = false;
      const stops = full ? L.stops : L.stops.slice(0, 2);
      P.startBench('lab', full ? { abMeasure: measure || L.abMeasure, abSettle: settle || L.abSettle } : { abArrive: 0.6, abSettle: 0.3, abMeasure: 0.6, abStops: stops });
      return { running: P.bench.running, ab: L.ab, stops: stops.map((s) => s.name), seconds: P.bench.seconds };
    }, { full, measure: Number(flags.labmeasure) || 0, settle: Number(flags.labsettle) || 0 });
    check(`the ${full ? 'whole' : 'shortened'} Ta-Koro lab starts`, before.running, { stops: before.stops, seconds: before.seconds });
    await page.waitForFunction(() => !window.__game.perfManager.bench.running, null, { timeout: (full ? 120 : 30) * 60000, polling: 2000 });
    const after = await page.evaluate(() => {
      const g = window.__game, G = g.G, map = G.map, R = g.renderer, gl = R.getContext(), P = g.perfManager;
      g.manual = true;
      g.step(2);
      const ext = R.extensions.get('EXT_texture_filter_anisotropic');
      const t = map.material.userData.uniforms.tLayers && map.material.userData.uniforms.tLayers.value;
      let aniso = null;
      if (ext && t && R.properties.get(t).__webglTexture) {
        const target = t.isDataArrayTexture || t.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
        R.state.bindTexture(target, R.properties.get(t).__webglTexture);
        aniso = { now: gl.getTexParameter(target, ext.TEXTURE_MAX_ANISOTROPY_EXT), want: Math.min(R.properties.get(t).__currentAnisotropy || 1, R.capabilities.getMaxAnisotropy()) };
      }
      const rocks = [];
      if (map.props) map.props.group.traverse((m) => { if (m.isInstancedMesh && /:(stone|scan)$/.test(m.name || '')) rocks.push(m); });
      return {
        done: P.bench.done, text: document.getElementById('bench-text').textContent, title: document.getElementById('bench-title').textContent,
        villageShown: map.villages.every((v) => v.group.visible), tilesShown: map.tiles.group.visible, detail: map.lab.detail,
        waterShown: map.water.group.visible, propsShown: !map.props || map.props.group.visible,
        buffer: [R.domElement.width, R.domElement.height], scale: P.levels.scale, aniso,
        order: map.villages[0].cells.flatMap((c) => c.lods.filter(Boolean)).every((m) => m.renderOrder === g.CONFIG.matanui.drawOrder.villages)
          && (!map.props || map.props.group.renderOrder === g.CONFIG.matanui.drawOrder.props)
          && rocks.every((m) => m.renderOrder === g.CONFIG.matanui.drawOrder.rocks)
          && (!map.cover || map.cover.group.renderOrder === g.CONFIG.matanui.drawOrder.cover),
      };
    });
    const text = after.text;
    check('the lab runs to its end and shows its report', after.done && after.title === 'TA-KORO LAB' && /Ta-Koro lab/.test(text), { title: after.title, lines: text.split('\n').length });
    for (const stop of before.stops) {
      const block = (text.split(`A/B at ${stop}`)[1] || '').split('\nA/B at ')[0];
      const missing = before.ab.filter((n) => n !== 'hwlayer' && !new RegExp(`^${n}\\s+\\d`, 'm').test(block));   // (hwlayer: Android only)
      check(`the report has ${stop}'s block, its arrival and a row for each switch, and the base again`, block.length > 0 && /^arrival\s+\d/m.test(block) && /^base again\s+\d/m.test(block) && missing.length === 0, { missing });
    }
    check('afterwards everything the lab changed is as it was', after.villageShown && after.tilesShown && after.waterShown && after.propsShown && after.detail === 1 && after.scale === 1 && after.order && (!after.aniso || after.aniso.now === after.aniso.want),
      { village: after.villageShown, tiles: after.tilesShown, water: after.waterShown, props: after.propsShown, detail: after.detail, scale: after.scale, buffer: after.buffer.join('x'), order: after.order, aniso: after.aniso });
    console.log('---- the lab\'s report (SwiftShader: these milliseconds are not a tablet\'s) ----\n' + text);
  }

  check('no page errors', problems.length === 0, { problems: problems.slice(0, 5) });
  await browser.close();
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
