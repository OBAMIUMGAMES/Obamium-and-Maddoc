// shots.cjs <page dir> <out prefix> <WxH> <scale> name=ex,ey,ez,tx,ty,tz,fov ... | name (a view of the page)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), [D, OUT, WH, SC, ...L] = process.argv.slice(2);
(async () => {
  const s = http.createServer((q, r) => { const f = D + '/' + (q.url === '/' ? 'index.html' : q.url.slice(1)); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('html') ? 'text/html' : f.endsWith('jpg') ? 'image/jpeg' : 'application/json'); fs.createReadStream(f).pipe(r); }).listen(0);
  const [w, h] = WH.split('x').map(Number), b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +SC, reducedMotion: 'reduce' });
  p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && console.log('ERR', m.text().slice(0, 600))); p.on('pageerror', e => console.log('PE', e.message));
  await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('/home/user/tjs/node_modules/three/' + r.request().url().split('three@0.170.0/')[1]) }));
  await p.route('https://fonts.**', r => r.abort());
  await p.goto(`http://localhost:${s.address().port}/`); await p.waitForFunction('window.ready', null, { timeout: 90000 }); await p.waitForTimeout(1800);
  for (const l of L) {
    const [n, v] = l.split('='); if (v) { const q = v.split(',').map(Number); await p.evaluate(q => cam(q.slice(0, 3), q.slice(3, 6), q[6]), q); } else await p.evaluate(n => go(n, true), n.replace(/_/g, ' '));
    await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}${n}.jpg`, quality: 88, type: 'jpeg', timeout: 90000 });
  }
  await b.close(); s.close();
})();
