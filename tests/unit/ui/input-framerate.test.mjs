// The keyboard camera turn (src/js/input.js poll(dt)) at 30, 40 and 60 FPS. Q / R turn the camera 6 a 60 Hz frame; the
// performance manager paces the game at 30, 40 or 60 FPS and polls the input once a frame, so the turn must scale with
// the frame's time: the same turn a second at any of the three. (No DOM in node: a minimal stand-in for the HUD's
// elements and the window's key events.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../../../src/js/input.js';

/** A stand-in for the page: the three elements createInput needs, the window's listeners, and a key press. */
function fakePage() {
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {} });
  const nodes = { '#stick': el(), '#knob': el(), '#touchzone': el() };
  const root = { querySelector: (id) => nodes[id] || null, querySelectorAll: () => [] };
  const on = {};
  const win = { innerWidth: 1000, addEventListener: (type, fn) => { (on[type] = on[type] || []).push(fn); } };
  const key = (type, code) => { for (const fn of on[type] || []) fn({ code, repeat: false, preventDefault() {} }); };
  return { root, win, key };
}

/** The camera turn from holding `code` for `secs` s at `fps`, polled and consumed once a frame as main.js does. */
function heldTurn(code, fps, secs) {
  const page = fakePage();
  const saved = globalThis.window;
  globalThis.window = page.win;
  try {
    const input = createInput(page.root);
    page.key('keydown', code);
    let turn = 0;
    for (let k = 0; k < Math.round(secs * fps); k++) {
      turn += input.poll(1 / fps).camDX;
      input.consume();
    }
    page.key('keyup', code);
    return turn;
  } finally {
    globalThis.window = saved;
  }
}

test('holding Q or R turns the camera as far a second at 30, 40 and 60 FPS', () => {
  for (const [code, sign] of [['KeyQ', -1], ['KeyR', 1]]) {
    // Arrange / Act: the key held for one second at each rate
    const turns = [60, 40, 30].map((fps) => heldTurn(code, fps, 1));
    // Assert: 6 a 60 Hz frame, 360 a second, at every rate
    turns.forEach((t, i) => assert.ok(Math.abs(t - sign * 360) < 1e-9, `${code} at ${[60, 40, 30][i]} FPS: ${t} in 1 s (360 at 60 FPS)`));
  }
});

test('a poll without the frame time turns the camera 6, as before', () => {
  const page = fakePage();
  const saved = globalThis.window;
  globalThis.window = page.win;
  try {
    const input = createInput(page.root);
    page.key('keydown', 'KeyR');
    assert.equal(input.poll().camDX, 6);
  } finally {
    globalThis.window = saved;
  }
});
