/**
 * The course played, or watched: a fighter and a lane picked, the lane run by itself (WATCH) or by the player with the
 * game's own buttons - stick or WASD; Space jump, V vault / slide, C climb, Shift sprint; dragging turns the camera.
 */
const NAMES = { toaku: 'Toaku', tahu: 'Super Tahu', dreadnought: 'Dreadnought', tonua: 'Tonua' };
const KEYS = { Space: 'jump', KeyV: 'vault', KeyC: 'climb', ShiftLeft: 'sprint' };
const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };

export async function start(c) {
  document.head.append($(`<style>
    .ui{position:fixed;z-index:2;font:600 14px/1.2 system-ui,sans-serif;color:#fff;display:flex;gap:6px;flex-wrap:wrap}
    .ui button,.ui select{font:inherit;color:#fff;background:#1c2126d9;border:1px solid #ffffff40;border-radius:9px;min-height:42px;padding:0 13px;touch-action:manipulation;user-select:none;-webkit-user-select:none}
    .ui button[aria-pressed=true]{background:#c65a16}.ui button:disabled{opacity:.35}
    #top{left:10px;right:10px;top:max(10px,env(safe-area-inset-top))}#top select{max-width:46vw}
    #acts{right:max(12px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));width:176px;justify-content:flex-end}
    #acts button{width:84px;height:60px;border-radius:14px}#acts button.lit{border-color:#ffb27a;box-shadow:0 0 0 2px #ffb27a}
    #pad{left:16px;bottom:22px;width:128px;height:128px;border-radius:50%;background:#1c212680;border:1px solid #ffffff40;touch-action:none}
    #nub{position:absolute;left:39px;top:39px;width:50px;height:50px;border-radius:50%;background:#ffffffb0}
    #say{left:12px;bottom:160px;pointer-events:none;text-shadow:0 1px 3px #000}[hidden]{display:none!important}
    canvas{touch-action:none}</style>`));
  const lanes = (await import('./course.js')).LANES;
  const top = $(`<div class="ui" id="top"><select id="who" aria-label="Fighter">${Object.entries(NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
    <select id="lane" aria-label="Obstacle">${lanes.map((l) => `<option value="${l.id}">${l.title}</option>`).join('')}</select>
    <button id="mode" aria-pressed="false">Play it</button><button id="slow" aria-pressed="false">Slow motion</button><button id="again">Again</button></div>`);
  const pad = $('<div class="ui" id="pad"><div id="nub"></div></div>'), say = $('<div class="ui" id="say"></div>');
  const acts = $(`<div class="ui" id="acts">${['sprint', 'climb', 'vault', 'jump'].map((k) => `<button data-k="${k}">${k[0].toUpperCase()}${k.slice(1)}</button>`).join('')}</div>`);
  document.body.append(top, pad, say, acts);
  const q = (s) => document.querySelector(s), held = new Set(), press = {}, stick = { x: 0, y: 0 };
  let play = false, slow = false, yaw = null, orbit = 0, up = 0.28, busy = true, wait = 0;
  const load = async () => {
    busy = true; say.textContent = 'Loading…';
    try { await c.put(q('#who').value, q('#lane').value); say.textContent = ''; } catch (e) { say.textContent = `Could not load him: ${e.message}`; return; }
    yaw = c.lane.facing - Math.PI; orbit = play ? 0 : Math.PI / 2; wait = 0; busy = false;
  };
  const ui = () => { q('#mode').setAttribute('aria-pressed', play); q('#mode').textContent = play ? 'Watch it' : 'Play it'; pad.hidden = acts.hidden = !play; };
  q('#who').onchange = q('#lane').onchange = q('#again').onclick = load;
  q('#mode').onclick = () => { play = !play; ui(); load(); };
  q('#slow').onclick = () => { slow = !slow; q('#slow').setAttribute('aria-pressed', slow); };
  for (const b of acts.children) b.onpointerdown = (e) => { e.preventDefault(); press[b.dataset.k] = true; };
  addEventListener('keydown', (e) => { if (e.repeat || e.target.tagName === 'SELECT') return; held.add(e.code); if (KEYS[e.code]) { press[KEYS[e.code]] = true; e.preventDefault(); } });
  addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  const move = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - 64) / 46, y = (e.clientY - r.top - 64) / 46, l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = -y / l; q('#nub').style.transform = `translate(${stick.x * 40}px,${-stick.y * 40}px)`; };
  const drop = () => { stick.x = stick.y = 0; q('#nub').style.transform = ''; };
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); move(e); }; pad.onpointermove = (e) => { if (pad.hasPointerCapture(e.pointerId)) move(e); }; pad.onpointerup = pad.onpointercancel = drop;
  const view = q('#view'); let drag = null;
  view.onpointerdown = (e) => { view.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; };
  view.onpointermove = (e) => { if (!drag) return; const dx = (e.clientX - drag[0]) * 0.007, dy = (e.clientY - drag[1]) * 0.004; drag = [e.clientX, e.clientY]; if (play) yaw -= dx; else orbit -= dx; up = Math.max(0.02, Math.min(1.6, up + dy)); };
  view.onpointerup = view.onpointercancel = () => { drag = null; };
  // (a device that cannot keep up draws it a little coarser, never the other way)
  const sharp = [1.75, 1.4, 1.1]; let s = 0, slowed = 0, seen = 0;
  const fit = () => c.size(innerWidth, innerHeight, Math.min(devicePixelRatio, sharp[s])); addEventListener('resize', fit); fit();
  const pace = (ms) => { if (ms > 250) return; seen++; if (ms > 24) slowed++; if (seen >= 90) { if (slowed > 60 && s < sharp.length - 1) { s++; fit(); } seen = slowed = 0; } };
  document.querySelector('canvas').style.cssText = 'width:100vw;height:100vh;height:100dvh';
  const input = () => {
    const k = (a, b) => (held.has(a) || held.has(b) ? 1 : 0), i = { moveX: stick.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), moveY: stick.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') }, l = Math.max(1, Math.hypot(i.moveX, i.moveY));
    i.moveX /= l; i.moveY /= l; for (const n of Object.keys(press)) { i[n] = true; delete press[n]; } return i;
  };
  let last = performance.now(), owed = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (!busy) pace(now - last);
    owed += Math.min(0.1, (now - last) / 1000) * (slow ? 0.25 : 1); last = now;
    if (busy) { owed = 0; return; }
    for (let n = 0; owed >= 1 / 60 && n < 4; n++) {
      owed -= 1 / 60;
      const end = play ? c.step(input(), yaw) && false : c.step();
      if (end && (wait += 1 / 60) > 1.2) { load(); return; }
    }
    if (play) { const a = c.tr.avail; for (const b of acts.children) b.classList.toggle('lit', !!a[b.dataset.k]); }
    c.view((play ? yaw + orbit : orbit), innerWidth < innerHeight ? 3.6 : 3, up); c.draw();
  };
  ui(); await load(); requestAnimationFrame(loop);
}
