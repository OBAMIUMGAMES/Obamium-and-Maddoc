"""Naming a generated skeleton (pure Python: no Blender, so tests can run it).

An auto-rigger answers with joints called bone_0, bone_1 ...; every clip and every line of the game speaks Mixamo. `name`
works out which joint is which from the tree and the places alone. Frame: Blender's (front -Y, up +Z, the character's
left +X). A joint is a dict {'head': (x, y, z), 'parent': index or -1}.
"""

FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')


class NotHumanoid(ValueError):
    """The skeleton has no two legs, two arms and a head to be found."""


def _children(joints):
    kids = [[] for _ in joints]
    for i, j in enumerate(joints):
        if j['parent'] >= 0:
            kids[j['parent']].append(i)
    return kids


def _leaves(kids, i):
    return [i] if not kids[i] else [l for k in kids[i] for l in _leaves(kids, k)]


def _path(joints, top, leaf):
    out = [leaf]
    while out[-1] != top:
        out.append(joints[out[-1]]['parent'])
    return out[::-1]


def _dist(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b)) ** 0.5


def _limb(joints, chain, want):
    """`want` joints of a chain that has more: its first, its last, and between them the ones that bend it most evenly."""
    chain = list(chain)
    while len(chain) > want:
        gaps = [(_dist(joints[chain[k - 1]]['head'], joints[chain[k]]['head']) + _dist(joints[chain[k]]['head'], joints[chain[k + 1]]['head']), k) for k in range(1, len(chain) - 1)]
        chain.pop(min(gaps)[1])
    return chain


def name(joints):
    """Which joint is which: {'Hips': index, 'LeftArm': index, ...}, the names without 'mixamorig:'.

    Joints left out of the answer (a second tip on the head, a tail) are for the caller to fold into their parents.
    Raises NotHumanoid when the tree has not the limbs of a person.
    """
    kids = _children(joints)
    head = lambda i: joints[i]['head']
    roots = [i for i, j in enumerate(joints) if j['parent'] < 0]
    if len(roots) != 1:
        raise NotHumanoid(f'{len(roots)} roots')
    height = max(j['head'][2] for j in joints) - min(j['head'][2] for j in joints)
    hips = roots[0]
    lowest = lambda i: min(head(l)[2] for l in _leaves(kids, i))
    # down from the root to the joint both legs hang from
    while True:
        legs = [k for k in kids[hips] if lowest(k) < head(hips)[2] - 0.25 * height]
        if len(legs) >= 2:
            break
        if len(kids[hips]) != 1:
            raise NotHumanoid('no joint with two legs')
        hips = kids[hips][0]
    legs = sorted(legs, key=lambda i: -head(_leaves(kids, i)[0])[0])
    out, left, right = {'Hips': hips}, legs[0], legs[-1]
    # up to the joint the arms leave
    trunk = [k for k in kids[hips] if k not in legs]
    if not trunk:
        raise NotHumanoid('nothing above the hips')
    top, spine = max(trunk, key=lambda i: max(head(l)[2] for l in _leaves(kids, i))), []
    reach = lambda i: max((head(l)[0] for l in _leaves(kids, i)), key=abs)
    while True:
        spine.append(top)
        arms = [k for k in kids[top] if abs(reach(k)) > 0.12 * height and len(_path(joints, k, _leaves(kids, k)[0])) >= 3]
        if any(reach(k) > 0 for k in arms) and any(reach(k) < 0 for k in arms):
            break
        if not kids[top]:
            raise NotHumanoid('no joint with two arms')
        top = max(kids[top], key=lambda i: len(_leaves(kids, i)))
    if len(spine) == 1:
        out['Spine2'] = spine[0]
    else:
        s = _limb(joints, spine, min(3, len(spine)))
        out.update(zip(('Spine', 'Spine2') if len(s) == 2 else ('Spine', 'Spine1', 'Spine2'), s))
    necks = [k for k in kids[top] if k not in arms]
    if not necks:
        raise NotHumanoid('no neck')
    neck = max(necks, key=lambda i: max(head(l)[2] for l in _leaves(kids, i)))
    if kids[neck]:
        out['Neck'], out['Head'] = neck, max(kids[neck], key=lambda i: len(_leaves(kids, i)))
    else:
        out['Head'] = neck
    for side, leg in (('Left', left), ('Right', right)):
        chain = _path(joints, leg, min(_leaves(kids, leg), key=lambda l: head(l)[2]))
        if len(chain) < 3:
            raise NotHumanoid(f'{side} leg of {len(chain)} joints')
        out.update(zip([side + n for n in ('UpLeg', 'Leg', 'Foot', 'ToeBase')], _limb(joints, chain, min(4, len(chain)))))
    for side, sign in (('Left', 1), ('Right', -1)):
        arm = max((k for k in arms if reach(k) * sign > 0), key=lambda i: abs(reach(i)))
        # to the hand: the first joint that parts into fingers, or the last
        chain, k = [arm], arm
        while len(kids[k]) == 1:
            k = kids[k][0]; chain.append(k)
        if len(chain) < 3:
            raise NotHumanoid(f'{side} arm of {len(chain)} joints')
        if not kids[k] and len(chain) > 4:
            chain = chain[:4]
        parts = ('Shoulder', 'Arm', 'ForeArm', 'Hand') if len(chain) >= 4 else ('Arm', 'ForeArm', 'Hand')
        chain = _limb(joints, chain, len(parts))
        out.update(zip([side + n for n in parts], chain))
        hand = chain[-1]
        digits = [_path(joints, f, max(_leaves(kids, f), key=lambda l: _dist(head(l), head(f))))[:3] for f in kids[hand]] if len(kids[hand]) > 1 else []
        if digits:
            # the thumb leaves the hand first (nearest the wrist, along the forearm); the fingers follow from front to back
            along = [b - a for a, b in zip(head(chain[-2]), head(hand))]
            first = min(digits, key=lambda d: sum((p - q) * a for p, q, a in zip(head(d[0]), head(hand), along)))
            rest = sorted((d for d in digits if d is not first), key=lambda d: head(d[0])[1])
            for finger, d in [('Thumb', first), *zip(FINGERS, rest)]:
                out.update({f'{side}Hand{finger}{n + 1}': j for n, j in enumerate(d)})
    return out


def even(joints, names, tolerance):
    """Left and right made mirror images where they nearly are: {name: head}. A pair further apart than `tolerance` is
    left as it is (a pose, or a body, that is not even)."""
    place = {n: tuple(joints[i]['head']) for n, i in names.items()}
    out = dict(place)
    for n, p in place.items():
        if n.startswith('Left') and 'Right' + n[4:] in place:
            q = place['Right' + n[4:]]
            if _dist(p, (-q[0], q[1], q[2])) <= tolerance:
                m = ((p[0] - q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2)
                out[n], out['Right' + n[4:]] = m, (-m[0], m[1], m[2])
        elif not n.startswith('Right') and abs(p[0]) <= tolerance:
            out[n] = (0.0, p[1], p[2])
    return out
