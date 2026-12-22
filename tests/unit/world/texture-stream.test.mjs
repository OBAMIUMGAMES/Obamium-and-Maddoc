// TEXTURE STREAMING (src/js/world/textureStream.js): pictures come in as they are neared, one at a time, and go behind.
// Task: #47 (the owner's brief: asset streaming), design/mata-nui/OPEN_WORLD_OPTIMISATION.md "Streaming".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTextureStream, wholePicture, streamReach } from '../../../src/js/world/textureStream.js';
import { astcBytes, readGpuTexture, writeGpuTexture, mipChain } from '../../../src/js/world/gpuTextures.js';
import { CONFIG } from '../../../src/js/config.js';

const tick = () => new Promise((q) => setTimeout(q, 0));
function rig(load = async (h) => new Uint8Array([h.length])) {
  const live = new Set(), asked = [];
  const s = createTextureStream({ load: (h) => { asked.push(h); return load(h); }, make: (h) => { const t = { h, dispose() { live.delete(t); } }; live.add(t); return t; } });
  return { s, live, asked };
}

test('a picture cut in two and joined again is the picture', () => {
  const chain = mipChain(1024, 512), levels = chain.map(([w, h], i) => new Uint8Array(astcBytes(w, h, 8, 8)).fill(i + 1));
  const k = chain.findIndex(([w]) => w <= 128);
  const tail = readGpuTexture(writeGpuTexture(levels.slice(k), { width: chain[k][0], height: chain[k][1], block: [8, 8], srgb: true, head: 'abc' }));
  assert.equal(tail.head, 'abc');
  const whole = wholePicture(tail, new Uint8Array(Buffer.concat(levels.slice(0, k))), astcBytes);
  assert.deepEqual([whole.width, whole.height, whole.mipmaps.length], [1024, 512, chain.length]);
  whole.mipmaps.forEach((m, i) => { assert.deepEqual([m.width, m.height], chain[i]); assert.equal(m.data.length, levels[i].length); assert.equal(m.data[0], i + 1); });
  for (const m of whole.mipmaps) m.data = null;                     // (as an uploaded texture does: loader.js)
  assert.ok(tail.mipmaps.every((m) => m.data), 'the tail keeps its own levels');
  assert.throws(() => wholePicture(tail, new Uint8Array(17), astcBytes), /does not fit/);
});

test('wanted, it is loaded and shown everywhere it is used; not wanted, its small one is back and it is freed', async () => {
  const { s, live, asked } = rig(), shown = {};
  const p = s.use('a', 'tail1', (t) => { shown.x = t; });
  s.use('a', 'tail2', (t) => { shown.y = t; });
  s.want(new Map([[p, 10]]));
  await s.settle();
  assert.equal(asked.length, 1, 'one file for both');
  assert.equal(shown.x.h, 'a'); assert.equal(shown.y, shown.x);
  assert.equal(s.stats.resident, 1);
  s.want(new Map());
  assert.deepEqual(shown, { x: 'tail1', y: 'tail2' });
  assert.equal(live.size, 0);
  s.want(new Map([[p, 10]]));
  await s.settle();
  assert.equal(live.size, 1, 'it comes back');
});

test('the nearest first, one at a time, at most one made in a frame', async () => {
  const { s, asked, live } = rig(), ps = ['far', 'near', 'mid'].map((h) => s.use(h, null, () => {}));
  s.want(new Map([[ps[0], 300], [ps[1], 5], [ps[2], 90]]));
  s.step(); assert.deepEqual(asked, ['near']);
  s.step(); assert.equal(asked.length, 1);
  await tick(); s.step();
  assert.equal(live.size, 1); assert.deepEqual(asked, ['near', 'mid']);
});

test('left behind while it loaded, it is not made', async () => {
  const { s, live } = rig(), p = s.use('a', null, () => {});
  s.want(new Map([[p, 5]])); s.step(); s.want(new Map());
  await tick(); s.step();
  assert.equal(live.size, 0); assert.equal(s.waiting, 0);
});

test('one that will not load is given up after a few tries, and the rest go on', async () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const { s, live, asked } = rig(async (h) => { if (h === 'bad') throw new Error('gone'); return new Uint8Array(1); });
    const bad = s.use('bad', null, () => {}), ok = s.use('ok', null, () => {});
    for (let i = 0; i < 6; i++) { s.want(new Map([[bad, 1], [ok, 2]])); await s.settle(); }
    assert.equal(asked.filter((h) => h === 'bad').length, 3); assert.equal(live.size, 1); assert.equal(s.stats.failed, 1);
  } finally { console.warn = warn; }
});

test('the reach grows with the landmark, within its bounds', () => {
  const C = CONFIG.matanui.landmarks.stream;
  assert.equal(streamReach(0.5, C), C.reach[0]); assert.equal(streamReach(500, C), C.reach[1]);
  assert.equal(streamReach(12, C), 12 * C.perRadius);
  assert.ok(C.keep > 1.1, 'let go further out than it came in');
});
