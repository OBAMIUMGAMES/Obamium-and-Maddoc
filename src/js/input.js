import { refStep } from './timestep.js';

/**
 * Touch controls (virtual joystick + action buttons + camera drag) with keyboard/mouse fallback.
 * Exposes a polled state: { moveX, moveY, camDX, camDY, punch, kick, grab, jump, dodge, special, overflow, ultimate, lock,
 * lockPrev, lockNext, pickup, sprint, climb, vault } where actions
 * are edge-triggered "pressed this frame" flags consumed by `consume()`; punchHeld is true while PUNCH
 * is down (Dreadnought's hold-to-charge uppercut); dodgeHeld while DODGE / BLOCK is down (his greatsword block).
 *
 * TWO SETS OF BINDINGS (docs/TRAVERSAL_SYSTEM.md, "The two HUDs"). The fight's: the combat HUD's buttons and the keys
 * below. MATA NUI's exploration (`setExplore(true)`, while the exploration HUD is up): its JUMP, SPRINT, CLIMB and VAULT
 * buttons; on the keyboard Space jumps, Shift is SPRINT (a toggle, kept by the traversal), C is CLIMB, V is VAULT and
 * Ctrl held walks (the stick at `walkKey`). Each set's presses are ignored while the other is up: a hidden button never
 * acts, and nothing pressed or held in one carries into the other.
 * @param {ParentNode} root where the HUD's elements are
 * @param {{walkKey?: number}} [opts] `walkKey`: the stick's tilt while Ctrl is held (CONFIG.traversal.stick.walkKey)
 */
export function createInput(root, opts = {}) {
  const state = { moveX: 0, moveY: 0, camDX: 0, camDY: 0, punch: false, kick: false, grab: false, jump: false, dodge: false, special: false, overflow: false, ultimate: false, lock: false, lockPrev: false, lockNext: false, pickup: false, punchHeld: false, dodgeHeld: false, sprint: false, climb: false, vault: false };
  /** The edge-triggered flags (cleared by consume()). */
  const EDGES = ['punch', 'kick', 'grab', 'jump', 'dodge', 'special', 'overflow', 'ultimate', 'lock', 'lockPrev', 'lockNext', 'pickup', 'sprint', 'climb', 'vault'];
  const walkKey = opts.walkKey ?? 0.5;
  const keys = new Set();
  /** Whether the exploration bindings are the live ones (setExplore). */
  let explore = false;

  // ---- joystick ----
  const stick = root.querySelector('#stick');
  const knob = root.querySelector('#knob');
  let stickId = null, sx = 0, sy = 0;
  const RADIUS = 55;
  let camId = null, camLastX = 0, camLastY = 0;

  const zone = root.querySelector('#touchzone');
  zone.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (t.clientX < window.innerWidth * 0.45 && stickId === null) {
        stickId = t.identifier; sx = t.clientX; sy = t.clientY;
        stick.style.left = sx + 'px'; stick.style.top = sy + 'px';
        stick.classList.add('active');
        knob.style.transform = 'translate(-50%,-50%)';
      } else if (camId === null) {
        camId = t.identifier; camLastX = t.clientX; camLastY = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });
  zone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        let dx = t.clientX - sx, dy = t.clientY - sy;
        const d = Math.hypot(dx, dy);
        if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
        state.moveX = dx / RADIUS; state.moveY = -dy / RADIUS;
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (t.identifier === camId) {
        state.camDX += t.clientX - camLastX; camLastX = t.clientX;
        state.camDY += t.clientY - camLastY; camLastY = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        stickId = null; state.moveX = 0; state.moveY = 0;
        stick.classList.remove('active');
        knob.style.transform = 'translate(-50%,-50%)';
      } else if (t.identifier === camId) camId = null;
    }
  };
  zone.addEventListener('touchend', end);
  zone.addEventListener('touchcancel', end);

  // ---- buttons ----
  /** A button of the fight's set, or (`set` 'explore') of the exploration HUD's: it acts only while its set is live. */
  const bind = (id, key, set = 'combat') => {
    const el = root.querySelector(id);
    if (!el) return;
    const live = () => (set === 'explore') === explore;
    const down = (e) => { e.preventDefault(); e.stopPropagation(); if (!live()) return; state[key] = true; if (key === 'punch') state.punchHeld = true; if (key === 'dodge') state.dodgeHeld = true; el.classList.add('down'); };
    const up = (e) => { e.preventDefault(); if (key === 'punch') state.punchHeld = false; if (key === 'dodge') state.dodgeHeld = false; el.classList.remove('down'); };
    el.addEventListener('touchstart', down, { passive: false });
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: false });
    el.addEventListener('mousedown', down);
    el.addEventListener('mouseup', up);
    el.addEventListener('mouseleave', up);
  };
  bind('#btn-punch', 'punch');
  bind('#btn-jump', 'jump');
  bind('#btn-kick', 'kick');
  bind('#btn-grab', 'grab');
  bind('#btn-special', 'special');
  bind('#btn-dodge', 'dodge');
  bind('#btn-overflow', 'overflow');
  bind('#btn-galaxy', 'ultimate');     // TOAKU: SUPER GALAXY MACHINEGUN IMPACT
  bind('#btn-lock', 'lock');          // TARGET LOCK-ON on / off
  bind('#btn-lock-prev', 'lockPrev'); // the next target to the left
  bind('#btn-lock-next', 'lockNext'); // ... to the right
  bind('#btn-pickup', 'pickup');      // PICK UP THE SWORD (shown near a weapon standing in the arena)
  // MATA NUI's exploration HUD
  bind('#btn-xjump', 'jump', 'explore');
  bind('#btn-sprint', 'sprint', 'explore');
  bind('#btn-climb', 'climb', 'explore');
  bind('#btn-vault', 'vault', 'explore');

  // ---- keyboard (desktop testing) ----
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (explore) {
      if (e.code === 'Space') state.jump = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = true;
      if (e.code === 'KeyC') state.climb = true;
      if (e.code === 'KeyV') state.vault = true;
      return; // (no blow, special, lock or pickup while exploring)
    }
    if (e.code === 'KeyJ') { state.punch = true; state.punchHeld = true; }
    if (e.code === 'KeyK') state.kick = true;
    if (e.code === 'KeyG') state.grab = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { state.jump = true; state.dodge = true; state.dodgeHeld = true; } // Super Tahu dodges on jump; Dreadnought has both (held: his BLOCK)
    if (e.code === 'Space') state.jump = true;
    if (e.code === 'KeyL' || e.code === 'KeyE') state.special = true;
    if (e.code === 'KeyO') state.overflow = true; // TOAKU: ENERGY OVERFLOW
    if (e.code === 'KeyU') state.ultimate = true; // TOAKU: SUPER GALAXY MACHINEGUN IMPACT
    if (e.code === 'KeyT') state.lock = true;     // TARGET LOCK-ON on / off
    if (e.code === 'KeyZ') state.lockPrev = true; // switch target: left
    if (e.code === 'KeyX') state.lockNext = true; // ... right
    if (e.code === 'KeyF') state.pickup = true;   // PICK UP THE SWORD
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyJ') state.punchHeld = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.dodgeHeld = false;
  });
  let dragging = false, lastMX = 0, lastMY = 0;
  zone.addEventListener('mousedown', (e) => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => { if (dragging) { state.camDX += e.clientX - lastMX; state.camDY += e.clientY - lastMY; lastMX = e.clientX; lastMY = e.clientY; } });

  /**
   * The input for this frame. `dt` (s, the frame's real time): the Q / R keys turn the camera 6 a 60 Hz frame, so as
   * fast a second at 30, 40 or 60 FPS (no dt: 6 a call, as before).
   */
  function poll(dt) {
    if (stickId === null) {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const l = (Math.hypot(x, y) || 1) / (explore && (keys.has('ControlLeft') || keys.has('ControlRight')) ? walkKey : 1);
      state.moveX = x / l; state.moveY = y / l;
    }
    if (keys.has('KeyQ') || keys.has('KeyR')) {
      const turn = 6 * (dt > 0 ? dt / refStep() : 1);
      if (keys.has('KeyQ')) state.camDX -= turn;
      if (keys.has('KeyR')) state.camDX += turn;
    }
    return state;
  }
  function consume() { for (const k of EDGES) state[k] = false; state.camDX = 0; state.camDY = 0; }
  /**
   * Which bindings are live: the exploration HUD's (true) or the fight's (false). A switch drops every press and hold
   * of the set going away (a held PUNCH's charge, a held BLOCK).
   */
  function setExplore(on) {
    on = !!on;
    if (on === explore) return;
    explore = on;
    for (const k of EDGES) state[k] = false;
    state.punchHeld = false; state.dodgeHeld = false;
    for (const el of root.querySelectorAll('.act.down')) el.classList.remove('down');
  }
  return { poll, consume, setExplore, state, get explore() { return explore; } };
}
