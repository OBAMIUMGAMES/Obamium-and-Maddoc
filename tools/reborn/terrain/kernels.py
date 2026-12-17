"""
Numba kernels for the offline terrain generator: gradient noise, polyline distance fields,
particle hydraulic erosion, thermal erosion with layered rock hardness.

All kernels are deterministic for a given seed. Arrays are (nz, nx), float32, row = z (south), column = x (east).
Heights in metres, horizontal cell in metres.
"""
import numpy as np
from numba import njit, prange


# ----------------------------------------------------------------------------------------------- noise
@njit(inline='always', cache=True)
def _hash2(ix, iz, seed):
    h = (ix * 374761393 + iz * 668265263 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return h


@njit(inline='always', cache=True)
def _grad(ix, iz, fx, fz, seed):
    a = _hash2(ix, iz, seed) * (6.283185307179586 / 4294967296.0)
    return np.cos(a) * fx + np.sin(a) * fz


@njit(inline='always', cache=True)
def _fade(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


@njit(cache=True)
def perlin(x, z, seed):
    ix = int(np.floor(x))
    iz = int(np.floor(z))
    fx = x - ix
    fz = z - iz
    u = _fade(fx)
    v = _fade(fz)
    n00 = _grad(ix, iz, fx, fz, seed)
    n10 = _grad(ix + 1, iz, fx - 1.0, fz, seed)
    n01 = _grad(ix, iz + 1, fx, fz - 1.0, seed)
    n11 = _grad(ix + 1, iz + 1, fx - 1.0, fz - 1.0, seed)
    return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v   # about -0.7 .. 0.7


@njit(parallel=True, cache=True)
def _fbm(xs, zs, wavelength, octaves, gain, lac, seed, ridged, warp_x, warp_z):
    """fBm over the grid xs (nx) x zs (nz). warp_x / warp_z: (nz, nx) metre offsets added to the sample position
    (domain warp), or arrays of size 1 to skip. ridged: 0 = plain fBm in about [-1, 1], 1 = ridged in [0, 1]."""
    nz = zs.shape[0]
    nx = xs.shape[0]
    out = np.zeros((nz, nx), np.float32)
    use_w = warp_x.shape[0] == nz and warp_x.shape[1] == nx
    for j in prange(nz):
        for i in range(nx):
            px = xs[i]
            pz = zs[j]
            if use_w:
                px += warp_x[j, i]
                pz += warp_z[j, i]
            f = 1.0 / wavelength
            a = 1.0
            s = 0.0
            norm = 0.0
            for o in range(octaves):
                n = perlin(px * f, pz * f, seed + o * 101) * 1.4142
                if ridged == 1:
                    n = 1.0 - abs(n)
                    n = n * n
                s += a * n
                norm += a
                a *= gain
                f *= lac
            out[j, i] = s / norm
    return out


def fbm(xs, zs, wavelength, octaves, gain, lac, seed, ridged, warp_x, warp_z):
    """Python front for _fbm: warp arrays of size 1 mean 'no warp' and are widened to (1, 1)."""
    if warp_x.ndim != 2:
        warp_x = np.zeros((1, 1), np.float32)
        warp_z = np.zeros((1, 1), np.float32)
    return _fbm(xs, zs, float(wavelength), int(octaves), float(gain), float(lac), int(seed), int(ridged),
                warp_x.astype(np.float32), warp_z.astype(np.float32))


# -------------------------------------------------------------------------------- polyline distance field
@njit(parallel=True, cache=True)
def poly_dist(px, pz, xs, zs):
    """For each cell: distance (m) to the polyline (px, pz), arclength (m) of the nearest point, and the side
    (+1 left of travel in a z-south frame, -1 right)."""
    nz = zs.shape[0]
    nx = xs.shape[0]
    n = px.shape[0]
    seg_len = np.zeros(n - 1)
    cum = np.zeros(n)
    for k in range(n - 1):
        seg_len[k] = np.hypot(px[k + 1] - px[k], pz[k + 1] - pz[k])
        cum[k + 1] = cum[k] + seg_len[k]
    dist = np.empty((nz, nx), np.float32)
    along = np.empty((nz, nx), np.float32)
    side = np.empty((nz, nx), np.float32)
    for j in prange(nz):
        for i in range(nx):
            x = xs[i]
            z = zs[j]
            best = 1e18
            ba = 0.0
            bs = 1.0
            for k in range(n - 1):
                ax = px[k]
                az = pz[k]
                dx = px[k + 1] - ax
                dz = pz[k + 1] - az
                L2 = dx * dx + dz * dz
                t = ((x - ax) * dx + (z - az) * dz) / L2 if L2 > 0 else 0.0
                t = min(1.0, max(0.0, t))
                cx = ax + t * dx
                cz = az + t * dz
                d2 = (x - cx) ** 2 + (z - cz) ** 2
                if d2 < best:
                    best = d2
                    ba = cum[k] + t * seg_len[k]
                    cr = dx * (z - az) - dz * (x - ax)
                    bs = 1.0 if cr >= 0 else -1.0
            dist[j, i] = np.sqrt(best)
            along[j, i] = ba
            side[j, i] = bs
    return dist, along, side


# ---------------------------------------------------------------------------- hydraulic erosion (droplets)
@njit(cache=True)
def hydraulic(h, soft, sed_out, cell, n_drops, seed, inertia, cap_k, deposit_k, erode_k, evap, gravity,
              max_life, min_slope, radius, sea_cut):
    """Particle hydraulic erosion. soft (nz, nx) in [0, 1] scales how much a cell may be eroded (0 = locked
    anchors). Deposited sediment is recorded in sed_out. Sediment reaching the sea (h < sea_cut) is lost.
    Slopes are dimensionless (dh / cell) and speed is clamped, so cap_k is the carrying capacity in metres at a
    slope of 1 and the result does not depend on the grid spacing."""
    np.random.seed(seed)
    nz, nx = h.shape
    r = int(radius)
    bw = np.zeros((2 * r + 1, 2 * r + 1), np.float32)
    ws = 0.0
    for a in range(-r, r + 1):
        for b in range(-r, r + 1):
            d = np.sqrt(a * a + b * b)
            if d < radius:
                bw[a + r, b + r] = radius - d
                ws += radius - d
    bw /= ws
    done = 0
    tries = 0
    while done < n_drops and tries < n_drops * 6:
        tries += 1
        px = np.random.random() * (nx - 2 * r - 3) + r + 1
        pz = np.random.random() * (nz - 2 * r - 3) + r + 1
        ix = int(px)
        iz = int(pz)
        if h[iz, ix] < 1.0:
            continue
        done += 1
        dx = 0.0
        dz = 0.0
        speed = 1.0
        water = 1.0
        sed = 0.0
        for life in range(max_life):
            ix = int(px)
            iz = int(pz)
            fx = px - ix
            fz = pz - iz
            h00 = h[iz, ix]
            h10 = h[iz, ix + 1]
            h01 = h[iz + 1, ix]
            h11 = h[iz + 1, ix + 1]
            gx = (h10 - h00) * (1 - fz) + (h11 - h01) * fz
            gz = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
            hold = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz
            dx = dx * inertia - gx * (1 - inertia)
            dz = dz * inertia - gz * (1 - inertia)
            ln = np.sqrt(dx * dx + dz * dz)
            if ln < 1e-9:
                ang = np.random.random() * 6.283185307
                dx = np.cos(ang)
                dz = np.sin(ang)
            else:
                dx /= ln
                dz /= ln
            nxp = px + dx
            nzp = pz + dz
            if nxp < r + 1 or nxp >= nx - r - 2 or nzp < r + 1 or nzp >= nz - r - 2:
                break
            jx = int(nxp)
            jz = int(nzp)
            gx2 = nxp - jx
            gz2 = nzp - jz
            hnew = (h[jz, jx] * (1 - gx2) * (1 - gz2) + h[jz, jx + 1] * gx2 * (1 - gz2)
                    + h[jz + 1, jx] * (1 - gx2) * gz2 + h[jz + 1, jx + 1] * gx2 * gz2)
            dh = hnew - hold
            if hnew < sea_cut:
                break
            cap = max(-dh / cell, min_slope) * speed * water * cap_k
            if sed > cap or dh > 0:
                amt = min(dh, sed) if dh > 0 else (sed - cap) * deposit_k
                sed -= amt
                h[iz, ix] += amt * (1 - fx) * (1 - fz)
                h[iz, ix + 1] += amt * fx * (1 - fz)
                h[iz + 1, ix] += amt * (1 - fx) * fz
                h[iz + 1, ix + 1] += amt * fx * fz
                sed_out[iz, ix] += amt
            else:
                amt = min((cap - sed) * erode_k, -dh)
                for a in range(-r, r + 1):
                    for b in range(-r, r + 1):
                        w = bw[a + r, b + r]
                        if w > 0:
                            cz = iz + a
                            cx = ix + b
                            take = amt * w * soft[cz, cx]
                            h[cz, cx] -= take
                            sed += take
            speed = min(3.0, np.sqrt(max(0.0, speed * speed - (dh / cell) * gravity)))
            water *= (1 - evap)
            px = nxp
            pz = nzp
            if water < 0.02:
                break
    return done


# ------------------------------------------------------------------------------------------- thermal erosion
@njit(cache=True)
def thermal(h, talus, cell, iters, rate, sea_cut):
    """Thermal erosion (talus slides). talus (nz, nx): the steepest stable slope (rise/run) of each cell: a hard
    layer holds a cliff, a soft one slumps to a scree slope, so layered rock weathers into benches and faces."""
    nz, nx = h.shape
    d8 = 1.41421356 * cell
    for it in range(iters):
        for j in range(1, nz - 1):
            for i in range(1, nx - 1):
                hc = h[j, i]
                if hc < sea_cut:
                    continue
                tc = talus[j, i]
                # find steepest unstable downhill neighbour
                best = 0.0
                bj = 0
                bi = 0
                for a in range(-1, 2):
                    for b in range(-1, 2):
                        if a == 0 and b == 0:
                            continue
                        dist = cell if (a == 0 or b == 0) else d8
                        s = (hc - h[j + a, i + b]) / dist - tc
                        if s > best:
                            best = s
                            bj = a
                            bi = b
                if best > 0:
                    dist = cell if (bj == 0 or bi == 0) else d8
                    move = 0.5 * best * dist * rate
                    h[j, i] -= move
                    h[j + bj, i + bi] += move


@njit(parallel=True, cache=True)
def slope_deg(h, cell):
    nz, nx = h.shape
    out = np.zeros((nz, nx), np.float32)
    for j in prange(1, nz - 1):
        for i in range(1, nx - 1):
            gx = (h[j, i + 1] - h[j, i - 1]) / (2 * cell)
            gz = (h[j + 1, i] - h[j - 1, i]) / (2 * cell)
            out[j, i] = np.degrees(np.arctan(np.sqrt(gx * gx + gz * gz)))
    return out


# --------------------------------------------------------------------------------------------- flow routing
@njit(cache=True)
def flow_accumulation(h, cell):
    """D8 flow accumulation (upslope cell count x cell area, in m2) on a depression-filled copy by iterative
    sorting of heights; sea cells terminate flow. Returns accumulation in m2."""
    nz, nx = h.shape
    n = nz * nx
    flat = h.ravel()
    order = np.argsort(-flat)      # high to low
    acc = np.ones(n, np.float32) * cell * cell
    for k in range(n):
        idx = order[k]
        j = idx // nx
        i = idx - j * nx
        if j == 0 or i == 0 or j == nz - 1 or i == nx - 1:
            continue
        hc = flat[idx]
        if hc < 0.0:
            continue
        best = 0.0
        bidx = -1
        for a in range(-1, 2):
            for b in range(-1, 2):
                if a == 0 and b == 0:
                    continue
                dist = 1.0 if (a == 0 or b == 0) else 1.41421356
                s = (hc - flat[(j + a) * nx + (i + b)]) / dist
                if s > best:
                    best = s
                    bidx = (j + a) * nx + (i + b)
        if bidx >= 0:
            acc[bidx] += acc[idx]
    return acc.reshape(nz, nx)
