/**
 * THE DIAG PANEL (Stage 0 of the Ta-Koro recovery, part B2: production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md
 * §4.1 and §12). The tablet's way to drive the diagnostic switches by touch alone, with no keyboard and no remote
 * debugging: a DIAG button in the pause menu, and a full-screen panel of large buttons, a row a group of switches.
 *
 * A thin view over the console (window.__diag: perf/diagHost.js). Every tap calls console methods, then the panel is
 * drawn again from state(). It never reaches into the renderer, the scene, the map or a material itself; main.js gives
 * it its own helpers (setScreen, the PERF overlay's toggle, the share sheet, the clipboard, the ladder's rung, whether
 * the island is loaded).
 *
 * Only a DIAG=1 build has it: main.js makes it in `__DIAG__ ? createDiagPanel(...) : null`, and esbuild leaves this
 * module out of every other build. (Its top level is functions only: esbuild keeps a module's impure top-level
 * statements in every build.)
 *
 * Closed, it costs nothing and changes no frame: no animation frame, timer or observer; nothing on the canvas; nothing
 * three.js (no Math.random). At start it makes the DIAG button and one <style> (every rule scoped to #diag or
 * #btn-diag), and listens to the switches' own change event (D.onChange): the button's label, and the PERF overlay put
 * back off when the DIAG lines go off, if the panel turned it on for them and it is still on (I-1, the log's §13). The
 * panel's DOM is made on its first open, and drawn on open and after a tap.
 *
 * The screens: the panel is `div.screen#diag`, so main.js's setScreen shows and hides it with the others. DIAG opens it
 * from the pause menu; CLOSE, and the Android back key (main.js's __backPressed asks back() first), go back to the
 * pause menu. A lab started here runs with the game resumed, and its result opens on the existing #bench-result screen.
 *
 * Not thread-safe: the main thread only.
 */

/** n as two digits. */
function pad2(n) { return (n < 10 ? '0' : '') + n; }

/** An island hour as hh:mm: 10 -> '10:00', 6.5 -> '06:30'. */
function clockOf(h) {
  const m = ((Math.round(h * 60) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/** The context's MSAA as state() reports it: 'MSAA 4x', 'MSAA OFF', and what was asked when it differs. */
function msaaText(m) {
  const got = m.granted ? (m.samples ? `${m.samples}x` : 'on') : 'OFF';
  return `MSAA ${got}${m.requested === m.granted ? '' : ` (asked ${m.requested ? 'on' : 'off'})`}`;
}

/**
 * The panel's style. Every rule is scoped to #diag or #btn-diag. (A function, not a top-level string: nothing of the
 * panel may stay in a build that never makes it.) z-index 9002: over the PERF overlay (9000) and the bench banner (9001).
 */
function styleText() {
  return [
    '#btn-diag.dg-on { color: var(--red); text-shadow: 0 0 8px rgba(255, 59, 42, .6); }',
    '#diag { z-index: 9002; justify-content: flex-start; align-items: stretch; padding: 0; overflow-x: hidden; overflow-y: auto;'
      + ' -webkit-overflow-scrolling: touch; touch-action: pan-y; overscroll-behavior: contain; text-align: left;'
      + ' background: rgba(4, 6, 9, .94); pointer-events: auto; }',
    '#diag > .diag-panel { flex: none; width: 100%; max-width: 1240px; margin: 0 auto;'
      + ' padding: 0 calc(14px + var(--safe-r)) calc(20px + var(--safe-b)) calc(14px + var(--safe-l)); }',
    '#diag .dg-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 12px;'
      + ' padding: calc(8px + var(--safe-t)) 0 8px; background: rgb(6, 9, 13); border-bottom: 2px solid rgba(70, 230, 255, .4); }',
    '#diag .dg-title { font: italic 800 26px/1 var(--display); letter-spacing: 5px; color: #fff; }',
    '#diag .dg-state { flex: 1 1 auto; min-width: 0; font: 700 14px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #c8ffd4; overflow-wrap: anywhere; }',
    '#diag .dg-state.dg-hot { color: var(--red); }',
    '#diag .dg-close { flex: none; }',
    '#diag .dg-err { white-space: pre-line; padding: 4px 0; font: 700 13px/1.3 var(--text); color: #ffb4a8; }',
    '#diag .dg-err:empty { display: none; }',
    '#diag .dg-row { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 4px 10px; padding: 8px 0; border-bottom: 1px solid rgba(255, 255, 255, .09); }',
    '#diag .dg-cap { padding-top: 16px; font: 800 13px/1.15 var(--display); letter-spacing: 2px; color: var(--cyan); }',
    '#diag .dg-btns { display: flex; flex-wrap: wrap; gap: 6px 8px; }',
    '#diag .dg-b { min-height: 48px; min-width: 76px; padding: 6px 16px; font-size: 13px; letter-spacing: 1.5px; line-height: 1.15; color: #e9f1f5; }',
    '#diag .dg-b small { display: block; margin-top: 2px; font: 600 11px/1.1 var(--text); letter-spacing: .4px; color: #ffd2c8; }',
    '#diag .dg-b.dg-sel { color: #fff; background: linear-gradient(rgba(70, 230, 255, .3), rgba(70, 230, 255, .3)) padding-box,'
      + ' linear-gradient(135deg, var(--frame-1), var(--frame-2) 38%, var(--frame-3) 62%, var(--frame-1)) border-box; }',
    '#diag .dg-b.dg-on { color: #fff; background: linear-gradient(#b8180d, #7c0f07) padding-box,'
      + ' linear-gradient(135deg, #ffc2b8, #ff3b2a 40%, #5a0a05 70%, #ffc2b8) border-box; }',
    '#diag .dg-b[disabled] { opacity: .38; }',
    '#diag .dg-note { grid-column: 2; white-space: pre-line; font: 600 13px/1.3 var(--text); color: #b9c9d2; overflow-wrap: anywhere;'
      + ' user-select: text; -webkit-user-select: text; }',
    '#diag .dg-note:empty { display: none; }',
    '#diag .dg-note.dg-warn { color: #ffb4a8; }',
    '@media (max-width: 760px) { #diag .dg-row { grid-template-columns: minmax(0, 1fr); } #diag .dg-cap { padding-top: 0; } #diag .dg-note { grid-column: 1; } }',
    '@media (max-height: 460px) { #diag .dg-head { padding: calc(4px + var(--safe-t)) 0 4px; } #diag .dg-title { font-size: 19px; letter-spacing: 3px; }'
      + ' #diag .dg-state { font-size: 12.5px; } #diag .dg-row { padding: 5px 0; } }',
  ].join('\n');
}

/**
 * The DIAG panel: the pause menu's DIAG button (made now, after #btn-lab) and its screen (made on the first open).
 * @param {object} o what main.js gives it:
 *   doc        the document
 *   con        the console (diagHost.console, window.__diag): state, set, kind, probe, shadows, hour, go, pace, freeze,
 *              msaa, textures, lab, report, reset
 *   D          the switches (diagHost.D): describe(), snapshot(), onChange(fn) (returns its unsubscribe)
 *   refused    () => string[]: why a probe or a shadow mode refused (diagHost.refused)
 *   stops      CONFIG.perf.bench.lab.stops (GO's names)       dcfg  CONFIG.perf.diag (hour, paces, labs)
 *   rungs      the ladder's rung names (qualityLadder.js RUNGS) rung  () => the ladder's level now
 *   island     () => whether the island (the open world) is loaded: GO and the labs need it
 *   setScreen  main.js's setScreen(id)
 *   perf       { on: () => boolean, toggle: () => void }: the PERF overlay's own toggle path (its label kept right)
 *   share      (text) => boolean: the phone's share sheet (device.share; false without a host)
 *   copy       (text) => Promise|void: the clipboard (navigator.clipboard.writeText); it may throw or reject
 * @returns {{open: () => void, close: () => void, back: () => boolean, readonly isOpen: boolean, dispose: () => void}}
 * @example
 *   const diagPanel = __DIAG__ ? createDiagPanel({ doc: document, con: diagHost.console, D: diagHost.D, setScreen, ... }) : null;
 *   // the Android back key, first:  if (__DIAG__ && diagPanel && diagPanel.back()) return true;
 *   // a harness:  document.getElementById('btn-diag').click();  // then #diag button[data-act][data-arg]
 */
export function createDiagPanel(o) {
  const { doc, con, D, setScreen } = o;
  const dcfg = o.dcfg, stops = o.stops || [], rungs = o.rungs || [];
  const PROBE_LABELS = { flat: 'FLAT', noise: 'NOISE', discard: 'NO RASTER', q0: 'QUARTER 1', q1: 'QUARTER 2', q2: 'QUARTER 3', q3: 'QUARTER 4', clear: 'CLEAR ONLY', tri: 'ONE TRIANGLE', shadowonly: 'SHADOW ONLY' };
  const SHADOW_LABELS = { on: 'ON', pass: 'PASS SKIPPED', off: 'OFF' };
  // (a kind's state on its button: 'main' and 'shadow' name the pass it is hidden from, as diag.js does)
  const KIND_SUFFIX = { off: '', both: ': HIDDEN', main: ': MAIN ONLY', shadow: ': SHADOW ONLY' };
  const LAB_LABELS = { cost: 'COST LAB', kinds: 'KIND LAB', passes: 'PASS LAB', burst: 'BURST LAB' };
  const MEASURES = [['lines', 'DIAG LINES'], ['counters', 'COUNTERS'], ['longTasks', 'LONG TASKS'], ['marks', 'TRACE MARKS']];
  const RELOAD = 'TAP AGAIN TO RELOAD';
  const OFF_HINT = 'recompiles: wait 3 s';
  const NOT_ISLAND = 'the island only (the open world): it is not loaded now';
  const KINDS_NOTE = 'a tap: HIDDEN (from both passes) > MAIN ONLY (hidden from the main pass) > SHADOW ONLY (hidden from the shadow pass) > shown. HUD: hidden or shown (the pause button stays).';
  const MEASURE_NOTE = 'DIAG LINES show in the PERF overlay: PERF goes on with them, and off again with them if it was off';

  let root = null, stateEl = null, errEl = null;
  const paints = [];       // every button of the panel and how state() paints it
  const noteEls = {};      // row id -> its note line
  let notes = {};          // row id -> { text, warn }: what the last tap said (the next tap clears it)
  let census = '';         // the last COUNT TEXTURES NOW (kept until the next, or RESET ALL)
  let armed = null;        // MSAA's two-tap confirm: the value a second tap sets, else null
  let perfByPanel = false; // the panel turned the PERF overlay on for the DIAG lines (it turns it off again with them)

  function el(tag, cls, text) {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function setText(e, t) { if (e.textContent !== t) e.textContent = t; }
  const rungName = (n) => (n <= 0 ? 'FULL' : String(rungs[Math.min(n, rungs.length) - 1]).toUpperCase());
  // on: anything differs from 0.31.1's frame or timing (the DIAG lines are listed by no describe(): counted here)
  const anyOn = (snap) => !snap.allOff || snap.lines;
  const diagText = (snap) => (snap.lines ? (snap.allOff ? 'DIAG: lines' : `${D.describe()} · lines`) : D.describe());
  const say = (id, text, warn) => { notes[id] = { text, warn: !!warn }; };
  const lastRefusal = (fallback) => { const r = o.refused ? o.refused() : []; return r.length ? r[r.length - 1] : fallback; };

  // ---------- the pause menu's DIAG button and the style (now: the label is right from the first pause) ----------
  const style = el('style');
  style.id = 'diag-panel-style';
  style.textContent = styleText();
  doc.head.appendChild(style);
  const btn = el('button', 'chip-btn');
  btn.id = 'btn-diag';
  btn.type = 'button';
  const lab = doc.getElementById('btn-lab');
  if (lab && lab.parentNode) lab.parentNode.insertBefore(btn, lab.nextSibling);
  else { const p = doc.querySelector('#pause .panel'); if (p) p.appendChild(btn); }
  btn.addEventListener('click', (e) => { e.preventDefault(); open(); });
  /** DIAG: ON (red) while any switch is on, so a forgotten switch shows in the pause menu. */
  function label() {
    const on = anyOn(D.snapshot()), t = on ? 'DIAG: ON' : 'DIAG: OFF';
    setText(btn, t);
    btn.classList.toggle('dg-on', on);
  }
  // (a switch changed anywhere: a lab's A/B, a map change, the console, RESET ALL. An event, not a loop: the label, and
  // PERF off again with the DIAG lines when the panel turned it on for them and it is still on)
  const unlisten = D.onChange((id, v) => {
    if (id === 'lines' && v === false && perfByPanel) { perfByPanel = false; if (o.perf.on()) o.perf.toggle(); }
    label();
  });
  label();

  // ---------- the panel (made on the first open) ----------
  function paint(b, text, mode, disabled, hint) {
    const key = hint ? `${text}|${hint}` : text;
    if (b.dataset.label !== key) {
      b.dataset.label = key;
      b.textContent = text;
      if (hint) b.appendChild(el('small', '', hint));
    }
    b.classList.toggle('dg-on', mode === 'on');     // red: not as 0.31.1
    b.classList.toggle('dg-sel', mode === 'sel');   // cyan: the default, selected
    b.disabled = !!disabled;
  }
  function row(parent, id, caption) {
    const r = el('div', 'dg-row');
    r.dataset.row = id;
    r.appendChild(el('div', 'dg-cap', caption));
    const btns = el('div', 'dg-btns');
    r.appendChild(btns);
    noteEls[id] = el('div', 'dg-note');
    r.appendChild(noteEls[id]);
    parent.appendChild(r);
    return btns;
  }
  function add(parent, act, arg, fn) {
    const b = el('button', 'chip-btn dg-b');
    b.type = 'button';
    b.dataset.act = act;
    if (arg !== undefined) b.dataset.arg = String(arg);
    parent.appendChild(b);
    paints.push({ b, fn });
    return b;
  }
  function build() {
    if (root) return;
    const st = con.state();
    root = el('div', 'screen');
    root.id = 'diag';
    const wrap = el('div', 'diag-panel');
    root.appendChild(wrap);
    // 1. the state line, and CLOSE
    const head = el('div', 'dg-head');
    head.appendChild(el('b', 'dg-title', 'DIAG'));
    stateEl = el('span', 'dg-state');
    head.appendChild(stateEl);
    add(head, 'close', undefined, (b) => paint(b, 'CLOSE', '')).classList.add('dg-close');
    wrap.appendChild(head);
    errEl = el('div', 'dg-err');
    wrap.appendChild(errEl);
    // 2. VIEW: the lab's stops (GO holds the hour and freezes the ladder where it is), the hour
    let r = row(wrap, 'view', 'VIEW');
    stops.forEach((s, i) => add(r, 'go', i, (b, c) => paint(b, `GO ${s.name}`, '', !c.island)));
    add(r, 'hour', 'free', (b, c) => paint(b, 'HOUR FREE', c.st.hour === null ? 'sel' : ''));
    add(r, 'hour', 'fixed', (b, c) => paint(b, `HOUR FIXED ${clockOf(c.st.hour !== null ? c.st.hour : dcfg.hour)}`, c.st.hour !== null ? 'on' : ''));
    // 3. KINDS: a tap cycles the kind's states (the HUD's: off, both)
    r = row(wrap, 'kinds', 'KINDS');
    for (const k of Object.keys(st.kinds)) {
      add(r, 'kind', k, (b, c) => { const s = c.st.kinds[k]; paint(b, k.toUpperCase() + (KIND_SUFFIX[s] !== undefined ? KIND_SUFFIX[s] : `: ${String(s).toUpperCase()}`), s !== 'off' ? 'on' : ''); });
    }
    // 4. SHADOWS
    r = row(wrap, 'shadows', 'SHADOWS');
    for (const m of st.shadowModes) {
      add(r, 'shadows', m, (b, c) => paint(b, SHADOW_LABELS[m] || m.toUpperCase(), c.st.shadows === m ? (m === 'on' ? 'sel' : 'on') : '', false, m === 'off' ? OFF_HINT : ''));
    }
    // 5. PROBE: one at a time
    r = row(wrap, 'probe', 'PROBE');
    add(r, 'probe', '', (b, c) => paint(b, 'NONE', c.st.probe === null ? 'sel' : ''));
    for (const p of st.probes) add(r, 'probe', p, (b, c) => paint(b, PROBE_LABELS[p] || p.toUpperCase(), c.st.probe === p ? 'on' : ''));
    // 6. PACE / LADDER
    r = row(wrap, 'ladder', 'PACE / LADDER');
    for (const v of dcfg.paces) add(r, 'pace', v, (b, c) => paint(b, v === 0 ? 'PACE MODE' : `PACE ${String(v).toUpperCase()}`, c.st.pace === v ? (v === 0 ? 'sel' : 'on') : ''));
    add(r, 'ladder', 'free', (b, c) => paint(b, 'LADDER FREE', c.st.freeze === null ? 'sel' : ''));
    add(r, 'ladder', 'hold', (b, c) => paint(b, c.st.freeze !== null ? `HOLD ${c.st.freeze}: ${rungName(c.st.freeze)}` : 'HOLD', c.st.freeze !== null ? 'on' : ''));
    add(r, 'ladder', 'down', (b, c) => paint(b, '−', '', c.base <= 0));
    add(r, 'ladder', 'up', (b, c) => paint(b, '+', '', c.base >= rungs.length));
    // 7. MSAA: it reloads the page, so a second tap confirms (never window.confirm: a WebView without onJsConfirm says no)
    r = row(wrap, 'msaa', 'MSAA');
    for (const on of [true, false]) {
      add(r, 'msaa', on ? 'on' : 'off', (b, c) => {
        const now = c.st.msaa.requested === on;
        paint(b, armed === on ? RELOAD : on ? 'MSAA ON' : 'MSAA OFF', armed === on || (now && !on) ? 'on' : now ? 'sel' : '');
      });
    }
    // 8. MEASURE
    r = row(wrap, 'measure', 'MEASURE');
    for (const [id, name] of MEASURES) add(r, 'flag', id, (b, c) => paint(b, name, c.st.switches[id] ? 'on' : ''));
    add(r, 'census', undefined, (b) => paint(b, 'COUNT TEXTURES NOW', ''));
    // 9. RUN: the DIAG LABs
    r = row(wrap, 'run', 'RUN');
    for (const id of Object.keys(dcfg.labs)) add(r, 'lab', id, (b, c) => paint(b, LAB_LABELS[id] || `${id.toUpperCase()} LAB`, '', !c.island));
    // 10. REPORT
    r = row(wrap, 'report', 'REPORT');
    add(r, 'report', 'share', (b) => paint(b, 'SHARE DIAG REPORT', ''));
    add(r, 'report', 'copy', (b) => paint(b, 'COPY DIAG REPORT', ''));
    // 11. RESET ALL
    r = row(wrap, 'reset', 'RESET');
    add(r, 'reset', undefined, (b) => paint(b, 'RESET ALL', ''));
    root.addEventListener('click', onTap);
    doc.body.appendChild(root);
  }
  function note(id, n) {
    const e = noteEls[id];
    if (!e) return;
    setText(e, (n && n.text) || '');
    e.classList.toggle('dg-warn', !!(n && n.warn));
  }
  /** The panel from state(): every label, every selection, every note. */
  function draw() {
    if (!root) return;
    const st = con.state(), snap = D.snapshot(), level = o.rung();
    const c = { st, snap, island: !!o.island(), base: st.freeze !== null ? st.freeze : level };
    for (const p of paints) p.fn(p.b, c);
    setText(stateEl, `build ${st.build} · ${msaaText(st.msaa)} · ${diagText(snap)}`);
    stateEl.classList.toggle('dg-hot', anyOn(snap));
    const why = (o.refused ? o.refused() : []).map((w) => `REFUSED: ${w}`);
    if (notes.err) why.push(notes.err.text);
    setText(errEl, why.join('\n'));
    note('view', c.island ? notes.view : { text: `GO: ${NOT_ISLAND}`, warn: true });
    note('kinds', { text: KINDS_NOTE });
    note('shadows', notes.shadows || (st.shadows === 'off' ? { text: `shadows off: ${OFF_HINT} before reading the overlay` } : null));
    note('probe', notes.probe || { text: 'one at a time' });
    note('ladder', { text: `PACE MODE: the mode's own rate. LADDER: rung now ${level} (${rungName(level)})${st.freeze !== null ? ', held' : snap.autoHeld ? ', auto-held while a comparison switch is on' : ', free'}; rungs 0..${rungs.length}` });
    note('msaa', armed !== null
      ? { text: `tap ${armed ? 'MSAA ON' : 'MSAA OFF'} again: the page reloads to the title with MSAA ${armed ? 'on' : 'off'} (the journey is saved). Any other tap cancels.`, warn: true }
      : notes.msaa || { text: `now ${msaaText(st.msaa)}${st.msaa.renderer ? ` · ${st.msaa.renderer}` : ''}. A change reloads the page to the title.` });
    note('measure', { text: census ? `${census}\n${MEASURE_NOTE}` : MEASURE_NOTE });
    note('run', !c.island ? { text: `the labs: ${NOT_ISLAND}`, warn: true }
      : notes.run || { text: 'each runs a few minutes on the island (tap its banner to stop); the result opens on the DIAG LAB screen, with SHARE and COPY' });
    note('report', notes.report || { text: "build, device, display, every switch, the overlay's lines, counters, census, kinds" });
    note('reset', notes.reset || { text: 'every switch off (MSAA stays as it is: it needs a reload)' });
  }

  // ---------- a tap: console calls, then the panel drawn again from state() ----------
  function copyOut(text, pre) {
    const n = text.split('\n').length;
    const done = (ok) => {
      say('report', ok ? `${pre}COPIED: the DIAG report, ${n} lines` : `${pre}COPY FAILED: the clipboard refused it (use SHARE)`, !ok);
      if (isOpen()) draw();
    };
    let p;
    try { p = o.copy(text); } catch (_) { done(false); return; }
    if (p && typeof p.then === 'function') { say('report', `${pre}copying the DIAG report`); p.then(() => done(true), () => done(false)); }
    else done(true);
  }
  function act(a, arg) {
    const st = con.state();
    switch (a) {
      case 'close': close(); return;
      case 'go': {
        const s = stops[+arg], name = s ? s.name : arg;
        if (!con.go(+arg)) { say('view', `GO ${name} refused: the stop could not be reached`, true); return; }
        const now = con.state();
        say('view', `at ${name}: the hour held at ${clockOf(now.hour)}; the ladder ${now.freeze !== null ? `held at rung ${now.freeze} (${rungName(now.freeze)})` : 'not held (another hold has it)'}. RESUME to see it.`);
        return;
      }
      case 'hour': con.hour(arg === 'fixed' ? dcfg.hour : null); return;
      case 'kind': {
        const list = (st.kindStatesFor && st.kindStatesFor[arg]) || st.kindStates;
        con.kind(arg, list[(list.indexOf(st.kinds[arg]) + 1) % list.length]);
        return;
      }
      case 'shadows':
        con.shadows(arg);
        if (con.state().shadows !== arg) say('shadows', lastRefusal(`${SHADOW_LABELS[arg] || arg} refused`), true);
        return;
      case 'probe': {
        const p = arg === '' ? null : arg;
        con.probe(p);
        if (con.state().probe !== p) say('probe', lastRefusal(`${PROBE_LABELS[p] || p} refused`), true);
        return;
      }
      case 'pace': con.pace(arg === 'max' ? 'max' : Number(arg)); return;
      case 'ladder': {
        const base = st.freeze !== null ? st.freeze : o.rung();
        if (arg === 'free') con.freeze(null);
        else if (arg === 'hold') con.freeze(base);
        else con.freeze(Math.max(0, Math.min(rungs.length, base + (arg === 'up' ? 1 : -1))));
        return;
      }
      case 'msaa': {
        const on = arg === 'on';
        if (armed !== on) {
          armed = null;
          if (st.msaa.requested === on && st.msaa.granted === on) { say('msaa', `MSAA is ${on ? 'on' : 'off'} already`); return; }
          armed = on;   // (the first tap: the button asks again)
          return;
        }
        armed = null;
        if (!con.msaa(on)) say('msaa', 'not changed: storage refused it, or it is so already', true);
        return;         // (true: the page is reloading)
      }
      case 'flag': {
        const v = !st.switches[arg];
        con.set(arg, v);
        if (arg === 'lines' && v && !o.perf.on()) { o.perf.toggle(); perfByPanel = true; }   // (the PERF overlay carries the lines)
        return;
      }
      case 'census': { const t = con.textures(); census = t ? `census now: ${t.text}` : ''; return; }
      case 'lab': if (!con.lab(arg)) say('run', `${LAB_LABELS[arg] || arg} did not start: not on the island, or a lab or the benchmark is running`, true); return;
      case 'report': {
        const text = con.report();
        if (arg === 'share' && o.share(text)) { say('report', 'the share sheet is open'); return; }
        copyOut(text, arg === 'share' ? 'no share sheet here; ' : '');
        return;
      }
      case 'reset': con.reset(); census = ''; say('reset', 'RESET ALL: every switch off (MSAA stays as it is: it needs a reload)'); return;
      default: return;
    }
  }
  function onTap(e) {
    const b = e.target && e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!b || b.disabled) return;
    e.preventDefault();
    const a = b.dataset.act;
    if (a !== 'msaa') armed = null;
    notes = {};
    try { act(a, b.dataset.arg); } catch (err) { say('err', `ERROR (${a}): ${err && err.message ? err.message : err}`, true); }
    if (isOpen()) draw();
    label();
  }

  // ---------- the screen ----------
  function isOpen() { return !!root && root.classList.contains('show'); }
  /** Open the panel (from the pause menu): made on the first open, drawn from state(). */
  function open() {
    build();
    armed = null;
    notes = {};
    draw();
    setScreen('diag');
  }
  /** Back to the pause menu. */
  function close() {
    armed = null;
    setScreen('pause');
  }
  /** The Android back key: true (and back to the pause menu) while the panel is open; false otherwise. */
  function back() {
    if (!isOpen()) return false;
    close();
    return true;
  }
  /** Take it all away again: the listener, the button, the style, the panel (tests, a teardown). */
  function dispose() {
    unlisten();
    btn.remove();
    style.remove();
    if (root) { root.removeEventListener('click', onTap); root.remove(); root = null; }
  }
  return { open, close, back, get isOpen() { return isOpen(); }, dispose };
}
