"""Bends every joint that matters and measures what the mesh does (Blender 4.x; tools/autorig/README.md).

    blender -b --factory-startup -P tools/autorig/check.py -- <model.glb> [--against <other.glb>] [--clips A,B | --clips all] [--report <file.json>] [--shots <folder>] [--frames N] [--only pose,pose]

The models are plain GLBs (strip.mjs --plain, or fit.mjs's output): Blender cannot read the game's compressed ones.
For every pose, and over every clip's frames:
  stretch  the most an edge changed its length (0 = hard pieces stayed hard)
  gap      how far apart points came that lay together in the bind pose, in hundredths of the height: the mean over the
           seams that opened at all, and the widest. Machines open at their joints: compare with --against
  stray    vertices that moved though they are nowhere near what the joint carries
The numbers are observations. Look at the pictures (--shots) before calling a rig good.
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector as V

P = 'mixamorig:'
X, Y = V((1, 0, 0)), V((0, 1, 0))
# pose: [(bone, axis in the character's frame, degrees)]; front is -Y, up +Z, the left hand +X
POSES = {
    'shoulder-side': [('LeftArm', Y, -90), ('RightArm', Y, 90)],
    'shoulder-front': [('LeftArm', X, -90), ('RightArm', X, -90)],
    'elbow': [('LeftForeArm', X, -110), ('RightForeArm', X, -110)],
    'wrist': [('LeftHand', X, -45), ('RightHand', X, 45)],
    'fingers': [(f'{s}Hand{f}{n}', Y, 50 * k) for s, k in (('Left', 1), ('Right', -1)) for f in ('Index', 'Middle', 'Ring', 'Pinky') for n in (1, 2, 3)] + [(f'{s}HandThumb{n}', Y, 20 * k) for s, k in (('Left', 1), ('Right', -1)) for n in (2, 3)],
    'hip': [('LeftUpLeg', X, -80)],
    'knee': [('LeftLeg', X, 100), ('RightLeg', X, 100)],
    'ankle': [('LeftFoot', X, 30), ('RightFoot', X, -30)],
    'waist': [('Spine', Y, 12), ('Spine1', Y, 12), ('Spine2', Y, 12)],
    'head': [('Head', V((0, 0, 1)), 45)],
}


class Model:
    def __init__(self, path, tag):
        before = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before[0]]
        self.tag, self.arm = tag, next(o for o in new if o.type == 'ARMATURE')
        shapes = {b.custom_shape for b in self.arm.pose.bones if b.custom_shape}
        self.body = next(o for o in new if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers) and o not in shapes)
        for o in new:
            if o not in (self.arm, self.body):
                bpy.data.objects.remove(o)
        for b in self.arm.pose.bones:
            b.custom_shape = None
        self.actions = {a.name.split('_Armature')[0]: a for a in bpy.data.actions if a not in before[1]}
        if self.arm.animation_data:
            for t in list(self.arm.animation_data.nla_tracks):
                self.arm.animation_data.nla_tracks.remove(t)
        self.rest()
        self.bind = self.points(); self.height = float(np.ptp(self.bind[:, 2]))
        e = self.body.data.edges; self.edges = np.empty(len(e) * 2, int); e.foreach_get('vertices', self.edges); self.edges = self.edges.reshape(-1, 2)
        self.length = self.lengths(self.bind); at = {}
        for i, k in enumerate(map(tuple, np.round(self.bind / self.height, 4))):
            at.setdefault(k, []).append(i)
        self.seams = np.array([(v[0], w) for v in at.values() for w in v[1:]])

    def lengths(self, p):
        return np.linalg.norm(p[self.edges[:, 0]] - p[self.edges[:, 1]], axis=1)

    def rest(self):
        if self.arm.animation_data:
            self.arm.animation_data.action = None
        for b in self.arm.pose.bones:
            b.matrix_basis = Matrix()
        bpy.context.view_layer.update()

    def points(self):
        o = self.body.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = o.data
        c = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', c); w = np.array(o.matrix_world)
        return c.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]

    def pose(self, turns):
        """Turns each bone about its own head, parents first; returns the bones that were there to turn."""
        self.rest(); to = self.arm.matrix_world.to_3x3().normalized().inverted(); done = []
        for name, axis, deg in turns:
            b = self.arm.pose.bones.get(P + name)
            if b is None:
                continue
            h = b.matrix.translation.copy()
            b.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, to @ axis) @ Matrix.Translation(-h) @ b.matrix
            bpy.context.view_layer.update(); done.append(b)
        return done

    def measure(self, carried=None):
        p = self.points(); far = self.length > 1e-3 * self.height
        stretch = np.abs(self.lengths(p) / np.maximum(self.length, 1e-9) - 1)[far].max()
        g = np.linalg.norm(p[self.seams[:, 0]] - p[self.seams[:, 1]], axis=1) / self.height * 100; open_ = g[g > 0.05]
        out = {'stretch': round(float(stretch), 4), 'gap_mean': round(float(open_.mean()), 2) if len(open_) else 0.0, 'gap_max': round(float(g.max()), 2), 'open': round(len(open_) / len(g), 3)}
        if carried:
            moved = np.linalg.norm(p - self.bind, axis=1) > 0.005 * self.height; near = np.full(len(p), np.inf); inv = self.arm.matrix_world
            for b in {c for t in carried for c in [t, *t.children_recursive]}:
                a, e = np.array(inv @ b.bone.head_local), np.array(inv @ b.bone.tail_local); d = e - a
                k = np.clip((self.bind - a) @ d / max(d @ d, 1e-12), 0, 1); near = np.minimum(near, np.linalg.norm(self.bind - a - k[:, None] * d, axis=1))
            out['stray'] = int((moved & (near > 0.16 * self.height)).sum()); out['moved'] = int(moved.sum())
        return out

    def clip(self, action):
        self.rest(); self.arm.animation_data_create(); self.arm.animation_data.action = action
        a, b = action.frame_range; got = []
        for f in np.unique(np.linspace(a, b, 16).round().astype(int)):
            bpy.context.scene.frame_set(int(f)); got.append((self.measure(), int(f)))
        worst = max(got, key=lambda m: m[0]['gap_mean'] * m[0]['open'])
        return {**{k: max(m[0][k] for m in got) for k in ('stretch', 'gap_max')}, 'gap_mean': worst[0]['gap_mean'], 'open': worst[0]['open'], 'frame': worst[1], 'range': [int(a), int(b)]}


def studio(models, size):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 12; s.cycles.max_bounces = 2; s.cycles.use_denoising = False
    s.render.resolution_x, s.render.resolution_y, s.render.image_settings.file_format = size[0], size[1], 'JPEG'; s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.8, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.9, 0.2, -0.5); s.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam
    # (no perspective: two models side by side are seen from the same side)
    h = models[0].height; cam.data.type = 'ORTHO'; cam.data.ortho_scale = (2.3 if len(models) > 1 else 1.25) * h; at = V((0.9 * h, -2.6 * h, 0.9 * h))
    cam.location = at; cam.rotation_euler = (V((0, 0, 0.5 * h)) - at).to_track_quat('-Z', 'Y').to_euler()


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    take = lambda f: a.pop(a.index(f) + 1) if f in a else None
    against, clips, report, shots, only = (take(f) for f in ('--against', '--clips', '--report', '--shots', '--only')); count = int(take('--frames') or 1)
    path = [x for x in a if not x.startswith('--')][0]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    models = [Model(path, 'model')] + ([Model(against, 'against')] if against else [])
    names = [n for n in POSES if not only or n in only.split(',')]
    out = {m.tag: {'poses': {}, 'clips': {}} for m in models}
    if shots:
        os.makedirs(shots, exist_ok=True); studio(models, (960, 540) if against else (540, 540))
        if against:                                               # (the measured one on the left of the picture)
            size = models[0].height
            for m, x in zip(models, (-0.55, 0.55)):
                lo, hi, o = m.bind.min(0), m.bind.max(0), m.arm
                while o.parent:
                    o = o.parent
                o.matrix_world = Matrix.Translation((x * size, 0, 0)) @ Matrix.Scale(size / m.height, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])) @ o.matrix_world
                bpy.context.view_layer.update(); m.rest(); m.bind = m.points(); m.height = size; m.length = m.lengths(m.bind)

    def shoot(name):
        if shots:
            bpy.context.scene.render.filepath = os.path.join(shots, name + '.jpg'); bpy.ops.render.render(write_still=True)
    for n in names:
        for m in models:
            out[m.tag]['poses'][n] = m.measure(m.pose(POSES[n]))
        shoot(n)
        if shots and n in ('wrist', 'fingers'):                   # (a hand is small: the left one again, close by)
            cam = bpy.context.scene.camera; home = cam.matrix_world.copy()
            for m in models:
                h = m.arm.pose.bones[P + 'LeftHand']; at = m.arm.matrix_world @ h.tail; cam.location = at + V((0.45, -0.5, 0.05)) * m.height; cam.data.ortho_scale = 0.35 * m.height
                cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler(); shoot(f'{n}-close-{m.tag}')
            cam.matrix_world = home; cam.data.ortho_scale = 2.3 * models[0].height if against else 1.25 * models[0].height
    wanted = [] if not clips else list(models[0].actions) if clips == 'all' else clips.split(',')
    for c in wanted:
        frames = []
        for m in models:
            if c in m.actions:
                out[m.tag]['clips'][c] = m.clip(m.actions[c]); frames.append((m, out[m.tag]['clips'][c]))
        if shots and frames:
            r, m, cam = frames[0][1]['range'], frames[0][0], bpy.context.scene.camera; home = cam.location.copy()
            for i in range(count):
                bpy.context.scene.frame_set(round(r[0] + (r[1] - r[0]) * (0.45 if count == 1 else (i + 0.5) / count)))
                if not against:                                   # (alone, a figure that rolls or jumps away is followed)
                    cam.location = home + (m.arm.matrix_world @ m.arm.pose.bones[P + 'Hips'].head) - V((0, 0, 0.5 * m.height))
                shoot('clip-' + c.replace(' ', '') + (f'-{i}' if count > 1 else ''))
            cam.location = home
    for kind in ('poses', 'clips'):
        for n in (names if kind == 'poses' else wanted):
            print('CHECK', n.ljust(20), ' | '.join(f"{m.tag}: " + ' '.join(f'{k} {v}' for k, v in out[m.tag][kind].get(n, {}).items()) for m in models))
    if report:
        json.dump(out, open(report, 'w'), indent=1)


main()
