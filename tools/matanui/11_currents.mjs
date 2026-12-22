#!/usr/bin/env node
/**
 * The fresh water's currents (src/js/world/riverData.js; design/mata-nui/COAST_BIOMES_FALLS.md, "Water overhaul"):
 * worked out from the exported island and written to assets/world/matanui/currents.bin, so that no phone has to solve
 * them. Run it after every export (03_export.py): the game works them out itself, some seconds long, when the file is not
 * the island's (tests/unit/world/water-overhaul.test.mjs fails before that happens).
 *
 *   node tools/matanui/11_currents.mjs
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../../src/js/config.js';
import { decodeWorld, FLUID } from '../../src/js/world/worldData.js';
import { surveyFluid } from '../../src/js/world/water.js';
import { riverCurrents, packCurrents } from '../../src/js/world/riverData.js';

const dir = fileURLToPath(new URL('../../assets/world/matanui/', import.meta.url));
const meta = JSON.parse(fs.readFileSync(dir + 'island.json')), files = {};
for (const k of ['height', 'mat', 'fluid', 'fluidh', 'regions', 'sky']) files[k] = new Uint8Array(fs.readFileSync(dir + k + '.bin'));
const world = decodeWorld(meta, files), W = CONFIG.matanui.water, FA = W.falls;
const survey = surveyFluid(world, FLUID.WATER, { ...FA, steep: Math.tan(Math.acos(1 - W.anim.fall[0])) });
const r = riverCurrents(world, FLUID.WATER, survey, { ...W.rivers.bake, run: FA.run, fall: W.anim.fall[0] }), bytes = packCurrents(r);
fs.writeFileSync(dir + 'currents.bin', bytes);
console.log(`currents: ${r.cells.length} samples, ${(bytes.length / 1024).toFixed(0)} KB -> ${dir}currents.bin`);
