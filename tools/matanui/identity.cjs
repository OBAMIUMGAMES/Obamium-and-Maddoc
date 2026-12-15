'use strict';
// IDENTITY CHECK - the Stage 0 diagnostic build's exit test: with every switch off, a build draws the owner's 0.31.1's
// frames (production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md, section 6).
//
//   node tools/matanui/identity.cjs --cand <dist> [--label cand] [--ref build/diag/www/ref] [--apk builds/toaku-desert-brawl.apk]
//        [--sizes full,floor] [--only "TK COURT",...] [--steps 150] [--ref-runs 2] [--out <dir>] [--png all|ref|cand|none]
//        [--json <file>] [--keys] [--restore[=id,...]] [--markers <file>] [--markers-live <dist>]
//
// The reference is assets/www of the owner's APK (0.31.1), unzipped to build/diag/www/ref on first use and checked
// against the APK's sizes and CRC-32s on every run. The candidate is any web build (a dist/ directory).
//
// Before any frame: world/*.js must be byte-identical in both (else a toolchain difference: it stops); every other file's
// SHA-256 is listed. --markers <file>: the candidate's game.js (a DIAG=0 build) must hold none of the file's strings (one a
// line, # comments; or a JSON array). --markers-live <dist>: each of them must be in that build's game.js (a DIAG=1 build:
// proves the list is not vacuous; a marker missing there is a setup error).
//
// The frames. Each build runs in its own browser with a fresh profile (perflab.cjs's launch args: SwiftShader, so the
// game takes the RGBA8 texture path, not ASTC):
//   - an init script, the same in both builds: Math.random seeded (mulberry32, seed 1, its calls counted); performance.now
//     and Date.now on a virtual clock only the harness moves (1000/60 ms before each step); requestAnimationFrame handed
//     that clock; __game.manual set the moment main.js defines window.__game (no frame of the real loop runs at all);
//   - enterWorld('toaku', 'ta_beach'); the hour at 10 and the island's clock paused (map.sky.setHour, map.day.pause); #hud
//     hidden;
//   - size "full": the viewport 1316x823 at deviceScaleFactor 1, the buffer the game chooses (printed; the plan: 1027x642);
//     size "floor": the ladder frozen at rung 9 and applied as perflab does (perfManager.applyLevels; the plan: 616x385);
//   - at each lab stop (CONFIG.perf.bench.lab.stops, read from the page): benchHost.place(stop), view(yaw() + stop.yaw),
//     `steps` x step(1); renderOnly() and readPixels of the whole default framebuffer in the same task -> SHA-256 of the
//     bytes as read (bottom row first); renderOnly() again, which must hash the same (the render is pure); renderStats(),
//     the sorted programs() keys; the GL calls of one renderOnly() per method (every function of the context instance
//     wrapped, then put back as it was, the game's own wrappers included);
//   - after the stops: renderer.info.programs.length.
// The reference runs twice: a stop where it differs from itself, or does not render purely, is INVALID (not compared).
// A candidate that is the reference directory itself is the second reference run.
// Pass: every hash equal; renderStats, GL calls per method, program keys, buffer sizes, the stop list and the final
// program count equal. Where a hash differs it prints the pixels differing by more than 8 levels and the largest
// difference (diagnostics: the pass is exact equality). Reported, not judged: placement, poses, Math.random calls, frames
// rendered, the context's own properties, GL errors.
//
// --restore (the candidate only, a DIAG=1 build), after its identity stops, each stop again. The lists come from
// window.__diag.state() = { switches: { id: bool }, kinds: { id: state }, kindStates, probe, probes, shadows, shadowModes,
// kindStatesFor, hour, ... }: every boolean switch (set(id, true), MSAA excepted: it reloads), every kind in every state
// but 'off' (kind(id, state); a kind's states are kindStatesFor[id] || kindStates: the HUD's are off and both), every probe (probe(id)), every shadow mode but 'on' (shadows(mode)) and the hour hold (hour(10)).
// Each: note the frame (hash, renderStats, program keys) and the state (hour, paused, the stored records, the ladder, the
// pixel ratio, the context's own properties, __diag.state()); switch on and draw two frames; put back what state() said at
// the start (set false, kind 'off', probe null, shadows 'on', hour(null)) and draw: everything must equal what was noted.
// A list state() lacks falls back to the plan's (printed). Anything not off at the start fails. renderOnly() only, so the
// scene does not move. --restore=a,b limits it to those items (id, kind:id or the printed label).
//
// Exit: 0 PASS, 1 FAIL, 2 INVALID (the reference is not deterministic there), 3 setup error.
// Evidence: --out <dir> keeps one PNG per stop, size and build (--png: all | ref | cand | none; lossless, decoded back and
// checked) and the report (--json, default <out>/identity-<label>.json). A run with --only, --steps other than 150 or one
// size is labelled partial: it is not the exit test.
// What it cannot prove (section 6): the Mali's pixels, frame time on the device, the paced loop (manual stepping bypasses
// pm.tick / frameDone), the WebView.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../..');
const LAUNCH_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];  // perflab.cjs's
const VIEWPORT = { width: 1316, height: 823 };
const SEED = 1;
const EPOCH = Date.UTC(2026, 11, 14, 10, 0, 0);   // Date.now() at virtual time 0 (fixed; the same in every run)
const STEP_MS = 1000 / 60;
const HOUR = 10;
const FLOOR_RUNG = 9;
const OVER = 8;                                    // levels: the diagnostic count of a differing frame
const PLAN_BUFFER = { full: [1027, 642], floor: [616, 385] };
// --restore's lists when __diag.state() lacks them (the plan's section 2; the merged design's state() lists its own)
const FALLBACK_PROBES = ['flat', 'discard', 'quarter', 'clear', 'tri'];
const FALLBACK_SHADOW_MODES = ['on', 'pass', 'off'];
const FALLBACK_KIND_STATES = ['off', 'both', 'main', 'shadow'];
const FALLBACK_KIND_STATES_FOR = { hud: ['off', 'both'] };   // (the HUD is DOM: no main or shadow pass)
const EXIT = { PASS: 0, FAIL: 1, INVALID: 2, ERROR: 3 };
const BOOL_FLAGS = new Set(['keys', 'help']);

class SetupError extends Error {}

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rel = (p) => path.relative(process.cwd(), p) || '.';
const json = (o) => JSON.stringify(o);
const same = (a, b) => json(a) === json(b);
const cut = (s, n = 240) => (String(s).length > n ? `${String(s).slice(0, n)}...` : String(s));
const short = (h) => (h ? h.slice(0, 12) : '-');
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
const log = (s) => console.log(s);

function parseFlags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([\w-]+)(?:=(.*))?$/.exec(argv[i]);
    if (!m) throw new SetupError(`unexpected argument: ${argv[i]}`);
    let v = m[2];
    if (v === undefined) v = BOOL_FLAGS.has(m[1]) || i + 1 >= argv.length || argv[i + 1].startsWith('--') ? true : argv[++i];
    f[m[1]] = v;
  }
  return f;
}
const str = (v) => (v === undefined || v === true ? null : String(v));

function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const t = e.isSymbolicLink() ? fs.statSync(p) : e;   // (a link counts as what it points to: the browser follows it)
    if (t.isDirectory()) listFiles(p, base, out);
    else if (t.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out.sort();
}

// ---------- the reference: assets/www of the owner's APK ----------
/** The entries of a zip (an APK) and a reader of one entry's bytes (stored or deflated; size and CRC-32 checked). */
function readZip(file) {
  const buf = fs.readFileSync(file);
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new SetupError(`${rel(file)}: not a zip (no end of central directory)`);
  const n = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16);
  if (n === 0xffff || cdOff === 0xffffffff) throw new SetupError(`${rel(file)}: zip64 is not supported`);
  const entries = [];
  for (let p = cdOff, k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new SetupError(`${rel(file)}: bad central directory entry ${k}`);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    entries.push({
      name: buf.toString('utf8', p + 46, p + 46 + nl), method: buf.readUInt16LE(p + 10), crc: buf.readUInt32LE(p + 16),
      csize: buf.readUInt32LE(p + 20), size: buf.readUInt32LE(p + 24), lho: buf.readUInt32LE(p + 42),
    });
    p += 46 + nl + xl + cl;
  }
  const data = (en) => {
    const q = en.lho;
    if (buf.readUInt32LE(q) !== 0x04034b50) throw new SetupError(`${rel(file)}: bad local header of ${en.name}`);
    const start = q + 30 + buf.readUInt16LE(q + 26) + buf.readUInt16LE(q + 28), raw = buf.subarray(start, start + en.csize);
    const out = en.method === 0 ? Buffer.from(raw) : en.method === 8 ? zlib.inflateRawSync(raw) : null;
    if (!out) throw new SetupError(`${en.name}: compression method ${en.method} is not supported`);
    if (out.length !== en.size || zlib.crc32(out) !== en.crc) throw new SetupError(`${en.name}: size or CRC-32 does not match the APK's directory`);
    return out;
  };
  return { sha256: sha(buf), entries, data };
}

/** build/diag/www/ref: unzipped from the APK if absent; always checked against it (sizes, CRC-32s, no extra file). */
function ensureRef(apk, refDir) {
  if (!fs.existsSync(apk)) throw new SetupError(`the owner's APK is not at ${rel(apk)}`);
  const zip = readZip(apk);
  const www = zip.entries.filter((e) => e.name.startsWith('assets/www/') && !e.name.endsWith('/'));
  if (!www.length) throw new SetupError(`${rel(apk)} has no assets/www/`);
  const name = (e) => e.name.slice('assets/www/'.length);
  let extracted = false;
  if (!fs.existsSync(refDir)) {
    const tmp = `${refDir}.tmp-${process.pid}`;
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const e of www) { const f = path.join(tmp, name(e)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, zip.data(e)); }
    fs.renameSync(tmp, refDir);
    extracted = true;
  }
  const want = new Map(www.map((e) => [name(e), e])), bad = [];
  for (const f of listFiles(refDir)) if (!want.has(f)) bad.push(`${f}: not in the APK`);
  for (const [f, e] of want) {
    const p = path.join(refDir, f);
    if (!fs.existsSync(p)) { bad.push(`${f}: missing`); continue; }
    const b = fs.readFileSync(p);
    if (b.length !== e.size || zlib.crc32(b) !== e.crc) bad.push(`${f}: differs from the APK`);
  }
  if (bad.length) throw new SetupError(`${rel(refDir)} is not the APK's assets/www (remove it to unzip again): ${bad.join('; ')}`);
  return { apk: rel(apk), apkSha256: zip.sha256, entries: www.length, extracted };
}

// ---------- the static checks ----------
function inventory(dir) { const m = new Map(); for (const f of listFiles(dir)) m.set(f, sha(fs.readFileSync(path.join(dir, f)))); return m; }

function readMarkers(file) {
  const t = fs.readFileSync(file, 'utf8');
  try { const j = JSON.parse(t); if (Array.isArray(j)) return j.map(String).filter(Boolean); } catch (_) { /* a text file */ }
  return t.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
}

function staticChecks(refDir, candDir, flags) {
  const a = inventory(refDir), b = inventory(candDir);
  const files = [...new Set([...a.keys(), ...b.keys()])].sort().map((n) => ({
    name: n, ref: a.get(n) || null, cand: b.get(n) || null,
    status: !a.has(n) ? 'only-cand' : !b.has(n) ? 'only-ref' : a.get(n) === b.get(n) ? 'same' : 'differs',
  }));
  const world = files.filter((f) => /^world\/[^/]+\.js$/.test(f.name));
  const res = { files, worldIdentical: world.length > 0 && world.every((f) => f.status === 'same'), markers: null };
  const mfile = str(flags.markers);
  if (flags.markers !== undefined) {
    if (!mfile) throw new SetupError('--markers needs a file (one marker string a line, or a JSON array)');
    const list = readMarkers(path.resolve(mfile));
    if (!list.length) throw new SetupError(`--markers ${mfile}: no marker strings in it`);
    const game = fs.readFileSync(path.join(candDir, 'game.js'), 'utf8');
    res.markers = { file: rel(path.resolve(mfile)), markers: list, foundInCand: list.filter((m) => game.includes(m)) };
    const live = str(flags['markers-live']);
    if (live) {
      const lg = fs.readFileSync(path.join(path.resolve(live), 'game.js'), 'utf8');
      res.markers.live = rel(path.resolve(live));
      res.markers.missingInLive = list.filter((m) => !lg.includes(m));
      if (res.markers.missingInLive.length) {
        throw new SetupError(`--markers-live ${live}: not in its game.js, so the check would be vacuous: ${res.markers.missingInLive.join(', ')}`);
      }
    }
  }
  return res;
}

// ---------- in the page (each function self-contained: Playwright sends its source) ----------
/** The init script: seeded Math.random, the virtual clock, requestAnimationFrame on it, __game.manual from its birth. */
function installDeterminism({ seed, epoch }) {
  if (window.__vclock) return;
  let a = seed >>> 0, calls = 0, now = 0;
  const random = function random() {   // mulberry32
    calls++;
    a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Object.defineProperty(Math, 'random', { value: random, writable: true, configurable: true });
  Object.defineProperty(performance, 'now', { value: function now_() { return now; }, writable: true, configurable: true });
  Object.defineProperty(Date, 'now', { value: function now_() { return epoch + now; }, writable: true, configurable: true });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function requestAnimationFrame(cb) { return raf(() => cb(now)); };
  let game;
  Object.defineProperty(window, '__game', {
    configurable: true, enumerable: true,
    get() { return game; },
    set(v) { game = v; if (v && typeof v === 'object') v.manual = true; },
  });
  Object.defineProperty(window, '__vclock', {
    value: Object.freeze({ get t() { return now; }, advance(ms) { now += ms; return now; }, get randomCalls() { return calls; } }),
  });
}

async function pageEnter() {
  const g = window.__game;
  g.manual = true;
  return await g.enterWorld('toaku', 'ta_beach');
}

/** The hour held, the HUD hidden, the ladder at its floor (size "floor"); what the build chose. */
function pageSetup({ hour, floor, rung, epoch }) {
  const g = window.__game, G = g.G, map = G.map, R = g.renderer, gl = R.getContext(), pm = g.perfManager.pm;
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  if (!map || !map.sky || !map.day) throw new Error('the island has no map.sky.setHour / map.day.pause');
  map.sky.setHour(hour, true);
  map.day.pause(true);
  if (floor) { pm.ladder.frozen = true; pm.ladder.level = rung; g.perfManager.applyLevels(); }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    build: typeof g.BUILD === 'string' ? g.BUILD : null,
    gl: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    attributes: gl.getContextAttributes(),
    css: [R.domElement.clientWidth, R.domElement.clientHeight], canvas: [R.domElement.width, R.domElement.height],
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], pixelRatio: R.getPixelRatio(),
    ladder: { level: pm.ladder.level, frozen: pm.ladder.frozen }, levels: JSON.parse(JSON.stringify(g.perfManager.levels)),
    hour: map.day.state.hour, paused: map.day.state.paused, manual: g.manual === true,
    virtual: performance.now() === window.__vclock.t && Date.now() === epoch + window.__vclock.t,
    clock: window.__vclock.t, randomCalls: window.__vclock.randomCalls,
    stops: g.CONFIG.perf.bench.lab.stops.map((s) => JSON.parse(JSON.stringify(s))),
  };
}

/** A lab stop: placed and viewed as the benchmark does, then `steps` fixed steps on the virtual clock. */
function pageSettle({ index, steps, stepMs }) {
  const g = window.__game, G = g.G, host = g.perfManager.benchHost, stop = g.CONFIG.perf.bench.lab.stops[index];
  const placed = !!host.place(stop);
  const yaw = host.yaw() + (stop.yaw || 0);
  host.view(yaw);
  for (let k = 0; k < steps; k++) { window.__vclock.advance(stepMs); g.step(1); }
  const p = G.player.pos, c = g.camera.position;
  return { placed, yaw, player: [p.x, p.y, p.z], camera: [c.x, c.y, c.z] };
}

/** renderOnly(), then the whole default framebuffer read in this same task (base64: the hash is taken in Node). */
function pageGrab(full) {
  const g = window.__game, R = g.renderer, gl = R.getContext();
  g.renderOnly();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
  const readFb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), packBuf = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
  const pack = [[gl.PACK_ALIGNMENT, 4], [gl.PACK_ROW_LENGTH, 0], [gl.PACK_SKIP_PIXELS, 0], [gl.PACK_SKIP_ROWS, 0]].map(([p, d]) => [p, d, gl.getParameter(p)]);
  if (readFb) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  if (packBuf) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  for (const [p, d, v] of pack) if (v !== d) gl.pixelStorei(p, d);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const [p, d, v] of pack) if (v !== d) gl.pixelStorei(p, v);
  if (packBuf) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, packBuf);
  if (readFb) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, readFb);
  const glError = gl.getError();
  let s = '';
  for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000));
  const out = { w, h, b64: btoa(s), glError, readFbBound: !!readFb, packBufBound: !!packBuf, packChanged: pack.some(([, d, v]) => v !== d), lost: gl.isContextLost() };
  if (full) {
    out.stats = g.renderStats();
    out.programs = g.programs().slice().sort();
    out.frame = R.info.render.frame;
    out.glOwn = Object.getOwnPropertyNames(gl).sort();
    out.clock = window.__vclock.t;
    out.randomCalls = window.__vclock.randomCalls;
  }
  return out;
}

/** The GL calls of one renderOnly(), per method: every function of the context instance wrapped, then put back. */
function pageCount() {
  const g = window.__game, gl = g.renderer.getContext();
  const names = new Set();
  for (let o = Object.getPrototypeOf(gl); o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
    for (const k of Object.getOwnPropertyNames(o)) {
      const d = Object.getOwnPropertyDescriptor(o, k);
      if (k !== 'constructor' && d && typeof d.value === 'function') names.add(k);
    }
  }
  for (const k of Object.getOwnPropertyNames(gl)) { const d = Object.getOwnPropertyDescriptor(gl, k); if (d && typeof d.value === 'function') names.add(k); }
  const ownOf = () => Object.getOwnPropertyNames(gl).sort().map((k) => [k, Object.getOwnPropertyDescriptor(gl, k).value]);
  const before = ownOf();
  const counts = {}, saved = [];
  for (const k of names) {
    const own = Object.getOwnPropertyDescriptor(gl, k), f = gl[k];
    saved.push([k, own]);
    Object.defineProperty(gl, k, { configurable: true, enumerable: false, writable: true, value: function () { counts[k] = (counts[k] || 0) + 1; return f.apply(this, arguments); } });
  }
  try { g.renderOnly(); } finally { for (const [k, own] of saved) { if (own) Object.defineProperty(gl, k, own); else delete gl[k]; } }
  const after = ownOf();
  const sorted = {};
  let total = 0;
  for (const k of Object.keys(counts).sort()) { sorted[k] = counts[k]; total += counts[k]; }
  return { total, methods: Object.keys(sorted).length, wrapped: names.size, counts: sorted, unwrapped: before.length === after.length && before.every(([k, v], i) => after[i][0] === k && after[i][1] === v) };
}

/** What a switch must leave as it found it, besides the frame. */
function pageState() {
  const g = window.__game, G = g.G, R = g.renderer, gl = R.getContext(), pm = g.perfManager.pm, day = G.map && G.map.day, D = window.__diag;
  const store = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); store[k] = localStorage.getItem(k); }
  return {
    hour: day ? day.state.hour : null, paused: day ? day.state.paused : null, store, ladder: [pm.ladder.level, pm.ladder.frozen],
    pixelRatio: R.getPixelRatio(), glOwn: Object.getOwnPropertyNames(gl).sort(),
    diag: D && typeof D.state === 'function' ? JSON.stringify(D.state()) : null,
  };
}

/** What the diag build lists (window.__diag.state(); the merged design's console facade) and which calls it has. */
function pageDiagPlan() {
  const D = window.__diag;
  if (!D) return { error: 'window.__diag is missing: --restore needs a DIAG=1 build' };
  if (typeof D.state !== 'function') return { error: 'window.__diag has no state()' };
  const st = JSON.parse(JSON.stringify(D.state() || {}));
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null);
  const sw = obj(st.switches), kinds = obj(st.kinds);
  return {
    state: st,
    api: Object.fromEntries(['set', 'kind', 'probe', 'shadows', 'hour'].map((k) => [k, typeof D[k] === 'function'])),
    switches: sw ? Object.keys(sw).filter((k) => typeof sw[k] === 'boolean').map((k) => [k, sw[k]]) : null,
    kinds: kinds ? Object.entries(kinds).filter(([, v]) => typeof v === 'string') : null,
    kindStates: list(st.kindStates), probes: list(st.probes), shadowModes: list(st.shadowModes),
    kindStatesFor: obj(st.kindStatesFor) ? Object.fromEntries(Object.entries(st.kindStatesFor).map(([k, v]) => [k, list(v)]).filter(([, v]) => v)) : null,
    probe: st.probe === undefined ? null : st.probe, shadows: typeof st.shadows === 'string' ? st.shadows : null,
  };
}

/** One __diag call: `value` is the state to put the item in (on, or back to what state() said at the start). */
function pageDiagSwitch({ item, value }) {
  const D = window.__diag;
  if (item.kind === 'set') D.set(item.id, value);
  else if (item.kind === 'kind') D.kind(item.id, value);
  else if (item.kind === 'probe') D.probe(value);
  else if (item.kind === 'shadows') D.shadows(value);
  else if (item.kind === 'hour') D.hour(value);
  return true;
}

// ---------- one build, one size ----------
async function writePng(file, buf, w, h) {
  const sharp = require('sharp');
  const row = w * 4, flipped = Buffer.allocUnsafe(buf.length);
  for (let y = 0; y < h; y++) buf.copy(flipped, (h - 1 - y) * row, y * row, (y + 1) * row);   // (readPixels: bottom row first)
  let opaque = true;
  for (let i = 3; i < flipped.length; i += 4) if (flipped[i] !== 255) { opaque = false; break; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let img = sharp(flipped, { raw: { width: w, height: h, channels: 4 } });
  if (opaque) img = img.removeAlpha();
  await img.png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toFile(file);   // (lossless: no effort/quality, which quantise)
  const back = await sharp(file).raw().toBuffer({ resolveWithObject: true }), ch = back.info.channels;
  let lossless = back.info.width === w && back.info.height === h && ch === (opaque ? 3 : 4);
  for (let p = 0, q = 0; lossless && p < flipped.length; p += 4, q += ch) for (let c = 0; c < ch; c++) if (back.data[q + c] !== flipped[p + c]) { lossless = false; break; }
  return { file: rel(file), bytes: fs.statSync(file).size, sha256: sha(fs.readFileSync(file)), lossless, alphaDropped: opaque };
}

async function snap(page) {
  const f = await page.evaluate(pageGrab, true);
  const s = await page.evaluate(pageState);
  return { hash: sha(Buffer.from(f.b64, 'base64')), buffer: [f.w, f.h], stats: f.stats, programs: f.programs, ...s };
}

/** A programs() line without the program's id (its compile order): its name, uses and cache key. */
const keyOf = (s) => s.replace(/#\d+( x\d+ )/, '$1');
/**
 * Before and after a switch: `diffs` fail it. Programs are compared as the plan says, as the key set (with each key's
 * uses): a program released and compiled again under the same key gets a new id, which is only noted.
 */
function diffSnap(a, b) {
  const diffs = [], notes = [];
  for (const k of Object.keys(a)) {
    if (same(a[k], b[k])) continue;
    if (k === 'programs') {
      const ka = a.programs.map(keyOf).sort(), kb = b.programs.map(keyOf).sort();
      if (same(ka, kb)) { notes.push('programs compiled again under the same keys (new ids)'); continue; }
      const x = keysDiff(ka, kb);
      diffs.push(`programs: ${ka.length} -> ${kb.length}, ${x.onlyA.length} keys only before, ${x.onlyB.length} only after${x.onlyA[0] || x.onlyB[0] ? `, e.g. ${cut(x.onlyA[0] || x.onlyB[0], 160)}` : ''}`);
    } else if (a[k] && b[k] && typeof a[k] === 'object' && typeof b[k] === 'object' && !Array.isArray(a[k]) && !Array.isArray(b[k])) {
      diffs.push(`${k}: ${cut(json(fieldDiff(a[k], b[k])), 300)}`);   // (only the fields that moved: [before, after])
    } else diffs.push(`${k}: ${cut(json(a[k]), 160)} -> ${cut(json(b[k]), 160)}`);
  }
  return { diffs, notes };
}

/**
 * The --restore items from __diag.state(): each { on: the state exercised, back: what state() said at the start }.
 * A list state() lacks falls back to the plan's (noted, printed); a list it has, without the call to drive it, is a setup
 * error. `notOff`: what was not off at the start (a failure: the exit test is "every switch off").
 */
function restoreItems(plan, o) {
  const items = [], notes = [], notOff = [], skipped = [];
  const need = (fn, what) => { if (!plan.api[fn]) throw new SetupError(`--restore: state() lists ${what} but window.__diag has no ${fn}()`); };
  if (plan.switches) {
    if (plan.switches.length) need('set', 'boolean switches');
    for (const [id, v] of plan.switches) {
      if (/msaa/i.test(id)) { skipped.push(id); continue; }
      if (v) notOff.push(`${id}=true`);
      items.push({ kind: 'set', id, on: true, back: v, label: `set:${id}` });
    }
  } else notes.push('state() has no switches { id: bool }: no boolean switch exercised');
  if (plan.kinds) {
    let states = plan.kindStates;
    if (!states) { states = FALLBACK_KIND_STATES; notes.push(`state() has no kindStates: the plan's ${states.join(', ')}`); }
    let per = plan.kindStatesFor;
    if (!per) { per = FALLBACK_KIND_STATES_FOR; notes.push(`state() has no kindStatesFor: the merged design's ${json(per)}`); }
    if (plan.kinds.length) need('kind', 'kinds');
    for (const [id, v] of plan.kinds) {
      if (v !== 'off') notOff.push(`kind ${id}=${v}`);
      for (const s of per[id] || states) if (s !== 'off') items.push({ kind: 'kind', id, on: s, back: v, label: `kind:${id}=${s}` });
    }
  } else notes.push('state() has no kinds { id: state }: no kind exercised');
  let probes = plan.probes;
  if (probes) need('probe', 'probes');
  else if (plan.api.probe) { probes = FALLBACK_PROBES; notes.push(`state() has no probes list: the plan's ${probes.join(', ')}`); }
  else { probes = []; notes.push('state() has no probes list and window.__diag no probe(): no probe exercised'); }
  if (plan.probe !== null) notOff.push(`probe=${plan.probe}`);
  for (const p of probes) items.push({ kind: 'probe', id: p, on: p, back: plan.probe, label: `probe:${p}` });
  let modes = plan.shadowModes;
  if (modes) need('shadows', 'shadow modes');
  else if (plan.api.shadows) { modes = FALLBACK_SHADOW_MODES; notes.push(`state() has no shadowModes: the plan's ${modes.join(', ')}`); }
  else { modes = []; notes.push('state() has no shadowModes and window.__diag no shadows(): no shadow mode exercised'); }
  const shadows0 = plan.shadows === null ? 'on' : plan.shadows;
  if (plan.shadows === null && modes.length) notes.push("state() has no shadows: 'on' taken as the start");
  if (shadows0 !== 'on') notOff.push(`shadows=${shadows0}`);
  for (const m of modes) if (m !== 'on') items.push({ kind: 'shadows', id: m, on: m, back: shadows0, label: `shadows:${m}` });
  if (plan.api.hour) items.push({ kind: 'hour', id: HOUR, on: HOUR, back: null, label: `hour:${HOUR}` });
  else notes.push('window.__diag has no hour(): the hour hold not exercised');
  if (typeof o.restore !== 'string') return { items, notes, notOff, skipped };
  const want = o.restore.split(',').map((s) => s.trim()).filter(Boolean);
  return { items: items.filter((it) => want.includes(String(it.id)) || want.includes(`${it.kind}:${it.id}`) || want.includes(it.label)), notes, notOff, skipped };
}

async function restorePass(page, o, pick, stops) {
  const plan = await page.evaluate(pageDiagPlan);
  if (plan.error) throw new SetupError(`--restore: ${plan.error}`);
  const { items, notes, notOff, skipped } = restoreItems(plan, o);
  const say = (s) => log(`  [${o.size}] ${o.label} restore: ${s}`);
  for (const n of notes) say(n);
  if (skipped.length) say(`skipped (reloads the page): ${skipped.join(', ')}`);
  if (notOff.length) say(`NOT ALL OFF at the start: ${notOff.join(', ')}`);
  say(`${items.length} items a stop`);
  const res = { notes, notOffAtStart: notOff, skipped, items: items.map((it) => it.label), stateAtStart: plan.state, stops: [], failed: 0 };
  for (const i of pick) {
    await page.evaluate(pageSettle, { index: i, steps: o.steps, stepMs: STEP_MS });
    const r = { index: i, name: stops[i].name, checks: [] };
    for (const it of items) {
      const before = await snap(page);
      let error = null;
      try {
        await page.evaluate(pageDiagSwitch, { item: it, value: it.on });
        await page.evaluate(() => { window.__game.renderOnly(); });
        await page.evaluate(() => { window.__game.renderOnly(); });
        await page.evaluate(pageDiagSwitch, { item: it, value: it.back });
      } catch (e) { error = cut(e.message || e, 300); }
      const after = await snap(page);
      const d = diffSnap(before, after), ok = !error && !d.diffs.length;
      if (!ok) res.failed++;
      r.checks.push({ item: it.label, ok, error, diffs: d.diffs, notes: d.notes });
      log(`  [${o.size}] ${o.label} restore ${String(stops[i].name).padEnd(14)} ${it.label.padEnd(24)} ${ok ? `restored${d.notes.length ? ` (${d.notes.join('; ')})` : ''}` : `NOT RESTORED ${[error, ...d.diffs].filter(Boolean).join('; ')}`}`);
    }
    res.stops.push(r);
  }
  return res;
}

async function runBuild(o) {
  const T0 = Date.now(), timings = {};
  const browser = await chromium.launch({ args: LAUNCH_ARGS });
  const run = { label: o.label, dist: rel(o.dist), size: o.size, chromium: browser.version(), head: null, stops: [], tail: null, problems: [], problemCount: 0, timings };
  const px = new Map();
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    await context.addInitScript(installDeterminism, { seed: SEED, epoch: EPOCH });
    const page = await context.newPage();
    const note = (s) => { run.problemCount++; if (run.problems.length < 40) run.problems.push(cut(s, 400)); };
    page.on('pageerror', (e) => note(`pageerror: ${String(e.stack || e)}`));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') note(`${m.type()}: ${m.text()}`); });
    await page.goto(pathToFileURL(path.join(o.dist, 'index.html')).href, { timeout: 120000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 600000, polling: 250 });
    timings.readyMs = Date.now() - T0;
    if (!(await page.evaluate(pageEnter))) throw new Error(`${o.label}: enterWorld('toaku', 'ta_beach') returned false`);
    timings.enterMs = Date.now() - T0 - timings.readyMs;
    run.head = await page.evaluate(pageSetup, { hour: HOUR, floor: o.size === 'floor', rung: FLOOR_RUNG, epoch: EPOCH });
    if (!run.head.virtual || !run.head.manual) throw new Error(`${o.label}: the init script is not in force (virtual clock ${run.head.virtual}, manual ${run.head.manual})`);
    const h = run.head, stops = h.stops;
    log(`  [${o.size}] ${o.label.padEnd(8)} ${rel(o.dist)}: ${h.gl}; buffer ${h.buffer.join('x')} (css ${h.css.join('x')}, ratio ${h.pixelRatio.toFixed(5)}, ladder ${h.ladder.level}${h.ladder.frozen ? ' frozen' : ''}); hour ${h.hour}${h.paused ? ' paused' : ''}; ready ${secs(timings.readyMs)}, island ${secs(timings.enterMs)}`);
    const pick = stops.map((s, i) => i).filter((i) => !o.only || o.only.includes(String(stops[i].name).toLowerCase()));
    if (!pick.length) throw new SetupError(`--only matches no lab stop (${stops.map((s) => s.name).join(', ')})`);
    const S0 = Date.now();
    for (const i of pick) {
      const s0 = Date.now();
      const st = await page.evaluate(pageSettle, { index: i, steps: o.steps, stepMs: STEP_MS });
      const s1 = Date.now();
      const f1 = await page.evaluate(pageGrab, true);
      const f2 = await page.evaluate(pageGrab, false);
      const glc = await page.evaluate(pageCount);
      const s2 = Date.now();
      const a = Buffer.from(f1.b64, 'base64'), b = Buffer.from(f2.b64, 'base64');
      const rec = {
        index: i, name: stops[i].name, placed: st.placed, yaw: st.yaw, player: st.player, camera: st.camera, clock: f1.clock, randomCalls: f1.randomCalls,
        buffer: [f1.w, f1.h], hash: sha(a), hash2: sha(b), pure: false, stats: f1.stats,
        programs: { count: f1.programs.length, sha256: sha(f1.programs.join('\n')) },
        gl: { total: glc.total, methods: glc.methods, wrapped: glc.wrapped, unwrapped: glc.unwrapped, counts: glc.counts },
        frame: f1.frame, glOwn: f1.glOwn, glError: [f1.glError, f2.glError], readFbBound: f1.readFbBound, packBufBound: f1.packBufBound, packChanged: f1.packChanged, lost: f1.lost,
        ms: { steps: s1 - s0, frames: s2 - s1 }, png: null,
      };
      rec.pure = rec.hash === rec.hash2;
      if (o.keys) rec.programs.keys = f1.programs;
      px.set(i, { a, b, keys: f1.programs });
      if (o.pngDir) rec.png = await writePng(path.join(o.pngDir, `${i + 1}-${slug(stops[i].name)}.png`), a, f1.w, f1.h);
      run.stops.push(rec);
      const S = rec.stats;
      log(`  [${o.size}] ${o.label.padEnd(8)} ${String(rec.name).padEnd(14)} ${rec.placed ? 'placed' : 'NOT PLACED'} ${rec.buffer.join('x')} ${short(rec.hash)} ${rec.pure ? 'pure' : `IMPURE (2nd ${short(rec.hash2)})`}; calls ${S.calls} tris ${S.triangles} shadow ${S.shadowCalls}/${S.shadowTriangles} programs ${S.programs} geo ${S.geometries} tex ${S.textures}; gl ${glc.total} calls / ${glc.methods} methods${glc.unwrapped ? '' : ' (CONTEXT NOT PUT BACK)'}; random ${rec.randomCalls}; ${secs(rec.ms.steps)} + ${secs(rec.ms.frames)}`);
    }
    timings.stopsMs = Date.now() - S0;
    run.tail = await page.evaluate(() => { const g = window.__game; return { programsLength: (g.renderer.info.programs || []).length, stats: g.renderStats(), clock: window.__vclock.t, randomCalls: window.__vclock.randomCalls }; });
    if (o.restore) run.restore = await restorePass(page, o, pick, stops);
    timings.totalMs = Date.now() - T0;
  } finally {
    await browser.close();
  }
  return { run, px };
}

// ---------- the comparisons ----------
function pixelDiff(a, b, sa, sb) {
  if (!same(sa, sb)) return { sizes: [sa, sb] };
  let differ = 0, over = 0, max = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
    if (d) { differ++; if (d > OVER) over++; if (d > max) max = d; }
  }
  return { pixels: a.length / 4, differ, [`over${OVER}`]: over, max };
}
function fieldDiff(a, b) {
  const o = {};
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if (!same(a && a[k], b && b[k])) o[k] = [a && a[k] !== undefined ? a[k] : null, b && b[k] !== undefined ? b[k] : null];
  return o;
}
function keysDiff(a, b) {
  const A = new Set(a), B = new Set(b);
  return { onlyA: a.filter((k) => !B.has(k)).map((k) => cut(k)), onlyB: b.filter((k) => !A.has(k)).map((k) => cut(k)) };
}
/** One stop of two runs: the judged items (the exit test's) and the reported ones. */
function compareStop(A, B, pa, pb) {
  const items = {
    hash: A.hash === B.hash, hash2: A.hash2 === B.hash2, buffer: same(A.buffer, B.buffer), stats: same(A.stats, B.stats),
    programs: A.programs.sha256 === B.programs.sha256, gl: same(A.gl.counts, B.gl.counts),
  };
  const detail = {};
  if (!items.hash) detail.hash = pixelDiff(pa.a, pb.a, A.buffer, B.buffer);
  if (!items.hash2) detail.hash2 = pixelDiff(pa.b, pb.b, A.buffer, B.buffer);
  if (!items.stats) detail.stats = fieldDiff(A.stats, B.stats);
  if (!items.programs) detail.programs = keysDiff(pa.keys, pb.keys);
  if (!items.gl) detail.gl = fieldDiff(A.gl.counts, B.gl.counts);
  const notes = {};
  for (const k of ['placed', 'yaw', 'player', 'camera', 'clock', 'randomCalls', 'frame', 'glOwn', 'glError', 'readFbBound', 'packChanged']) if (!same(A[k], B[k])) notes[k] = [A[k], B[k]];
  if (!A.gl.unwrapped || !B.gl.unwrapped) notes.contextNotPutBack = [A.gl.unwrapped, B.gl.unwrapped];
  return { equal: Object.values(items).every(Boolean), items, detail, notes };
}
const itemLine = (c) => Object.entries(c.items).map(([k, v]) => `${k}${v ? '=' : ' DIFFERS'}`).join(' ');
function detailLines(c) {
  const out = [];
  for (const k of ['hash', 'hash2']) {
    const d = c.detail[k];
    if (d) out.push(d.sizes ? `${k}: buffer sizes ${d.sizes.map((s) => s.join('x')).join(' vs ')}` : `${k}: ${d.differ} of ${d.pixels} pixels differ, ${d[`over${OVER}`]} by more than ${OVER} levels, largest ${d.max}`);
  }
  if (c.detail.stats) out.push(`renderStats: ${cut(json(c.detail.stats), 400)}`);
  if (c.detail.gl) out.push(`GL calls: ${cut(json(c.detail.gl), 400)}`);
  if (c.detail.programs) out.push(`program keys: only in the first ${c.detail.programs.onlyA.length}, only in the second ${c.detail.programs.onlyB.length}; e.g. ${cut(c.detail.programs.onlyA[0] || c.detail.programs.onlyB[0] || '', 200)}`);
  const n = Object.keys(c.notes);
  if (n.length) out.push(`also differs (reported, not judged): ${n.map((k) => `${k} ${cut(json(c.notes[k]), 120)}`).join('; ')}`);
  return out;
}

// ---------- main ----------
async function main() {
  const T0 = Date.now();
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help || !str(flags.cand)) {
    log('usage: node tools/matanui/identity.cjs --cand <dist> [--label cand] [--ref build/diag/www/ref] [--apk builds/toaku-desert-brawl.apk] [--sizes full,floor] [--only "TK COURT",...] [--steps 150] [--ref-runs 2] [--out <dir>] [--png all|ref|cand|none] [--json <file>] [--keys] [--restore[=id,...]] [--markers <file>] [--markers-live <dist>]');
    return flags.help ? EXIT.PASS : EXIT.ERROR;
  }
  const refDir = path.resolve(str(flags.ref) || path.join(ROOT, 'build/diag/www/ref'));
  const apk = path.resolve(str(flags.apk) || path.join(ROOT, 'builds/toaku-desert-brawl.apk'));
  const candDir = path.resolve(str(flags.cand));
  const label = str(flags.label) || 'cand';
  if (/^ref(#|$)/.test(label)) throw new SetupError('--label: names starting "ref" are the reference runs\'');
  const sizes = String(str(flags.sizes) || 'full,floor').split(',').map((s) => s.trim()).filter(Boolean);
  for (const s of sizes) if (s !== 'full' && s !== 'floor') throw new SetupError(`--sizes: ${s} (full, floor)`);
  const steps = str(flags.steps) ? Number(flags.steps) : 150;
  if (!(steps >= 0 && Number.isInteger(steps))) throw new SetupError(`--steps: ${flags.steps}`);
  const only = str(flags.only) ? String(flags.only).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : null;
  const out = str(flags.out) ? path.resolve(str(flags.out)) : null;
  const png = String(str(flags.png) || (out ? 'all' : 'none'));
  if (!['all', 'ref', 'cand', 'none'].includes(png)) throw new SetupError(`--png: ${png} (all, ref, cand, none)`);
  if (png !== 'none' && !out) throw new SetupError('--png needs --out <dir>');
  const jsonFile = str(flags.json) ? path.resolve(str(flags.json)) : out ? path.join(out, `identity-${slug(label)}.json`) : null;
  const restore = flags.restore === undefined ? false : flags.restore;

  log(`IDENTITY ${new Date().toISOString()}`);
  const refInfo = ensureRef(apk, refDir);
  log(`reference ${rel(refDir)}: ${refInfo.entries} files = assets/www of ${refInfo.apk} (sha256 ${short(refInfo.apkSha256)}...)${refInfo.extracted ? ', unzipped now' : ''}`);
  if (!fs.existsSync(path.join(candDir, 'index.html'))) throw new SetupError(`--cand ${rel(candDir)}: no index.html there (a dist/ directory is expected)`);
  const sameAsRef = fs.realpathSync(candDir) === fs.realpathSync(refDir);
  const refRuns = str(flags['ref-runs']) ? Number(flags['ref-runs']) : sameAsRef ? 1 : 2;
  const partial = [steps !== 150 && `steps ${steps}`, only && `only ${only.join(',')}`, !(sizes.includes('full') && sizes.includes('floor')) && `sizes ${sizes.join(',')}`, !sameAsRef && refRuns < 2 && 'one reference run'].filter(Boolean);
  const report = {
    tool: 'tools/matanui/identity.cjs', toolSha256: sha(fs.readFileSync(__filename)), when: new Date().toISOString(), argv: process.argv.slice(2), partial,
    env: {
      node: process.version, playwright: require('playwright/package.json').version, launchArgs: LAUNCH_ARGS, viewport: VIEWPORT, deviceScaleFactor: 1,
      steps, stepMs: STEP_MS, seed: SEED, epoch: EPOCH, hour: HOUR, floorRung: FLOOR_RUNG, overLevels: OVER, planBuffer: PLAN_BUFFER,
    },
    ref: { dir: rel(refDir), ...refInfo }, cand: { dir: rel(candDir), label, sameAsRef }, static: null, sizes: {}, verdict: null,
  };
  const finish = (result, reasons, code, notes = []) => {
    report.verdict = { result, reasons, notes, ms: Date.now() - T0 };
    if (jsonFile) { fs.mkdirSync(path.dirname(jsonFile), { recursive: true }); fs.writeFileSync(jsonFile, `${JSON.stringify(report, null, 1)}\n`); log(`report -> ${rel(jsonFile)}`); }
    return code;
  };

  // before frames
  const st = staticChecks(refDir, candDir, flags);
  report.static = st;
  log(`candidate ${rel(candDir)} [${label}]${sameAsRef ? ' (the reference itself: its run is the second reference run)' : ''}`);
  for (const f of st.files) log(`  ${f.status.padEnd(9)} ${f.name.padEnd(24)} ref ${short(f.ref)} ${label} ${short(f.cand)}`);
  if (!st.worldIdentical) {
    log('STOP: world/*.js differ between the reference and the candidate: a toolchain difference, not a diag effect. No frame compared.');
    return finish('ERROR', ['world/*.js differ: toolchain difference'], EXIT.ERROR);
  }
  const fails = [], invalids = [], noted = {};   // noted: what differed but is reported, not judged -> the stops
  if (st.markers) {
    const m = st.markers;
    log(`markers (${m.markers.length} from ${m.file}): ${m.foundInCand.length ? `FOUND in ${label}/game.js: ${m.foundInCand.join(', ')}` : `none in ${label}/game.js`}${m.live ? `; all present in ${m.live}/game.js` : ''}`);
    if (m.foundInCand.length) fails.push(`diag markers in ${label}/game.js: ${m.foundInCand.join(', ')}`);
  }
  if (restore && !fs.readFileSync(path.join(candDir, 'game.js'), 'utf8').includes('__diag')) {
    throw new SetupError(`--restore: ${rel(candDir)}/game.js has no window.__diag (not a DIAG=1 build)`);
  }
  if (partial.length) log(`PARTIAL RUN (${partial.join('; ')}): not the exit test`);

  for (const size of sizes) {
    const plan = sameAsRef ? [['ref#1', refDir], [label, candDir]]
      : refRuns >= 2 ? [['ref#1', refDir], ['ref#2', refDir], [label, candDir]] : [['ref#1', refDir], [label, candDir]];
    const base = sameAsRef ? label : refRuns >= 2 ? 'ref#2' : null;
    const runs = {}, pxs = {};
    for (const [lab, dir] of plan) {
      const keep = out && ((lab === 'ref#1' && (png === 'all' || png === 'ref')) || (lab === label && (png === 'all' || png === 'cand')));
      const r = await runBuild({ label: lab, dist: dir, size, steps, only, keys: !!flags.keys, restore: lab === label ? restore : false, pngDir: keep ? path.join(out, lab === 'ref#1' ? 'ref' : slug(label), size) : null });
      runs[lab] = r.run; pxs[lab] = r.px;
    }
    const A = runs['ref#1'], B = base ? runs[base] : null, C = runs[label];
    const sz = { runs, run: {}, stops: [] };
    report.sizes[size] = sz;
    const planned = PLAN_BUFFER[size];
    log(`  [${size}] buffer: ${plan.map(([l]) => `${l} ${runs[l].head.buffer.join('x')}`).join(', ')} (the plan expects ${planned.join('x')}: ${same(A.head.buffer, planned) ? 'as expected' : 'NOT as expected'})`);
    // the run as a whole
    const runItems = { buffer: same(A.head.buffer, C.head.buffer), stops: same(A.head.stops, C.head.stops), programsLength: A.tail.programsLength === C.tail.programsLength };
    const runBase = B ? { buffer: same(A.head.buffer, B.head.buffer), stops: same(A.head.stops, B.head.stops), programsLength: A.tail.programsLength === B.tail.programsLength } : null;
    sz.run = { identity: runItems, determinism: runBase, programsLength: Object.fromEntries(plan.map(([l]) => [l, runs[l].tail.programsLength])) };
    log(`  [${size}] renderer.info.programs.length after the run: ${plan.map(([l]) => `${l} ${runs[l].tail.programsLength}`).join(', ')}`);
    if (runBase && !Object.values(runBase).every(Boolean)) invalids.push(`[${size}] the reference's runs differ as a whole: ${json(runBase)}`);
    if (!Object.values(runItems).every(Boolean)) fails.push(`[${size}] the run as a whole: ${Object.entries(runItems).filter(([, v]) => !v).map(([k]) => k).join(', ')} differ`);
    // each stop
    for (const a of A.stops) {
      const b = B && B.stops.find((s) => s.index === a.index), c = C.stops.find((s) => s.index === a.index);
      const det = b ? compareStop(a, b, pxs['ref#1'].get(a.index), pxs[base].get(a.index)) : null;
      const valid = !!det && det.equal && a.pure && b.pure;
      const idn = compareStop(a, c, pxs['ref#1'].get(a.index), pxs[label].get(a.index));
      const status = !valid ? 'INVALID' : idn.equal && c.pure ? 'PASS' : 'FAIL';
      for (const k of Object.keys(idn.notes)) (noted[k] = noted[k] || []).push(`[${size}] ${a.name}`);
      sz.stops.push({ name: a.name, status, determinism: det, identity: idn, pure: Object.fromEntries(plan.map(([l]) => [l, runs[l].stops.find((s) => s.index === a.index).pure])) });
      log(`  [${size}] ${String(a.name).padEnd(14)} ${status.padEnd(7)} reference ${!det ? 'run once (no baseline)' : det.equal ? 'equal to itself' : `DIFFERS FROM ITSELF (${itemLine(det)})`}${a.pure && (!b || b.pure) ? '' : ' (reference render NOT pure)'} | ref#1 vs ${label}: ${itemLine(idn)}${c.pure ? '' : ` (${label} render NOT pure)`}`);
      if (det && !det.equal) for (const l of detailLines(det)) log(`      baseline ${l}`);
      for (const l of detailLines(idn)) log(`      ${label} ${l}`);
      if (status === 'INVALID') invalids.push(`[${size}] ${a.name}: ${!det ? 'no baseline' : !det.equal ? 'the reference differs from itself' : 'the reference does not render purely'}`);
      if (status === 'FAIL') fails.push(`[${size}] ${a.name}: ${Object.entries(idn.items).filter(([, v]) => !v).map(([k]) => k).join(', ') || 'render not pure'}`);
    }
    if (C.restore) {
      sz.restore = C.restore;
      if (C.restore.failed) fails.push(`[${size}] restore: ${C.restore.failed} checks did not restore`);
      if (C.restore.notOffAtStart.length) fails.push(`[${size}] restore: not off at the start: ${C.restore.notOffAtStart.join(', ')}`);
    }
    for (const [l, r] of Object.entries(runs)) if (r.problemCount) log(`  [${size}] ${l}: ${r.problemCount} console errors/warnings, e.g. ${cut(r.problems[0], 200)}`);
  }

  const result = fails.length ? 'FAIL' : invalids.length ? 'INVALID' : 'PASS';
  const reasons = [...fails, ...invalids];
  const notes = Object.entries(noted).map(([k, at]) => `${k} differs at ${at.length} stop(s): ${at.join(', ')}`);
  if (notes.length) log(`NOTE (reported, not judged; ${label} against ref#1): ${notes.join(' | ')}`);
  log(`VERDICT ${result}${partial.length ? ' (PARTIAL RUN: not the exit test)' : ''}: ${result === 'PASS' ? 'every hash equal; renderStats, GL calls per method, program keys, buffer sizes and program counts equal' : reasons.join(' | ')} (${secs(Date.now() - T0)})`);
  return finish(result, reasons, EXIT[result], notes);
}

main().then((code) => process.exit(code)).catch((e) => {
  console.error(e instanceof SetupError ? `SETUP: ${e.message}` : String(e.stack || e).slice(0, 3000));
  process.exit(EXIT.ERROR);
});
