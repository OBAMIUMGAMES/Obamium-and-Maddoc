// The device bridge to the Android host (src/js/perf/device.js; the host is android/.../BibHost.java).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceBridge, parseRefreshRates, thermalName, THERMAL } from '../../../src/js/perf/device.js';

/**
 * A fake Android host. Like the real bridge, which finds a Java method by name AND number of arguments, each method
 * throws when called with another number of arguments than its Java signature takes.
 */
function fakeHost(over = {}) {
  const calls = [];
  const arity = {
    thermalStatus: 0, thermalHeadroom: 1, batteryTemp: 0, charging: 0, refreshRate: 0, refreshRates: 0,
    setFrameRate: 1, deviceInfo: 0, share: 1, setKeepScreenOn: 1, setHardwareLayer: 1,
  };
  const answers = {
    thermalStatus: () => 2,
    thermalHeadroom: () => 0.62,
    batteryTemp: () => 36.79999923706055,
    charging: () => true,
    refreshRate: () => 119.99999237060547,
    refreshRates: () => '[60.0,120.0]',
    setFrameRate: () => true,
    deviceInfo: () => '{"manufacturer":"samsung","model":"SM-S921B","device":"e1s","hardware":"s5e9945",'
      + '"socManufacturer":"Samsung","socModel":"S5E9945","sdk":34,"release":"14"}',
    share: () => undefined,
    setKeepScreenOn: () => undefined,
    setHardwareLayer: () => undefined,
    ...over,
  };
  const host = { calls };
  for (const name of Object.keys(arity)) {
    host[name] = (...args) => {
      if (args.length !== arity[name]) throw new Error(`Method not found: ${name} with ${args.length} arguments`);
      calls.push([name, ...args]);
      return answers[name](...args);
    };
  }
  return host;
}

const UNKNOWN = {
  thermalStatus: -1, thermalHeadroom: -1, batteryTemp: -1, charging: null,
  refreshRate: 0, refreshRates: [], deviceInfo: null,
};

function readAll(b) {
  return {
    thermalStatus: b.thermalStatus(), thermalHeadroom: b.thermalHeadroom(), batteryTemp: b.batteryTemp(),
    charging: b.charging(), refreshRate: b.refreshRate(), refreshRates: b.refreshRates(), deviceInfo: b.deviceInfo(),
  };
}

test('THERMAL carries Android\'s seven status levels', () => {
  assert.deepEqual({ ...THERMAL }, { NONE: 0, LIGHT: 1, MODERATE: 2, SEVERE: 3, CRITICAL: 4, EMERGENCY: 5, SHUTDOWN: 6 });
  assert.ok(Object.isFrozen(THERMAL));
});

test('no host (a browser, or an APK older than the bridge): not available, every answer unknown, nothing sent', () => {
  const win = {};
  const b = createDeviceBridge(win);
  assert.equal(b.available, false);
  assert.deepEqual(readAll(b), UNKNOWN);
  assert.equal(b.setFrameRate(60), false);
  assert.equal(b.share('results'), false, 'the caller falls back to the clipboard');
  assert.equal(b.setKeepScreenOn(false), false);
  assert.equal(b.setHardwareLayer(false), false);
});

test('the default global object has no host under node: not available', () => {
  assert.equal(globalThis.BibHost, undefined);
  const b = createDeviceBridge();
  assert.equal(b.available, false);
  assert.equal(b.thermalStatus(), -1);
  assert.equal(createDeviceBridge(null).available, false, 'a null window is no host either');
  assert.deepEqual(readAll(createDeviceBridge(null)), UNKNOWN);
});

test('a host that throws on every call answers the unknown values and never throws into the game', () => {
  const boom = () => { throw new Error('bridge gone'); };
  const host = {};
  for (const name of ['thermalStatus', 'thermalHeadroom', 'batteryTemp', 'charging', 'refreshRate', 'refreshRates',
    'setFrameRate', 'deviceInfo', 'share', 'setKeepScreenOn', 'setHardwareLayer']) host[name] = boom;
  const b = createDeviceBridge({ BibHost: host });
  assert.equal(b.available, true);
  assert.deepEqual(readAll(b), UNKNOWN);
  assert.equal(b.setFrameRate(120), false);
  assert.equal(b.share('x'), false);
  assert.equal(b.setKeepScreenOn(true), false);
  assert.equal(b.setHardwareLayer(true), false);
});

test('a host that answers nonsense (NaN, wrong types, broken JSON) answers the unknown values', () => {
  const b = createDeviceBridge({ BibHost: fakeHost({
    thermalStatus: () => NaN, thermalHeadroom: () => NaN, batteryTemp: () => Infinity, charging: () => 'yes',
    refreshRate: () => -1, refreshRates: () => 'not json', deviceInfo: () => '{}',
  }) });
  assert.deepEqual(readAll(b), UNKNOWN);
  const c = createDeviceBridge({ BibHost: fakeHost({ thermalStatus: () => 1.5, deviceInfo: () => '[1,2]' }) });
  assert.equal(c.thermalStatus(), -1, 'not a level');
  assert.equal(c.deviceInfo(), null, 'an array is not a device description');
});

test('a host that lacks a method (an older APK) answers unknown for that method only', () => {
  const host = fakeHost();
  delete host.thermalHeadroom;
  const b = createDeviceBridge({ BibHost: host });
  assert.equal(b.thermalHeadroom(), -1);
  assert.equal(b.thermalStatus(), 2);
});

test('a working host: values pass through, rounded, with each Java method\'s exact argument count and type', () => {
  const host = fakeHost();
  const b = createDeviceBridge({ BibHost: host });
  assert.equal(b.available, true);
  assert.equal(b.thermalStatus(), THERMAL.MODERATE);
  assert.equal(b.thermalHeadroom(), 0.62);
  assert.deepEqual(host.calls.at(-1), ['thermalHeadroom', 10], 'the default forecast is 10 s');
  b.thermalHeadroom(90);
  assert.deepEqual(host.calls.at(-1), ['thermalHeadroom', 60], 'clamped to Android\'s 0-60 s');
  b.thermalHeadroom(2.4);
  assert.deepEqual(host.calls.at(-1), ['thermalHeadroom', 2], 'a whole number of seconds (the Java side takes an int)');
  assert.equal(b.batteryTemp(), 36.8);
  assert.equal(b.charging(), true);
  assert.equal(b.refreshRate(), 120, 'the host\'s float 119.99999 is 120');
  assert.deepEqual(b.refreshRates(), [60, 120]);
  assert.deepEqual(b.deviceInfo(), {
    manufacturer: 'samsung', model: 'SM-S921B', device: 'e1s', hardware: 's5e9945',
    socManufacturer: 'Samsung', socModel: 'S5E9945', sdk: 34, release: '14',
  });
  assert.equal(b.setKeepScreenOn(1), true);
  assert.deepEqual(host.calls.at(-1), ['setKeepScreenOn', true], 'a Java boolean takes a JS boolean only');
  assert.equal(b.setHardwareLayer(0), true);
  assert.deepEqual(host.calls.at(-1), ['setHardwareLayer', false]);
  assert.equal(b.share(1234), true);
  assert.deepEqual(host.calls.at(-1), ['share', '1234'], 'a Java String takes a JS string');
});

test('setFrameRate passes the rate through, clears with 0, and refuses a non-number without calling the host', () => {
  const host = fakeHost({ setFrameRate: (hz) => hz !== 144 });
  const b = createDeviceBridge({ BibHost: host });
  assert.equal(b.setFrameRate(120), true);
  assert.deepEqual(host.calls.at(-1), ['setFrameRate', 120]);
  assert.equal(b.setFrameRate(0), true);
  assert.deepEqual(host.calls.at(-1), ['setFrameRate', 0], '0 clears the request');
  assert.equal(b.setFrameRate(-5), true);
  assert.deepEqual(host.calls.at(-1), ['setFrameRate', 0], 'a negative rate clears it too');
  assert.equal(b.setFrameRate(144), false, 'the host found no mode');
  const n = host.calls.length;
  assert.equal(b.setFrameRate(NaN), false);
  assert.equal(b.setFrameRate('60'), false);
  assert.equal(b.setFrameRate(undefined), false);
  assert.equal(host.calls.length, n, 'nothing reached the host');
  const odd = createDeviceBridge({ BibHost: fakeHost({ setFrameRate: () => 'true' }) });
  assert.equal(odd.setFrameRate(60), false, 'only a real true counts');
});

test('refreshRates parsing: sorted, de-duplicated to 0.01 Hz, junk dropped, [] for anything but an array', () => {
  assert.deepEqual(parseRefreshRates('[120.0,60.0,60.0,90]'), [60, 90, 120]);
  assert.deepEqual(parseRefreshRates('[59.94,60.0001,60,119.99999]'), [59.94, 60, 120]);
  assert.deepEqual(parseRefreshRates('[60,"120",null,-1,0,true,{"hz":90}]'), [60]);
  assert.deepEqual(parseRefreshRates([120, 60]), [60, 120], 'an array is taken as it is');
  assert.deepEqual(parseRefreshRates('[]'), []);
  assert.deepEqual(parseRefreshRates('{"rates":[60]}'), []);
  assert.deepEqual(parseRefreshRates('[60,'), []);
  assert.deepEqual(parseRefreshRates(''), []);
  assert.deepEqual(parseRefreshRates(null), []);
  assert.deepEqual(parseRefreshRates(undefined), []);
  assert.deepEqual(parseRefreshRates(60), []);
  const b = createDeviceBridge({ BibHost: fakeHost({ refreshRates: () => '[120.0,60.0,90.0,60.0]' }) });
  assert.deepEqual(b.refreshRates(), [60, 90, 120]);
});

test('onThermal: every listener hears the host, a previous window.__thermal keeps working, removal works', () => {
  const heard = [];
  const win = { __thermal: (s) => heard.push(['prev', s]) };
  const b = createDeviceBridge(win);
  const offA = b.onThermal((s) => heard.push(['a', s]));
  b.onThermal((s) => heard.push(['b', s]));
  win.__thermal(THERMAL.SEVERE);
  assert.deepEqual(heard, [['prev', 3], ['a', 3], ['b', 3]]);
  heard.length = 0;
  offA();
  win.__thermal(THERMAL.NONE);
  assert.deepEqual(heard, [['prev', 0], ['b', 0]]);
});

test('onThermal: a second bridge chains onto the first; window.__thermal is installed only once per bridge', () => {
  const heard = [];
  const win = {};
  const first = createDeviceBridge(win);
  first.onThermal((s) => heard.push(['first', s]));
  const hook = win.__thermal;
  first.onThermal((s) => heard.push(['first2', s]));
  assert.equal(win.__thermal, hook, 'the same bridge does not wrap itself again');
  createDeviceBridge(win).onThermal((s) => heard.push(['second', s]));
  win.__thermal(1);
  assert.deepEqual(heard, [['first', 1], ['first2', 1], ['second', 1]]);
});

test('onThermal: a throwing listener does not stop the others, and its error still surfaces', () => {
  const heard = [];
  const win = { __thermal: () => { throw new Error('old hook broke'); } };
  const b = createDeviceBridge(win);
  b.onThermal(() => { throw new Error('listener broke'); });
  b.onThermal((s) => heard.push(s));
  assert.throws(() => win.__thermal(4), /old hook broke/, 'the first error is thrown again after all have run');
  assert.deepEqual(heard, [4]);
});

test('onThermal: a listener that removes itself while being called does not make the next one miss the call', () => {
  const heard = [];
  const win = {};
  const b = createDeviceBridge(win);
  const off = b.onThermal(() => { heard.push('once'); off(); });
  b.onThermal(() => heard.push('always'));
  win.__thermal(2);
  win.__thermal(2);
  assert.deepEqual(heard, ['once', 'always', 'always']);
});

test('onResume: the same pattern on window.__resumeGame, with or without a previous one', () => {
  const heard = [];
  const win = {};
  const b = createDeviceBridge(win);
  const off = b.onResume(() => heard.push('a'));
  assert.equal(typeof win.__resumeGame, 'function', 'the host calls window.__resumeGame() on every resume');
  win.__resumeGame();
  off();
  win.__resumeGame();
  assert.deepEqual(heard, ['a']);

  const order = [];
  const win2 = { __resumeGame: () => order.push('game') };
  createDeviceBridge(win2).onResume(() => order.push('bridge'));
  win2.__resumeGame();
  assert.deepEqual(order, ['game', 'bridge']);
  assert.equal(typeof createDeviceBridge(win2).onResume(null), 'function', 'a non-function listener is ignored');
});

test('thermalName maps the seven levels and calls everything else unknown', () => {
  const b = createDeviceBridge({});
  const names = ['none', 'light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'];
  for (let s = 0; s <= 6; s++) {
    assert.equal(thermalName(s), names[s]);
    assert.equal(b.thermalName(s), names[s]);
  }
  for (const s of [-1, 7, 1.5, NaN, '2', undefined, null]) assert.equal(thermalName(s), 'unknown', String(s));
});
