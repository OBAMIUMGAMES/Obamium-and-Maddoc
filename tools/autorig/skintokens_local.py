#!/usr/bin/env python3
"""SkinTokens on this machine's own processor: no GPU, no account, no allowance (tools/autorig/README.md).

    python tools/autorig/skintokens_local.py <unrigged.glb> <rigged.glb> --home DIR [--cls articulation|vroid] [--seed 0] [--beams 10]

DIR holds the project's code and weights (`tools/autorig/setup_local.sh DIR`), outside the repository. The code there is
used as it is; what it asks of a GPU is answered here: its attention library by PyTorch's own attention, its "cuda"
autocast by the processor's. The checkpoints are read as data only (weights_only), never as code.

--cls is the kind of skeleton asked for: `articulation` (what the hosted application always asks) or `vroid` (a humanoid
with every finger). The result is a GLB in the input's own scale and place, its vertices in the input's order.
"""
import argparse, json, os, random, struct, sys, time, types
import contextlib
from pathlib import Path

import numpy as np

SIZE = {5121: ('u1', 1), 5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4)}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_mesh(path):
    """The one mesh of a GLB written by strip.mjs: positions (N, 3) and triangles (F, 3), all primitives together."""
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    g, bin_ = json.loads(b[20:20 + n]), b[28 + n:]

    def get(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; kind, size = SIZE[a['componentType']]; w = WIDTH[a['type']]
        if v.get('byteStride', size * w) != size * w:
            # (interleaved, as glTF-Transform writes it)
            s, at = v['byteStride'], v.get('byteOffset', 0) + a.get('byteOffset', 0)
            raw = np.frombuffer(bin_, 'u1', count=s * (a['count'] - 1) + size * w, offset=at)
            rows = np.lib.stride_tricks.as_strided(raw, (a['count'], size * w), (s, 1)).copy()
            return rows.view(kind).reshape(a['count'], w)
        return np.frombuffer(bin_, kind, count=a['count'] * w, offset=v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], w)
    P, I, base = [], [], 0
    for m in g['meshes']:
        for p in m['primitives']:
            pos = get(p['attributes']['POSITION']); P.append(pos)
            I.append(get(p['indices']).astype(np.int64).reshape(-1, 3) + base); base += len(pos)
    return np.concatenate(P).astype(np.float32), np.concatenate(I)


def write_rig(path, position, index, joints, parents, names, skin, keep=4):
    """A GLB of the mesh with its skeleton (joints turned nowhere, as SkinTokens gives only their places) and weights."""
    top = np.argsort(-skin, axis=1)[:, :keep]
    if top.shape[1] < 4:
        top = np.pad(top, ((0, 0), (0, 4 - top.shape[1])))
    w = np.take_along_axis(skin, top, 1).astype(np.float32); w /= np.maximum(w.sum(1, keepdims=True), 1e-8)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(joints), 1, 1)); ibm[:, :3, 3] = -joints
    blobs, views, acc = b'', [], []

    def put(a, kind, type_, **more):
        nonlocal blobs
        raw = a.tobytes(); views.append({'buffer': 0, 'byteOffset': len(blobs), 'byteLength': len(raw)})
        blobs += raw + b'\0' * (-len(raw) % 4)
        acc.append({'bufferView': len(views) - 1, 'componentType': kind, 'count': len(a) if type_ != 'SCALAR' else a.size, 'type': type_, **more})
        return len(acc) - 1
    prim = {'attributes': {'POSITION': put(position, 5126, 'VEC3', min=position.min(0).tolist(), max=position.max(0).tolist()),
                           'JOINTS_0': put(top.astype('<u2'), 5123, 'VEC4'), 'WEIGHTS_0': put(w, 5126, 'VEC4')},
            'indices': put(index.astype('<u4'), 5125, 'SCALAR')}
    mats = put(ibm.transpose(0, 2, 1).copy(), 5126, 'MAT4')
    nodes = [{'name': names[j], 'translation': (joints[j] - (joints[p] if (p := parents[j]) >= 0 else 0)).astype(float).tolist()} for j in range(len(joints))]
    for j, p in enumerate(parents):
        if p >= 0:
            nodes[p].setdefault('children', []).append(j)
    roots = [j for j, p in enumerate(parents) if p < 0]
    nodes.append({'name': 'model', 'mesh': 0, 'skin': 0})
    g = {'asset': {'version': '2.0', 'generator': 'tools/autorig/skintokens_local.py'}, 'scene': 0, 'scenes': [{'nodes': roots + [len(nodes) - 1]}], 'nodes': nodes,
         'meshes': [{'primitives': [prim]}], 'skins': [{'joints': list(range(len(joints))), 'inverseBindMatrices': mats}],
         'buffers': [{'byteLength': len(blobs)}], 'bufferViews': views, 'accessors': acc}
    j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blobs)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blobs), b'BIN\0') + blobs)


def stand_in_for_cuda(torch):
    """What the project's code asks of a GPU, answered by the processor (before any of it is imported)."""
    import torch.nn.functional as F

    def attend(q, k, v, *_, **__):                                 # (batch, length, heads, size), as flash-attn has them
        q, k, v = (x.transpose(1, 2) for x in (q, k, v))
        if k.shape[1] != q.shape[1]:
            r = q.shape[1] // k.shape[1]; k, v = k.repeat_interleave(r, 1), v.repeat_interleave(r, 1)
        k, v = k.to(q.dtype), v.to(q.dtype)
        return F.scaled_dot_product_attention(q, k, v).transpose(1, 2)
    three = types.ModuleType('flash_attn_interface'); three.flash_attn_func = lambda *a, **k: (attend(*a, **k), None)
    pack, two = types.ModuleType('flash_attn'), types.ModuleType('flash_attn.flash_attn_interface'); two.flash_attn_func = attend; pack.flash_attn_interface = two
    sys.modules.update({'flash_attn_interface': three, 'flash_attn': pack, 'flash_attn.flash_attn_interface': two})
    real = torch.autocast

    class autocast(real):
        def __init__(self, device_type='cpu', dtype=None, enabled=True, cache_enabled=None):
            super().__init__('cpu', dtype=dtype or torch.bfloat16, enabled=enabled, cache_enabled=cache_enabled)
    torch.autocast = torch.amp.autocast = autocast
    torch.backends.cuda.sdp_kernel = lambda *a, **k: contextlib.nullcontext()
    load = torch.load
    torch.load = lambda f, *a, **k: load(f, *a, **{**k, 'weights_only': True, 'mmap': True})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--home', default=os.environ.get('SKINTOKENS_HOME'), help='the project\'s code and weights (or SKINTOKENS_HOME)')
    ap.add_argument('--cls', default='articulation', choices=['articulation', 'vroid', 'rignet'])
    ap.add_argument('--seed', type=int, default=0); ap.add_argument('--beams', type=int, default=10)
    a = ap.parse_args()
    if not a.home or not (Path(a.home) / 'src/model/tokenrig.py').exists():
        raise SystemExit('no SkinTokens at --home / SKINTOKENS_HOME: run tools/autorig/setup_local.sh DIR')
    src, out = Path(a.src).resolve(), Path(a.out).resolve()
    if src == out:
        raise SystemExit('the output would replace the input')
    position, index = read_mesh(src)

    import torch
    import diffusers.models, diffusers.utils, transformers, transformers.models.qwen3.modeling_qwen3   # (they look for the real flash-attn: before the stand-in)
    stand_in_for_cuda(torch)
    os.chdir(a.home); sys.path.insert(0, a.home)
    import trimesh
    from_config = transformers.AutoModelForCausalLM.from_config
    transformers.AutoModelForCausalLM.from_config = lambda config, attn_implementation=None, **k: from_config(config=config, attn_implementation='sdpa', **k)
    from src.model.tokenrig import TokenRig
    from src.rig_package.info.asset import Asset
    from src.data.transform import Transform
    for f in (random.seed, np.random.seed, torch.manual_seed):
        f(a.seed)
    t = time.time()
    model = TokenRig.load_from_system_checkpoint('experiments/articulation_xl_quantization_256_token_4/grpo_1400.ckpt').eval()
    print(f'model read in {time.time() - t:.0f} s', flush=True)

    up = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], np.float32)   # (glTF to Blender: the frame it was trained in)
    P = position @ up.T
    tm = trimesh.Trimesh(P, index, process=False)
    asset = Asset.from_data(vertices=P.copy(), faces=index.copy(), vertex_normals=np.array(tm.vertex_normals, np.float32), face_normals=np.array(tm.face_normals, np.float32), cls=a.cls)
    Transform.parse(**model.transform_config['predict_transform']).apply(asset)
    # the frame it answers in, back to ours (the transform only scales and shifts)
    scale = np.ptp(P, axis=0).max() / np.ptp(asset.vertices, axis=0).max()
    shift = P.mean(0) - asset.vertices.mean(0) * scale
    t = time.time()
    with torch.no_grad():
        res = model.generate(torch.from_numpy(np.array(asset.sampled_vertices)).float(), torch.from_numpy(np.array(asset.sampled_normals)).float(), cls=a.cls,
                             max_length=2048, top_k=5, top_p=0.95, temperature=1.0, repetition_penalty=2.0, num_return_sequences=1, num_beams=a.beams, do_sample=True)
    d = res.detokenize_output
    if res.skin_pred is None:
        raise SystemExit('the model ended before the weights were whole: another --seed')
    done = Asset.from_data(vertices=asset.vertices, faces=asset.faces, sampled_vertices=np.array(asset.sampled_vertices), sampled_skin=res.skin_pred.float().numpy(), joints=d.joints, parents=np.array(d.parents))
    joints = (np.asarray(d.joints, np.float32) * scale + shift) @ up
    names = list(d.joint_names) if d.joint_names else [f'bone_{i}' for i in range(len(joints))]
    write_rig(out, position, index, joints.astype(np.float32), [-1 if p is None else int(p) for p in d.parents], names, np.maximum(np.asarray(done.skin, np.float32), 0))
    print(f'{len(joints)} joints in {time.time() - t:.0f} s -> {out}')


if __name__ == '__main__':
    main()
