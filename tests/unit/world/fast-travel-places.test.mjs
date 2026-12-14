// MATA NUI - fast travel's destinations on the island as exported (CONFIG.matanui.travel.places, island.json): each
// one's arrival place is at that destination - the island names that very landmark where he is put (journey.js
// nearestLandmark, as matanui.js whereIs names where he is), so he arrives where the map said, the map's card says
// YOU ARE HERE there, and arriving does not unlock or announce some other place.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../../../src/js/config.js';
import { travelDestinations } from '../../../src/js/world/fastTravel.js';
import { nearestLandmark } from '../../../src/js/world/journey.js';

const island = JSON.parse(readFileSync(fileURLToPath(new URL('../../../assets/world/matanui/island.json', import.meta.url)), 'utf8'));
const places = () => travelDestinations(CONFIG.matanui.travel.places, island.landmarks);

test('every configured destination is a landmark of the island', () => {
  const ids = new Set(island.landmarks.map((m) => m.id));
  for (const line of CONFIG.matanui.travel.places) assert.ok(ids.has(line.id), `${line.id} is not a landmark of the island`);
  assert.equal(places().length, CONFIG.matanui.travel.places.length);
});

test('each destination\'s arrival place is named as that destination by the island', () => {
  for (const d of places()) {
    const at = nearestLandmark(island.landmarks, d.arrive.x, d.arrive.z, CONFIG.matanui.landmarkReach);
    assert.equal(at && at.id, d.id, `arriving at ${d.id} (${d.arrive.x}, ${d.arrive.z}) the island says he is at ${at ? at.id : 'no landmark'}`);
  }
});

test('the nearest landmark within reach is the one named; none beyond reach', () => {
  const marks = [{ id: 'a', at: [0, 0] }, { id: 'b', at: [100, 0] }, { id: 'c', at: [500, 0], reach: 400 }];
  assert.equal(nearestLandmark(marks, 40, 0, 160).id, 'a');
  assert.equal(nearestLandmark(marks, 60, 0, 160).id, 'b');
  assert.equal(nearestLandmark(marks, 300, 0, 160).id, 'c', 'a landmark of its own reach');
  assert.equal(nearestLandmark(marks, 0, 300, 160), null);
});
