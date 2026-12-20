// The external asset pipeline's committed records (CLAUDE.md, "Asset Availability"): tools/envassets/sources.json
// (what restore_sources.py restores, with sizes and hashes) and tools/envassets/asset_catalogue.json (every model of
// the restored library). These read only committed files: the library itself lives outside the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const ENV = new URL('../../../tools/envassets/', import.meta.url);
const REPO = new URL('../../../', import.meta.url);
const SOURCES = JSON.parse(readFileSync(new URL('sources.json', ENV)));
const CAT = JSON.parse(readFileSync(new URL('asset_catalogue.json', ENV)));
const REGISTRY = JSON.parse(readFileSync(new URL('design/mata-nui/ASSET_REGISTRY.json', REPO)));

test('every source file has a Drive id, a library path outside git, a byte count and a SHA-256', () => {
  for (const f of SOURCES.files) {
    assert.match(f.drive_id, /^[A-Za-z0-9_-]{20,}$/, f.key);
    assert.ok(!f.store.startsWith('/') && !f.store.includes('..'), `${f.key}: store stays inside the library`);
    assert.ok(Number.isInteger(f.bytes) && f.bytes > 0, `${f.key}: bytes`);
    assert.match(f.sha256, /^[0-9a-f]{64}$/, `${f.key}: sha256`);
  }
  assert.ok(!SOURCES.library_default.startsWith('/home/user/tjs'), 'the default library is outside the repository');
});

test('the environment group restores the MegaKit and Folder A with their registered sizes and licences', () => {
  const env = SOURCES.files.filter((f) => f.group === 'env');
  assert.equal(env.length, 6);
  const reg = new Map(REGISTRY.sources.map((s) => [s.id, s]));
  for (const f of env) {
    const r = reg.get(f.registry_id);
    assert.ok(r, `${f.key}: has a licence record in ASSET_REGISTRY.json`);
    if (r.bytes) assert.equal(f.bytes, r.bytes, `${f.key}: same size as registered`);
  }
  assert.equal(env.find((f) => f.key === 'megakit').bytes, 717549997);
});

test('no credential or token is stored with the sources', () => {
  const text = readFileSync(new URL('sources.json', ENV), 'utf8');
  assert.doesNotMatch(text, /(token|api[_-]?key|password|secret|cookie)"\s*:/i);
});

test('the catalogue covers every MegaKit glTF and every pack object, with triangles, category, biomes and preview', () => {
  const by = (s) => CAT.models.filter((m) => m.source === s);
  assert.equal(by('megakit').length, 116);
  assert.equal(by('sand_rock_desert_mountain_pack').length, 26);
  assert.equal(by('desert_rocks_stones_pack').length, 15);
  assert.equal(by('modular_caves').length, 92);
  for (const m of CAT.models) {
    assert.ok(!m.error, `${m.id}: ${m.error}`);
    assert.ok(m.triangles > 0, `${m.id}: triangles`);
    assert.ok(m.source_path, `${m.id}: source path`);
    assert.notEqual(m.category, 'unclassified', `${m.id}: category`);
    assert.ok(m.biomes.length > 0 && m.biomes.every((b) => b in CAT.biomes), `${m.id}: biomes`);
    if (m.preview) assert.ok(existsSync(new URL(m.preview, REPO)), `${m.id}: preview file`);
  }
  for (const s of ['megakit', 'sand_rock_desert_mountain_pack', 'free_lava_rock', 'low_poly_coconut_palm']) {
    assert.ok(by(s).every((m) => m.preview), `${s}: every model has a preview`);
  }
});

test('every MegaKit model a build script names is in the catalogue', () => {
  const names = new Set(by_source('megakit').map((m) => m.model));
  for (const script of ['stylized_flora.py', 'stylized_rocks.py']) {
    const text = readFileSync(new URL(script, ENV), 'utf8');
    const used = [...text.matchAll(/'((?:Birch|Bush|CherryBlossom|Clover|CommonTree|DeadTree|Fern|Flower|GiantPine|Grass|Mushroom|Pebble|Petal|Pine|Plant|RockPath|Rock|TallThick|TwistedTree)_[A-Za-z0-9_]+)'/g)].map((x) => x[1]);
    assert.ok(used.length > 5, script);
    for (const n of used) assert.ok(names.has(n), `${script} names ${n}, which the catalogue lacks`);
  }
});

function by_source(s) { return CAT.models.filter((m) => m.source === s); }
