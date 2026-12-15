import { pathToFileURL } from 'node:url';
const { paceRate } = await import(pathToFileURL('/home/user/Obamium-and-Maddoc/src/js/perf/pacer.js').href);
for (const [hz, want] of [[60,30],[60,40],[60,60],[90,30],[90,40],[90,60],[120,30],[120,40],[120,60]]) {
  const r = paceRate(hz, want); console.log(`display ${hz} Hz, mode wants ${want} FPS -> paced ${r.fps.toFixed(1)} FPS (every ${r.every} refresh), interval ${(1000/r.fps).toFixed(1)} ms`);
}
