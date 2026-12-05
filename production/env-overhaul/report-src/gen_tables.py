"""Markdown tables for MATA_NUI_ENVIRONMENT_OVERHAUL.md from the asset manifest and the kit records."""
import json, os, re, sys
ROOT = sys.argv[1]
OUT = sys.argv[2]
J = lambda p: json.load(open(os.path.join(ROOT, p)))
man = J('tools/envassets/manifest.json')['assets']
flora = J('tools/envassets/out-flora.json')
rocks = J('tools/envassets/out-rocks.json')
mb = lambda b: f'{b / 1e6:.2f} MB' if b >= 1e5 else f'{b / 1e3:.0f} KB'
lines = []
w = lines.append

# which derivative uses each source
used = {}
def use(key, what):
    used.setdefault(key, set()).add(what)
for name, m in flora['models'].items():
    for s in m.get('sprites', []):
        src = flora['sprites'].get(s, {}).get('source', '')
        if src.startswith('polyhaven:') or src.startswith('opengameart:'):
            use(src.split(':')[1].split('/')[0].split(' ')[0], f'flora.glb `{name}`')
for k, v in flora['sprites'].items():
    src = v.get('source', '')
    if src.startswith('polyhaven:'):
        use(src.split(':')[1].split(' ')[0], 'foliage.webp')
    if src.startswith('opengameart:'):
        use(src.split(':')[1].split('/')[0], 'foliage.webp')
txt = open(os.path.join(ROOT, 'tools/envassets/flora_kit.py')).read()
for m in re.finditer(r"\('(\w+)', 'polyhaven:(\w+)", txt):
    use(m.group(2), 'barkdetail sheet')
for src, rec in rocks.items():
    for model in rec['models']:
        use(src, f'scan_rocks.glb `{model}`')
tex = open(os.path.join(ROOT, 'tools/matanui/05_textures.py')).read()
ground = re.findall(r"'(\w+)':\s+dict\(src='(\w+):(\w+)'", tex)
for layer, kind, pid in ground:
    use(pid, f'ground.webp `{layer}`')
rd = os.path.join(ROOT, 'assets/world/kits/rockdetail.json')
if os.path.exists(rd):
    for c in json.load(open(rd)).get('cells', []):
        s = c.get('source', '')
        if ':' in s: use(s.split(':')[1].split(' ')[0], 'rockdetail sheet')

# 1. sources
ids = sorted(man.values(), key=lambda a: (a['source'], a.get('role', ''), a['id']))
w('| # | Source asset | Library | Kind | Role | Regions | Licence | Authors | Source files | Source polygons | Status | Used in |')
w('|---|---|---|---|---|---|---|---|---|---|---|---|')
tot = 0; got = {}
for i, a in enumerate(ids, 1):
    st = a.get('status', '')
    fetched = not st.startswith('skipped')
    got[st.split(' ')[0]] = got.get(st.split(' ')[0], 0) + 1
    tot += a.get('sourceBytes', 0) if fetched else 0
    u = sorted(used.get(a['id'], [])) or ['(not used by a shipped derivative)']
    u = ', '.join(u[:4]) + (f' and {len(u) - 4} more' if len(u) > 4 else '')
    pc = a.get('polycount')
    w(f"| {i} | [{a['id']}]({a['page']}) | {a['source']} | {a['kind']} | {a.get('role', '')} | {' '.join(a.get('regions', []))} | {a['licence']} | {', '.join(a.get('authors', []))} | {mb(a.get('sourceBytes', 0))}{'' if fetched else ' (not fetched)'} | {pc if pc else ''} | {st} | {u} |")
w('')
w(f"{len(ids)} source assets considered: {got.get('downloaded', 0)} downloaded and used or kept, {got.get('rejected', 0)} downloaded and rejected after review, {got.get('skipped', 0)} skipped as too heavy (never fetched); {tot / 1e6:.0f} MB downloaded in all. The files each one fetched, with their URLs and sizes, are in `tools/envassets/manifest.json`.")
w('')
w('<!-- split -->')
# 2. ground mappings
w('| Ground layer | Photographed source | Library | Licence |')
w('|---|---|---|---|')
for layer, kind, pid in ground:
    a = man.get(f'{kind}:{pid}') or next((x for x in man.values() if x['id'] == pid), None)
    lic = a['licence'] if a else '?'
    page = a['page'] if a else ''
    w(f'| `{layer}` | [{pid}]({page}) | {kind} | {lic} |')
w('')
w('<!-- split -->')
# 3. rocks
w('| Source scan | Source triangles | Models made from it | LOD0 / LOD1 / LOD2 / LOD3 triangles | Share of scan_rocks.glb | Its cell of the detail sheets |')
w('|---|---|---|---|---|---|')
for src, r in rocks.items():
    lods = '; '.join(f"`{m}` {' / '.join(str(t) for t in r['lodTris'][m])}" for m in r['models'])
    w(f"| {src} | {r['sourceTris']:,} | {len(r['models'])} | {lods} | {mb(r['glbShareBytes'])} | {mb(r['detailBytes'])} |")
w('')
w('<!-- split -->')
# 4. flora
w('| Model | Class | Height m | Triangles LOD0 / 1 / 2 / 3 | Budget (spec 7) | Cards LOD0 / 1 / 2 | Sources |')
w('|---|---|---|---|---|---|---|')
for name, m in flora['models'].items():
    srcs = sorted({flora['sprites'].get(s, {}).get('source', '').split(':')[1].split('/')[0].split(' ')[0] for s in m.get('sprites', []) if flora['sprites'].get(s, {}).get('source', '').split(':')[0] in ('polyhaven', 'opengameart')})
    w(f"| `{name}` | {m['class']} | {m['height']:.1f} | {' / '.join(str(t) for t in m['tris'])} | {' / '.join(str(t) for t in m['budget'])} | {' / '.join(str(t) for t in m.get('cards', []))} | {', '.join(srcs)} |")
w('')
w('Kit files as shipped: ' + ', '.join(f'`{k.split("/")[-1]}` {mb(os.path.getsize(os.path.join(ROOT, k)))}' for k in flora['files']))
open(OUT, 'w').write('\n'.join(lines) + '\n')
print('wrote', OUT, len(lines), 'lines;', len(ids), 'sources;', sum(1 for a in ids if not used.get(a['id'])), 'unused')
