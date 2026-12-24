// The landmarks' files as the build finds them: the imports of src/js/world/data/matanuiData.js (geometry), matanuiTexData.js and matanuiGpuData.js
// (pictures) for one place, written from assets/world/landmarks/landmarks.json. Run after game_export.mjs when a place's pieces have changed:
//
//   node tools/landmarks/file_lists.mjs po        every `po_*` piece and every picture `po_*`, `mason_po_*`
import { readFileSync, writeFileSync } from 'node:fs';

const place = process.argv[2];
if (!/^[a-z]+$/.test(place || '')) throw new Error('which place? (po, ko, ta, ...)');
const list = JSON.parse(readFileSync('assets/world/landmarks/landmarks.json', 'utf8')).landmarks;
const mine = (k) => k.startsWith(`${place}_`) || k.startsWith(`mason_${place}_`);
const ids = list.map((l) => l.id).filter(mine);
const pictures = new Set();
for (const l of list) for (const [name, m] of Object.entries(l.materials)) {
  if (!m.colour) continue;                                  // (a plain one)
  for (const k of [m.shared || `${l.id}_${name}`, m.over]) if (k && mine(k)) pictures.add(k);
}
function redo(file, folder, names, entry, ext) {
  let s = readFileSync(file, 'utf8');
  // its own imports out, the new ones in where they were
  const line = (k) => `import lm_${k} from 'optional:../../../../assets/world/landmarks/${folder}${k}.${ext}';`;
  const rows = s.split('\n'), is = (r) => { const m = /^import lm_(\w+) from 'optional:/.exec(r); return m && mine(m[1]) && r.includes('/landmarks/'); };
  const at = rows.findIndex(is), rest = rows.filter((r) => !is(r));
  rest.splice(at < 0 ? rest.findLastIndex((r) => r.startsWith('import lm')) + 1 : at, 0, ...names.flatMap(entry.imports).map(line));
  s = rest.join('\n');
  // and its own keys in the object that lists them
  let n = 0;
  s = s.replace(entry.row, (m) => { const key = /^\s*(\w+):/.exec(m)[1]; if (!mine(key)) return m; n++; return ''; });
  s = s.replace(entry.open, (m) => `${m} ${names.map(entry.key).join(', ')},`);
  writeFileSync(file, s);
  console.log(`${file}: ${n} old, ${names.length} new`);
}
redo('src/js/world/data/matanuiData.js', '', ids, { imports: (k) => [k], key: (k) => `${k}: lm_${k}`, row: / \w+: lm_?\w+,/g, open: /files: Object\.fromEntries\(Object\.entries\(\{/ }, 'glb');
for (const [f, folder, ext] of [['matanuiTexData.js', 'tex/', 'jpg'], ['matanuiGpuData.js', 'gpu/', 'ktx2']]) {
  redo(`src/js/world/data/${f}`, folder, [...pictures], { imports: (k) => [`${k}_c`, `${k}_n`], key: (k) => `${k}: [lm_${k}_c, lm_${k}_n]`, row: / \w+: \[lm_\w+, lm_\w+\],/g, open: /landmarks: Object\.fromEntries\(Object\.entries\(\{/ }, ext);
}
