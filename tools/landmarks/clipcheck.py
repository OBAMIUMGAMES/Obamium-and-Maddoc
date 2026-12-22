"""
Does anything in a village stand in anything else? The site's landmark copies (`lm/<id>`, tools/matanui/out/
structures.json) are set down as the game sets them down (landmarks.js: turn, pitch, stretch), every pair whose boxes
touch is tested triangle against triangle on the models themselves, and what cuts what it should not is listed with
where. Also each piece's own parts against one another where they are meant to stand clear (SELF), and the ground under
the feet of what stands on it (FEET). Observations with places, and a non-zero exit when there are any: run it before
pictures of a village are shown to anyone.

    blender -b --factory-startup --python tools/landmarks/clipcheck.py -- [--site=ga_koro] [--json=out.json]
"""
import json
import math
import os
import sys
from collections import defaultdict

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OPT = dict(a[2:].split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if '=' in a) if '--' in sys.argv else {}
SITE = OPT.get('site', 'ga_koro')

# what may meet what (a piece's kind: its id without the village's prefix, `pad_a` -> `pad`): planted in, standing on,
# or laid end to end
MEET = {
    'ga_koro': {('hut', 'pad'), ('nokama', 'pad'), ('pad', 'posts'), ('pad', 'stalk'), ('walk', 'walk'), ('canoe', 'pad'), ('pad', 'wheel')},
}.get(SITE, set())
SELF = {'ga_nokama': (('wood', 'pad'), ('mask', 'pad'))}                 # (her porch stands clear of her leaves)
FEET = {'ga_gate': [(sx * 4.25 + ex * 1.2, ey * 1.2, 0.3) for sx in (-1, 1) for ex in (-1, 1) for ey in (-1, 1)]}   # (x, y, how high its plinth's top stands)
FEET_ROOM = (0.12, 1.5)     # m of the plinth that must show over the ground, and its depth under its top


def kind(m):
    k = m.split('_', 1)[1]
    return k.rsplit('_', 1)[0] if '_' in k else k


def load(pid):
    """A piece's triangles by material, in the game's frame (x, y up, z)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'production', 'landmarks', 'candidates', pid, f'{pid}_LOD0.glb'))
    parts = defaultdict(lambda: ([], []))
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == 'MESH':
            name = o.data.materials[0].name.replace(pid + '_', '').split('.')[0]
            o.data.calc_loop_triangles()
            vs, ts = parts[name]
            n = len(vs)
            vs += [(p.x, p.z, -p.y) for p in (o.matrix_world @ v.co for v in o.data.vertices)]
            ts += [tuple(i + n for i in t.vertices) for t in o.data.loop_triangles]
        bpy.data.objects.remove(o, do_unlink=True)
    return {k: (np.array(v), t) for k, (v, t) in parts.items() if not k.endswith('void')}


def main():
    site = next(s for s in json.load(open(os.path.join(ROOT, 'tools', 'matanui', 'out', 'structures.json')))['sites'] if s['id'] == SITE)
    models, found = {}, []
    placed = []
    for p in site['pieces']:
        if not p['m'].startswith('lm/'):
            continue
        pid = p['m'][3:]
        if pid not in models:
            models[pid] = load(pid)
        M = Matrix.Translation((p['x'], p['y'], p['z'])) @ Matrix.Rotation(p['yaw'], 4, 'Y') @ Matrix.Rotation(p.get('p', 0.0), 4, 'X')
        s = p.get('s', 1.0)
        A = np.array(M)
        sc = np.array([s, s, s * p.get('sz', 1.0)])
        vs, ts, n = [], [], 0
        for v, t in models[pid].values():
            vs.append((v * sc) @ A[:3, :3].T + A[:3, 3])
            ts += [tuple(i + n for i in q) for q in t]
            n += len(v)
        v = np.concatenate(vs)
        placed.append({'id': pid, 'p': p, 'v': v, 't': ts, 'lo': v.min(0), 'hi': v.max(0), 'tree': None})

    def tree(a):
        if a['tree'] is None:
            a['tree'] = BVHTree.FromPolygons([Vector(q) for q in a['v']], a['t'])
        return a['tree']
    for i, a in enumerate(placed):
        for b in placed[i + 1:]:
            if tuple(sorted((kind(a['id']), kind(b['id'])))) in MEET or (a['lo'] > b['hi']).any() or (b['lo'] > a['hi']).any():
                continue
            hit = tree(a).overlap(tree(b))
            if not hit:
                continue
            c = np.array([a['v'][list(a['t'][x])].mean(0) for x, _ in hit] + [b['v'][list(b['t'][y])].mean(0) for _, y in hit])
            found.append({'a': a['id'], 'b': b['id'], 'cuts': len(hit), 'at': [round(float(q), 1) for q in np.median(c, 0)],
                          'a_at': [a['p']['x'], a['p']['z']], 'b_at': [b['p']['x'], b['p']['z']]})
    for pid, pairs in SELF.items():
        for x, y in pairs:
            if pid in models and x in models[pid] and y in models[pid]:
                ta, tb = (BVHTree.FromPolygons([Vector(q) for q in models[pid][k][0]], models[pid][k][1]) for k in (x, y))
                hit = ta.overlap(tb)
                if hit:
                    v, t = models[pid][x]
                    found.append({'a': f'{pid}:{x}', 'b': f'{pid}:{y}', 'cuts': len(hit), 'at': [round(float(q), 1) for q in np.median([v[list(t[i])].mean(0) for i, _ in hit], 0)]})
    if OPT.get('ground'):                                                # (heights at the feet, asked of the pipeline: 09_structures' field)
        g = json.load(open(OPT['ground']))
        for r in g:
            lo, hi = FEET_ROOM
            if r['shows'] < lo or r['shows'] > hi:
                found.append({'a': r['id'], 'b': 'ground', 'cuts': 1, 'at': r['at'], 'plinth_shows_m': r['shows']})
    print('CLIPCHECK', SITE, len(placed), 'pieces,', len(found), 'cuts')
    by = defaultdict(list)
    for f in found:
        by[f['a'].split(':')[0] if ':' in f['a'] else kind(f['a']), kind(f['b']) if '_' in f['b'] and ':' not in f['b'] else f['b']].append(f)
    for k, fs in sorted(by.items(), key=lambda q: -len(q[1])):
        print('  CLIP', ' x '.join(k), len(fs), 'e.g.', json.dumps(fs[0]))
    if OPT.get('json'):
        json.dump(found, open(OPT['json'], 'w'), indent=1)
    sys.stdout.flush()
    os._exit(1 if found else 0)


main()
