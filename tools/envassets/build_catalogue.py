"""
THE PERSISTENT ASSET CATALOGUE: every model in the restored source library (tools/envassets/restore_sources.py),
its source path, category, preview, triangle count, size and intended Mata Nui biome.

Two steps, one file:

    blender -b --factory-startup --python tools/envassets/build_catalogue.py -- [--lib DIR] [--only key,key]
        measures every model of every source (triangles after triangulation, vertices, size in metres, materials,
        textures) and renders a 256 px preview of each, into tools/envassets/work/catalogue (git-ignored)

    python3 -I tools/envassets/build_catalogue.py [--lib DIR]
        assembles them with the rules below into
          tools/envassets/asset_catalogue.json      every model (committed)
          tools/envassets/previews/<source>/<model>.webp   128 px previews (committed for CC0 / CC BY sources;
                                                          owner sources: work/catalogue/previews, git-ignored)
          design/mata-nui/ASSET_CATALOGUE.md        the readable table, per source and per biome

A model is: for the MegaKit, one glTF file (its mesh objects together); for a pack (one GLB holding many objects,
as Sketchfab exports them), each mesh object; for an archive of GLBs (the Onu kits, the Onu-Wahi cave geology), each
GLB. Categories and biomes come from RULES (name patterns, first match wins); `used_by` lists the build scripts that
already read the model, so that a task can see what is in the game and what is still unused.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', '..'))
WORK = os.path.join(HERE, 'work', 'catalogue')
PREV = os.path.join(HERE, 'previews')
OUT_JSON = os.path.join(HERE, 'asset_catalogue.json')
OUT_MD = os.path.join(REPO, 'design', 'mata-nui', 'ASSET_CATALOGUE.md')
BIOMES = {'ta': 'Ta-Wahi (volcanic)', 'ga': 'Ga-Wahi (lakes, bays)', 'le': 'Le-Wahi (jungle, swamp)',
          'po': 'Po-Wahi (desert, canyons)', 'ko': 'Ko-Wahi (snow, peaks)', 'onu': 'Onu-Wahi (caves, underground)',
          'kini': 'Kini-Nui and the central valleys', 'coast': 'coasts and beaches', 'river': 'riverbanks and streams'}

# The sources the catalogue reads, in the library's layout (sources.json `store` / `extract`).
SOURCES = [
    {'key': 'megakit', 'title': 'Quaternius Stylized Nature MegaKit [Source]', 'licence': 'CC0-1.0', 'kind': 'files',
     'glob': 'megakit/glTF', 'ext': '.gltf', 'registry': 'quaternius-stylized-nature-megakit-source',
     'redistributable_runtime': True},
    {'key': 'sand_rock_desert_mountain_pack', 'title': 'Sand | Rock | Desert | Mountain | Pack (Erroratten)',
     'licence': 'CC-BY-4.0', 'kind': 'pack', 'file': 'folderA/sand__rock__desert__mountain__pack.glb',
     'registry': 'sketchfab-sand-rock-desert-mountain-pack', 'redistributable_runtime': True},
    {'key': 'desert_rocks_stones_pack', 'title': 'Desert | Rocks | Stones | Pack (Erroratten)', 'licence': 'CC-BY-4.0',
     'kind': 'pack', 'file': 'folderA/desert__rocks__stones__pack.glb', 'registry': 'sketchfab-desert-rocks-stones-pack',
     'redistributable_runtime': True},
    {'key': 'free_lava_rock', 'title': 'Free lava Rock (vyperop)', 'licence': 'CC-BY-4.0', 'kind': 'pack',
     'file': 'folderA/free_lava_rock.glb', 'registry': 'sketchfab-free-lava-rock', 'redistributable_runtime': True},
    {'key': 'modular_caves', 'title': 'Modular caves (3dAssetsForGames)', 'licence': 'CC-BY-4.0', 'kind': 'pack',
     'file': 'folderA/modular_caves.glb', 'registry': 'sketchfab-modular-caves', 'redistributable_runtime': True},
    {'key': 'low_poly_coconut_palm', 'title': 'Low poly Coconut Palm Tree (iGauravRajput)', 'licence': 'CC-BY-4.0',
     'kind': 'pack', 'file': 'folderA/low_poly_coconut_palm_tree_3d_model_free.glb',
     'registry': 'sketchfab-low-poly-coconut-palm', 'redistributable_runtime': True},
    {'key': 'onu_cave_geology', 'title': 'Natural Cave Geology (owner, Onu-Wahi; previously optimised from scans)',
     'licence': 'per-file attribution inside the archive', 'kind': 'archive',
     'file': 'natenv/06 Onu-Wahi/Natural_Cave_Geology_Existing_Source.zip', 'group': 'natenv',
     'redistributable_runtime': None},
]
for _n in ['Onu-Wahi-Tunnel-Kit-V2', 'Onu-Wahi-Biome-Entrances', 'Onu-Koro-Production-Assets',
           'Onu-Koro-Finishing-Pass-Assets', 'Onu-Koro-External-Geology-Assets', 'Onu-Koro-Panoramic-Approval-Assets']:
    SOURCES.append({'key': re.sub(r'\W+', '_', _n.lower()), 'title': _n + ' (owner, Folder B)', 'kind': 'archive',
                    'licence': 'owner-supplied; confirm redistribution per file before commit', 'group': 'onu',
                    'file': 'onu/' + _n + '.zip', 'redistributable_runtime': None,
                    # the four Onu-Koro archives are successive iterations of one village (~470 GLBs each, LODs
                    # included): exact counts from the GLB itself, no render (their own review JPEGs are inside)
                    'stats_only': _n.startswith('Onu-Koro')})

# (pattern on "source/model", category, biomes, note). First match wins.
RULES = [
    (r'megakit/Birch_', 'tree', ['ko', 'kini'], 'white-bark broadleaf; Ko-Wahi foothills, cool valleys'),
    (r'megakit/Bush_', 'shrub', ['le', 'ga', 'kini'], ''),
    (r'megakit/CherryBlossom_', 'tree', ['ga'], 'pink canopy; Ga-Wahi accents only'),
    (r'megakit/Clover_', 'groundcover', ['le', 'ga', 'kini'], ''),
    (r'megakit/CommonTree_', 'tree', ['le', 'ga', 'kini'], ''),
    (r'megakit/DeadTree_', 'tree_dead', ['ta', 'po'], 'burnt / dry snags'),
    (r'megakit/Fern_', 'fern', ['le', 'river'], ''),
    (r'megakit/Flower_', 'flower', ['ga', 'le', 'kini'], ''),
    (r'megakit/GiantPine_', 'tree', ['ko'], 'very tall conifer'),
    (r'megakit/Grass_Wheat', 'grass', ['po'], 'dry grass'),
    (r'megakit/Grass_', 'grass', ['le', 'ga', 'kini', 'river'], ''),
    (r'megakit/Mushroom_', 'fungus', ['le', 'onu'], ''),
    (r'megakit/Pebble_', 'pebble', ['river', 'coast', 'kini'], ''),
    (r'megakit/Petal_', 'petal_decal', ['ga'], 'fallen petals'),
    (r'megakit/Pine_', 'tree', ['ko'], ''),
    (r'megakit/Plant_', 'plant', ['le', 'river'], ''),
    (r'megakit/RockPath_', 'path_stone', ['kini', 'le', 'ga'], 'stepping stones for trails'),
    (r'megakit/Rock_', 'rock', ['kini', 'le', 'ga', 'river', 'coast'], ''),
    (r'megakit/TallThick_', 'tree', ['le'], 'thick-trunk jungle tree'),
    (r'megakit/TwistedTree_', 'tree', ['le', 'ta'], 'twisted trunk'),
    (r'sand_rock_desert_mountain_pack/', 'rock_cliff', ['po', 'coast'], 'sandstone mountains and cliffs'),
    (r'desert_rocks_stones_pack/', 'rock', ['po', 'coast', 'river'], ''),
    (r'free_lava_rock/', 'rock', ['ta'], 'porous lava rock'),
    (r'modular_caves/', 'cave_module', ['onu'], ''),
    (r'low_poly_coconut_palm/', 'tree_palm', ['coast', 'ga'], ''),
    (r'onu_cave_geology/', 'cave_geology', ['onu'], ''),
    (r'onu_wahi_tunnel_kit_v2/', 'cave_module', ['onu'], 'tunnel kit'),
    (r'onu_wahi_biome_entrances/', 'cave_entrance', ['onu', 'ta', 'po', 'le', 'ko'], 'tunnel mouths per biome'),
    (r'onu_koro_', 'onu_koro', ['onu'], 'Onu-Koro village/cavern'),
]

# The build scripts that already read a model (by its name), for `used_by`.
USERS = ['tools/envassets/stylized_flora.py', 'tools/envassets/stylized_rocks.py', 'tools/envassets/coast_formations.py']


def lib_dir(argv):
    if '--lib' in argv:
        return os.path.abspath(argv[argv.index('--lib') + 1])
    with open(os.path.join(HERE, 'sources.json'), encoding='utf-8') as f:
        cfg = json.load(f)
    return os.path.abspath(os.environ.get(cfg['library_env']) or cfg['library_default'])


def slug(s):
    return re.sub(r'[^A-Za-z0-9_.-]+', '_', s).strip('_')[:80] or 'model'


def glb_stats(b):
    """Triangles, vertices and the POSITION bounds of a GLB, from its JSON chunk alone (each mesh counted once per
    node that instances it; triangle lists, strips and fans)."""
    import struct
    n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n])
    acc = g.get('accessors', [])
    uses = {}
    for nd in g.get('nodes', []):
        if 'mesh' in nd:
            uses[nd['mesh']] = uses.get(nd['mesh'], 0) + 1
    tris = verts = 0
    lo, hi = [1e9] * 3, [-1e9] * 3
    for mi, me in enumerate(g.get('meshes', [])):
        k = uses.get(mi, 1)
        for pr in me.get('primitives', []):
            mode = pr.get('mode', 4)
            pos = acc[pr['attributes']['POSITION']] if 'POSITION' in pr.get('attributes', {}) else None
            cnt = acc[pr['indices']]['count'] if 'indices' in pr else (pos['count'] if pos else 0)
            t = cnt // 3 if mode == 4 else max(cnt - 2, 0) if mode in (5, 6) else 0
            tris += t * k
            if pos:
                verts += pos['count'] * k
                if 'min' in pos:
                    lo = [min(a, c) for a, c in zip(lo, pos['min'])]
                    hi = [max(a, c) for a, c in zip(hi, pos['max'])]
    size = [round(hi[i] - lo[i], 3) for i in (0, 2, 1)] if tris and lo[0] < 1e9 else [0, 0, 0]   # glTF Y-up -> x, y, z(up)
    return {'triangles': tris, 'vertices': verts, 'size_m': size,
            'materials': sorted(m.get('name', '') for m in g.get('materials', [])), 'textures': len(g.get('images', []))}


def archive_stats(zpath, rel):
    import zipfile
    rows = []
    with zipfile.ZipFile(zpath) as z:
        for m in sorted(z.namelist()):
            if m.lower().endswith('.glb'):
                try:
                    rows.append({'model': os.path.splitext(m)[0], 'source_path': rel + '#' + m, **glb_stats(z.read(m))})
                except Exception as e:
                    rows.append({'model': os.path.splitext(m)[0], 'source_path': rel + '#' + m,
                                 'error': f'{type(e).__name__}: {e}'})
    return rows


# ---------------------------------------------------------------------------------------------------- Blender step
def measure(argv):
    import bpy
    import math
    import tempfile
    import zipfile
    from mathutils import Vector

    lib = lib_dir(argv)
    only = set(argv[argv.index('--only') + 1].split(',')) if '--only' in argv else None
    os.makedirs(os.path.join(WORK, 'png'), exist_ok=True)

    def reset():
        bpy.ops.wm.read_factory_settings(use_empty=True)

    def imp(path):
        bpy.ops.import_scene.gltf(filepath=path)
        return [o for o in bpy.context.scene.objects if o.type == 'MESH']

    def stats(objs):
        dg = bpy.context.evaluated_depsgraph_get()
        tris = verts = 0
        lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
        mats, texs = set(), set()
        for o in objs:
            e = o.evaluated_get(dg)
            me = e.to_mesh()
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
            verts += len(me.vertices)
            for v in me.vertices:
                w = o.matrix_world @ v.co
                lo = Vector(map(min, lo, w))
                hi = Vector(map(max, hi, w))
            e.to_mesh_clear()
            for m in o.data.materials:
                if m:
                    mats.add(m.name)
                    if m.use_nodes:
                        texs.update(n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)
        size = [round(hi[i] - lo[i], 3) for i in range(3)] if tris else [0, 0, 0]
        return {'triangles': tris, 'vertices': verts, 'size_m': size, 'materials': sorted(mats),
                'textures': len(texs)}, lo, hi

    def render(objs, lo, hi, png):
        sc = bpy.context.scene
        keep = set(objs)
        for o in sc.objects:
            if o.type in ('MESH', 'CURVE', 'EMPTY'):
                o.hide_render = o not in keep
        c = (lo + hi) / 2
        r = max((hi - lo).length / 2, 1e-3)
        cam = bpy.data.objects.get('cat_cam') or bpy.data.objects.new('cat_cam', bpy.data.cameras.new('cat_cam'))
        if cam.name not in sc.collection.objects:
            sc.collection.objects.link(cam)
        sc.camera = cam
        cam.data.type, cam.data.ortho_scale = 'ORTHO', 2.15 * r
        d = Vector((-0.55, -1.0, 0.55)).normalized()       # glTF imports Y-up as Blender Z-up: look from the front-left
        cam.location = c - d * (4 * r)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        cam.data.clip_start, cam.data.clip_end = r * 0.01, r * 20
        if not bpy.data.objects.get('cat_sun'):
            sun = bpy.data.objects.new('cat_sun', bpy.data.lights.new('cat_sun', 'SUN'))
            sc.collection.objects.link(sun)
            sun.data.energy, sun.rotation_euler = 3.0, (0.75, 0.15, 0.6)
        sc.world = sc.world or bpy.data.worlds.new('w')
        sc.world.use_nodes = False
        sc.world.color = (0.42, 0.46, 0.5)
        sc.render.engine = 'BLENDER_EEVEE'
        sc.eevee.taa_render_samples = 8
        sc.render.resolution_x = sc.render.resolution_y = 256
        sc.render.film_transparent = False
        sc.render.image_settings.file_format = 'PNG'
        sc.render.filepath = png
        bpy.ops.render.render(write_still=True)

    def models_of(src):
        """[(model name, source path inside the library, loader)]: the loader imports and returns the mesh objects."""
        if src['kind'] == 'files':
            d = os.path.join(lib, src['glob'])
            for f in sorted(os.listdir(d)):
                if f.endswith(src['ext']):
                    p = os.path.join(d, f)
                    yield f[:-len(src['ext'])], os.path.relpath(p, lib), (lambda p=p: imp(p))
        elif src['kind'] == 'pack':
            p = os.path.join(lib, src['file'])
            reset()
            objs = imp(p)
            names = [o.name for o in objs]
            for n in names:
                yield n, src['file'] + '#' + n, (lambda n=n: [bpy.data.objects[n]])
        elif src['kind'] == 'archive':
            z = os.path.join(lib, src['file'])
            tmp = tempfile.mkdtemp(prefix='cat-')
            with zipfile.ZipFile(z) as zf:
                for m in zf.namelist():
                    if m.lower().endswith(('.glb', '.gltf')) and '..' not in m and not m.startswith('/'):
                        zf.extract(m, tmp)
                        if m.lower().endswith('.gltf'):              # its .bin and textures beside it
                            base = os.path.dirname(m)
                            for x in zf.namelist():
                                if os.path.dirname(x) == base and not x.lower().endswith(('.glb', '.gltf')) \
                                        and '..' not in x:
                                    zf.extract(x, tmp)
                for m in sorted(zf.namelist()):
                    if m.lower().endswith(('.glb', '.gltf')) and '..' not in m:
                        p = os.path.join(tmp, m)
                        yield os.path.splitext(m)[0], src['file'] + '#' + m, (lambda p=p: imp(p))

    for src in SOURCES:
        if only and src['key'] not in only:
            continue
        path = os.path.join(lib, src.get('file') or src.get('glob'))
        if src.get('stats_only') and os.path.exists(path):
            rows = archive_stats(path, src['file'])
            with open(os.path.join(WORK, f'raw-{src["key"]}.json'), 'w', encoding='utf-8') as f:
                json.dump(rows, f, indent=1)
            print(f'CAT {src["key"]} {len(rows)} GLBs (stats only)', flush=True)
            continue
        if not os.path.exists(path):
            print(f'CAT missing {src["key"]}: {path} (restore it: restore_sources.py --groups {src.get("group", "env")})')
            continue
        rows = []
        pack = src['kind'] == 'pack'
        for name, spath, load in models_of(src):
            try:
                if not pack:
                    reset()
                objs = load()
                if not objs:
                    rows.append({'model': name, 'source_path': spath, 'error': 'no mesh'})
                    continue
                st, lo, hi = stats(objs)
                png = os.path.join(WORK, 'png', slug(src['key']) + '__' + slug(name) + '.png')
                render(objs, lo, hi, png)
                rows.append({'model': name, 'source_path': spath, **st, 'png': os.path.relpath(png, HERE)})
                print(f'CAT {src["key"]} {name} {st["triangles"]} tris', flush=True)
            except Exception as e:                              # one bad file must not hide the rest
                rows.append({'model': name, 'source_path': spath, 'error': f'{type(e).__name__}: {e}'})
                print(f'CAT ERROR {src["key"]} {name}: {e}', flush=True)
        with open(os.path.join(WORK, f'raw-{src["key"]}.json'), 'w', encoding='utf-8') as f:
            json.dump(rows, f, indent=1)


# ----------------------------------------------------------------------------------------------- assemble step
def assemble(argv):
    from PIL import Image
    lib = lib_dir(argv)
    users = {u: open(os.path.join(REPO, u), encoding='utf-8').read() for u in USERS if os.path.exists(os.path.join(REPO, u))}
    out = {'about': __doc__.strip().split('\n\n')[0].strip(), 'library': 'restored by tools/envassets/restore_sources.py '
           '(outside the repository; this file records what is in it)', 'biomes': BIOMES, 'sources': [], 'models': []}
    os.makedirs(PREV, exist_ok=True)
    for src in SOURCES:
        raw = os.path.join(WORK, f'raw-{src["key"]}.json')
        present = os.path.exists(os.path.join(lib, src.get('file') or src.get('glob')))
        entry = {k: src.get(k) for k in ('key', 'title', 'licence', 'registry', 'redistributable_runtime')}
        entry['library_path'] = src.get('file') or src.get('glob')
        entry['restore_group'] = src.get('group', 'env')
        if not os.path.exists(raw):
            entry['status'] = 'not measured (restore the source, then run the Blender step)' if not present else 'not measured'
            entry['models'] = 0
            out['sources'].append(entry)
            continue
        rows = json.load(open(raw, encoding='utf-8'))
        entry['status'], entry['models'] = 'catalogued', len(rows)
        out['sources'].append(entry)
        # previews are committed only where the licence clearly permits it (CC0, CC BY); owner-supplied sources whose
        # redistribution is unconfirmed keep theirs in the git-ignored work folder (`preview_local`)
        public = src.get('redistributable_runtime') is True
        pdir = os.path.join(PREV if public else os.path.join(WORK, 'previews'), src['key'])
        for r in rows:
            ident = src['key'] + '/' + r['model']
            cat, biomes, note = 'unclassified', [], ''
            for pat, c, b, n in RULES:
                if re.match(pat, ident):
                    cat, biomes, note = c, b, n
                    break
            m = {'id': ident, 'source': src['key'], 'model': r['model'], 'source_path': r['source_path'],
                 'category': cat, 'biomes': biomes}
            if note:
                m['note'] = note
            if 'error' in r:
                m['error'] = r['error']
            else:
                for k in ('triangles', 'vertices', 'size_m', 'materials', 'textures'):
                    m[k] = r[k]
                if r.get('png'):
                    os.makedirs(pdir, exist_ok=True)
                    webp = os.path.join(pdir, slug(r['model']) + '.webp')
                    im = Image.open(os.path.join(HERE, r['png'])).convert('RGB')
                    im.thumbnail((128, 128))
                    im.save(webp, 'WEBP', quality=72, method=6)
                    m['preview' if public else 'preview_local'] = os.path.relpath(webp, REPO)
                    if not public:
                        m['preview'] = None
                else:
                    m['preview'] = None                           # stats-only archive: see its own review JPEGs
            word = re.compile(r"['\"]" + re.escape(r['model']) + r"['\"]")
            used = [u for u, t in users.items() if src['key'] == 'megakit' and word.search(t)]
            if used:
                m['used_by'] = used
            out['models'].append(m)
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write('\n')
    write_md(out)
    print(f'{len(out["models"])} models from {sum(s["status"] == "catalogued" for s in out["sources"])} sources -> '
          f'{os.path.relpath(OUT_JSON, REPO)}, {os.path.relpath(OUT_MD, REPO)}')


def write_md(cat):
    L = ['# Mata Nui source asset catalogue', '',
         'Generated by `tools/envassets/build_catalogue.py` from the library that `tools/envassets/restore_sources.py` '
         'restores (outside the repository). Machine-readable: `tools/envassets/asset_catalogue.json`. Licences: '
         '`design/mata-nui/ASSET_REGISTRY.json`. **Prefer these models over procedural substitutes** (CLAUDE.md, '
         '"Asset availability").', '', '## Sources', '',
         '| source | licence | models | status | library path |', '|---|---|---|---|---|']
    for s in cat['sources']:
        L.append(f'| {s["title"].replace("|", "/")} | {s["licence"]} | {s["models"]} | {s["status"]} | `{s["library_path"]}` |')
    L += ['', '## By biome', '']
    for b, label in cat['biomes'].items():
        ms = [m for m in cat['models'] if b in m['biomes']]
        cats = {}
        for m in ms:
            cats.setdefault(m['category'], []).append(m['model'])
        L.append(f'- **{label}** ({len(ms)}): ' + '; '.join(f'{c} ({len(v)})' for c, v in sorted(cats.items())))
    L += ['', '## Models', '']
    for s in cat['sources']:
        ms = [m for m in cat['models'] if m['source'] == s['key']]
        if not ms:
            continue
        if all(m.get('preview') is None and not m.get('preview_local') for m in ms):              # a stats-only archive: summarised, rows in the JSON
            t = sorted(m.get('triangles', 0) for m in ms)
            L += [f'### {s["title"]}', '', f'{len(ms)} GLBs (iterations, LODs and parts of one village; every row with its '
                  f'triangles and size is in `asset_catalogue.json`). Triangles per GLB: min {t[0]}, median '
                  f'{t[len(t) // 2]}, max {t[-1]}. Previews: the review JPEGs inside the archive.', '']
            continue
        L += [f'### {s["title"].replace("|", "/")}', '', '| preview | model | category | biomes | triangles | size (m) | used by |',
              '|---|---|---|---|---|---|---|']
        for m in ms:
            img = f'![](../../{m["preview"]})' if m.get('preview') else ('local' if m.get('preview_local') else '')
            size = ' x '.join(f'{v:g}' for v in m.get('size_m', [])) or m.get('error', '')
            used = ', '.join(os.path.basename(u) for u in m.get('used_by', []))
            L.append(f'| {img} | `{m["model"]}` | {m["category"]} | {", ".join(m["biomes"])} | '
                     f'{m.get("triangles", "-")} | {size} | {used} |')
        L.append('')
    with open(OUT_MD, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L) + '\n')


if __name__ == '__main__':
    try:
        import bpy  # noqa: F401
        argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
        measure(argv)
    except ImportError:
        assemble(sys.argv[1:])
