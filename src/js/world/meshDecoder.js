/**
 * The worlds' packed models (tools/dracopack.mjs) unpacked off the main thread, on as many workers as the phone has cores
 * to spare, while the page draws its loading screen: the landmarks' (Mata Nui) and the underworld's geometry. Where the
 * page may have no worker the main thread does it itself. The workers end with the work.
 */
import { unpackMeshes, splitMeshes } from './data/dracomesh.js';

const WORK = `const U = ${unpackMeshes.toString()};
let D = null;
onmessage = async (e) => { const [n, a, b] = e.data;
  try {
    if (!D) D = await DracoDecoderModule({ wasmBinary: a });
    if (!b) { postMessage([n, null]); return; }
    const m = U(D, b), all = new Set();
    for (const g of m) for (const k in g) if (g[k] && g[k].buffer) all.add(g[k].buffer);
    postMessage([n, m], [...all]);
  } catch (x) { postMessage([n, null, String(x && x.message || x)]); } };`;

/** How many workers: a core is left to the page, and more than four gain nothing worth their memory. */
export const workersFor = (cores) => Math.max(1, Math.min(4, (cores || 2) - 1));

/** One worker with the decoder in it: `run(bytes)` -> its meshes. Rejects if the worker cannot be had. */
async function startWorker(dec) {
  const url = URL.createObjectURL(new Blob([dec.text, '\n', WORK], { type: 'text/javascript' }));
  const w = new Worker(url), wait = new Map();
  let jobs = 0;
  const fail = (e) => { for (const [, no] of wait.values()) no(new Error((e && e.message) || 'the mesh worker stopped')); wait.clear(); };
  w.onmessage = (e) => { const [n, m, x] = e.data, [ok, no] = wait.get(n); wait.delete(n); if (x) no(new Error(x)); else ok(m); };
  w.onerror = fail;
  const ask = (...msg) => new Promise((ok, no) => { wait.set(++jobs, [ok, no]); w.postMessage([jobs, ...msg]); });
  try { await ask(dec.wasm); } catch (e) { w.terminate(); throw e; } finally { URL.revokeObjectURL(url); }
  return { run: (bytes) => ask(null, bytes), end: () => w.terminate() };
}

/** The same on the main thread. */
async function startHere(dec) {
  const make = new Function(`${dec.text}\nreturn DracoDecoderModule;`)(), D = await make({ wasmBinary: dec.wasm });
  // (a breath between files, so that the loading screen moves)
  return { run: async (bytes) => { await new Promise((r) => setTimeout(r, 0)); return unpackMeshes(D, bytes); }, end() {} };
}

/**
 * Every packed file of `files` unpacked. Each file is let go of (`files[id] = null`) once it is.
 * @param {Object<string, Uint8Array>} files by id
 * @param {{text:string, wasm:Uint8Array}} dec the decoder (dist/world/meshdec.js)
 * @param {{cores?:number, piece?:number, worker?:function, here?:function}} [o] `piece`: a file larger than this is cut
 *   up for several workers (bytes)
 * @returns {Promise<Map<string, object[]>>} id -> its meshes (data/dracomesh.js unpackMeshes)
 */
export async function decodeMeshes(files, dec, { cores = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency, piece = 2 << 20, worker = startWorker, here = startHere } = {}) {
  const jobs = [], out = new Map();
  for (const [id, bytes] of Object.entries(files)) {
    if (!bytes || !bytes.length) continue;
    const cut = splitMeshes(bytes, piece), parts = new Array(cut.length);
    files[id] = null;
    out.set(id, parts);
    cut.forEach((b, i) => jobs.push({ b, parts, i }));
  }
  jobs.sort((a, b) => b.b.length - a.b.length);                       // (the large ones first: none is left for the end)
  let next = 0;
  const work = async (w) => { while (next < jobs.length) { const j = jobs[next++]; try { j.parts[j.i] = await w.run(j.b); j.b = null; } catch (e) { j.failed = true; throw e; } } };
  const crew = await Promise.all(Array.from({ length: Math.min(workersFor(cores), jobs.length) }, () => worker(dec).catch(() => null)));
  const able = crew.filter(Boolean);
  try { await Promise.all(able.map((w) => work(w).catch((e) => console.warn('the meshes: a worker gave up:', e)))); } finally { for (const w of able) w.end(); }
  const left = jobs.filter((j) => j.b);
  if (left.length) { const w = await here(dec); for (const j of left) { j.parts[j.i] = await w.run(j.b); j.b = null; } w.end(); }
  for (const [id, parts] of out) out.set(id, parts.length === 1 ? parts[0] : parts.flat());
  return out;
}
