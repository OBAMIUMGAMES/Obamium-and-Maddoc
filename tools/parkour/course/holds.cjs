/**
 * How his hands and feet hold: the drawn hands, feet and body against the stone, frame by frame, on the course.
 *   node tools/parkour/course/holds.cjs <built dir> [--who=toaku,...] [--lanes=wall,shimmy] [--shots=DIR] [--every=20]
 * One line per lane, mode and limb (cm): `gap` the nearest the drawn hand or foot comes to the stone (median over the
 * frames it holds, and the worst), `in` the deepest it is in it; for a hand over an edge also `over`: how far past the edge
 * its farthest finger lies on the top. `body`: the nearest the rest of him comes to the face.
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const dir = process.argv[2], flag = (n, d) => { const a = process.argv.find((v) => v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript' };
(async () => {
  const srv = http.createServer((q, r) => { const p = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream' }); r.end(b); } }); }).listen(0);
  const port = await new Promise((r) => srv.on('listening', () => r(srv.address().port)));
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage();
  pg.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  await pg.goto(`http://127.0.0.1:${port}/?shots`); await pg.waitForFunction(() => window.course && window.course.ready);
  const out = flag('shots'); if (out) fs.mkdirSync(out, { recursive: true });
  for (const who of flag('who', 'toaku').split(',')) for (const id of flag('lanes', 'wall,shimmy').split(',')) {
    const R = await pg.evaluate(async ({ who, id, every, shots, back, box }) => {
      const c = window.course, T = c.THREE; await c.put(who, id); c.size(520, 520);
      const f = c.f, tr = c.tr, H = f.height, of = new Map(Object.entries({ LeftHand: 'hL', RightHand: 'hR', LeftFoot: 'fL', RightFoot: 'fR' }).map(([n, k]) => [f.inst.bones[n], k])), V = [];
      f.root.traverse((m) => {
        if (!m.isSkinnedMesh) return;
        const B = m.skeleton.bones.map((b) => { for (let o = b; o; o = o.parent) if (of.has(o)) return of.get(o); return 'body'; }), I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight;
        for (let i = 0; i < I.count; i++) { let j = 0; for (let n = 1; n < 4; n++) if (W.getComponent(i, n) > W.getComponent(i, j)) j = n; const k = B[I.getComponent(i, j)]; if (k !== 'body' || i % 6 === 0) V.push([m, i, k]); }
      });
      const v = new T.Vector3(), rows = [], pics = [], cv = document.getElementById('view'), g = tr.g; let n = 0, had = '';
      for (; n < 1500; n++) {
        const end = c.step(), mode = tr.mode, L = tr.ledge, F = tr.face;
        if ((mode === 'hang' || mode === 'climb' || mode === 'mantle') && n % 3 === 0) {
          f.root.updateMatrixWorld(true);
          const fx = Math.sin(f.facing), fz = Math.cos(f.facing), r = {};
          for (const [m, i, k] of V) {
            m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
            const q = r[k] || (r[k] = { gap: 9, in: 0, over: -9 });
            // how far ahead the stone is at the point's height (negative: how deep in it it is)
            let u; if (L && box) { const d = (v.x - L.ax) * L.nx + (v.z - L.az) * L.nz; u = v.y > L.y ? (d < 0 ? v.y - L.y : Math.hypot(d, v.y - L.y)) : d < 0 ? -Math.min(-d, L.y - v.y) : d; if (v.y > L.y - 0.02 * H && v.y < L.y + 0.12 * H) q.over = Math.max(q.over, -d); }
            else if (g.openGround(v.x, v.z) > v.y) { u = 0; while (u > -0.6 && g.openGround(v.x + fx * (u - 0.02), v.z + fz * (u - 0.02)) > v.y) u -= 0.02; u -= 0.01; } else { if (q.gap < 0.02) continue; u = 0; const far = Math.min(1.5, q.gap); while (u < far && g.openGround(v.x + fx * u, v.z + fz * u) <= v.y) u += 0.02; if (u >= far) continue; }
            q.gap = Math.min(q.gap, Math.max(0, u)); q.in = Math.max(q.in, -u);
          }
          const hold = {}; if (mode === 'climb') for (const k of ['hL', 'hR', 'fL', 'fR']) hold[k] = tr.limbs ? tr.limbs.holding(k) : 1; else for (const k of ['hL', 'hR', 'fL', 'fR']) hold[k] = 1;
          rows.push([mode, n, tr.t, r, hold, Math.abs(tr.side || 0) > 0.1 ? 1 : 0, f.pos.y]);
        }
        if (shots && (mode === 'hang' || mode === 'climb' || mode === 'mantle') && (mode !== had || n % every === 0)) {
          had = mode;
          for (const [side, up, dist, at] of [[Math.PI / 2, 0.1, 1.9, null], [Math.PI * 0.62, 0.35, 0.95, new T.Vector3(f.pos.x, f.pos.y + (mode === 'climb' ? 0.8 : 1.0) * H, f.pos.z)], [0, 0.55, 1.1, new T.Vector3(f.pos.x, f.pos.y + 1.0 * H, f.pos.z)]]) {
            c.view(side + c.lane.facing + (back ? Math.PI : 0), dist, up, at); c.draw(); const t = document.createElement('canvas'); t.width = t.height = 520; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, 520, 520); x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(`${n} ${mode}`, 6, 18); pics.push(t);
          }
        }
        if (end) break;
      }
      let url = null; if (pics.length) { const N = pics.length / 3, s = document.createElement('canvas'); s.width = N * 520; s.height = 1560; const x = s.getContext('2d'); pics.forEach((t, i) => x.drawImage(t, Math.floor(i / 3) * 520, (i % 3) * 520)); url = s.toDataURL('image/jpeg', 0.85); }
      return { rows, url, H, trail: c.runner.trail.join('>') };
    }, { who, id, every: +flag('every', 20), shots: !!out, back: process.argv.includes('--back'), box: ['shimmy', 'wall', 'lower', 'chest', 'high', 'updown'].includes(id) });
    if (out && R.url) fs.writeFileSync(path.join(out, `${who}_${id}.jpg`), Buffer.from(R.url.split(',')[1], 'base64'));
    console.log(`== ${who} ${id} (${R.H} m) ${R.trail}`);
    if (process.argv.includes('--rows')) for (const [m, n, t, r] of R.rows) console.log(m, n, t.toFixed(2), Object.entries(r).map(([k, q]) => `${k} ${(q.gap * 100).toFixed(0)}/${(q.in * 100).toFixed(0)}/${q.over > -9 ? (q.over * 100).toFixed(0) : '-'}`).join('  '));
    R.rows.forEach((r, i) => { const b = R.rows[i - 2]; if (r[0] === 'climb' && b && b[0] === 'climb' && r[6] < b[6] - 0.02) r[7] = 1; });   // (on his way down)
    const med = (a) => (a.sort((x, y) => x - y), a[a.length >> 1]), cm = (x) => (x * 100).toFixed(1);
    for (const mode of ['climb', 'climb-down', 'hang', 'hang-side', 'mantle']) for (const k of ['hL', 'hR', 'fL', 'fR', 'body']) {
      const Q = R.rows.filter((r) => (r[0] + (r[0] === 'hang' && r[5] ? '-side' : r[7] ? '-down' : '')) === mode && r[3][k] && (k === 'body' || r[4][k] > 0.9)).map((r) => r[3][k]); if (!Q.length) continue;
      const gap = Q.map((q) => q.gap), inn = Q.map((q) => q.in), over = Q.map((q) => q.over).filter((o) => o > -9);
      console.log(`${mode.padEnd(9)} ${k.padEnd(4)} n ${String(Q.length).padStart(3)}  gap ${cm(med(gap))} / ${cm(Math.max(...gap))}   in ${cm(med(inn))} / ${cm(Math.max(...inn))}${over.length ? `   over ${cm(med(over))} / ${cm(Math.min(...over))}` : ''}`);
    }
  }
  await br.close(); srv.close();
})();
