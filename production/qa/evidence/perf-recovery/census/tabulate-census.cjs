// Tabulate census JSONL outputs (0.30.0, 0.31.0, 0.31.1) for the count comparison.
const fs = require('fs');
const files = process.argv.slice(2);
const out = {};
for (const f of files) {
  const rows = fs.readFileSync(f, 'utf8').trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  const head = rows[0];
  const key = f.replace(/^.*census-/, '').replace(/\.jsonl$/, '');
  out[key] = { head, scenes: {} };
  for (const r of rows.slice(1)) {
    if (!r.scene || !r.idle) continue;
    const idle = r.idle || {};
    const run = r.run || r.running || {};
    const pick = (o) => {
      if (!o || !o.passes) return null;
      let main = null, shadow = null;
      for (const [k, v] of Object.entries(o.passes)) {
        if (k.startsWith('main')) { if (!main || v.draws > main.draws) main = v; }
        else if (k.startsWith('fbo')) { if (!shadow || v.draws > shadow.draws) shadow = v; }
      }
      const g = (o.groups || {});
      return {
        draws: main ? main.draws : null, tris: main ? main.tris : null,
        sDraws: shadow ? shadow.draws : null, sTris: shadow ? shadow.tris : null,
        gl: g.total, uniforms: g.uniforms, texBinds: g.textureBinds, ms: o.wallMsPerFrame,
        up: o.bytesPerFrame ? Object.values(o.bytesPerFrame).reduce((a, b) => a + b, 0) : null,
      };
    };
    out[key].scenes[r.scene] = { idle: pick(idle), run: pick(run), extra: Object.keys(r).filter(k => !['scene', 'idle', 'run', 'running', 'player'].includes(k)) };
  }
}
console.log(JSON.stringify(out, null, 1).slice(0, 200));
const names = new Set();
for (const k of Object.keys(out)) for (const s of Object.keys(out[k].scenes)) names.add(s);
const fmt = (x) => x == null ? '   -' : String(x).padStart(8);
console.log('\nSCENE / BUILD:  main draws / main tris / shadow draws / shadow tris / GL calls (idle)');
for (const s of names) {
  console.log('\n' + s);
  for (const k of Object.keys(out)) {
    const e = out[k].scenes[s]; if (!e || !e.idle) continue;
    const i = e.idle;
    console.log('  ' + k.padEnd(8) + fmt(i.draws) + fmt(i.tris) + fmt(i.sDraws) + fmt(i.sTris) + fmt(i.gl) + ' uni ' + fmt(i.uniforms) + ' tex ' + fmt(i.texBinds) + ' up ' + fmt(i.up) + ' ms ' + fmt(i.ms) + (e.run ? '  RUN: ' + fmt(e.run.draws) + fmt(e.run.tris) + fmt(e.run.gl) : ''));
  }
}
