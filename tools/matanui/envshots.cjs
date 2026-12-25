// MATA NUI - the environment overhaul's fixed cameras: the same views of every Wahi and Kini-Nui taken in two builds,
// so that they can be compared picture for picture and number for number (headless Chromium, SwiftShader: the
// pictures and the counts are true; the times are a desktop CPU's, never a phone's frame rate).
//
//   node tools/matanui/envshots.cjs --dist=<dist folder> --out=<folder> [--size=1170x540] [--only=name,...] [--style=0..3] [--styles=0,1,2,3]
//        [--hour=<h>] [--night] [--nightonly] [--quality=82] [--compositor] [--settle=150] [--shotTimeout=240]
//
// Each SHOT stands the fighter at a fixed place facing a fixed way, lets the island stream and settle round him, then
// puts the camera at a fixed offset from the terrain under him (not from the chase camera: its rules may differ between
// builds) and draws. `kind`: 'ground' (third person at walking height), 'distant' (a landscape from high ground),
// 'dense' (the thickest vegetation of the region). `--night` also takes every shot at 22:30 in a build with a day
// (a build without one says so and takes nothing); `--nightonly` takes only those night shots (to finish a run that
// stopped). `--hour`: the time of day for the plain shots in a build with a day (default 14.8, 14:48: where the old
// fixed sun stood, azimuth 246, elevation 43 - the 'before' pictures' light). `--shotTimeout`: how long a screenshot may
// take, in seconds (default 240; in SwiftShader, Le-Wahi's forest floor on 0.26.0 has taken longer).
// A picture is read from the game's canvas in the task that drew it (the same pixels as the browser's screenshot, in
// a second instead of minutes); `--compositor` takes the browser's screenshot instead, as the runs before 0.29 did.
// `--settle`: frames the fighter stands at a camera's place before the picture (the island streams in round him).
// `frameMs`: one frame drawn to its last pixel on this machine's software renderer (relative only, not a phone's).
// Writes <out>/<name>.jpg and <out>/envshots.json (per shot: triangles, draw calls, programs, geometries, textures,
// an estimate of the texture memory the scene's materials hold, the island's geometry MB, the JS heap, the render ms).
// A shot with a `set` (the second dense cameras, 'dense-new') is taken only when --only names it, so that a plain run
// takes the 21 cameras of the before folder.
// Observations only: it prints numbers and judges nothing.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const deg = Math.PI / 180;
// stand: [x, z] (m, the island's frame); facing: rad (0 = +z, PI/2 = +x); cam: [back, up] m from the stand's terrain
// along the facing, look: [ahead, up] m - where the camera looks, from the same point
const SHOTS = [
  // TA-WAHI
  { name: 'ta-ground', region: 'ta', kind: 'ground', stand: [591, 57], facing: -60 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'ta-distant', region: 'ta', kind: 'distant', stand: [354, 453], facing: 113 * deg, cam: [10, 14], look: [300, -30] },
  { name: 'ta-dense', region: 'ta', kind: 'dense', stand: [620, 120], facing: 200 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // GA-WAHI
  { name: 'ga-ground', region: 'ga', kind: 'ground', stand: [591, -588], facing: -150 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'ga-distant', region: 'ga', kind: 'distant', stand: [303, -354], facing: 170 * deg, cam: [10, 16], look: [300, -40] },
  { name: 'ga-dense', region: 'ga', kind: 'dense', stand: [608, -528], facing: -136 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // PO-WAHI
  { name: 'po-ground', region: 'po', kind: 'ground', stand: [-138, -1011], facing: 180 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'po-distant', region: 'po', kind: 'distant', stand: [48, -1332], facing: 80 * deg, cam: [10, 16], look: [300, -30] },
  { name: 'po-dense', region: 'po', kind: 'dense', stand: [204, -1407], facing: 60 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // LE-WAHI
  { name: 'le-ground', region: 'le', kind: 'ground', stand: [-498, 711], facing: 30 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'le-distant', region: 'le', kind: 'distant', stand: [-267, 726], facing: 10 * deg, cam: [10, 18], look: [300, -40] },
  { name: 'le-dense', region: 'le', kind: 'dense', stand: [736, 1072], facing: 0.35, cam: [6.5, 2.4], look: [14, 1.2] },
  // KO-WAHI
  { name: 'ko-ground', region: 'ko', kind: 'ground', stand: [-606, -147], facing: 70 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'ko-distant', region: 'ko', kind: 'distant', stand: [-24, 219], facing: -140 * deg, cam: [10, 16], look: [300, 60] },
  { name: 'ko-dense', region: 'ko', kind: 'dense', stand: [-225, -186], facing: -60 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // ONU-WAHI
  { name: 'onu-ground', region: 'onu', kind: 'ground', stand: [-87, -630], facing: -110 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'onu-distant', region: 'onu', kind: 'distant', stand: [-732, -1062], facing: 40 * deg, cam: [10, 16], look: [300, -20] },
  { name: 'onu-dense', region: 'onu', kind: 'dense', stand: [-300, -720], facing: -90 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // KINI-NUI
  { name: 'kini-ground', region: 'kini', kind: 'ground', stand: [-300, 380], facing: -40 * deg, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 'kini-distant', region: 'kini', kind: 'distant', stand: [-200, 300], facing: -50 * deg, cam: [10, 22], look: [200, -30] },
  { name: 'kini-dense', region: 'kini', kind: 'dense', stand: [-380, 470], facing: 140 * deg, cam: [6.5, 2.4], look: [14, 1.2] },
  // THE SECOND DENSE CAMERAS (set 'dense-new', taken only when --only names them): chosen on the overhaul's island by one
  // fixed rule, tools/matanui/densecams.py (the thickest view of each region's trees and plants from walkable ground)
  { name: 'ta-dense-new', region: 'ta', kind: 'dense', set: 'dense-new', stand: [576, 160], facing: 2.3562, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'ga-dense-new', region: 'ga', kind: 'dense', set: 'dense-new', stand: [392, -200], facing: 5.8905, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'po-dense-new', region: 'po', kind: 'dense', set: 'dense-new', stand: [424, -1048], facing: 0.3927, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'le-dense-new', region: 'le', kind: 'dense', set: 'dense-new', stand: [-368, 1088], facing: 2.7489, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'ko-dense-new', region: 'ko', kind: 'dense', set: 'dense-new', stand: [-912, 144], facing: 3.1416, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'onu-dense-new', region: 'onu', kind: 'dense', set: 'dense-new', stand: [-776, -728], facing: 5.1051, cam: [6.5, 2.4], look: [14, 1.2] },
  { name: 'kini-dense-new', region: 'kini', kind: 'dense', set: 'dense-new', stand: [-392, 608], facing: 3.1416, cam: [6.5, 2.4], look: [14, 1.2] },
  // THE FLORA CORRECTIVE CAMERAS (set 'flora', taken only when --only names them; the corrective pass, spec sections 6
  // and 7, production/env-overhaul/corrective/flora.md): Ko-Wahi's spruces among them, a stand of them from 90 m, the
  // foothills' firs; a Le-Wahi route through the canopy trees facing along it, their wood off the route, and the
  // see-through (a body behind the bushes between him and the camera)
  { name: 'ko-conifer', region: 'ko', kind: 'ground', set: 'flora', stand: [-918, 120], facing: 1.5708, cam: [6.5, 2.6], look: [14, 3.0] },
  { name: 'ko-forest', region: 'ko', kind: 'distant', set: 'flora', stand: [-845, 39], facing: -0.5236, cam: [8, 6], look: [90, 7] },
  { name: 'ko-firs', region: 'ko', kind: 'ground', set: 'flora', stand: [-315, 293], facing: 4.3197, cam: [6.5, 2.6], look: [14, 3.0] },
  { name: 'le-path', region: 'le', kind: 'ground', set: 'flora', stand: [556, 915], facing: 2.3774, cam: [6.5, 2.6], look: [14, 2.0] },
  { name: 'le-forest', region: 'le', kind: 'ground', set: 'flora', stand: [503, 907], facing: 5.4978, cam: [6.5, 2.4], look: [14, 3.5] },
  { name: 'le-see', region: 'le', kind: 'dense', set: 'flora', stand: [333, 1297], facing: 5.4978, cam: [6.5, 2.4], look: [14, 1.2] },
  // (trees on slopes, the owner on 0.34.0: "on sloping terrain many trees appear to be floating"; across the slope,
  //  tools/matanui 06_scatter.py flora feet; tests/unit/world/tree-grounding.test.mjs)
  { name: 'ko-slope', region: 'ko', kind: 'ground', set: 'slope', stand: [-972.3, 206.7], facing: -2.3353, cam: [5, 2.2], look: [14, 1.5] },
  { name: 'le-slope', region: 'le', kind: 'ground', set: 'slope', stand: [234.7, 755.9], facing: -2.0129, cam: [5, 2.2], look: [14, 1.5] },
  // THE ROCK CORRECTIVE CAMERAS (set 'rocks', taken only when --only names them; the corrective pass, spec sections 1 and
  // 12, production/env-overhaul/corrective/rocks.md): from walkable ground 24-40 m below the most cliffs of the 0.26.4
  // island in view (tools/matanui/rockcams.py), facing them - Po-Wahi's and Ta-Wahi's rock faces, two each
  { name: 'po-cliffs', region: 'po', kind: 'ground', set: 'rocks', stand: [-175.4, -1011.9], facing: 0.8836, cam: [6.5, 2.6], look: [14, 4.0] },
  { name: 'po-cliffs-2', region: 'po', kind: 'ground', set: 'rocks', stand: [-118.4, -1085.3], facing: -2.1353, cam: [6.5, 2.6], look: [14, 4.0] },
  { name: 'ta-rocks', region: 'ta', kind: 'ground', set: 'rocks', stand: [441.4, 638.8], facing: 0.3436, cam: [6.5, 2.6], look: [14, 4.0] },
  { name: 'ta-rocks-2', region: 'ta', kind: 'ground', set: 'rocks', stand: [475.7, 619.3], facing: 0.7854, cam: [6.5, 2.6], look: [14, 4.0] },
  // (and a formation each in Po-, Ta- and Ko-Wahi: rockcams.py --formations, the first listed, on the pass's island)
  { name: 'po-formation', region: 'po', kind: 'ground', set: 'rocks', stand: [-268.8, -1229.2], facing: -0.1718, cam: [6.5, 2.6], look: [14, 4.0] },
  { name: 'ta-formation', region: 'ta', kind: 'ground', set: 'rocks', stand: [372.5, 392.4], facing: -2.3071, cam: [6.5, 2.6], look: [14, 4.0] },
  { name: 'ko-formation', region: 'ko', kind: 'ground', set: 'rocks', stand: [-617.8, 58.6], facing: 1.7181, cam: [6.5, 2.6], look: [14, 4.0] },
  // THE TUBE CAMERA (set 'tubes', taken only when --only names it; rocks.md, Inside-out tubes): Ta-Wahi's basalt
  // columns, from the stand that sees the most of them (rockcams.py --prefix columns_a --region ta, the first listed)
  { name: 'ta-columns', region: 'ta', kind: 'ground', set: 'tubes', stand: [624.6, 288.0], facing: -3.1416, cam: [6.5, 2.6], look: [14, 4.0] },
  // THE TERRAIN OVERHAUL CAMERAS (set 'terrain', taken only when --only names them; the terrain, placement and texture
  // overhaul: design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md): the places of the owner's phone screenshots (Mount Ihu's
  // Ga-Wahi side above the Hura-Mafa, Ga-Wahi's grass, Ta-Wahi's beach at the journey's start), the summit, the regions'
  // borders, and high ground overlooking the island
  // (a camera here is fixed, with no ground to keep it out of: where the slope rises behind him it stands high enough to
  // clear it - t-ko-slope-ga, t-hura-river and t-edge-ko-onu were first set 1-3 m under the ground behind him, and
  // their pictures showed the void under the terrain and the tiles' skirts)
  { name: 't-ihu-summit-ga', region: 'ko', kind: 'distant', set: 'terrain', stand: [-258, -96], facing: 2.03, cam: [12, 10], look: [420, -300] },
  { name: 't-ihu-summit-le', region: 'ko', kind: 'distant', set: 'terrain', stand: [-258, -96], facing: 0.2, cam: [12, 10], look: [420, -320] },
  { name: 't-ihu-summit-down', region: 'ko', kind: 'distant', set: 'terrain', stand: [-258, -96], facing: 1.2, cam: [10, 12], look: [160, -150] },
  { name: 't-ko-slope-ga', region: 'ko', kind: 'ground', set: 'terrain', stand: [108, -400], facing: 1.75, cam: [8, 9], look: [60, -10] },
  { name: 't-hura-slope', region: 'ko', kind: 'ground', set: 'terrain', stand: [195, -392], facing: -1.5708, cam: [7, 3], look: [20, 6] },
  { name: 't-hura-river', region: 'ga', kind: 'ground', set: 'terrain', stand: [230, -430], facing: 1.9, cam: [6.5, 6.5], look: [14, 1.6] },
  { name: 't-ga-grass', region: 'ga', kind: 'ground', set: 'terrain', stand: [285, -440], facing: 1.107, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 't-ta-beach', region: 'ta', kind: 'ground', set: 'terrain', stand: [936, -135], facing: -1.5708, cam: [6.5, 2.6], look: [12, 1.6] },
  { name: 't-edge-ga-po', region: 'ga', kind: 'ground', set: 'terrain', stand: [141, -867], facing: 1.5708, cam: [8, 5], look: [80, -5] },
  { name: 't-edge-ga-ko', region: 'ga', kind: 'ground', set: 'terrain', stand: [174, -441], facing: -1.2, cam: [8, 5], look: [80, 10] },
  { name: 't-edge-ko-onu', region: 'ko', kind: 'ground', set: 'terrain', stand: [-516, -567], facing: 2.6, cam: [8, 11], look: [80, -5] },
  { name: 't-edge-le-ko', region: 'le', kind: 'ground', set: 'terrain', stand: [-789, 285], facing: -0.4, cam: [8, 5], look: [80, 5] },
  { name: 't-edge-ta-ga', region: 'ta', kind: 'ground', set: 'terrain', stand: [621, -108], facing: -1.0, cam: [8, 5], look: [80, -5] },
  { name: 't-ihu-mid', region: 'ko', kind: 'distant', set: 'terrain', stand: [27, -414], facing: 1.9, cam: [10, 8], look: [300, -120] },
  // THE GEOLOGY OVERHAUL CAMERAS (set 'geo', taken only when --only names them; the geological reconstruction, terrain
  // texturing and vegetation overhaul, section 11: design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md). Mount Ihu's rock
  // formations from below, from above and from the side (the 0.28.1 island's thickest groups of cliffs on its east and
  // south flanks); rock against ground from 3.5 m; a slope seen uphill and downhill; the Charred Forest's floor; Ga-Wahi's
  // grass wide and close; Le-Wahi's undergrowth; the Hura-Mafa's bank; Naho Bay's shore under the falls
  { name: 'g-ihu-rocks-up', region: 'ko', kind: 'ground', set: 'geo', stand: [150, -432], facing: -0.63, cam: [9, 4], look: [18, 5] },
  { name: 'g-ihu-rocks-down', region: 'ko', kind: 'ground', set: 'geo', stand: [165, -372], facing: 1.5708, cam: [9, 6], look: [20, -3] },
  { name: 'g-ihu-rocks-side', region: 'ko', kind: 'ground', set: 'geo', stand: [-93, 205], facing: 3.1416, cam: [8, 4], look: [18, 6] },
  { name: 'g-rock-contact-a', region: 'ko', kind: 'ground', set: 'geo', stand: [192, -384], facing: -0.844, cam: [3.5, 1.8], look: [8, 1.0] },
  { name: 'g-rock-contact-b', region: 'ko', kind: 'ground', set: 'geo', stand: [112, -430], facing: -0.83, cam: [3.5, 1.8], look: [8, 0.8] },
  { name: 'g-slope-up', region: 'ko', kind: 'ground', set: 'geo', stand: [60, -400], facing: -1.5708, cam: [8, 3], look: [40, 20] },
  { name: 'g-slope-down', region: 'ko', kind: 'ground', set: 'geo', stand: [-20, -420], facing: 1.5708, cam: [8, 6], look: [60, -25] },
  { name: 'g-charred-floor', region: 'ta', kind: 'ground', set: 'geo', stand: [600, 70], facing: 2.2, cam: [6.5, 2.4], look: [10, 0.6] },
  { name: 'g-ga-meadow', region: 'ga', kind: 'ground', set: 'geo', stand: [400, -470], facing: 0.6, cam: [7, 3.2], look: [30, 0] },
  { name: 'g-ga-grass-near', region: 'ga', kind: 'ground', set: 'geo', stand: [300, -450], facing: 1.0, cam: [4.5, 1.6], look: [8, 0.5] },
  { name: 'g-le-undergrowth', region: 'le', kind: 'ground', set: 'geo', stand: [520, 900], facing: 4.2, cam: [5.5, 2.0], look: [10, 0.8] },
  { name: 'g-le-floor', region: 'le', kind: 'ground', set: 'geo', stand: [-380, 1060], facing: 1.2, cam: [5.5, 2.0], look: [10, 0.8] },
  { name: 'g-hura-bank', region: 'ga', kind: 'ground', set: 'geo', stand: [262, -436], facing: 1.9, cam: [5, 2.0], look: [10, 0.6] },
  { name: 'g-naho-shore', region: 'ga', kind: 'ground', set: 'geo', stand: [336, -612], facing: -1.0, cam: [6.5, 2.6], look: [16, 1.2] },
  { name: 'g-ihu-panorama-po', region: 'ko', kind: 'distant', set: 'geo', stand: [-258, -96], facing: 3.6, cam: [12, 10], look: [420, -300] },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  args.forEach((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; });
  const [w, h] = (flags.size || '1170x540').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const out = path.resolve(flags.out || 'envshots-out');
  const quality = Number(flags.quality || 82);
  const shotTimeout = Number(flags.shotTimeout || 240) * 1000;
  const hour = flags.hour !== undefined ? Number(flags.hour) : 14.8;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.type()}: ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  const t0 = Date.now();
  await page.goto('file://' + dist + '/index.html');
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async () => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld('toaku', 'ta_beach'), loadMs: g.G.worldLoadMs, enterMs: g.G.worldEnterMs }; });
  // --style=N: the semi-stylized proof of concept's level (src/js/world/style.js), set before the first shot
  const style = flags.style !== undefined ? await page.evaluate((n) => { const st = window.__game.G.map.style; return st ? st.set(n) : null; }, Number(flags.style)) : undefined;
  const styles = flags.styles ? String(flags.styles).split(',').map(Number) : null;
  const head = { build: dist, size: `${w}x${h}`, entered, style, styles, pageToWorldMs: Date.now() - t0 };
  console.log(JSON.stringify(head));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }

  const hasDay = await page.evaluate(() => {
    const g = window.__game;
    document.getElementById('hud').style.display = 'none';
    // every texture the scene's materials hold (own maps, uniforms, a material's userData uniforms), once each: bytes
    // as uploaded (RGBA8, a full mip chain when it has one; a compressed texture by its own data)
    const texBytes = (tex) => {
      const img = tex.image || {};
      const wdt = img.width || 0, hgt = img.height || 0, depth = img.depth || 1;
      if (tex.isCompressedTexture && tex.mipmaps) return tex.mipmaps.reduce((s, m) => s + (m.data ? m.data.byteLength : 0), 0);
      const mips = tex.generateMipmaps && tex.minFilter !== 1006 && tex.minFilter !== 1003 ? 4 / 3 : 1;
      return wdt * hgt * depth * 4 * mips;
    };
    const textures = () => {
      const seen = new Set();
      let bytes = 0;
      const take = (v) => { if (v && v.isTexture && !seen.has(v)) { seen.add(v); bytes += texBytes(v); } };
      const scan = (o) => { if (!o) return; for (const k in o) { const v = o[k]; if (!v) continue; if (v.isTexture) take(v); else if (v.value && v.value.isTexture) take(v.value); else if (Array.isArray(v.value)) v.value.forEach(take); } };
      g.scene.traverse((o) => {
        if (!o.material) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) { scan(m); scan(m.uniforms); scan(m.userData && m.userData.uniforms); }
      });
      return { count: seen.size, mb: +(bytes / 1048576).toFixed(1) };
    };
    const held = () => {
      const seen = new Set();
      let bytes = 0;
      g.G.map.group.traverse((o) => {
        if (!o.geometry || seen.has(o.geometry)) return;
        seen.add(o.geometry);
        for (const a of Object.values(o.geometry.attributes)) bytes += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT;
        if (o.geometry.index) bytes += o.geometry.index.count * o.geometry.index.array.BYTES_PER_ELEMENT;
        if (o.isInstancedMesh) bytes += o.instanceMatrix.array.byteLength;
      });
      return bytes;
    };
    window.__env = { textures, held };
    return !!(g.G.map && g.G.map.sky && g.G.map.sky.setHour);
  });

  const take = async (s, night, again = false, tag = '') => {
    const r = await page.evaluate(async ({ s, night, hour, compositor, quality, settle, again, tag }) => {
      const g = window.__game, G = g.G, map = G.map, cam = g.camera;
      if (map.sky && map.sky.setHour) map.sky.setHour(night ? 22.5 : hour, true);
      if (!again) {
        g.stage.clear();
        if (!g.travel({ x: s.stand[0], z: s.stand[1], facing: s.facing })) return { shot: s.name, error: 'no ground to stand on' };
        for (let i = 0; i < settle; i++) g.step(1);
      }
      const p = G.player, fx = Math.sin(s.facing), fz = Math.cos(s.facing);
      const ty = map.ground.terrain(p.pos.x, p.pos.z), by = Math.max(ty, p.pos.y);
      cam.position.set(p.pos.x - fx * s.cam[0], by + s.cam[1], p.pos.z - fz * s.cam[0]);
      cam.lookAt(p.pos.x + fx * s.look[0], by + s.look[1], p.pos.z + fz * s.look[0]);
      cam.updateMatrixWorld();
      for (let i = 0; i < 6; i++) { map.update(0, { x: p.pos.x, y: p.pos.y, z: p.pos.z }); g.renderOnly(); }
      const times = [];
      let info = null;
      for (let i = 0; i < 7; i++) {
        g.finishGL();
        const t = performance.now(); g.renderOnly(); g.finishGL(); times.push(performance.now() - t);
        info = g.renderStats();
      }
      times.sort((a, b) => a - b);
      const tx = window.__env.textures();
      // the picture, read from the game's own canvas in the task that drew it (the browser's screenshot goes through
      // its compositor: minutes a picture on the software renderer); and one frame timed to its last pixel
      let url = null, frameMs = null;
      if (!compositor) {
        const cv = document.querySelector('canvas'), gl = cv.getContext('webgl2'), px = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t = performance.now(); g.renderOnly(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        frameMs = Math.round(performance.now() - t);
        g.renderOnly();
        url = cv.toDataURL('image/jpeg', quality / 100);
      }
      return {
        url, frameMs,
        shot: s.name + (night ? '-night' : '') + tag, region: s.region, kind: night ? 'night' : s.kind,
        at: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1)], camera: cam.position.toArray().map((v) => +v.toFixed(1)),
        triangles: info.triangles, calls: info.calls, programs: info.programs, geometries: info.geometries, textures: info.textures,
        textureMB: tx.mb, renderMsMedian: +times[3].toFixed(1), islandGeometryMB: +(window.__env.held() / 1048576).toFixed(2),
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      };
    }, { s, night, hour, compositor: !!flags.compositor, quality, settle: Number(flags.settle || 150), again, tag });
    if (!r.error && r.url) fs.writeFileSync(path.join(out, `${r.shot}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
    else if (!r.error) await page.screenshot({ path: path.join(out, `${r.shot}.jpg`), type: 'jpeg', quality, timeout: shotTimeout });
    delete r.url;
    console.log(JSON.stringify(r));
    return r;
  };

  const results = [];
  if (!flags.nightonly) for (const s of SHOTS) {
    if (only ? !only.includes(s.name) : s.set) continue;            // (a shot of a set is taken only when named)
    if (!styles) { results.push(await take(s, false)); continue; }
    // --styles=0,1,2,3: the same place and camera at each level of the stylized look (one walk there, then the level
    // changed and the frame drawn again: the shaders recompile in between)
    for (let i = 0; i < styles.length; i++) {
      await page.evaluate((n) => window.__game.G.map.style.set(n), styles[i]);
      results.push(await take(s, false, i > 0, `-s${styles[i]}`));
    }
  }
  if (flags.night || flags.nightonly) {
    if (!hasDay) console.log(JSON.stringify({ night: 'this build has no day: no night shots' }));
    else for (const s of SHOTS) {
      if (only ? !only.includes(s.name) : s.set) continue;            // (a shot of a set is taken only when named)
      if (s.kind !== 'ground' && s.kind !== 'distant') continue;
      results.push(await take(s, true));
    }
  }
  fs.writeFileSync(path.join(out, 'envshots.json'), JSON.stringify({ ...head, hasDay, results, problems }, null, 1));
  if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
