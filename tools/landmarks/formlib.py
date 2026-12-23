"""Smooth steps, soft noise and broken planes over arrays: what the canyon walls and glaciers are shaped with (ko_ice.py, po_cliff.py)."""
import numpy as np


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def vnoise(x, y, seed):
    """Smooth noise -1..1 over a plane."""
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - i, y - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def r(a, b):
        q = np.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
        return (q - np.floor(q)) * 2 - 1
    return (r(i, j) * (1 - fx) + r(i + 1, j) * fx) * (1 - fy) + (r(i, j + 1) * (1 - fx) + r(i + 1, j + 1) * fx) * fy


def planes(x, y, seed, slope=0.5):
    """Broken faces: the plane of the nearest of scattered points, each tilted its own way (m, for cells of 1)."""
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    best, out = np.full(np.shape(x), 1e9), np.zeros(np.shape(x))
    r = lambda a, b, k: (lambda q: q - np.floor(q))(np.sin(a * 127.1 + b * 311.7 + (seed + k) * 74.7) * 43758.5453)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            a, b = i + di, j + dj
            px, py = a + 0.15 + 0.7 * r(a, b, 1), b + 0.15 + 0.7 * r(a, b, 2)
            d = (x - px) ** 2 + (y - py) ** 2
            v = (x - px) * (r(a, b, 3) - 0.5) * 2 * slope + (y - py) * (r(a, b, 4) - 0.5) * 2 * slope + (r(a, b, 5) - 0.5) * 0.5
            out = np.where(d < best, v, out)
            best = np.minimum(best, d)
    return out
