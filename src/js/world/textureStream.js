/**
 * TEXTURE STREAMING (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Streaming"): the landmarks' and villages' pictures
 * come into memory as the viewer nears them and leave it behind him.
 *
 * Each picture is stored in two pieces (tools/build-web.mjs): its TAIL, the mip levels of 128 texels and under, which
 * the island's texture pack holds and which is always resident (a sixty-fourth of the whole); and its HEAD, the levels
 * above it, a small file of its own (dist/world/lm/<hash>.js). Past `reach` m a landmark's pictures are read from their
 * tails whatever is in memory - a texel of theirs is a pixel of the screen or less - so a head that comes in at that
 * line changes nothing on the screen: nothing pops. It goes again `keep` x further out (no flicker on the line).
 *
 * One head is fetched at a time and at most one is made into a texture in a frame. The file is a script (a page loaded
 * from file:// may not fetch); its text is decoded and inflated by the browser off the main thread, and forgotten.
 */

/** Join a head's levels to its tail's: what readGpuTexture would give for the whole picture. */
export function wholePicture(tail, bytes, blockBytes) {
  const head = [];
  let w = tail.width, h = tail.height, end = bytes.byteLength;
  const [bx, by] = tail.block;
  while (end > 0) {                                                  // (stored largest first: read from its end, upward)
    w *= 2; h *= 2;
    const n = blockBytes(w, h, bx, by);
    if (n > end) throw new Error(`a picture's head does not fit its tail (${end} bytes left at ${w} x ${h})`);
    end -= n;
    head.unshift({ data: bytes.subarray(end, end + n), width: w, height: h });
  }
  // (the tail's levels under new names: a texture lets go of its levels' bytes once they are uploaded, and the tail's are needed again)
  return { ...tail, width: w, height: h, mipmaps: [...head, ...tail.mipmaps.map((m) => ({ ...m }))], bytes: tail.bytes + bytes.byteLength };
}

/** How near (m) a landmark `radius` m across its middle wants its whole pictures: past it their tails show all there is to see. */
export const streamReach = (radius, cfg) => Math.max(cfg.reach[0], Math.min(cfg.reach[1], radius * cfg.perRadius));

/**
 * @param {object} o
 * @param {(hash:string)=>Promise<Uint8Array>} o.load a head's bytes
 * @param {(hash:string, bytes:Uint8Array)=>object} o.make the whole picture's texture ({dispose()})
 * @param {number} [o.tries] how often a head that did not load is asked for again
 */
export function createTextureStream(o) {
  const pictures = new Map();               // hash -> { uses: [{ set, tail }], wanted, state, texture, tries }
  const stats = { pictures: 0, resident: 0, loads: 0, drops: 0, failed: 0 };
  let busy = 0, queue = [];
  const ready = [];

  /** A place that shows picture `hash`: `set(texture)` puts one there; `tail`: its always resident one. */
  function use(hash, tail, set) {
    let p = pictures.get(hash);
    if (!p) { p = { hash, uses: [], wanted: false, d: 0, state: 'tail', texture: null, tries: 0 }; pictures.set(hash, p); stats.pictures++; }
    p.uses.push({ set, tail });
    return p;
  }
  function start(p) {
    p.state = 'loading'; busy++;
    o.load(p.hash).then((bytes) => { ready.push([p, bytes]); }, (e) => {
      busy--; p.tries++;
      p.state = p.tries < (o.tries || 3) ? 'tail' : 'failed';
      if (p.state === 'failed') { stats.failed++; console.warn(`MATA NUI: picture ${p.hash} did not load; its small one stays:`, e); }
    });
  }
  function drop(p) {
    for (const u of p.uses) u.set(u.tail);
    p.texture.dispose();
    p.texture = null; p.state = 'tail';
    stats.resident--; stats.drops++;
  }
  /**
   * What is wanted now: `list` of [picture, distance m] (the nearest use of each). Call when the viewer has moved.
   * @param {Map<object, number>} wanted pictures to hold, with how near each is
   */
  function want(wanted) {
    queue = [];
    for (const p of pictures.values()) {
      const d = wanted.get(p);
      p.wanted = d !== undefined;
      p.d = d ?? Infinity;
      if (!p.wanted && p.texture) drop(p);
      else if (p.wanted && p.state === 'tail') queue.push(p);
    }
    queue.sort((a, b) => b.d - a.d);
  }
  /** A frame's share of the work: one head made into its texture, the next one asked for. `burst`: all there are. */
  function step(burst = false) {
    let made = false;
    while (ready.length && (burst || !made)) {
      const [p, bytes] = ready.shift();
      busy--;
      if (!p.wanted) { p.state = 'tail'; continue; }                 // (he has turned back meanwhile)
      p.texture = o.make(p.hash, bytes);
      p.state = 'whole';
      for (const u of p.uses) u.set(p.texture);
      stats.resident++; stats.loads++;
      made = true;
    }
    while (queue.length && busy < (burst ? 6 : 1)) { const p = queue.pop(); if (p.state === 'tail' && p.wanted) start(p); }
    return busy + queue.length;
  }
  /** Everything wanted is in memory (behind the loading screen). */
  async function settle() { while (step(true)) await new Promise((q) => setTimeout(q, 4)); }
  function dispose() {
    queue = []; ready.length = 0;
    for (const p of pictures.values()) { p.wanted = false; if (p.texture) drop(p); }
    pictures.clear();
  }
  return { use, want, step, settle, stats, dispose, get waiting() { return busy + queue.length; }, get(hash) { return pictures.get(hash); } };
}
