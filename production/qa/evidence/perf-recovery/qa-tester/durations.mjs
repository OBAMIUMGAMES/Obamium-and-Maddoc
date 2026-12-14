// read-only: imports the repo's own modules to compute what the shipped code will do
import { pathToFileURL } from 'node:url';
const R = '/home/user/Obamium-and-Maddoc/src/js/';
const { CONFIG } = await import(pathToFileURL(R + 'config.js').href);
const { benchSteps, benchSeconds } = await import(pathToFileURL(R + 'perf/benchmark.js').href);
const { drawRatio, bufferAt } = await import(pathToFileURL(R + 'perf/resolution.js').href);
const B = CONFIG.perf.bench;
const labCfg = { ...B.lab, stops: [], abStops: B.lab.stops };
console.log('ROUTE seconds', benchSeconds(B), 'steps', benchSteps(B).length);
console.log('LAB   seconds', benchSeconds(labCfg), 'steps', benchSteps(labCfg).length, 'views per stop', labCfg.ab.length + (labCfg.abRebase && labCfg.ab[0]==='base' ? 1 : 0));
console.log('route stops', B.stops.length, 'run stops', B.stops.filter(s=>s.run).length, 'A/B views', B.ab.length);
const res = CONFIG.perf.resolution, sc = CONFIG.perf.levels.scale;
for (const [name, s] of [['Tab S9 FE', { cssW: 1316, cssH: 823, dpr: 1.75 }], ['Galaxy S24 (780x360 css @3.0, from the report)', { cssW: 780, cssH: 360, dpr: 3 }]]) {
  console.log('\n' + name);
  for (const [lab, k] of [['full / base', 1], ['res85 (rung 1)', 0.85], ['res72 (rung 2)', 0.72], ['res60 (rung 3 = last)', 0.6]]) {
    const r = drawRatio(s, res, k), b = bufferAt(s, r);
    console.log(`  ${lab.padEnd(22)} ratio ${r.toFixed(4)}  buffer ${b.w}x${b.h}  ${b.mp.toFixed(3)} MP`);
  }
}
console.log('\nlevels', JSON.stringify(CONFIG.perf.levels), '\nmodes', JSON.stringify(CONFIG.perf.modes));
console.log('ladder', JSON.stringify(CONFIG.perf.ladder));
