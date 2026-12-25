/**
 * Pictures of the course: each lane run by the game's controller, drawn from the side every few frames, one strip a lane.
 *   node tools/parkour/course/shots.cjs <built dir> <out dir> --who=toaku,dreadnought [--lanes=fence,...] [--every=6] [--view=side|front|34] [--from=.. --to=..]
 *   ... --sides [--tiles=12]: the move from the front, his left, the back, his right and above, one row each, what he crosses drawn thin
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2), flag = (n, d) => { const a = process.argv.find((v) => v.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const TYPE = { '.html': 'text/html', '.js': 'text/javascript' };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { const p = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream' }); r.end(b); } }); }).listen(0);
  const port = await new Promise((r) => srv.on('listening', () => r(srv.address().port)));
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage();
  pg.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error') console.log('LOG', m.text().slice(0, 300)); });
  await pg.goto(`http://127.0.0.1:${port}/?shots`); await pg.waitForFunction(() => window.course && window.course.ready);
  const all = process.argv.includes('--sides'), tiles = +flag('tiles', 12);
  const lanes = flag('lanes', ''), W = +flag('w', 300), HH = +flag('h', 300), every = +flag('every', 6), cols = +flag('cols', 8), from = +flag('from', 0), to = +flag('to', 1e9), v = flag('view', 'side'), dist = +flag('dist', 2.6);
  for (const who of flag('who', 'toaku').split(',')) {
    if (flag('turn')) await pg.evaluate((n) => { window.course.turn = n; }, +flag('turn'));
    await pg.evaluate((w) => window.course.put(w), who);
    const ids = lanes ? lanes.split(',') : await pg.evaluate(() => window.course.course.lanes.map((l) => l.id));
    for (const id of ids) {
      if (all) {
        const r = await pg.evaluate(async ({ who, id, W, HH, from, to, dist, tiles }) => {
          const c = window.course, canvas = document.getElementById('view'), mask = (m) => m !== 'ground'; await c.put(who, id); c.size(W, HH);
          // once through to see when he is off his run, then again for the pictures
          let a = -1, b = 0, last = -99; const busy = [];
          for (let n = 0; n < 1500; n++) { const end = c.step(); if (mask(c.tr.mode)) { if (a < 0) a = n; busy.push(n); last = n; } if (end) break; }
          a = Math.max(0, a - 6); b = last + 26; if (from) a = from; if (to < 1e8) b = to;
          // (a long climb: more of its ends than of its middle would hide the middle, so evenly)
          const F = Array.from({ length: tiles }, (_, i) => Math.round(a + (b - a) * i / (tiles - 1)));
          await c.put(who, id); c.size(W, HH);
          const thin = new Map(); c.scene.traverse((o) => {
            if (!o.isMesh || o.geometry.type === 'PlaneGeometry' || o.material.isShaderMaterial) return;
            for (let q = o; q; q = q.parent) if (q === c.f.root) return;
            const M = [].concat(o.material).map((m) => { if (!thin.has(m)) { const k = m.clone(); k.transparent = true; k.opacity = 0.2; k.depthWrite = false; thin.set(m, k); } return thin.get(m); });
            o.material = Array.isArray(o.material) ? M : M[0];
          });
          const rows = [['front', Math.PI, 0.1], ['left', Math.PI / 2, 0.1], ['back', 0, 0.1], ['right', -Math.PI / 2, 0.1], ['above', 0, 2.0, 0.1]];
          const s = document.createElement('canvas'); s.width = tiles * W; s.height = rows.length * HH; const x = s.getContext('2d'); x.font = '12px sans-serif';
          let n = 0; for (let i = 0; i < F.length; i++) {
            while (n < F[i]) { c.step(); n++; }
            rows.forEach(([name, a0, up, near], j) => { c.view(a0, near || dist, up); c.draw(); x.drawImage(canvas, i * W, j * HH, W, HH); x.fillStyle = '#fff'; x.fillText(j ? name : `${n} ${c.tr.mode} ${c.tr.vault ? c.tr.vault.kind : c.tr.land ? c.tr.land.kind : ''} ${(c.tr.ct || 0).toFixed(2)}`, i * W + 4, j * HH + 12); });
          }
          return { url: s.toDataURL('image/jpeg', 0.88), trail: c.runner.trail.join('>') };
        }, { who, id, W, HH, from, to, dist, tiles });
        fs.writeFileSync(path.join(out, `${who}_${id}_sides.jpg`), Buffer.from(r.url.split(',')[1], 'base64')); console.log(who, id, r.trail); continue;
      }
      const r = await pg.evaluate(async ({ who, id, W, HH, every, cols, from, to, v, dist }) => {
        const c = window.course; await c.put(who, id); c.size(W, HH);
        const tiles = [], canvas = document.getElementById('view'); let n = 0, was = 'ground', active = 0, first = 0;
        // (from a little before the move to a little after it)
        const ring = [];
        for (; n < 60 * 25; n++) {
          const end = c.step(); const m = c.tr.mode, busy = m !== 'ground';
          if (busy && !active) { active = n; }
          if (n % every === 0 && n >= from && n <= to) {
            c.view(v === 'front' ? 0.35 + Math.PI : v === 'back' ? 0.3 : v === '34' ? 2.2 : Math.PI / 2, dist); c.draw();
            const t = document.createElement('canvas'); t.width = W; t.height = HH; const x = t.getContext('2d'); x.drawImage(canvas, 0, 0, W, HH);
            x.fillStyle = '#000a'; x.fillRect(0, 0, W, 17); x.fillStyle = '#fff'; x.font = '12px sans-serif'; const p = c.f.placedClip || '';
            const vt = c.tr.vault ? c.tr.vault.kind : c.tr.land ? c.tr.land.kind : ''; x.fillText(`${n} ${m} ${vt} t${c.tr.ct.toFixed(2)} v${c.tr.speed.toFixed(1)} y${c.f.pos.y.toFixed(2)}`, 4, 12);
            ring.push([busy, t]);
          }
          if (end) break;
        }
        const a = Math.max(0, ring.findIndex((q) => q[0]) - 2); let b = ring.length - 1; while (b > a && !ring[b][0]) b--; const T = ring.slice(a, b + 4).map((q) => q[1]);
        const s = document.createElement('canvas'); s.width = cols * W; s.height = Math.ceil(T.length / cols) * HH; const x = s.getContext('2d'); T.forEach((t, i) => x.drawImage(t, (i % cols) * W, Math.floor(i / cols) * HH));
        return { url: s.toDataURL('image/jpeg', 0.86), n, trail: c.runner.trail.join('>'), stuck: c.runner.stuck };
      }, { who, id, W, HH, every, cols, from, to, v, dist });
      fs.writeFileSync(path.join(out, `${who}_${id}${v === 'side' ? '' : '_' + v}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
      console.log(who, id, r.n, r.trail, r.stuck !== undefined ? `STUCK ${r.stuck}` : '');
    }
  }
  await br.close(); srv.close();
})();
