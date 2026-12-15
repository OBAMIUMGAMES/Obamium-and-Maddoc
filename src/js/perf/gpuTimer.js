/**
 * GPU TIME of a frame, where the browser exposes EXT_disjoint_timer_query_webgl2 (the PERF overlay and the benchmark).
 *
 * Most phones' WebViews do not expose it (it is a timing side channel); then `available` is false and nothing is
 * measured, and the overlay says so rather than guess. Queries are asynchronous: a result arrives a few frames after
 * its frame, from a small pool, and a "disjoint" event (the GPU's clock changed) throws the pending ones away.
 */
export function createGpuTimer(gl) {
  const ext = gl && gl.getExtension && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const free = [], pending = [];
  let active = null, last = -1, sum = 0, n = 0;
  const api = {
    available: !!ext,
    /** Start timing a frame (call before the frame's draws). */
    begin() {
      if (!ext || active) return;
      active = free.pop() || gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
    },
    /** Stop timing (after the frame's draws), and collect the results that have arrived. */
    end() {
      if (!ext || !active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active); active = null;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length) {
        const q = pending[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        pending.shift();
        if (!disjoint) { last = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; sum += last; n++; }
        free.push(q);
      }
      if (pending.length > 8) free.push(pending.shift());   // (never let the queue grow if results stop coming)
    },
    /** The last frame's GPU time (ms), -1 before the first. */
    get last() { return last; },
    /** The mean since the last `take()` (ms), and reset; -1 when none arrived. */
    take() { const m = n ? sum / n : -1; sum = 0; n = 0; return m; },
  };
  return api;
}

/** The GPU's name as the browser reports it (WEBGL_debug_renderer_info where exposed), for the overlay. */
export function rendererName(gl) {
  try {
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch (_) { return ''; }
}
