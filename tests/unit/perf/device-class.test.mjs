// The device class (src/js/perf/deviceClass.js; design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Scalable quality"): the
// boot-time guess of what a phone can do, and where the quality ladder starts. Task: 0.39.0 optimisation, scalable quality.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gpuClass, deviceClass, startRung, CLASSES } from '../../../src/js/perf/deviceClass.js';
import { RUNGS } from '../../../src/js/perf/qualityLadder.js';

test('GPU names fall in the expected class', () => {
  const cases = {
    'Mali-G68 MC4': 'mid',                 // Galaxy Tab S9 FE: the owner's minimum-spec reference
    'Mali-G52 MC2': 'low', 'Mali-G31 MP2': 'low', 'Mali-T880': 'low', 'Mali-G57 MC2': 'mid', 'Mali-G78 MP14': 'mid',
    'Mali-G710 MC10': 'high', 'Immortalis-G715': 'high', 'Mali-G610 MC6': 'mid',
    'Adreno (TM) 740': 'high', 'Adreno (TM) 650': 'high', 'Adreno (TM) 619': 'mid', 'Adreno (TM) 610': 'low', 'Adreno (TM) 506': 'low',
    'PowerVR Rogue GE8320': 'low', 'Samsung Xclipse 940': 'high',
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)': 'mid',
    '': '', 'Some New GPU': '',
  };
  for (const [g, want] of Object.entries(cases)) assert.equal(gpuClass(g), want, g);
});

test('memory and cores hold a phone at low; an unknown GPU is mid', () => {
  assert.equal(deviceClass({ gpu: 'Adreno (TM) 740', memory: 2 }).name, 'low');
  assert.equal(deviceClass({ gpu: 'Mali-G68 MC4', memory: 8, cores: 4 }).name, 'low');
  assert.equal(deviceClass({ gpu: 'Adreno (TM) 740', memory: 8, cores: 4 }).name, 'high', 'a flagship GPU is not held down by a core count the browser rounds');
  assert.equal(deviceClass({ gpu: 'Unknown', memory: 8, cores: 8 }).name, 'mid');
  assert.equal(deviceClass({}).name, 'mid');
  assert.equal(deviceClass({ gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', memory: 8, cores: 4 }).name, 'mid', 'the headless tools see the shipped look, whatever machine runs them');
});

test('the classes: low starts lower on the ladder, without MSAA or soft shadows; high starts at the top', () => {
  assert.ok(CLASSES.low.start > CLASSES.mid.start && CLASSES.mid.start > CLASSES.high.start);
  assert.equal(CLASSES.high.start, 0);
  assert.equal(CLASSES.low.msaa, false); assert.equal(CLASSES.low.softShadows, false);
  // the low class never starts on a rung that lowers resolution or the frame rate: those stay the ladder's to take
  assert.ok(CLASSES.low.start <= RUNGS.indexOf('resolution'));
});

test('a rung stored for this phone outranks the guess; a bad stored value does not', () => {
  const low = deviceClass({ gpu: 'Mali-G52' });
  assert.equal(startRung(low, 0), 0);
  assert.equal(startRung(low, 2), 2);
  assert.equal(startRung(low, null), low.start);
  assert.equal(startRung(low, -1), low.start);
  assert.equal(startRung(low, 99), low.start);
  assert.equal(startRung(low, 1.5), low.start);
});
