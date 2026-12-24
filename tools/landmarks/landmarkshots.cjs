// THE LANDMARKS in the built game (dist/, headless Chromium + SwiftShader): pictures from set places, and walks on the
// game's own controls up their stairs, over their bridge and arch, and off their edges.
//
//   node tools/landmarks/landmarkshots.cjs <out-dir> [--shots] [--walk] [--only=name,...] [--size=1280x720] [--fighter=toaku]
//
// Places are given in a landmark's own frame as the Blender scripts build it (head_site.py, telescope.py: z up, the
// head's face toward -y): [bx, by, bz] metres from the site's origin; the game's place follows from the landmark's
// `at` and `yaw` (assets/world/landmarks/landmarks.json). Prints one JSON line per picture (the landmark's level of
// detail, the frame's draw calls and triangles) and, per walk, where the fighter was - observations only; each walk
// line ends with `reached` (within 3 m of its last point) and the height there.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SHOTS = [
  // the stone head
  { name: 'head-from-kini-nui', lm: 'toa_head', player: [0, -118, -7.5], look: [0, 0], eye: [6, -135, -2.5], target: [0, 0, 8] },
  { name: 'head-on-the-viaduct', lm: 'toa_head', player: [0, -70, -7.5], look: [0, 0] },
  { name: 'head-from-the-gorge', lm: 'toa_head', player: [0, -70, -7.5], look: [0, 0], eye: [13, -96, -15], target: [0, -55, -4] },
  { name: 'head-the-face', lm: 'toa_head', player: [0, -14, 0], look: [0, 0], eye: [7, -24, 3.2], target: [0, 2, 9] },
  { name: 'head-the-stairs', lm: 'toa_head', player: [0, -40, -7.5], look: [0, -31], eye: [-14, -56, -2], target: [0, -28, -3] },
  { name: 'head-front-wide', lm: 'toa_head', player: [0, -40, -7.5], look: [0, 0], eye: [0, -46, 4], target: [0, 0, 6] },   // (the owner's 'gap just right of the head': 0.39.4)
  { name: 'head-right-side', lm: 'toa_head', player: [0, -40, -7.5], look: [0, 0], eye: [-22, -34, 5], target: [12, 0, 4] },
  { name: 'head-from-above', lm: 'toa_head', player: [0, -14, 0], look: [0, 0], eye: [-70, -150, 70], target: [0, -40, 0], far: 20000 },
  // the Great Telescope
  { name: 'telescope-from-the-beach', lm: 'great_telescope', player: [-91, 26, -19.4], look: [-30, 0], eye: [-78, 52, -9], target: [-40, 2, -6] },
  { name: 'telescope-from-the-sea', lm: 'great_telescope', player: [-60, 4, -2], look: [0, 0], eye: [45, -85, 4], target: [-35, 0, -6], far: 20000 },
  { name: 'telescope-the-stair', lm: 'great_telescope', player: [-70, 7.9, -10], look: [-40, 7.9], eye: [-82, 22, -6], target: [-55, 6, -8] },
  { name: 'ba-telescope-beach-stair', lm: 'great_telescope', player: [-91, 22, -19.4], look: [-80, 7.9], eye: [-99, 34, -17.6], target: [-78, 7, -14] },
  { name: 'telescope-on-the-arch', lm: 'great_telescope', player: [-30, 0, -1.5], look: [0, 0] },
  { name: 'telescope-arch-inland', lm: 'great_telescope', player: [-34, 0, -1.5], look: [-120, 10] },   // (the owner's 0.39.0 view: back over the dunes to Ta-Koro, far trees and the dune rocks)
  { name: 'telescope-the-crater', lm: 'great_telescope', player: [-4, 3, 0], look: [0, 0], eye: [-9, 9, 3.5], target: [0, 0, 2.5] },
  { name: 'telescope-the-base-drawings', lm: 'great_telescope', player: [-6, 5, 0], look: [0, 0], eye: [-4.4, 5.8, 2.3], target: [0, 0, 1.9] },
  // the before / after set, in the game's metres: [x, y, z(, lift)], y null = the ground there (+ lift)
  { name: 'ba-kini-aerial', world: true, player: [-325.6, null, 392, 0.5], look: [-325.6, null, 450], eye: [-505, 175, 420], target: [-325, 52, 445], far: 20000 },
  { name: 'ba-kini-bridge-approach', world: true, player: [-325.6, null, 391, 0.5], look: [-325.6, null, 460] },
  { name: 'ba-kini-under-the-arches', world: true, player: [-325.6, null, 391, 0.5], look: [-325.6, null, 460], eye: [-287, 52.9, 452], target: [-325.6, 54, 438] },   // (1.4 m over the water: at 0.2 m the camera sat in it)
  { name: 'kini-temple-oblique', world: true, player: [-325.6, null, 395, 0.5], look: [-325.6, null, 365], eye: [-392, 108, 322], target: [-325.6, 70, 368], far: 20000 },   // (the great temple: kini_temple.py)
  { name: 'kini-temple-from-the-bridge', world: true, player: [-325.6, null, 398, 0.5], look: [-325.6, null, 365], eye: [-313, 71, 410], target: [-325.6, 72, 362] },
  { name: 'kini-temple-the-top', world: true, player: [-325.6, null, 381, 0.5], look: [-325.6, null, 364.9], eye: [-341, 77, 393], target: [-325.6, 69, 366] },
  { name: 'kini-temple-the-suva', world: true, player: [-322.75, null, 374.3, 0.5], look: [-325.6, null, 364.9], eye: [-317, 70, 382], target: [-325.6, 68.6, 370.5] },
  { name: 'kini-temple-a-tower', world: true, player: [-338, null, 392, 0.5], look: [-339.5, null, 378.8], eye: [-352, 63.6, 398], target: [-339.5, 76, 378.8] },
  { name: 'ba-kini-head-terrace', world: true, player: [-325.6, null, 512, 0.5], look: [-325.6, null, 530], eye: [-268, 98, 462], target: [-322, 66, 503] },
  { name: 'telescope-the-drawings', lm: 'great_telescope', player: [-9.5, 3.5, 0], look: [0, 0], eye: [-9.6, 0.4, 2.9], target: [-2.4, 0, 2.3] },
  { name: 'telescope-the-drawings-corner', lm: 'great_telescope', player: [-7.5, -5.5, 0], look: [0, 0], eye: [-6.6, 6.2, 3.4], target: [-1.5, 1.5, 2.2] },
  { name: 'ba-telescope-platform-to-the-ocean', lm: 'great_telescope', player: [2, -4.5, 0], look: [30, -4.5], eye: [-13, 0.5, 8], target: [50, -9, -1], far: 20000 },   // (behind the base, past its side, out to sea)
  // the river banks (02_surface, 06_scatter) and the coast's sea stacks (tools/envassets/coast_formations.py)
  { name: 'bank-ga-wahi-river', world: true, player: [352, null, -362, 0.5], look: [339, null, -378], eye: [372, 58, -342], target: [339, 40, -378] },
  { name: 'bank-le-wahi-river', world: true, player: [-165, null, 935, 0.5], look: [-180, null, 921], eye: [-146, 22, 950], target: [-180, 2, 921] },
  { name: 'coast-sea-arch', world: true, player: [-880, null, 725, 0.5], look: [-920, null, 720], eye: [-855, 40, 690], target: [-915, 4, 725], far: 20000 },
  { name: 'coast-sea-stacks', world: true, player: [-80, null, 2010, 0.5], look: [-115, null, 2060], eye: [-40, 38, 2000], target: [-112, 4, 2065], far: 20000 },
  // the five mouths of the Onu-Koro tunnels (onu_mouths.py; their frame: the bore runs -y, the apron +y)
  { name: 'mouth-po-front', lm: 'onu_mouth_po', player: [0, 8, 0], look: [0, 0], eye: [5, 17, 3.6], target: [0, 0, 2.6] },
  { name: 'mouth-po-wide', lm: 'onu_mouth_po', player: [0, 8, 0], look: [0, 0], eye: [-16, 30, 10], target: [0, -2, 3], far: 20000 },
  { name: 'mouth-ko-front', lm: 'onu_mouth_ko', player: [0, 8, 0], look: [0, 0], eye: [5, 17, 3.6], target: [0, 0, 2.6] },
  { name: 'mouth-ko-wide', lm: 'onu_mouth_ko', player: [0, 8, 0], look: [0, 0], eye: [-16, 30, 10], target: [0, -2, 3], far: 20000 },
  { name: 'mouth-pn-front', lm: 'onu_mouth_pn', player: [0, 8, 0], look: [0, 0], eye: [5, 17, 3.6], target: [0, 0, 2.6] },
  { name: 'mouth-pn-wide', lm: 'onu_mouth_pn', player: [0, 8, 0], look: [0, 0], eye: [-16, 30, 10], target: [0, -2, 3], far: 20000 },
  { name: 'mouth-ta-front', lm: 'onu_mouth_ta', player: [0, 8, 0], look: [0, 0], eye: [5, 17, 3.6], target: [0, 0, 2.6] },
  { name: 'mouth-ta-wide', lm: 'onu_mouth_ta', player: [0, 8, 0], look: [0, 0], eye: [-16, 30, 10], target: [0, -2, 3], far: 20000 },
  { name: 'mouth-le-front', lm: 'onu_mouth_le', player: [0, 8, 0], look: [0, 0], eye: [5, 17, 3.6], target: [0, 0, 2.6] },
  { name: 'mouth-le-wide', lm: 'onu_mouth_le', player: [0, 8, 0], look: [0, 0], eye: [-16, 30, 10], target: [0, -2, 3], far: 20000 },
  { name: 'ba-telescope-aerial', world: true, player: [954.5, null, -83.1, 0.5], look: [1046, null, -100.6], eye: [955.7, 190, 68.8], target: [1009.3, 0, -84.8], far: 20000 },
];
// the walks: `path` points [bx, by] in the landmark's frame (the first is where he starts); `expect`: the height (bz)
// at the last point he should reach; `jump`: a jump on that step
const WALKS = [
  { name: 'head-kini-bridge-to-the-amaja-circle', lm: 'toa_head', path: [[0, -141], [0, -60], [0, -42], [4.5, -40.5], [9.6, -35], [10.2, -27], [7.5, -21], [3, -19], [0, -26], [0, -31]], expect: 0.1, seconds: 95 },
  // (0.37, the open round temple: off the viaduct's temple end, up the front flight, across the terrace, up the right
  // inner flight to the dais; and from the west, up the side flight and round the terrace to the left inner flight)
  // the great temple (kini_temple.py; its frame: front +y toward the viaduct, the platform's floor at 5, the court's 6,
  // the Suva-Kaita's podium 8.25): off the viaduct, up the front staircase, over the court's rings, up a podium flight
  { name: 'kini-viaduct-up-the-front-stair-to-the-suva-podium', lm: 'kini_temple', path: [[0, 40], [0, 29], [0, 26.5], [0, 17], [2.85, 10.4], [2.85, 9.2], [2.85, 4.4]], expect: 8.25, seconds: 70 },
  { name: 'kini-west-up-the-side-flight-round-to-the-suva-podium', lm: 'kini_temple', path: [[33, 0], [27.5, 0], [17, 0], [14, 7], [8, 10.5], [2.85, 10.4], [2.85, 9.2], [2.85, 4.4]], expect: 8.25, seconds: 75 },
  { name: 'kini-off-the-platform-edge', lm: 'kini_temple', from: [12, -6], path: [[12, -6], [30, -6]], expectBelow: 3.0, seconds: 8, jump: true },
  // into each mouth on the game's controls: the trigger (config.matanui.onuMouths) takes him down to Onu-Koro (`to`)
  { name: 'mouth-po-walk-in', lm: 'onu_mouth_po', path: [[0, 8], [0, 3], [0, -4]], to: 'onu', seconds: 20 },
  { name: 'mouth-ko-walk-in', lm: 'onu_mouth_ko', path: [[0, 8], [0, 3], [0, -4]], to: 'onu', seconds: 20, every: 10 },
  { name: 'mouth-pn-walk-in', lm: 'onu_mouth_pn', path: [[0, 8], [0, 3], [0, -4]], to: 'onu', seconds: 20 },
  { name: 'mouth-ta-walk-in', lm: 'onu_mouth_ta', path: [[0, 8], [0, 3], [0, -4]], to: 'onu', seconds: 20 },
  { name: 'mouth-le-walk-in', lm: 'onu_mouth_le', path: [[0, 8], [0, 3], [0, -4]], to: 'onu', seconds: 20 },
  { name: 'head-off-the-viaduct-into-the-river', lm: 'toa_head', from: [0, -90], path: [[0, -90], [30, -90]], expectBelow: -15, seconds: 8, jump: true },
  { name: 'head-off-the-terrace-edge', lm: 'toa_head', from: [10, -14], path: [[10, -14], [26, -14]], expectBelow: -1, seconds: 8, jump: true },
  // (along the beach towards the formation, a right turn at the stair's foot - seaward - and up it, over the arch to the crater)
  // (along the beach, onto the sand laid before the first tread, then a right turn square up the stair's middle:
  // cutting the corner, a body meets the edge of the first riser outside the stair's lane, a wall)
  { name: 'telescope-along-the-beach-right-up-the-stair-over-the-arch-to-the-crater', lm: 'great_telescope', from: [-91, 45], path: [[-91, 45], [-93, 14], [-94.5, 10], [-94.5, 7.9], [-88, 7.9], [-41.5, 7.9], [-38, 3], [-30, 0], [-12, 0], [-6.5, 0]], expect: 0, seconds: 30, stride: 15 },
  { name: 'telescope-off-the-arch-into-the-sea', lm: 'great_telescope', from: [-28, 0], path: [[-28, 0], [-28, -30]], expectBelow: -10, seconds: 8, stride: 10, jump: true },
];

(async () => {
  const args = process.argv.slice(2), flags = {};
  const pos = args.filter((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; return !m; });
  const outDir = pos[0];
  if (!outDir) { console.error('usage: node tools/landmarks/landmarkshots.cjs <out-dir> [--shots] [--walk] [--only=a,b] [--budget] [--size=WxH]'); process.exit(2); }
  const [w, h] = (flags.size || '1280x720').split('x').map(Number);
  const only = flags.only ? flags.only.split(',') : null;
  const doShots = flags.shots || !flags.walk, doWalk = flags.walk;
  fs.mkdirSync(outDir, { recursive: true });
  const dist = path.resolve(flags.dist || path.resolve(__dirname, '../../dist'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e.stack || e).slice(0, 900)}`));
  // (--query=class=low: the page's own URL parameters, e.g. the device class main.js would pick on a phone)
  await page.goto('file://' + dist + '/index.html' + (flags.query ? '?' + flags.query : ''));
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 300000 });
  const entered = await page.evaluate(async (fighter) => { const g = window.__game; g.manual = true; return { ok: await g.enterWorld(fighter, 'ta_beach'), loadMs: g.G.worldLoadMs, textures: g.G.worldTextures }; }, flags.fighter || 'toaku');
  console.log(JSON.stringify({ entered }));
  if (!entered.ok) { console.log(problems.join('\n')); await browser.close(); process.exit(1); }
  const have = await page.evaluate(() => {
    const g = window.__game, map = g.G.map;
    document.getElementById('hud').style.display = 'none';
    if (!map.landmarks) return [];
    // a landmark's Blender frame [bx, by, bz] -> the game's [x, y, z]
    window.__lm = (id, b) => {
      const L = map.landmarks.sites.find((s) => s.L.id === id).L, c = Math.cos(L.yaw), s = Math.sin(L.yaw);
      const lx = b[0], lz = -b[1];
      return [L.at[0] + lx * c + lz * s, L.at[1] + (b[2] || 0), L.at[2] - lx * s + lz * c];
    };
    return map.landmarks.sites.map((s) => s.L.id);
  });
  console.log(JSON.stringify({ landmarks: have }));

  if (doShots) {
    for (const s of SHOTS) {
      if (only && !only.includes(s.name)) continue;
      if (!s.world && !have.includes(s.lm)) continue;
      const info = await page.evaluate((s) => {
        const g = window.__game, G = g.G, map = G.map;
        // `world`: places in the game's own metres ([x, y, z]; a y of null is the ground there plus `lift`), so that a
        // picture stays put when a landmark is moved or turned (the before / after sets)
        const W = (b) => [b[0], b[1] === null ? map.ground.height(b[0], b[2], 1e4) + (b[3] || 0) : b[1], b[2]];
        const P = s.world ? W : (b) => window.__lm(s.lm, b);
        const at = P(s.player), look = P(s.world ? s.look : [s.look[0], s.look[1], 0]);
        const facing = Math.atan2(look[0] - at[0], look[2] - at[2]);
        g.travel({ x: at[0], z: at[2], y: at[1] + 0.5, facing });
        for (let i = 0; i < 24; i++) g.step(1);
        const c = g.camera, p = G.player;
        if (s.eye) {
          const e = P(s.eye), t = P(s.target);
          c.position.set(e[0], e[1], e[2]); c.lookAt(t[0], t[1], t[2]);
          map.update(0, { x: c.position.x, y: p.pos.y, z: c.position.z }, true);
        }
        if (s.far) map.atmosphere.fog.far = s.far;
        g.renderOnly(); g.finishGL(); g.renderOnly(); g.finishGL();
        let without = null;
        if (s.budget) {                                                 // (the same frame with the landmarks hidden)
          const frame = g.renderStats();
          map.landmarks.group.visible = false;
          g.renderOnly(); g.finishGL();
          without = g.renderStats();
          map.landmarks.group.visible = true;
          g.renderOnly(); g.finishGL();
          return { name: s.name, landmarks: map.landmarks.stats.levels, frame, without };
        }
        return { name: s.name, player: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2), +p.pos.z.toFixed(1)], camera: c.position.toArray().map((v) => +v.toFixed(1)),
          landmarks: map.landmarks.stats.levels, frame: g.renderStats() };
      }, { ...s, budget: !!flags.budget });
      await page.screenshot({ path: path.join(outDir, `${s.name}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
      console.log(JSON.stringify(info));
    }
  }

  if (doWalk) {
    for (const W of WALKS) {
      if (only && !only.includes(W.name)) continue;
      if (W.to && await page.evaluate(() => window.__game.G.map.id) !== 'matanui') {
        await page.evaluate(async () => { await window.__game.enterWorld(window.__game.G.charId, null, 'matanui'); document.getElementById('hud').style.display = 'none'; });
      }
      if (!have.includes(W.lm)) continue;
      const r = await page.evaluate(async (W) => {
        const g = window.__game, G = g.G, map = G.map, p = G.player, P = (b) => window.__lm(W.lm, b);
        const pts = W.path.map((q) => P([q[0], q[1], 0]));
        const start = P([...(W.from || W.path[0]), 0]);
        const first = pts[1] || pts[0];
        // start on the landmark's own ground there (its mound), not the terrain under it
        const y0 = map.ground.height(start[0], start[2], start[1] + 40);
        g.travel({ x: start[0], z: start[2], y: y0 + 0.3, facing: Math.atan2(first[0] - start[0], first[2] - start[2]), exact: true });
        const rows = [];
        let k = 1, t = 0;
        const L = map.landmarks.sites.find((s) => s.L.id === W.lm).L;
        const rel = () => +(p.pos.y - L.at[1]).toFixed(2);
        const frames = W.seconds * 60;
        const stride = W.stride || 5;                                   // (ticks a frame is drawn: the sea is slow on software GL)
        let was = [p.pos.x, p.pos.z], jumps = 0, lowest = Infinity, crossed = null;
        for (let f = 0; f < frames; f += stride) {
          if (W.to && (G.map !== map || G.mode === 'loading')) {      // (a mouth: down to the other world)
            for (let i = 0; i < 600 && G.mode === 'loading'; i++) await new Promise((res) => setTimeout(res, 100));
            crossed = G.map.id;
            break;
          }
          const q = pts[Math.min(k, pts.length - 1)];
          const dx = q[0] - p.pos.x, dz = q[2] - p.pos.z, d = Math.hypot(dx, dz);
          if (d < 1.2 && k < pts.length - 1) k++;                     // (d is to the point just passed:
          else if (d < 0.6 && k >= pts.length - 1 && !W.expectBelow) break;   //  it ends only at the last one)
          const facing = Math.atan2(dx, dz);
          G.camYaw = G.camYawTarget = facing + Math.PI;            // (steer: forward is where the camera looks)
          // a walk that jumps off presses JUMP where it is held up (a parapet, a kerb), as a player would
          const held = W.jump && f > 0 && Math.hypot(p.pos.x - was[0], p.pos.z - was[1]) < 0.02 * stride;
          if (held) jumps++;
          was = [p.pos.x, p.pos.z];
          g.step(stride, held ? { moveY: 1, jump: true } : { moveY: 1 });
          t += stride;
          lowest = Math.min(lowest, rel());
          if (t % (W.every || 30) < stride) rows.push({ t: +(t / 60).toFixed(2), k, x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), y: rel(), hp: Math.round(p.health ?? p.hp ?? -1), fluid: map.fluidKind(p.pos), ...(W.every ? { mode: p.trav && p.trav.mode, vx: +(p.vel ? p.vel.x : 0).toFixed(2), vz: +(p.vel ? p.vel.z : 0).toFixed(2), state: p.state } : {}) });
        }
        if (W.to && !crossed && (G.map !== map || G.mode === 'loading')) {
          for (let i = 0; i < 600 && G.mode === 'loading'; i++) await new Promise((res) => setTimeout(res, 100));
          crossed = G.map.id;
        }
        for (let i = 0; i < 90; i++) g.step(1);                       // (landed, settled)
        g.renderOnly();
        const picture = g.renderer.domElement.toDataURL('image/jpeg', 0.88);   // (read back at once: no screenshot wait)
        const last = pts[pts.length - 1];
        const off = Math.hypot(last[0] - p.pos.x, last[2] - p.pos.z);
        return { walk: W.name, reached: off < 3, off: +off.toFixed(1), y: rel(), expect: W.expect ?? null, expectBelow: W.expectBelow ?? null,
          hp: Math.round(G.player.health ?? G.player.hp ?? -1), fluid: crossed ? null : map.fluidKind(p.pos), jumps, lowest: +lowest.toFixed(2), crossed, rows, picture };
      }, W);
      // a jump off passes when the body came down below the line at some point (it may then walk on, out of a gorge)
      const ok = W.to ? r.crossed === W.to : r.expectBelow !== null ? r.lowest < r.expectBelow : r.reached && Math.abs(r.y - r.expect) < 1.0;
      console.log(JSON.stringify({ walk: r.walk, ok, crossed: r.crossed, reached: r.reached, off: r.off, y: r.y, expect: r.expect, expectBelow: r.expectBelow, lowest: r.lowest, hp: r.hp, fluid: r.fluid, jumps: r.jumps }));
      for (const row of r.rows) console.log('  ' + JSON.stringify(row));
      fs.writeFileSync(path.join(outDir, `walk-${W.name}.jpg`), Buffer.from(r.picture.split(',')[1], 'base64'));
    }
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 20).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
