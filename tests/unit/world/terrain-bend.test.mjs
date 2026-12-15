// The ground's textures bent toward the far-view colour (src/js/world/terrainMaterial.js groundBend, the shader's
// mnBendOf). The far-view colour (surface.png) is the materials' means softened over a few metres, so along a border
// it is a mix of both sides; a bend that copied it channel by channel tinted each side with the other's colour: snow
// went yellow beside sand and sand went blue beside snow (the owner's "blue and yellow outlines at transitions").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundBend } from '../../../src/js/world/terrainMaterial.js';
import { CONFIG } from '../../../src/js/config.js';

const BEND = CONFIG.matanui.terrain.look.bend;
const LUMA = [0.2126, 0.7152, 0.0722];
const lin = (rgb) => rgb.map((b) => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lum = (c) => c.reduce((s, v, i) => s + v * LUMA[i], 0);
/** A colour's hue as the share of its luminance each channel carries. */
const chroma = (c) => c.map((v) => v / lum(c));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// 02_surface.py MATERIALS: neighbours whose borders drew the outlines
const SNOW = lin([238, 244, 250]), SAND = lin([214, 196, 150]), GRASS = lin([104, 148, 72]), ROCK = lin([120, 122, 132]);

test('the bend keeps a texture\'s own hue at a border: the far view\'s mix of both sides tints neither beyond its limit', () => {
  for (const [a, b, what] of [[SNOW, SAND, 'snow/sand'], [SAND, GRASS, 'sand/grass'], [ROCK, SNOW, 'rock/snow'], [GRASS, ROCK, 'grass/rock']]) {
    for (const t of [0.25, 0.5, 0.75]) {
      const macro = mix(a, b, t);
      for (const [own, side] of [[a, 'a'], [b, 'b']]) {
        const k = groundBend(macro, own, BEND);
        const bent = own.map((v, i) => v * k[i]);
        assert.ok(Math.abs(lum(bent) / lum(own) - Math.min(BEND[1], Math.max(BEND[0], lum(macro) / lum(own)))) < 1e-9, `${what} at ${t}: brightness follows the far view`);
        const before = chroma(own), after = chroma(bent);
        for (let i = 0; i < 3; i++) {
          const shift = after[i] / before[i];
          // (the hue's factor is clamped per channel, then the whole scaled to keep the brightness: at worst the ratio
          // of the limits; the old rule moved sand's red by x0.83 beside snow)
          assert.ok(shift >= BEND[2] / BEND[3] - 1e-9 && shift <= BEND[3] / BEND[2] + 1e-9, `${what} at ${t}, side ${side}, channel ${i}: hue moved x${shift.toFixed(3)}`);
        }
      }
    }
  }
});

test('the bend still follows the far view\'s brightness, within its limits', () => {
  const k = groundBend(ROCK.map((v) => v * 1.2), ROCK, BEND);
  k.forEach((v, i) => assert.ok(Math.abs(v - 1.2) < 1e-9, `channel ${i}: ${v}`));
  const dark = groundBend(ROCK.map((v) => v * 0.1), ROCK, BEND), bright = groundBend(ROCK.map((v) => v * 9), ROCK, BEND);
  dark.forEach((v) => assert.ok(Math.abs(v - BEND[0]) < 1e-9, `darkest ${v}`));
  bright.forEach((v) => assert.ok(Math.abs(v - BEND[1]) < 1e-9, `brightest ${v}`));
});

test('ground that is the far view\'s own colour is left as it is; a gentle tint within the limits is matched exactly', () => {
  groundBend(GRASS, GRASS, BEND).forEach((v) => assert.ok(Math.abs(v - 1) < 1e-9));
  const tinted = GRASS.map((v, i) => v * [1.05, 1, 0.96][i]);
  const k = groundBend(tinted, GRASS, BEND);
  GRASS.forEach((v, i) => assert.ok(Math.abs(v * k[i] - tinted[i]) < 1e-9, `channel ${i}`));
});
