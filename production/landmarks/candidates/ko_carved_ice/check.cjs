// check.cjs <page dir> <spots.json> <from> <to> <out.json>: from every spot, eight ways round: how much of the picture is the back of a face, and whose
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), [D, SP, A, B, OUT] = process.argv.slice(2);
(async () => {
  const s = http.createServer((q, r) => { const f = D + '/' + (q.url === '/' ? 'index.html' : q.url.slice(1)); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } let b = fs.readFileSync(f); if (f.endsWith('html')) b = String(b).replace('wait.remove(); window.ready = true;', 'wait.remove(); renderer.setAnimationLoop(null); window.S3 = { scene, THREE, MATS, renderer }; window.ready = true;').replace('scene.add(o);\n      }\n    }', "o.name = name + '|' + s.m; scene.add(o);\n      }\n    }"); r.setHeader('content-type', f.endsWith('html') ? 'text/html' : f.endsWith('jpg') ? 'image/jpeg' : 'application/json'); r.end(b); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 320, height: 240 } }); p.on('pageerror', e => console.log('PE', e.message));
  await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('/home/user/tjs/node_modules/three/' + r.request().url().split('three@0.170.0/')[1]) })); await p.route('https://fonts.**', r => r.abort());
  await p.goto(`http://localhost:${s.address().port}/`); await p.waitForFunction('window.ready', null, { timeout: 90000 });
  const spots = JSON.parse(fs.readFileSync(SP)).slice(+A, +B);
  const res = await p.evaluate(spots => {
    const { scene, THREE } = S3, W = 176, H = 132, r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(W, H); r.outputColorSpace = THREE.LinearSRGBColorSpace;
    const S = new THREE.Scene(), names = []; S.background = new THREE.Color(0, 1, 0);
    for (const o of scene.children.slice()) if (o.isInstancedMesh) {
      if (/beam/.test(o.name)) continue;
      const dbl = [].concat(o.material)[0]?.side === THREE.DoubleSide, i = names.push(o.name);
      const f = new THREE.InstancedMesh(o.geometry, new THREE.MeshBasicMaterial({ color: 0, side: dbl ? 2 : 0 }), o.count); f.instanceMatrix = o.instanceMatrix; f.frustumCulled = o.count < 2; S.add(f);
      if (!dbl) { const g = new THREE.InstancedMesh(o.geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0, i / 255), side: 1 }), o.count); g.instanceMatrix = o.instanceMatrix; g.frustumCulled = o.count < 2; S.add(g); }
    }
    const T = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), cam = new THREE.PerspectiveCamera(74, W / H, .08, 700), out = [];
    for (const [x, y, z] of spots) for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + .3, up = (k % 2 ? .28 : -.12); cam.position.set(x, z, -y); cam.lookAt(x + Math.cos(a), z + up, -y - Math.sin(a)); r.setRenderTarget(T); r.render(S, cam); r.readRenderTargetPixels(T, 0, 0, W, H, px);
      const c = {}; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 200) { const m = names[px[i + 2] - 1]; c[m] = (c[m] || 0) + 1; n++; }
      if (n > 6) out.push({ at: [x, y, z], a: +a.toFixed(2), up, n, c });
    }
    return out;
  }, spots);
  fs.writeFileSync(OUT, JSON.stringify(res)); await b.close(); s.close();
})();
