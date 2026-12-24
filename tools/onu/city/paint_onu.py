"""Onu-Koro's pictures, painted: wet flowstone, trodden earth, clay smoothed by hand, dressed stone. python3 paint_onu.py <out> [kinds]"""
import sys; sys.path.insert(0, sys.path[0] + '/../../landmarks')
from ko_masonry import *
from ko_masonry import N, T
import numpy as np; from scipy import ndimage as ndi; from PIL import Image
OUT = sys.argv[1]; INK, UMB, BROWN, TAN, SAND, BLUE = rgb('2a211f'), rgb('4b3a33'), rgb('715a4c'), rgb('95796386'[:6]), rgb('b9a088'), rgb('6d7486')
def rock():
    """Rock the water has run down for ages: soft upright folds, beds bellied one over the next, a wet streak, pale lime on the lips."""
    y, x = np.mgrid[0:N, 0:N] / N; a, b = torus(201, 2, 3, 3), torus(202, 5, 6, 3); fold = np.zeros((N, N))
    for i, (f, w) in enumerate(((3, 1.), (7, .6), (13, .35))): fold += w * np.sin(2 * np.pi * (f * x + .22 * torus(203 + i, 2, 1.6, 3)) + i)
    fold /= fold.std(); bed = np.sin(2 * np.pi * (y * 3 + .16 * torus(208, 2, 2, 3))); bed2 = np.sin(2 * np.pi * (y * 9 + .3 * torus(209, 2, 3, 3)))
    q = np.clip(.50 + .17 * fold + .10 * bed + .05 * bed2 + .10 * a + .05 * b, 0, 1); c = lerp(lerp(UMB, BROWN, np.clip(q / .5, 0, 1)), TAN, np.clip((q - .5) / .42, 0, 1)); c = lerp(c, SAND, .42 * smooth(.72, .95, q)); c = lerp(c, BLUE, .22 * smooth(.2, 1.8, torus(210, 2, 2, 3)))
    s = ndi.gaussian_filter1d(np.random.default_rng(211).normal(size=(N, N)), N / 9, axis=0, mode='wrap'); s = ndi.gaussian_filter1d(s, 5, axis=1, mode='wrap'); s /= s.std(); c = lerp(c, INK, .26 * smooth(.7, 2., s)); c = lerp(c, SAND, .16 * smooth(.9, 2., -s)); c = lerp(c, INK, .35 * strokes(212, 8, .22, .0022, angle=1.4, spread=.35, bend=.4))
    return brush(c, 8), .040 * fold + .022 * bed + .010 * bed2 + .012 * b + .004 * s, np.ones((N, N)), np.full((N, N), .8)
def earth():
    """Trodden earth: broad damp patches, a few flat stones and pebbles in it."""
    a, b, d1 = torus(221, 2, 3, 3), torus(222, 6, 6, 3), torus(223, 16, 10, 2); c = lerp(rgb('4a3931'), rgb('80685a'), np.clip(.5 + .20 * a + .13 * b + .05 * d1, 0, 1)); d, who = cells(224, 19, 1.0, .006); r = np.random.default_rng(225); k = who.max() + 1; on = (r.random(k) < .10)[who]; size = r.uniform(.28, .46, k)[who]; peb = on * smooth(size, size + .10, d); c = lerp(c, lerp(rgb('8d7a6c'), rgb('b3a08e'), r.random(k)[who]), .7 * peb)
    st, ws = cells(226, 6, 1.0, .02); f = (np.random.default_rng(227).random(ws.max() + 1) < .12)[ws] * smooth(.26, .34, st); c = lerp(c, rgb('8a776a'), .55 * f); ck = strokes(228, 12, .10, .0018, bend=.7); c = lerp(c, rgb('2f2521'), .45 * ck)
    return brush(c, 7), .012 * a + .010 * b + .003 * d1 + .020 * peb + .010 * f - .010 * ck, np.ones((N, N)), np.full((N, N), .95)
def clay():
    """Clay laid by hand and rubbed smooth: the sweep of a palm, soft clouds, a fine crack, specks of grit."""
    a, b = torus(231, 2, 2.6, 3), torus(232, 7, 6, 3); sw = torus(233, 3, 2.2, 3); y, x = np.mgrid[0:N, 0:N] / N; palm = np.sin(2 * np.pi * (y * 4 + .5 * sw)) * smooth(-.3, 1.2, torus(234, 3, 2, 2)) * .5; c = lerp(rgb('5c493c'), rgb('87705d'), np.clip(.48 + .15 * a + .08 * b + .10 * palm, 0, 1)); c = lerp(c, rgb('a08a74'), .22 * smooth(.8, 2, a + .5 * b))
    d, who = cells(235, 30, 1, .004); g = (np.random.default_rng(236).random(who.max() + 1) < .09)[who] * smooth(.36, .5, d); c = lerp(c, rgb('3a2d25'), .6 * g); ck = strokes(237, 9, .14, .0016, bend=.7); c = lerp(c, rgb('33261d'), .5 * ck)
    return brush(c, 7), .010 * a + .005 * b + .007 * palm - .012 * g - .010 * ck, np.ones((N, N)), np.full((N, N), .85)
def slab():
    a, b = torus(241, 3, 3, 3), torus(242, 9, 6, 3); c = lerp(rgb('8d7a6a'), rgb('c4b09a'), np.clip(.5 + .22 * a + .10 * b, 0, 1)); d, who = cells(243, 14, 1, .004); p = (np.random.default_rng(244).random(who.max() + 1) < .10)[who] * smooth(.4, .5, d); c = lerp(c, rgb('5d4c40'), .5 * p); ck = strokes(245, 12, .14, .0020); c = lerp(c, rgb('4a3b32'), .4 * ck)
    return brush(c, 7), .010 * a + .005 * b - .018 * p - .008 * ck, np.ones((N, N)), np.full((N, N), .88)
if __name__ == '__main__':
    for k in (sys.argv[2].split(',') if len(sys.argv) > 2 else ('rock', 'earth', 'clay', 'slab')):
        c, H, ao, ro = globals()[k](); m = c.mean((0, 1)); print(k, 'mean', m.round(3)); im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); im.save(f'{OUT}/{k}.jpg', quality=88)
        gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * N / 8, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * N / 8; nn = np.stack([-gx, gy, np.ones_like(H)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); Image.fromarray(((nn * .5 + .5) * 255).astype(np.uint8)).save(f'{OUT}/{k}_n.jpg', quality=88)
