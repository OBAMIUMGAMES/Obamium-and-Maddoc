"""Take models out of the island's rock kit (assets/world/kits/scan_rocks.glb, rockdetail.json) without baking the rest again.

    python3 tools/envassets/drop_rocks.py cliff_

Every model whose name starts with one of the arguments goes: its nodes, meshes and vertex data, and its facts. The
detail atlas keeps its cells where they are (the other models' vertices name theirs by number). The scanned cliffs went
this way in 0.48.0: the cliff kit (tools/matanui/01b_cliffs.py) stands on every drop of the island in their place.
"""
import json
import os
import struct
import sys

KITS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'world', 'kits')


def drop(glb, gone):
    """The GLB's bytes without the nodes `gone(name)` names: (bytes, names taken out)."""
    n = struct.unpack('<I', glb[12:16])[0]
    j, body = json.loads(glb[20:20 + n]), glb[20 + n + 8:]
    out = [x['name'] for x in j['nodes'] if gone(x['name'])]
    nodes = [x for x in j['nodes'] if not gone(x['name'])]
    assert all('children' not in x for x in j['nodes']) and len(j['scenes']) == 1
    meshes, acc, views, data = [], [], [], bytearray()

    def accessor(a):
        a = dict(j['accessors'][a])
        v = dict(j['bufferViews'][a['bufferView']])
        at = v.get('byteOffset', 0)
        while len(data) % 4:
            data.append(0)
        v['byteOffset'] = len(data)
        data.extend(body[at:at + v['byteLength']])
        a['bufferView'] = len(views)
        views.append(v)
        acc.append(a)
        return len(acc) - 1

    seen = {}
    once = lambda a: seen[a] if a in seen else seen.setdefault(a, accessor(a))
    for x in nodes:
        m = json.loads(json.dumps(j['meshes'][x['mesh']]))
        for p in m['primitives']:
            p['attributes'] = {k: once(a) for k, a in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = once(p['indices'])
        x['mesh'] = len(meshes)
        meshes.append(m)
    while len(data) % 4:
        data.append(0)
    j.update(nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[{'byteLength': len(data)}])
    j['scenes'][0]['nodes'] = list(range(len(nodes)))
    t = json.dumps(j, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    return (struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(t) + 8 + len(data)) + struct.pack('<I4s', len(t), b'JSON') + t
            + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)), out


if __name__ == '__main__':
    heads = tuple(sys.argv[1:])
    assert heads, __doc__
    f, g = os.path.join(KITS, 'scan_rocks.glb'), os.path.join(KITS, 'rockdetail.json')
    old = open(f, 'rb').read()
    new, out = drop(old, lambda s: s.startswith(heads))
    open(f, 'wb').write(new)
    raw = open(g).read()
    d = json.loads(raw)
    d['models'] = {k: v for k, v in d['models'].items() if not k.startswith(heads)}
    open(g, 'w').write(json.dumps(d, separators=(',', ':')) if '\n' not in raw.strip() else json.dumps(d, indent=1))
    print(f'{len(out)} levels taken out; {len(old) / 1e6:.1f} -> {len(new) / 1e6:.1f} MB')
