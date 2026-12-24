/**
 * The villages' doors and windows keep the hours (design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Doors and windows"): black by
 * day and lit at night in Ga-, Le-, Ko- and Po-Koro; Ta-Koro's and Onu-Koro's always lit; lamps, lanterns and lightstones never go out.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../../src/js/config.js';
import { windowsAt, skyAt, sunPlace } from '../../../src/js/world/daynight.js';
import { parseLandmark } from '../../../src/js/world/landmarksData.js';
import { hoursOf, mark, unmark, markHours } from '../../../tools/landmarks/hours.mjs';

const D = CONFIG.matanui.daynight, W = D.windows, DIR = 'assets/world/landmarks';
const LIST = JSON.parse(readFileSync(`${DIR}/landmarks.json`, 'utf8')).landmarks;
const OWN = [0, 0.25, 0.5, 0.75, 0.999];

test('every house is dark from the morning to the sunset, and lit all night', () => {
  for (const own of OWN) {
    for (let h = 6.75; h < 18; h += 0.25) assert.equal(windowsAt(h, W, own), 0, `${h} h`);
    for (let h = 19; h < 30; h += 0.25) assert.equal(windowsAt(h % 24, W, own), 1, `${h % 24} h`);
  }
});

test('the lights come on as the island goes dark: from the sunset, all of them before the phase called night', () => {
  assert.ok(sunPlace(W.on[0], D.latitude).el < 0.5, 'the sun is down when the first is lit');
  const night = D.phases.find((p) => p[1] === 'night')[0];
  assert.ok(W.on[1] + W.ease < night);
  assert.ok(sunPlace(W.off[1], D.latitude).el > 0, 'the sun is up when the last goes out');
  const at = OWN.map((own) => windowsAt(18.4, W, own));
  assert.ok(at.includes(0) && at.includes(1), 'at 18:24 some are lit and some not yet');
});

test("the pieces that keep the hours are those of four villages; Ta-Koro's doorways are always lit, Onu-Koro and every lamp are left alone", () => {
  const kept = LIST.filter((L) => Object.values(L.materials).some((m) => m.hours));
  assert.deepEqual([...new Set(kept.map((L) => L.id.slice(0, 2)))].sort(), ['ga', 'ko', 'le', 'po', 'ta']);
  assert.deepEqual(Object.keys(W.glow).filter((v) => W.glow[v].always), ['ta']);
  for (const L of LIST) {
    const has = kept.includes(L);
    assert.equal(has, !!hoursOf(L.id), L.id);
    if (/^(onu_|un_)|lamp|lantern|city_glow|brazier|tunnel|hall/.test(L.id)) assert.ok(!has, `${L.id} is always as it is`);
    if (/^(ga|le|ko|po|ta)_(hut|nokama|matau|nuju|vakama)/.test(L.id)) assert.ok(has, `${L.id} keeps the hours`);
    for (const m of Object.values(L.materials)) if (m.hours) assert.ok(W.glow[m.hours].pane.length === 3 && W.glow[m.hours].wall.length === 3);
  }
});

test('each piece has its openings marked at every level, and the round lamps beside a door are not', () => {
  for (const L of LIST.filter((q) => hoursOf(q.id))) {
    const parts = parseLandmark(new Uint8Array(readFileSync(`${DIR}/${L.id}.glb`))), lit = [0, 0, 0];
    let lamps = 0;
    for (const [name, e] of parts) e.lods.forEach((a, k) => {
      if (!a.color) return;
      for (let i = 3; i < a.color.length; i += 4) if (a.color[i] < 255) lit[k]++; else if (/_glow$/.test(name)) lamps++;
    });
    if (/^ta_/.test(L.id)) for (const [name, m] of Object.entries(L.materials)) if (/_glow$/.test(name)) assert.ok(!m.hours, 'its windows are as they were: always lit');
    assert.ok(lit[0] > 0 && lit[1] > 0, `${L.id}: ${lit}`);
    if (L.id === 'ga_nokama' || L.id === 'le_matau') assert.ok(lamps > 0, `${L.id}: its lamps stay lit`);
  }
});

test('the mark: a corner says how lit it is and whose it is; one that is not marked is not lit', () => {
  assert.deepEqual(unmark(255), { light: 0, house: 0 });
  for (const h of [0, 7, 15]) for (const l of [0, 0.4, 1]) { const u = unmark(mark(l, h)); assert.equal(u.house, h); assert.ok(Math.abs(u.light - l) < 0.04); }
  const quad = (z, n) => ({ position: Float32Array.from([-1, 0, z, 1, 0, z, 1, 2, z, -1, 2, z]), normal: Float32Array.from([...n, ...n, ...n, ...n]), color: new Uint8Array(16).fill(255), index: Uint32Array.from([0, 1, 2, 0, 2, 3]) });
  const pane = { material: 'le_glow', ...quad(0, [0, 0, 1]) }, skin = { material: 'le_trim', ...quad(0.3, [0, 0, 1]) }, side = { material: 'le_trim', ...quad(0, [0, 1, 0]) };
  assert.equal(markHours('le_hut', [pane, skin, side]), 1);
  assert.equal(unmark(pane.color[3]).light, 1);
  assert.equal(unmark(skin.color[3]).light, 0, 'the outer side of the wall catches nothing');
  assert.equal(markHours('ta_lamp', [{ material: 'ta_glow', ...quad(0, [0, 0, 1]) }]), 0);
});

test('the sky in a hall\'s windows goes with the sun: whole by day, none at night, never jumping', () => {
  assert.equal(skyAt(12, W.sky), 1); assert.equal(skyAt(8, W.sky), 1); assert.equal(skyAt(21, W.sky), 0); assert.equal(skyAt(3, W.sky), 0);
  for (let h = 0; h < 24; h += 0.05) assert.ok(Math.abs(skyAt(h, W.sky) - skyAt((h + 0.05) % 24, W.sky)) < 0.08, `${h}`);
});
