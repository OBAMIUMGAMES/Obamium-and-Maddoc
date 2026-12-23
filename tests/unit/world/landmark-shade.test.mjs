// A landmark's copies take the island's stored sun shade where they stand (src/js/world/landmarks.js, litMaterial).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('landmark_shader_instanced_copy_reads_shade_at_its_own_place', () => {
  const src = fs.readFileSync(new URL('../../../src/js/world/landmarks.js', import.meta.url), 'utf8');
  const at = src.indexOf("'#include <worldpos_vertex>'");
  assert.ok(at > 0);
  const chunk = src.slice(at, at + 420);
  assert.match(chunk, /#ifdef USE_INSTANCING\s+vWXZ = \(modelMatrix \* instanceMatrix \* vec4\(transformed, 1\.0\)\)\.xz;/);
});
