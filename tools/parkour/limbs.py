"""How the limbs hang together: elbows and knees that only hinge, wrists and ankles that turn no further than they do, and nothing
that spins about its own length. Recordings lose a limb's turn about itself whenever it is nearly straight, and blends between
two moves may bend it any way; here every upper and lower limb is turned about its own length again so that its hinge lies where the
bend says, and where there is no bend, where it lay before and will lie after.

  tidy(rig, G, P, fps, held): G (T, bones, 3, 3) turns from rest, P (T, 3) hips; held[limb] (T,) how much each hand or foot is holding.
"""
import math
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.linalg import solveh_banded
from scipy.spatial.transform import Rotation as Rot

SIDES = ('Left', 'Right')


def unit(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def swing(a, b):
    """The smallest turns bringing a to b (n, 3)."""
    c = np.cross(a, b); s = np.linalg.norm(c, axis=-1); d = (a * b).sum(-1)
    return Rot.from_rotvec(c / np.maximum(s, 1e-9)[..., None] * np.arctan2(s, d)[..., None]).as_matrix()


def carried(a, F, x0):
    """A side-on direction carried along the limb's way without spinning (F: the frame it is counted in)."""
    l = unit(np.einsum('tji,tj->ti', F, a)); n = len(a); x = np.empty((n, 3)); x[0] = unit(x0 - l[0] * (x0 @ l[0])); W = swing(l[:-1], l[1:])
    for i in range(1, n): x[i] = W[i - 1] @ x[i - 1]; x[i] = unit(x[i] - l[i] * (x[i] @ l[i]))
    return np.einsum('tij,tj->ti', F, x)


def even(phi, w, fps, stiff):
    """The evenest angle near phi (radians) where w is large: minimise sum w (f - phi)^2 + stiffness on speed and its change."""
    n = len(phi)
    if n < 5: return phi
    a1, a2 = stiff * (fps / 30) ** 1 * 0.6, stiff * (fps / 30) ** 3 * 3
    ab = np.zeros((3, n)); d = w.copy() + 1e-6
    d[:-1] += a1; d[1:] += a1; o1 = np.zeros(n - 1); o1 -= a1; o2 = np.full(n - 2, a2)
    d[:-2] += a2; d[1:-1] += 4 * a2; d[2:] += a2; o1[:-1] -= 2 * a2; o1[1:] -= 2 * a2
    ab[2] = d; ab[1, 1:] = o1; ab[0, 2:] = o2
    return solveh_banded(ab, w * phi)


def follow(phi, w, fps, stiff):
    """The same for angles measured round and round: whole turns are taken out where it can be told which way it went."""
    z = np.exp(1j * phi) * w; s = gaussian_filter1d(z.real, 0.06 * fps) + 1j * gaussian_filter1d(z.imag, 0.06 * fps); base = np.unwrap(np.angle(s + 1e-12))
    # (a turn against no evidence is no turn)
    m = np.abs(s); order = np.argmax(m); base += round((phi[order] - base[order]) / (2 * math.pi)) * 2 * math.pi
    p = base + np.angle(np.exp(1j * (phi - base)))
    for _ in range(3):
        f = even(p, w, fps, stiff); p = f + np.angle(np.exp(1j * (phi - f)))
    return even(p, w, fps, stiff)


def angle(v, x, a): return np.arctan2((np.cross(x, v) * a).sum(-1), (x * v).sum(-1))


def about(a, t): return Rot.from_rotvec(a * t[..., None]).as_matrix()


def hinge(rig, side, arm):
    """At rest: along the upper and the lower limb, and the axis it bends round."""
    U, L, E = (side + 'Arm', side + 'ForeArm', side + 'Hand') if arm else (side + 'UpLeg', side + 'Leg', side + 'Foot')
    a, b = unit(rig.p(L) - rig.p(U)), unit(rig.p(E) - rig.p(L)); s = 1 if side == 'Left' else -1
    # an elbow brings the hand forward and up in front of him, a knee the foot back
    h = np.array([0, -s, 0.0]) if arm else np.array([1.0, 0, 0])
    if arm: h = np.cross(a, [0, 0, 1.0])
    return U, L, E, a, b, unit(h - a * (h @ a))


def calm(dirs, frames, hold, fps, most):
    """Directions (in the frames they hang from) that nowhere turn faster than a body turns them, those of a holding limb left alone."""
    d = unit(np.einsum('tji,tj->ti', frames, dirs)); n = len(d); lim = math.radians(most) / fps; span = max(2, int(0.035 * fps)); bad = np.zeros(n, bool); x = d
    for k in range(7):
        v = np.arccos(np.clip((x[1:] * x[:-1]).sum(1), -1, 1)); i = np.where(v > lim)[0]
        if not len(i): break
        for j in i: bad[max(0, j - span - k * span // 2):j + 2 + span + k * span // 2] = True
        w = np.where(bad, 0.004, 1.0); w = np.maximum(w, np.where(hold > 0.85, 6.0, 0))
        x = unit(np.stack([even(d[:, c], w, fps, 0.02) for c in range(3)], 1))
    return np.einsum('tij,tj->ti', frames, x)


def turned(R, hold, fps, most):
    """The same for whole turns: a hand or foot is brought round before it takes hold, not at it."""
    q = Rot.from_matrix(R).as_quat(); n = len(q)
    for i in range(1, n):
        if q[i] @ q[i - 1] < 0: q[i] *= -1
    lim = math.radians(most) / fps; span = max(2, int(0.04 * fps)); bad = np.zeros(n, bool); x = q
    for k in range(8):
        i = np.where(2 * np.arccos(np.clip(np.abs((x[1:] * x[:-1]).sum(1)), 0, 1)) > lim)[0]
        if not len(i): break
        for j in i: bad[max(0, j - span - k * span // 2):j + 2 + span + k * span // 2] = True
        x = unit(np.stack([even(q[:, c], np.maximum(np.where(bad, 0.003, 1.0), np.where(hold > 0.97, 1.0 if k < 6 else 0.05, 0)), fps, 0.02) for c in range(4)], 1))
    return Rot.from_quat(x).as_matrix()


def rated(phi, w, fps, most, f=None):
    """follow() with as much stiffness as it takes to turn no faster than `most` degrees a second."""
    s = 0.05
    for _ in range(9):
        f = follow(phi, w, fps, s)
        if len(f) < 5 or np.abs(np.diff(f)).max() * fps < math.radians(most): break
        s *= 2.2
    return f


def swivel(a, b, la, lb, F, x0, fps, most):
    """Shoulder and hand stay where they are; the elbow goes round the line between them no faster than an elbow does."""
    v = a * la + b * lb; l = unit(v); m = a * la; m = m - l * (m * l).sum(1, keepdims=True); k = np.linalg.norm(m, axis=1)
    x = carried(l, F, x0); phi = rated(angle(unit(m), x, l), np.clip(k / la, 0, 1) ** 2 + 0.002, fps, most)
    m2 = np.einsum('tij,tj->ti', about(l, phi), x) * k[:, None]
    p = l * (a * la * l).sum(1, keepdims=True) + m2
    return unit(p), unit(v - p)


def tidy(rig, G, P, fps, held=None):
    n = len(G); G = G.copy(); at = rig.at; held = held or {}; top = next(b for b in ('Spine2', 'Spine1', 'Spine') if rig.has(b))
    for side in SIDES:
        for arm in (True, False):
            U, L, E, a0, b0, h0 = hinge(rig, side, arm); key = ('h' if arm else 'f') + side[0]; hold = held.get(key, np.zeros(n))
            F = G[:, at[top if arm else 'Hips']]
            a, b = G[:, at[U]] @ a0, G[:, at[L]] @ b0; end = G[:, at[E]].copy()
            la, lb = np.linalg.norm(rig.p(L) - rig.p(U)), np.linalg.norm(rig.p(E) - rig.p(L)); m0 = a[0] - unit(a[0] * la + b[0] * lb) * (a[0] @ unit(a[0] * la + b[0] * lb))
            a, b = swivel(a, b, la, lb, F, m0 + F[0] @ [0, 0, -0.02 if arm else 0.02], fps, 420)
            a = calm(a, F, hold, fps, 850 if arm else 700); b = calm(b, F, hold, fps, 1150 if arm else 1000)
            x = carried(a, F, F[0].T @ (G[0, at[U]] @ h0))
            c = np.cross(a, b); bend = np.linalg.norm(c, axis=1); own = np.einsum('tij,tj->ti', F, np.einsum('tij,j->ti', swing(np.tile(a0, (n, 1)), np.einsum('tji,tj->ti', F, a)), h0)) if not arm else G[:, at[U]] @ h0
            w = np.clip(bend, 0, 1) ** 2; w = np.where((a * b).sum(1) < -0.94, 0.05, w) + (0.004 if arm else 0.03)
            m = unit(c * (np.clip(bend, 0, 1) ** 2)[:, None] + own * (0.01 if arm else 0.05)); m = unit(m - a * (m * a).sum(1, keepdims=True))
            phi = rated(angle(m, x, a), w, fps, 620 if arm else 420); h = np.einsum('tij,tj->ti', about(a, phi), x)
            S0 = np.stack([a0, h0, np.cross(a0, h0)], 1); B = np.stack([a, h, np.cross(a, h)], 2) @ S0.T
            G[:, at[U]] = B
            # the lower limb: the upper one, bent; and turned towards its hand by half of what the hand is
            b1 = B @ b0; Q = swing(b1, b) @ B
            rel = np.einsum('tji,tjk->tik', Q, end); rv = Rot.from_matrix(rel).as_quat()
            tw = 2 * np.arctan2(rv[:, :3] @ b0, rv[:, 3]); tw = np.angle(np.exp(1j * tw))
            swg = Rot.from_quat(rv) * Rot.from_rotvec(b0 * tw[:, None]).inv()
            most = 1.45 if arm else 0.5
            tw = rated(tw, 0.15 + hold, fps, 620)
            free = np.clip(tw, -most, most); tw = free * (1 - hold) + np.clip(tw, -most * 1.25, most * 1.25) * hold
            Q = Q @ Rot.from_rotvec(b0 * (tw * (0.55 if arm else 0.0))[:, None]).as_matrix() if arm else Q
            G[:, at[L]] = Q
            # a free hand or foot: bent no further than it goes, and evenly
            sv = swg.as_rotvec(); lim = 1.15 if arm else 1.0; k = np.linalg.norm(sv, axis=1); sv = sv * np.minimum(1, lim / np.maximum(k, 1e-9))[:, None]
            sv = np.stack([even(sv[:, i], 0.3 + hold * 3, fps, 0.03) for i in range(3)], 1)
            back = (B if arm else B)[:, :]                                    # noqa: F841
            Q0 = swing(b1, b) @ B
            e = Q0 @ Rot.from_rotvec(sv).as_matrix() @ Rot.from_rotvec(b0 * tw[:, None]).as_matrix()
            d = Rot.from_matrix(np.einsum('tji,tjk->tik', e, end)).as_rotvec() * hold[:, None]; e = e @ Rot.from_rotvec(d).as_matrix()
            e = Q @ turned(np.einsum('tji,tjk->tik', Q, e), hold, fps, 900 if arm else 750)
            turn = np.einsum('tij,tkj->tik', e, end); G[:, at[E]] = e
            for j, nm in enumerate(rig.names):                                # (fingers and toes go with it)
                q = rig.parent[j]; up = []
                while q >= 0: up.append(rig.names[q]); q = rig.parent[q]
                if E in up: G[:, j] = turn @ G[:, j]
        if rig.has(side + 'Pauldron'):
            s = G[:, at[side + 'Shoulder']] if rig.has(side + 'Shoulder') else G[:, at[top]]; u = G[:, at[side + 'Arm']]
            sw = Rot.from_matrix(swing(np.tile(a0u := unit(rig.p(side + 'ForeArm') - rig.p(side + 'Arm')), (n, 1)), np.einsum('tji,tjk,k->ti', s, u, a0u))).as_rotvec() * 0.42
            sw = np.stack([even(sw[:, i], np.ones(n), fps, 0.25) for i in range(3)], 1)
            G[:, at[side + 'Pauldron']] = s @ Rot.from_rotvec(sw).as_matrix()
    return G


def holding(sets, times, w=0.10):
    """How much each limb is holding at each moment, coming and going over w seconds."""
    out = {}
    for k, ps in sets.items():
        h = np.zeros(len(times))
        for p in ps:
            u = np.clip(np.maximum(p['t0'] - times, times - p['t1']) / w, 0, 1); h = np.maximum(h, 1 - u * u * (3 - 2 * u))
        out[k] = h
    return out


def places(rig, G, P):
    """Where every joint is, for every moment."""
    X = np.empty((len(G), len(rig.names), 3))
    for i in rig.order:
        q = rig.parent[i]; X[:, i] = P if q < 0 else X[:, q] + G[:, q] @ (rig.Pr[i] - rig.Pr[q])
    return X


def widened(x, w):
    """The smoothest line that is nowhere under x."""
    n = len(x); p = np.pad(x, w); top = np.array([p[i:i + 2 * w + 1].max() for i in range(n)]); k = np.hanning(2 * w + 3)[1:-1]
    return np.convolve(np.pad(top, w, 'edge'), k / k.sum(), 'valid')


def bring(rig, G, side, arm, d):
    """Two bones brought to where the hand or foot now goes (d further than it was), bending the way they bend."""
    at = rig.at; U, L, E, a0, b0, h0 = hinge(rig, side, arm)
    la, lb = np.linalg.norm(rig.p(L) - rig.p(U)), np.linalg.norm(rig.p(E) - rig.p(L)); a, b = G[:, at[U]] @ a0, G[:, at[L]] @ b0
    v = a * la + b * lb; v2 = v + d; r0, r = np.linalg.norm(v, axis=1), np.linalg.norm(v2, axis=1); r = np.clip(r, abs(la - lb) + 0.1 * la, np.maximum(r0, (la + lb) * 0.99))
    # (nearly straight, it bends as its hinge would)
    l, l2 = unit(v), unit(v2); W = swing(l, l2); m = a - l * (a * l).sum(1, keepdims=True); k = np.linalg.norm(m, axis=1, keepdims=True)
    own = np.cross(a, G[:, at[U]] @ h0); own = unit(own - l * (own * l).sum(1, keepdims=True)); f = np.clip(k / la / 0.12, 0, 1); m = unit(m) * f + own * (1 - f)
    h = np.einsum('tij,tj->ti', W, m); h = unit(h - l2 * (h * l2).sum(1, keepdims=True)); ca = np.clip((la * la + r * r - lb * lb) / (2 * la * r), -1, 1); a2 = l2 * ca[:, None] + h * np.sqrt(1 - ca * ca)[:, None]; b2 = unit(l2 * r[:, None] - a2 * la)
    k = np.linalg.norm(d, axis=1) > 1e-5
    A = swing(unit(np.einsum('tij,tj->ti', W, a)), a2) @ W; B = swing(b, b2)
    G[k, at[U]] = (A @ G[:, at[U]])[k]; G[k, at[L]] = (B @ G[:, at[L]])[k]


def borne(y0, W, lo, hi, fps, most, least):
    """The line nearest y0 that nowhere speeds up by more than most[0]..most[1], staying between y0+lo and y0+hi."""
    n = len(y0); D = (np.diag(np.ones(n - 1), 1)[1:-1] - 2 * np.eye(n)[1:-1] + np.diag(np.ones(n - 1), -1)[1:-1]) * fps * fps; d = np.zeros(n); a0 = D @ y0
    base = np.diag(W) + D.T @ D * least; k, wall = 0.4, 4000.0
    cost = lambda d, a: 0.5 * d @ base @ d + 0.5 * k * (np.maximum(0, a - most[1]) ** 2 + np.maximum(0, most[0] - a) ** 2).sum() + 0.5 * wall * (np.maximum(0, d - hi) ** 2 + np.maximum(0, lo - d) ** 2).sum()   # noqa: E731
    a = a0; c = cost(d, a)
    for _ in range(80):                                              # Newton on what is over a limit just now: one that lets go is let go
        up, dn, H, L = a > most[1], a < most[0], d > hi, d < lo; hot = up | dn; edge = np.where(up, most[1], most[0])
        A = base + (D[hot].T @ D[hot]) * k + np.diag((H | L) * wall); b = D[hot].T @ (edge[hot] - a0[hot]) * k + np.where(H, hi, np.where(L, lo, 0)) * wall
        step = np.linalg.solve(A, b) - d; s = 1.0
        while s > 1e-3 and cost(d + s * step, a0 + D @ (d + s * step)) > c - 1e-12: s *= 0.5
        if s <= 1e-3: break
        d = d + s * step; a = a0 + D @ d; c = cost(d, a)
        if np.abs(s * step).max() < 1e-5: break
    return d


def weigh(rig, G, P, fps, boxes, held, g, most=(-3.2, 7.5)):
    """A body has weight: his hips take up and lose speed no faster than legs and arms can make them, sinking into a landing and
    gathering before a push; what holds, holds where it held."""
    n = len(G)
    if n < 12: return G, P
    body = np.where([not any(k in rig.names[o] for k in ('Hand', 'Foot', 'Toe', 'Arm', 'Leg', 'Horn', 'Shoulder', 'Pauldron')) for o in rig.owner])[0]; body = body[::max(1, len(body) // 500)]
    thigh = np.where([('UpLeg' in rig.names[o]) for o in rig.owner])[0]; body = np.concatenate([body, thigh[::max(1, len(thigh) // 200)]])
    X = places(rig, G, P); low = np.empty(n)
    for i in range(n):
        o = rig.owner[body]; v = X[i, o] + np.einsum('nij,nj->ni', G[i, o], rig.V[body] - rig.Pr[o]); fl = np.zeros(len(v))
        for b in boxes:
            if b['y'][0] < 0.05: fl = np.where((v[:, 2] > b['z'][0]) & (v[:, 2] < b['z'][1]), b['y'][1], fl)
        low[i] = (v[:, 1] - fl).min()
    lo = -np.maximum(0, low - 0.01); hi = np.full(n, 0.5); some = np.zeros(n)
    for side in SIDES:
        for arm in (True, False):
            U, L, E = hinge(rig, side, arm)[:3]; h = held.get(('h' if arm else 'f') + side[0], np.zeros(n)); some = np.maximum(some, h)
            R = (np.linalg.norm(rig.p(L) - rig.p(U)) + np.linalg.norm(rig.p(E) - rig.p(L))) * 0.99; v = X[:, rig.at[E]] - X[:, rig.at[U]]; flat = np.hypot(v[:, 0], v[:, 2])
            hi = np.where(h > 0.5, np.minimum(hi, np.maximum(0, v[:, 1] + np.sqrt(np.maximum(0, R * R - flat * flat)))), hi)
    d = borne(P[:, 1], 1 + 5 * (1 - some), lo, hi, fps, (most[0] * g, most[1] * g), 2e-7)
    f = borne(P[:, 2], 1 + 2 * (1 - some), np.full(n, -0.15), np.full(n, 0.15), fps, (-4.5 * g, 4.5 * g), 2e-7)
    if max(np.abs(d).max(), np.abs(f).max()) < 0.002: return G, P
    G = G.copy(); P = P.copy(); P[:, 1] += d; P[:, 2] += f
    for side in SIDES:
        for arm in (True, False):
            h = held.get(('h' if arm else 'f') + side[0], np.zeros(n)); e = np.zeros((n, 3)); e[:, 1] = -d * h; e[:, 2] = -f * h; bring(rig, G, side, arm, e)
    return G, P


def clear(rig, G, P, fps, boxes, held, rough=0.0):
    """Hands and feet kept out of the ground and of the rock: raised over it, or drawn back from its face, before they get there."""
    G = G.copy(); n = len(G); w = max(2, int(0.10 * fps)); at = rig.at
    for side in SIDES:
        for arm in (True, False):
            U, L, E, a0, b0, h0 = hinge(rig, side, arm); key = ('h' if arm else 'f') + side[0]; free = 1 - held.get(key, np.zeros(n))
            own = [i for i, nm in enumerate(rig.names) if nm == E or (arm and nm == L) or (nm.startswith(side) and (('Hand' in nm) if arm else ('Toe' in nm)))]
            pick = np.where(np.isin(rig.owner, own))[0]; pick = pick[::max(1, len(pick) // 200)]
            for turn in range(3):
                X = places(rig, G, P); V = np.empty((n, len(pick), 3))
                for i in own:
                    k = np.where(rig.owner[pick] == i)[0]
                    if len(k): V[:, k] = X[:, i][:, None] + np.einsum('tij,kj->tki', G[:, i], rig.V[pick[k]] - rig.Pr[i])
                up = np.maximum(0, 0.004 - V[..., 1].min(1)); d = np.zeros((n, 3)); d[:, 1] = widened(up * free, w)
                for b in boxes:
                    if b['y'][0] > 0.05: continue
                    z0, z1, y1 = b['z'][0], b['z'][1], b['y'][1] - rough
                    inside = (V[..., 2] > z0) & (V[..., 2] < z1) & (V[..., 1] < y1)
                    over = np.where(inside, y1 - V[..., 1], 0).max(1) * free; back = np.where(inside, V[..., 2] - z0, 0).max(1) * free; on = np.where(inside, z1 - V[..., 2], 0).max(1) * free
                    a = None
                    for i in range(n + 1):
                        o = i < n and over[i] > 0.003
                        if o and a is None: a = i
                        if not o and a is not None:
                            s = slice(a, i); m = [over[s].max(), back[s].max() if z0 > -2.5 else 9, on[s].max() if z1 < 2.5 else 9]; q = int(np.argmin(m)); e = np.zeros(n); e[s] = (over, back, on)[q][s]
                            d[:, (1, 2, 2)[q]] += widened(e, w) * (1, -1, 1)[q]; a = None
                if np.abs(d).max() < 0.003: break
                bring(rig, G, side, arm, d)
    return G


def finish(rig, G, P, fps, sets, times, boxes, g=None):
    """What every move goes through at the end."""
    hard, soft = holding(sets, times, 0.04), holding(sets, times)
    if g: G, P = weigh(rig, G, P, fps, boxes, soft, g)
    for _ in range(2): G = clear(rig, tidy(rig, G, P, fps, soft), P, fps, boxes, hard)
    # what still turns faster than a limb can is spread over the moments round it, the whole limb together
    kids = {i: [j for j in range(len(rig.names)) if rig.parent[j] == i] for i in range(len(rig.names))}
    under = lambda i: [i] + [k for j in kids[i] for k in under(j)]                                          # noqa: E731
    for side in SIDES:
        for arm in (True, False):
            U, L, E = hinge(rig, side, arm)[:3]; hold = soft.get(('h' if arm else 'f') + side[0], np.zeros(len(G)))
            for nm in (U, L, E):
                i = rig.at[nm]; new = turned(G[:, i], hold, fps, 1150); D = np.einsum('tij,tkj->tik', new, G[:, i]); hot = np.abs(D - np.eye(3)).max((1, 2)) > 1e-6
                for j in under(i) if nm == E else [i]: G[hot, j] = (D @ G[:, j])[hot]
    # a wrist turns on its forearm no faster than a wrist does
    for side in SIDES:
        U, L, E = (rig.at[x] for x in hinge(rig, side, True)[:3]); hold = soft.get('h' + side[0], np.zeros(len(G)))
        own = np.einsum('tji,tjk->tik', G[:, L], G[:, E]); D = np.einsum('tij,tjk,tlk->til', G[:, L], turned(own, np.minimum(hold, 0.9), fps, 700), G[:, E])
        for j in under(E): G[:, j] = D @ G[:, j]
    # fingers and toes turn on what carries them no faster than they can
    small = [i for i in rig.order if ('Hand' in rig.names[i] and not rig.names[i].endswith('Hand')) or 'Toe' in rig.names[i]]
    own = {i: turned(np.einsum('tji,tjk->tik', G[:, rig.parent[i]], G[:, i]), np.zeros(len(G)), fps, 420) for i in small}
    for i in small: G[:, i] = np.einsum('tij,tjk->tik', G[:, rig.parent[i]], own[i])
    return lifted(rig, G, P, boxes), P


def lifted(rig, G, P, boxes):
    """No foot is left in the ground by what evened it: the leg takes it up by as much."""
    G = G.copy()
    for _ in range(2):
        X = places(rig, G, P)
        for side in SIDES:
            ix = np.where([rig.names[o] in (side + 'Leg', side + 'Foot', side + 'ToeBase') for o in rig.owner])[0]; o = rig.owner[ix]
            v = X[:, o] + np.einsum('tnij,nj->tni', G[:, o], rig.V[ix] - rig.Pr[o]); fl = np.zeros(v.shape[:2])
            for b in boxes:
                # (a thing's top counts only for a foot that is on it, not for one going by its side)
                if b['y'][0] < 0.05: fl = np.where((v[..., 2] > b['z'][0]) & (v[..., 2] < b['z'][1]) & (v[..., 1] > b['y'][1] - 0.10), b['y'][1], fl)
            low = np.maximum(0, (fl - v[..., 1]).max(1) - 0.008)
            if low.max() < 0.004: continue
            e = np.zeros((len(G), 3)); e[:, 1] = np.minimum(0.10, np.maximum(low, gaussian_filter1d(maximum_filter1d(low, 5), 1.5))); bring(rig, G, side, False, e)
    return G
