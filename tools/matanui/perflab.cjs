// PERF LAB - where a frame's drawing work goes near the new Ta-Koro, measured the same way in any build (the performance
// regression brief: "controlled A/B performance tests using identical player positions, camera orientations,
// lighting conditions, resolution and gameplay states").
//
//   node tools/matanui/perflab.cjs [--dist=dist] [--size=1316x823] [--only=name,...] [--frames=5] [--settle=150]
//        [--hour=10] [--scales=1,0.85,0.75,0.7,0.6,0.3] [--kinds=all|name,...] [--ladder=0..9] [--json=out.jsonl]
//
// Headless Chromium on SwiftShader (a CPU rasteriser): a frame is drawn whole and synced (one pixel read back before
// and after: then the rasteriser has really drawn it), `frames` times; the median is kept. Then the same frame with the
// sun's shadow pass skipped, with each kind of thing hidden in turn (what a kind costs is what the frame loses without
// it), and at each drawing-buffer scale of the CSS size (the drawing buffer really resized: its width and height are
// printed). The scale 0.3 point is there for the split: a frame's time ~ per-vertex work + per-pixel work x pixels, so
// the line through the scales' times gives the share that grows with pixels (what a phone's fill rate pays) and the
// share that does not (vertices, triangles, draw calls).
//
// --views=aniso1,groundaniso2,detail30,nodetail: the same frame with one setting changed (the frame's ms against the whole
// frame's): aniso1 every texture sampled without anisotropic filtering (set on the GPU's own texture objects: the
// packed ones have no pixels left to upload again); groundaniso2 the ground's layers at 2 x; detail30 the ground's
// near detail (its textures' grain, the anti-tiling's readings, the rock showing through) ending at 0.3 of its distance;
// nodetail ending at 1 m (the far-view colour and the medium detail only: the simplest ground the shader draws).
// The draw order's parts (each against the whole frame, the rest of the order kept): coverorder the grass's order off
// (drawn in three's own order: after the terrain); propsorder the props' order off; rocksafter the props' rocks (their
// stone and scanned parts) drawn after the terrain, their plants still before it (the props' group at the terrain's own
// order, each mesh before or after the terrain's tiles by its renderOrder - what a per-kind order would draw); from 0.31.1
// the game draws its rocks after the terrain itself (cfg drawOrder.rocks), and rocksbefore draws them as 0.31.0 did:
// in the props' group, before the terrain (the rocks' order's gain, against the whole frame).
//
// The draw order: drawOrderOff = the villages' order alone off (0.31.0's), drawOrderAllOff = all of it (three's own).
//
// --ladder=n: the performance manager's levels at ladder rung n (0: full quality; 9: every rung), applied as the game's
// loop applies them (main.js applyLevels; the island's setPerf), except the pixel ratio (--scales is the resolution).
//
// Scenes: places in the new village's own frame (tools/villages/ta_koro.json `place`; the same world spots in a build
// from before it, where the old Ta-Koro stood there), the beach facing it and facing away, and two far regions.
// Observations only: it prints numbers and judges nothing. SwiftShader's milliseconds rank costs on this machine;
// they are not a Mali-G68's or any phone's frame time.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const village = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../villages/ta_koro.json'), 'utf8'));
const P = village.place;
/** A point of the village's own frame (x, z) in world metres (its group turned `yaw` about +y, as three.js turns). */
const world = (x, z) => [P.at[0] + x * Math.cos(P.yaw) + z * Math.sin(P.yaw), P.at[1] - x * Math.sin(P.yaw) + z * Math.cos(P.yaw)];
const facingTo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

// player = where the fighter stands; look = what he faces (the chase camera behind him); eye/target: a set camera
// (village frame, y above the village's 0)
const SCENES = [
  { name: 'beach-to-takoro', landmark: 'ta_beach', lookWorld: P.at },
  { name: 'beach-away', landmark: 'ta_beach', lookWorld: P.at, away: true },
  { name: 'approach', player: [22, 150], look: [22, 60] },
  { name: 'bridge', player: [22, 110], look: [22, 60] },
  { name: 'gate', player: [22, 84], look: [22, 50] },
  { name: 'court', player: [5, 20], look: [0, -30] },
  { name: 'sanctum', player: [0, -24], look: [0, -48] },
  { name: 'walls', player: [87, 9], look: [56, -63] },
  { name: 'lavafalls', player: [20, -20], look: [24, -92], eye: [40, 24, -45], target: [23, 12, -103] },
  { name: 'fires', player: [22, 84], look: [13, 69], eye: [21, 22, 79], target: [12.9, 19.6, 68.8] },
  { name: 'leaving', player: [22, 130], look: [22, 260] },
  { name: 'ga-wahi-far', at: [608, -528], facing: -2.38 },
  { name: 'le-wahi-far', at: [736, 1072], facing: 0.35 },
];

(async () => {
  const flags = {};
  process.argv.slice(2).forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1316x823').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const frames = Number(flags.frames || 5), settle = Number(flags.settle || 150);
  const scales = (flags.scales || '1,0.85,0.75,0.7,0.6,0.3').split(',').map(Number);
  const kindsWanted = flags.kinds && flags.kinds !== 'all' ? flags.kinds.split(',') : null;
  const ladder = flags.ladder !== undefined ? Number(flags.ladder) : -1;
  const views = flags.views ? String(flags.views).split(',') : [];
  // --ratio: one drawing-buffer ratio (of the CSS size) for every scene, whatever the build's own resolution rule - builds
  // compared on the same pixels (0.31.0 drew 1 px a CSS px here at deviceScaleFactor 1, the fix 0.78)
  const ratio = flags.ratio !== undefined ? Number(flags.ratio) : 0;
  // --settleratio: the scene's settling steps drawn at this ratio (quicker; no part of the island depends on the buffer's
  // size), the buffer then put at --ratio (or back at the build's own) before anything is measured
  const settleRatio = flags.settleratio !== undefined ? Number(flags.settleratio) : 0;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const out = flags.json ? fs.createWriteStream(flags.json) : null;
  const emit = (o) => { const s = JSON.stringify(o); console.log(s); if (out) out.write(s + '\n'); };

  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return await g.enterWorld('toaku', 'ta_beach'); });
  if (!entered) { console.error('the island did not open'); await browser.close(); process.exit(1); }
  const head = await page.evaluate(({ hour, ladder }) => {
    const g = window.__game, G = g.G, map = G.map, R = g.renderer, gl = R.getContext();
    document.getElementById('hud').style.display = 'none';
    if (hour !== undefined && map.sky) map.sky.setHour(+hour, true);
    let levels = null;
    const pmh = g.perfManager;
    if (ladder >= 0 && pmh && pmh.pm) {
      pmh.pm.ladder.level = ladder;
      levels = pmh.pm.levels({});
      // (the game's own applyLevels where the build has one: the island's levels and the textures' filtering cap; the
      // drawing buffer it sets is put back at each scene's --ratio)
      if (pmh.applyLevels) pmh.applyLevels(); else if (map.setPerf) map.setPerf(levels);
      if (map.quality) map.quality.q = map.quality.want;   // (the island's quality at once, not drifted to)
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      build: typeof g.BUILD === 'string' ? g.BUILD : (window.__BUILD__ || null),
      gl: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      canvas: [R.domElement.width, R.domElement.height], pixelRatio: R.getPixelRatio(),
      villages: map.villages ? map.villages.map((v) => v.id) : [], structures: map.structures ? map.structures.group.children.map((c) => c.name) : [],
      levels,
    };
  }, { hour: flags.hour ?? 10, ladder });
  emit({ dist, size: `${w}x${h}`, frames, settle, ladder, ratio: ratio || null, settleRatio: settleRatio || null, views, ...head });

  for (const s of SCENES) {
    if (only && !only.includes(s.name)) continue;
    let at, facing;
    if (s.landmark) at = null;
    else if (s.at) { at = s.at; facing = s.facing; }
    else { at = world(...s.player); facing = facingTo(at, world(...s.look)); }
    const eye = s.eye ? { e: world(s.eye[0], s.eye[2]).concat(P.y + s.eye[1]), t: world(s.target[0], s.target[2]).concat(P.y + s.target[1]) } : null;
    const r = await page.evaluate(async ({ s, at, facing, eye, frames, settle, scales, kindsWanted, ratio, views, settleRatio, ladderOn }) => {
      const g = window.__game, G = g.G, map = G.map, R = g.renderer, gl = R.getContext();
      g.stage.clear();
      const setRatio = (k) => {
        const c = R.domElement, cw = c.clientWidth || c.width / R.getPixelRatio(), ch = c.clientHeight || c.height / R.getPixelRatio();
        R.setPixelRatio(k); R.setSize(cw, ch, false);
      };
      const ratio0 = R.getPixelRatio();
      if (settleRatio > 0) setRatio(settleRatio); else if (ratio > 0) setRatio(ratio);
      if (s.landmark) {
        const m = map.world.landmark(s.landmark);
        at = m.stand || m.at;
        facing = Math.atan2(s.lookWorld[0] - at[0], s.lookWorld[1] - at[1]) + (s.away ? Math.PI : 0);
      }
      g.travel({ x: at[0], z: at[1], y: Infinity, facing });
      for (let i = 0; i < settle; i++) g.step(1);
      // (the ladder's levels again: what the place uploaded since takes the filtering cap too)
      if (ladderOn && g.perfManager.applyLevels) g.perfManager.applyLevels();
      if (settleRatio > 0 || (ladderOn && g.perfManager.applyLevels)) setRatio(ratio > 0 ? ratio : ratio0);
      // the ground's anisotropic filtering as the GPU holds it (the ladder's cap; full quality: as uploaded)
      let groundAniso = null;
      {
        const ext = R.extensions.get('EXT_texture_filter_anisotropic'), tl = map.material.userData.uniforms.tLayers && map.material.userData.uniforms.tLayers.value;
        if (ext && tl && R.properties.get(tl).__webglTexture) {
          const target = tl.isDataArrayTexture || tl.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
          R.state.bindTexture(target, R.properties.get(tl).__webglTexture);
          groundAniso = gl.getTexParameter(target, ext.TEXTURE_MAX_ANISOTROPY_EXT);
        }
      }
      const c = g.camera;
      if (eye) {
        const e = [eye.e[0], eye.e[2], eye.e[1]], t = [eye.t[0], eye.t[2], eye.t[1]];
        e[1] = Math.max(e[1], map.ground.terrain(e[0], e[2]) + 1.5);
        c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]);
        map.update(0, { x: c.position.x, y: G.player.pos.y, z: c.position.z }, true);
      }
      // the kinds: each a list of objects hidden together
      const kinds = {};
      const add = (k, o) => { if (o) (kinds[k] = kinds[k] || []).push(o); };
      add('terrain', map.tiles && map.tiles.group);
      // (the rocks' instanced meshes hang in a group of their own inside the props' from 0.31.1: props.js)
      if (map.props) for (const o of map.props.group.children.flatMap((c) => (c === map.props.rocks ? c.children : [c]))) {
        const n = o.name || '';
        add(o.isInstancedMesh ? 'props-near' : n.startsWith('horizon') ? 'props-horizon' : n.startsWith('far') ? 'props-far' : n.startsWith('mid') ? 'props-mid' : 'props-other', o);
      }
      add('cover', map.cover && map.cover.group);
      if (map.structures) for (const o of map.structures.group.children) add(o.name === 'ta_koro' ? 'takoro-old' : 'structures-other', o);
      for (const v of map.villages || []) {
        for (const o of v.group.children) {
          const n = o.name || '';
          add(n.endsWith(':lavafalls') ? 'takoro-lavafalls' : n.endsWith(':flames') ? 'takoro-flames' : /smoke|ember|spark/i.test(n) ? 'takoro-smoke' : o.isMesh ? 'takoro-cells' : 'takoro-other', o);
        }
      }
      if (map.water) {
        const ws = map.water.group.children;
        for (const o of ws) {
          const geo = o.geometry;
          if (geo && geo.getAttribute && geo.getAttribute('aFlow')) add(o.renderOrder === -19 ? 'water-fresh' : 'water-lava', o);
          else if (o === ws[0]) add('water-sea', o);
          else add('water-particles', o);
        }
      }
      add('sky', map.atmosphere && map.atmosphere.sky);
      add('fighter', G.player && (G.player.root || G.player.group || G.player.mesh));
      const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const measure = () => {
        const t = [];
        let info = null;
        for (let i = 0; i < frames; i++) { sync(); const t0 = performance.now(); g.renderOnly(); sync(); t.push(performance.now() - t0); info = g.renderStats(); }
        t.sort((a, b) => a - b);
        return { ms: +t[Math.floor(frames / 2)].toFixed(1), tris: info.triangles, calls: info.calls, sTris: info.shadowTriangles || 0, sCalls: info.shadowCalls || 0 };
      };
      g.renderOnly(); g.renderOnly(); sync();
      const res = { groundAniso, scene: s.name, player: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => +v.toFixed(1)), camera: [c.position.x, c.position.y, c.position.z].map((v) => +v.toFixed(1)) };
      res.whole = measure();
      const shadowRender = R.shadowMap.render;
      R.shadowMap.render = () => {};
      res.noShadowPass = measure();
      R.shadowMap.render = shadowRender;
      // the draw order (matanui.js setDrawOrder): drawOrderOff the villages' alone off, as 0.31.0 drew (the terrain
      // before the village; its grass and props were already ordered); drawOrderAllOff all of it, three's own order.
      // (A build before the fix takes no second argument: both are all off there.)
      if (map.setDrawOrder) {
        map.setDrawOrder(false, ['villages']); res.drawOrderOff = measure();
        map.setDrawOrder(false); res.drawOrderAllOff = measure();
        map.setDrawOrder(true);
      }
      // the views: one setting changed, measured, put back
      if (views.length) {
        const ext = R.extensions.get('EXT_texture_filter_anisotropic'), max = R.capabilities.getMaxAnisotropy();
        const texs = new Set();
        const applied = (t) => R.properties.get(t).__currentAnisotropy || 1;   // (what three set at upload)
        const take = (v) => { if (v && v.isTexture && !texs.has(v) && R.properties.get(v).__webglTexture && applied(v) > 1) texs.add(v); };
        const fromUniforms = (u) => { if (u) for (const k in u) take(u[k] && u[k].value); };
        g.scene.traverse((o) => {
          const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
          for (const m of ms) { for (const k in m) take(m[k]); fromUniforms(m.uniforms); fromUniforms(m.userData && m.userData.uniforms); }
        });
        for (const v of map.villages || []) fromUniforms(v.uniforms);
        fromUniforms(map.props && map.props.uniforms); fromUniforms(map.cover && map.cover.uniforms);   // (shader-only textures)
        const aniso = (t, v) => {
          const w = R.properties.get(t).__webglTexture;
          if (!ext || !w) return false;
          const target = t.isDataArrayTexture || t.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : t.isData3DTexture ? gl.TEXTURE_3D : t.isCubeTexture ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
          R.state.bindTexture(target, w);
          gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, Math.min(v, max)));
          return true;
        };
        const ground = map.material.userData.uniforms.tLayers && map.material.userData.uniforms.tLayers.value;
        const uD = map.material.userData.uniforms.uDetail && map.material.userData.uniforms.uDetail.value;
        res.views = {};
        for (const v of views) {
          let undo = null;
          if (v === 'aniso1') { const list = [...texs].filter((t) => aniso(t, 1)); undo = () => list.forEach((t) => aniso(t, applied(t))); res.anisoTextures = list.length; }
          else if (v === 'groundaniso2' && ground) { if (applied(ground) > 1 && aniso(ground, 2)) undo = () => aniso(ground, applied(ground)); }
          else if ((v === 'detail30' || v === 'nodetail') && uD) { const x = uD.x, y = uD.y, k = v === 'nodetail' ? 1 / Math.max(1, x) : 0.3; uD.x = x * k; uD.y = y * k; undo = () => { uD.x = x; uD.y = y; }; }
          else if ((v === 'coverorder' || v === 'propsorder') && map.setDrawOrder) { map.setDrawOrder(false, [v === 'coverorder' ? 'cover' : 'props']); undo = () => map.setDrawOrder(true); }
          else if (v === 'rocksafter' && map.props && map.setDrawOrder) {
            // (three sorts by the nearest Group's renderOrder, then the mesh's own: the props' groups at the terrain's 0,
            // a rock's meshes at +1, the rest at -1)
            const P = map.props.group, set = [];
            P.traverse((c) => {
              if (c.isGroup) { set.push([c, c.renderOrder]); c.renderOrder = 0; }
              else if (c.isMesh) { set.push([c, c.renderOrder]); c.renderOrder = /:(stone|scan)$/.test(c.name || '') ? 1 : -1; }
            });
            res.rockMeshes = set.filter(([c]) => c.isMesh && c.renderOrder === 1).length;
            undo = () => { for (const [c, r] of set) c.renderOrder = r; map.setDrawOrder(true); };
          }
          else if (v === 'rocksbefore' && map.props && map.props.rocks && map.setDrawOrder) {
            // (the rocks' group at the props' order: three draws them with the props, before the terrain)
            const r = map.props.rocks;
            r.renderOrder = map.props.group.renderOrder;
            res.rockMeshes = r.children.length;
            undo = () => { r.renderOrder = 0; map.setDrawOrder(true); };
          }
          if (!undo) { res.views[v] = { skipped: true }; continue; }
          const m = measure();
          undo();
          res.views[v] = { ms: m.ms, delta: +(m.ms - res.whole.ms).toFixed(1) };
        }
      }
      res.kinds = {};
      for (const [k, list] of Object.entries(kinds)) {
        if (kindsWanted && !kindsWanted.includes(k)) continue;
        const shown = list.filter((o) => o.visible);
        if (!shown.length) { res.kinds[k] = { hidden: 0 }; continue; }
        for (const o of shown) o.visible = false;
        const m = measure();
        for (const o of shown) o.visible = true;
        res.kinds[k] = { objects: shown.length, ms: +(res.whole.ms - m.ms).toFixed(1), tris: res.whole.tris - m.tris, calls: res.whole.calls - m.calls, sTris: res.whole.sTris - m.sTris };
      }
      // the drawing buffer at each scale of the CSS size (renderer.setPixelRatio: the buffer really changes size)
      const pr0 = R.getPixelRatio(), css = [R.domElement.clientWidth || R.domElement.width / pr0, R.domElement.clientHeight || R.domElement.height / pr0];
      res.scales = [];
      for (const k of scales) {
        R.setPixelRatio(k); R.setSize(css[0], css[1], false);
        g.renderOnly(); sync();
        const m = measure();
        res.scales.push({ scale: k, buffer: [R.domElement.width, R.domElement.height], ms: m.ms });
      }
      R.setPixelRatio(pr0); R.setSize(css[0], css[1], false);
      const st = map.villages && map.villages[0] ? map.villages[0].stats : null;
      res.village = st ? { drawn: st.drawn, triangles: st.triangles, levels: map.villages[0].cells.map((q) => q.level).join('') } : null;
      const ps = map.props ? map.props.stats : null;
      res.props = ps ? { midTris: ps.midTriangles, farTris: ps.farTriangles, horizonTris: ps.horizonTriangles, near: ps.near } : null;
      res.programs = g.renderStats().programs;
      return res;
    }, { s, at, facing, eye, frames, settle, scales, kindsWanted, ratio, views, settleRatio, ladderOn: ladder >= 0 });
    // the split: least squares of ms on pixels over the scales
    const pts = r.scales.map((q) => [q.buffer[0] * q.buffer[1] / 1e6, q.ms]);
    const n = pts.length, sx = pts.reduce((a, p) => a + p[0], 0), sy = pts.reduce((a, p) => a + p[1], 0);
    const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0), sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
    const slope = (n * sxy - sx * sy) / Math.max(1e-9, n * sxx - sx * sx), icept = (sy - slope * sx) / n;
    r.split = { msPerMP: +slope.toFixed(1), fixedMs: +icept.toFixed(1) };
    emit(r);
  }
  if (problems.length) emit({ problems });
  if (out) out.end();
  await browser.close();
})().catch((e) => { console.error(String(e.stack || e).slice(0, 2000)); process.exit(1); });
