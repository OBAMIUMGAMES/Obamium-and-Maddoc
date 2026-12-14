// GPU-SYNCED PROBE for the DevTools Console of the running game (Chrome -> chrome://inspect -> inspect the WebView page).
// What it does: for each stop and each lab switch it draws N frames with the game's own renderer, each frame followed by a
// one-pixel read-back (the GPU has really finished it), and keeps the median and the 90th percentile. This is the
// method of tools/matanui/perflab.cjs, run on the phone itself. It has no vsync, no pacing, no compositor in it: if it
// says 12 ms and the game shows 40 ms, the wait is outside the GPU's drawing (compositor, vsync, pacing, heat).
// Written by QA, not part of the game. HEADLESS-CHECKED ONLY (SwiftShader); NOT RUN ON A DEVICE.
// Use: stand in play (not paused, not in the lab), paste this whole file into the Console, press Enter. It blocks the
// page in short bursts: about 3 x N x views x stops x the frame time (defaults: ~4 minutes at 30 ms a frame).
// It changes the game's state (full quality held, switches on and off) and puts its switches back at the end, even after an error. NOT put back: the ladder restarts at full quality (as the lab's start does), and where the fighter stands afterwards was not checked.
// The result is kept in window.__PROBE_LAST: copy(JSON.stringify(__PROBE_LAST))
(async (OVERRIDE) => {
  const CFG = Object.assign({
    N: 20,                        // synced frames per block (a view is measured as: base, view, base)
    settleMs: 5000,               // real time to let the island stream in after a place (the game's loop runs)
    views: ['res85', 'res72', 'res60', 'shadowpass', 'terrain', 'village', 'villagefx', 'water', 'props', 'cover', 'aniso', 'terraindetail', 'villageorder', 'order', 'lowq'],
    stops: [
      { name: 'TK COURT', place: 'ta_koro', facing: -0.152 },
      { name: 'TK ARRIVAL', x: 858.5, z: 14.8, facing: -0.252 },
      { name: 'TK LAVA FALLS', x: 834.0, z: 118.0, facing: -0.307 },
      { name: 'BEACH TO TK', place: 'ta_beach', facing: -0.314 },
    ],
    stay: false,                  // true: do not travel; measure where the fighter stands now (one stop called HERE)
  }, OVERRIDE || {});
  const g = window.__game, P = g.perfManager, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  const block = (n) => {          // n synced frames
    const t = [];
    for (let i = 0; i < n; i++) { sync(); const t0 = performance.now(); g.renderOnly(); sync(); t.push(performance.now() - t0); }
    t.sort((a, b) => a - b);
    return { p50: +q(t, 0.5).toFixed(2), p90: +q(t, 0.9).toFixed(2), min: +t[0].toFixed(2), max: +t[t.length - 1].toFixed(2) };
  };
  if (P.bench && P.bench.running) throw new Error('the lab or the benchmark is running: stop it first');
  const out = { probe: 'gpu-synced v1', when: new Date().toISOString(), N: CFG.N, stops: [] };
  window.__PROBE_LAST = out;
  const wasManual = g.manual;
  try {
    P.pm.setBenchmark(true); P.applyLevels();                 // what the lab's start does: full quality, the ladder held
    if (g.G.map && g.G.map.quality) g.G.map.quality.q = g.G.map.quality.want;
    const stops = CFG.stay ? [{ name: 'HERE' }] : CFG.stops;
    for (const stop of stops) {
      g.manual = false;
      if (!CFG.stay) {
        const ok = P.benchHost.place(stop);
        if (!ok) { out.stops.push({ name: stop.name, placed: false }); continue; }
      }
      await sleep(CFG.settleMs);                              // the game's own loop streams the ground and props
      g.manual = true;                                        // from here only these frames are drawn
      await sleep(100);
      for (let i = 0; i < 6; i++) g.renderOnly();             // warm
      const s0 = g.renderStats();
      const row = { name: stop.name, placed: true, player: [g.G.player.pos.x, g.G.player.pos.y, g.G.player.pos.z].map((v) => +v.toFixed(1)),
        buffer: [R.domElement.width, R.domElement.height], calls: s0.calls, tris: s0.triangles, shadowTris: s0.shadowTriangles, views: {} };
      let cur = block(CFG.N);                                 // the base before the first view
      row.base0 = cur;
      for (const v of CFG.views) {
        let ok;
        try { ok = P.benchHost.ab(v, true); } catch (e) { ok = false; }
        if (ok === false) { P.benchHost.ab(v, false); row.views[v] = null; continue; }
        for (let i = 0; i < 3; i++) g.renderOnly();           // settle a resize or a state change
        const m = block(CFG.N), s = g.renderStats(), buf = [R.domElement.width, R.domElement.height];
        P.benchHost.ab(v, false);
        for (let i = 0; i < 3; i++) g.renderOnly();
        const after = block(CFG.N);                           // the base again: its change from `cur` is the drift
        const base = (cur.p50 + after.p50) / 2;
        row.views[v] = { buffer: buf, p50: m.p50, p90: m.p90, base: +base.toFixed(2), delta: +(m.p50 - base).toFixed(2), pct: +((m.p50 - base) / base * 100).toFixed(1), drift: +(after.p50 - cur.p50).toFixed(2), calls: s.calls, tris: s.triangles };
        cur = after;
        await sleep(30);                                      // let the page breathe (DevTools, input)
      }
      row.base1 = cur;
      out.stops.push(row);
    }
  } finally {
    g.manual = wasManual;
    try { P.endBench(false); } catch (e) { out.restoreError = String(e); }   // labReset + benchmark off + the ladder's levels again
  }
  console.table(out.stops.flatMap((s) => (s.placed ? Object.entries(s.views).filter(([, v]) => v).map(([k, v]) => ({ stop: s.name, view: k, buffer: v.buffer.join('x'), p50: v.p50, p90: v.p90, base: v.base, delta: v.delta, pct: v.pct, drift: v.drift, calls: v.calls, tris: v.tris })) : [])));
  console.log('base p50 (ms) per stop: ' + out.stops.map((s) => `${s.name} ${s.placed ? s.base0.p50 + ' -> ' + s.base1.p50 : 'not placed'}`).join(' | '));
  return JSON.stringify(out);
})(window.__PROBE_OVERRIDE);
