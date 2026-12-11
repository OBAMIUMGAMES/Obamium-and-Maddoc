/**
 * THE DEVICE BRIDGE: the page's view of the phone through the Android host (window.BibHost, written by
 * android/src/com/obamium/toaku/BibHost.java): thermal state, battery, display refresh rate, sharing, and the
 * host's thermal and resume callbacks (window.__thermal, window.__resumeGame).
 *
 * In a browser, or in an APK older than the bridge, there is no host: `available` is false and every call answers its
 * "unknown" value, so the caller never needs to know where it runs. A host call that throws answers the same.
 * Nothing here is throttled: the caller decides how often to poll (Android answers getThermalHeadroom with NaN, read
 * here as -1, when it is asked more often than about once a second).
 *
 * The Android bridge finds a Java method by its name and its number of arguments, so each call below passes exactly
 * the arguments the Java method takes, of the type it takes (a boolean for a boolean, a string for a string).
 *
 * Pure (tests/unit/perf/device.test.mjs).
 */

/** Android's thermal status levels (PowerManager.THERMAL_STATUS_*), as thermalStatus() and onThermal report them. */
export const THERMAL = Object.freeze({ NONE: 0, LIGHT: 1, MODERATE: 2, SEVERE: 3, CRITICAL: 4, EMERGENCY: 5, SHUTDOWN: 6 });

const THERMAL_NAMES = ['none', 'light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'];

/**
 * The name of a thermal status level.
 * @param {number} status a THERMAL value
 * @returns {'none'|'light'|'moderate'|'severe'|'critical'|'emergency'|'shutdown'|'unknown'} 'unknown' for -1 and
 *   anything that is not a level
 */
export function thermalName(status) {
  return Number.isInteger(status) && status >= 0 && status < THERMAL_NAMES.length ? THERMAL_NAMES[status] : 'unknown';
}

/** Rounds a refresh rate to 0.01 Hz (the host's float 119.99999 is 120). */
const roundRate = (hz) => Math.round(hz * 100) / 100;

/**
 * The refresh rates in a host answer (a JSON array string, or an array): positive finite numbers only, rounded to
 * 0.01 Hz, sorted ascending, without duplicates; [] for anything else.
 * @param {unknown} raw
 * @returns {number[]}
 */
export function parseRefreshRates(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch (e) { return []; }
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const v of list) if (typeof v === 'number' && Number.isFinite(v) && v > 0) out.push(roundRate(v));
  out.sort((a, b) => a - b);
  return out.filter((v, i) => i === 0 || v !== out[i - 1]);
}

/**
 * Replaces `win[name]` with a function that calls the previous one (if any) and then every listener in `list`, each
 * with the host's one argument. A throwing listener does not stop the others; the first error is thrown again after
 * all have run, so it still shows in the console.
 */
function chainHook(win, name, list) {
  const prev = win[name];
  win[name] = function hostHook(arg) {
    let failure = null;
    if (typeof prev === 'function') {
      try { prev.call(win, arg); } catch (e) { failure = e; }
    }
    for (const cb of list.slice()) {
      try { cb(arg); } catch (e) { if (!failure) failure = e; }
    }
    if (failure) throw failure;
  };
}

/**
 * The device bridge.
 *
 * @param {object|null} [win] the page's global object (window); `win.BibHost` is the Android host when there is one
 * @returns {{
 *   available: boolean,
 *   thermalStatus(): number,
 *   thermalHeadroom(seconds?: number): number,
 *   batteryTemp(): number,
 *   charging(): boolean|null,
 *   refreshRate(): number,
 *   refreshRates(): number[],
 *   setFrameRate(hz: number): boolean,
 *   deviceInfo(): object|null,
 *   share(text: string): boolean,
 *   setKeepScreenOn(on: boolean): boolean,
 *   setHardwareLayer(on: boolean): boolean,
 *   onThermal(cb: (status: number) => void): () => void,
 *   onResume(cb: () => void): () => void,
 *   thermalName(status: number): string,
 * }}
 *   - `available`: whether the Android host is there.
 *   - `thermalStatus()`: a THERMAL level (Android 10+); -1 unknown.
 *   - `thermalHeadroom(s = 10)`: the thermal headroom forecast `s` seconds ahead (0 to 60; Android 11+): 0 cool, 1.0
 *     where severe throttling starts; -1 unknown (also when polled more often than about once a second).
 *   - `batteryTemp()`: the battery's temperature, degrees C to 0.1; -1 unknown.
 *   - `charging()`: whether the phone is on a charger; null unknown.
 *   - `refreshRate()`: the display's current refresh rate (Hz, to 0.01); 0 unknown.
 *   - `refreshRates()`: the rates the display offers at its resolution, ascending (Hz, to 0.01); [] unknown.
 *   - `setFrameRate(hz)`: asks the display for the rate that paces `hz` evenly (the smallest exact multiple of `hz`
 *     on offer, else the closest rate); 0 clears the request. True when a mode was requested. A request, not a
 *     guarantee: read refreshRate() back.
 *   - `deviceInfo()`: {manufacturer, model, device, hardware, socManufacturer, socModel, sdk, release}; null unknown.
 *   - `share(text)`: opens the phone's share sheet with `text`; false when there is no host (fall back to the
 *     clipboard). The share sheet pauses the activity (window.__pauseGame).
 *   - `setKeepScreenOn(on)`, `setHardwareLayer(on)`: true when the host was asked.
 *   - `onThermal(cb)`: `cb(status)` on every thermal status change the host reports (Android 10+; it also reports the
 *     current status once at start, possibly before the page has loaded, so read thermalStatus() at start as well).
 *     Installs window.__thermal, keeping any previous one working. Returns a function that removes `cb`.
 *   - `onResume(cb)`: `cb()` each time the activity comes back to the screen (window.__resumeGame, same pattern).
 *   - `thermalName(status)`: see the exported thermalName.
 */
export function createDeviceBridge(win = globalThis) {
  const host = win && win.BibHost ? win.BibHost : null;
  const has = (name) => !!host && typeof host[name] === 'function';
  const thermalListeners = [];
  const resumeListeners = [];
  let thermalHooked = false, resumeHooked = false;

  /** A finite number from the host, or `unknown` (also when the host is missing, lacks the method or throws). */
  const num = (name, unknown, arg) => {
    if (!has(name)) return unknown;
    try {
      const v = arg === undefined ? host[name]() : host[name](arg);
      return typeof v === 'number' && Number.isFinite(v) ? v : unknown;
    } catch (e) { return unknown; }
  };
  /** Calls a host method that takes one argument and answers nothing; true when the call went through. */
  const send = (name, arg) => {
    if (!has(name)) return false;
    try { host[name](arg); return true; } catch (e) { return false; }
  };
  /** Adds `cb` to `list` and returns its remover. */
  const listen = (list, cb) => {
    if (typeof cb !== 'function') return () => {};
    list.push(cb);
    return () => { const i = list.indexOf(cb); if (i >= 0) list.splice(i, 1); };
  };

  return {
    available: !!host,
    thermalStatus() {
      const v = num('thermalStatus', -1);
      return Number.isInteger(v) && v >= 0 ? v : -1;
    },
    thermalHeadroom(seconds = 10) {
      const s = Number.isFinite(seconds) ? Math.min(60, Math.max(0, Math.round(seconds))) : 10;
      const v = num('thermalHeadroom', -1, s);
      return v >= 0 ? v : -1;
    },
    batteryTemp() {
      const v = num('batteryTemp', -1);
      return v === -1 ? -1 : Math.round(v * 10) / 10;
    },
    charging() {
      if (!has('charging')) return null;
      try {
        const v = host.charging();
        return typeof v === 'boolean' ? v : null;
      } catch (e) { return null; }
    },
    refreshRate() {
      const v = num('refreshRate', 0);
      return v > 0 ? roundRate(v) : 0;
    },
    refreshRates() {
      if (!has('refreshRates')) return [];
      try { return parseRefreshRates(host.refreshRates()); } catch (e) { return []; }
    },
    setFrameRate(hz) {
      if (!has('setFrameRate') || typeof hz !== 'number' || !Number.isFinite(hz)) return false;
      try { return host.setFrameRate(Math.max(0, hz)) === true; } catch (e) { return false; }
    },
    deviceInfo() {
      if (!has('deviceInfo')) return null;
      try {
        const raw = host.deviceInfo();
        const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length ? v : null;
      } catch (e) { return null; }
    },
    share(text) {
      return send('share', text == null ? '' : String(text));
    },
    setKeepScreenOn(on) {
      return send('setKeepScreenOn', !!on);
    },
    setHardwareLayer(on) {
      return send('setHardwareLayer', !!on);
    },
    onThermal(cb) {
      if (win && !thermalHooked) { chainHook(win, '__thermal', thermalListeners); thermalHooked = true; }
      return listen(thermalListeners, cb);
    },
    onResume(cb) {
      if (win && !resumeHooked) { chainHook(win, '__resumeGame', resumeListeners); resumeHooked = true; }
      return listen(resumeListeners, cb);
    },
    thermalName,
  };
}
