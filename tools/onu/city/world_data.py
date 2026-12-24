"""The underworld's data for the game (the files of the world `onu`): world_data.py <out dir>"""
import sys, os, json, shutil, numpy as np
import under_plan as U, onu_plan as L
OUT = sys.argv[1]; W = np.load('x/walk.npz'); FL, RF = W['floor'], W['roof']; X0, Y0 = float(W['x0']), float(W['y0']); nL, nyf, nxf = FL.shape; ny, nx = (nyf - 1) // 2 + 1, (nxf - 1) // 2 + 1; STEP = .01; ROCK = 120.
open_ = ~np.isnan(FL); lowest = np.nanmin(np.where(open_, FL, np.inf), 0); fmin = float(np.floor(lowest[np.isfinite(lowest)].min() - 1)); many = open_.sum(0) > 1; one = open_.any(0) & ~many
q8 = lambda a: np.round((a - fmin) / STEP).astype(np.int64); val = np.nanmax(np.where(open_, FL, -np.inf), 0); fq = np.where(one, q8(np.where(one, val, 0)), np.where(many, 65534, 65535)); assert fq[one].max() < 65534
np.flipud(fq).astype('<u2').tofile(f'{OUT}/floor.bin')
# where floors lie over one another: every one of them (first the one people mean when they say nothing of the height): place, floor, roof
rec = []
for j, i in zip(*np.nonzero(many)): rec += [((nyf - 1 - j) * nxf + i, l, FL[l, j, i], RF[l, j, i]) for l in range(nL) if open_[l, j, i]]
rec.sort(key=lambda r: r[:2]); r = np.array([a[0] for a in rec], np.uint32); f = np.array([[a[2], a[3]] for a in rec]); open(f'{OUT}/layers.bin', 'wb').write(np.uint32(len(r)).tobytes() + r.astype('<u4').tobytes() + q8(f[:, 0]).astype('<u2').tobytes() + np.clip(q8(f[:, 1]), 0, 65535).astype('<u2').tobytes())
# the camera's hollows, each metre
cc = W['cc'].astype(np.int64); rr = (ny - 1 - cc // nx) * nx + cc % nx; o = np.lexsort((W['cf'], rr)); rr = rr[o]; open(f'{OUT}/roof.bin', 'wb').write(np.uint32(len(rr)).tobytes() + rr.astype('<u4').tobytes() + np.clip(q8(W['cf'][o]), 0, 65535).astype('<u2').tobytes() + np.clip(q8(W['cr'][o]), 0, 65535).astype('<u2').tobytes())
# the height field, each metre: under the lowest floor
from scipy import ndimage as ndi
lo = ndi.minimum_filter(np.where(np.isfinite(lowest), lowest, 1e6), 3)[::2, ::2]; sol = lo > 1e5; ix = ndi.distance_transform_edt(sol, return_distances=False, return_indices=True); field = np.flipud(lo[tuple(ix)]) - .25; hmin = float(np.floor(field.min() - 1)); h = np.round((field - hmin) / STEP).astype(np.int64); assert h.max() < 65536
(np.diff(np.concatenate([np.zeros((ny, 1), np.int64), h], 1), axis=1) & 0xffff).astype('<u2').tofile(f'{OUT}/height.bin')
wt, lv = np.flipud(W['water']), np.flipud(W['lava']); fl = np.where(~np.isnan(lv), 2, np.where(~np.isnan(wt), 1, 0)); fl.astype(np.uint8).tofile(f'{OUT}/fluid.bin'); np.where(fl > 0, np.round((np.nan_to_num(np.where(fl == 2, lv, wt)) - hmin) / STEP), 0).astype('<u2').tofile(f'{OUT}/fluidh.bin'); np.zeros((ny, nx), np.uint8).tofile(f'{OUT}/mat.bin')
rc = 8.; rnx, rnz = int(np.ceil((nx - 1) / rc)) + 1, int(np.ceil((ny - 1) / rc)) + 1; np.full((rnz, rnx), 255, np.uint8).tofile(f'{OUT}/regions.bin')
g = lambda p: [round(float(p[0]), 3), round(-float(p[1]), 3)]; NAME = dict(po='THE PO-WAHI TUNNEL', ta='THE TA-WAHI TUNNEL', le='THE LE-WAHI TUNNEL', ko='THE KO-WAHI TUNNEL', papa_nihu='THE PAPA NIHU TUNNEL'); mouths = []
geo = json.load(open('out/geo.json'))
LIFT = dict(cage=geo['lift']['cage'], hook=8.74, wheel=12.62, stops=[.06, -8.86, -19.86, -30.86, -41.86], names=['THE RIM', 'FIRST GALLERY', 'SECOND GALLERY', 'THIRD GALLERY', 'THE DEEP FLOOR'], eye=g(U.MINE))
CRABS = [[x, round(z, 3), -y, round(a, 3), k] for x, y, z, a, k in json.load(open('places.json'))['crabs']]
for w, (key, to) in U.MOUTHS.items():
    P = np.array(U.WAYS[w][0]); d = P[-1, :2] - P[-2, :2]; d /= np.linalg.norm(d); at = P[-1, :2] - d * U.MOUTH_IN; y = float(U.ground(*at)); a = at - d * 7
    mouths.append(dict(id=key, to=to, name=NAME[to], at=g(at) + [round(y, 3)], y=round(y, 3), out=[round(float(d[0]), 4), round(-float(d[1]), 4)], arrive=g(a), facing=round(float(np.arctan2(-d[0], d[1])), 4), leave=2.5))
C, M = U.CRYPT, U.MINE; mk = next((p for p in L.__dict__.get('PLACES', []) if 'market' in str(p)), None)
PLACES = [('onu_koro', 'Onu-Koro', (0, 0), 88), ('whenua_hall', "Whenua's Hall", (0, -62), 24), ('onu_park', 'The Park Cavern', (0, 99), 37), ('ussalry', 'The Ussalry', (-121, 11), 33), ('onu_mine', 'The Great Mine', M, 40), ('sundial', 'The Sundial Crypt', C, 14), ('lava_pump', 'The Lightstone Mine', (112, 47), 20), ('cavern_of_light', 'The Cavern of Light', (116, 93), 21), ('kofo_nests', 'The Kofo-Jaga Nests', (-116, 74), 17), ('ko_bridge', 'The Bridge of the Ko-Wahi Way', (-146.5, -39), 15), ('le_highway', 'The Le-Koro Highway', (7, -148), 22), ('ta_fork', 'The Fork of the Ways', (94, 9.5), 11),
          ('wild_warren', 'The Warren', (-62, 222), 26), ('wild_grotto', 'The Pale Grotto', (-230, -127), 25), ('wild_drowned', 'The Drowned Cavern', (-54, -238), 26), ('wild_cinder', 'The Cinder Cavern', (222, 84), 25)]
S = np.load('w_light.npz', allow_pickle=True); src = S['src']; print('src', src.dtype, src.shape, src[:2]); KC = dict(stone=[1., .78, .45], eye=[1., .6, .28], great=[.95, .85, .6], lava=[1., .38, .10], fungus=[.35, .8, .75])
geo = json.load(open('out/geo.json')); json.dump(None, open('/dev/null', 'w'))
KIND = ('eye', 'stone', 'fire', 'lava', 'fungus', 'great'); POW = dict(eye=(5., 11), stone=(5., 12), fire=(6., 12), lava=(9., 16), fungus=(2.5, 9), great=(9., 18)); lights = []
for x, y, z, k, r, gg, b, n in src: pw, rc_ = POW[KIND[int(n)]]; lights.append(dict(at=[round(x, 2), round(z, 2), round(-y, 2)], colour=[round(r, 2), round(gg, 2), round(b, 2)], power=round(pw * min(1.4, max(.5, k)), 2), reach=rc_))
fgrid = lambda n, m, c: dict(nx=n, nz=m, x0=X0, z0=-(Y0 + (m - 1) * c), cell=c)
meta = dict(name='ONU-KORO', id='onu', grid=fgrid(nx, ny, 1.), height=dict(min=hmin, step=STEP), regions=dict(order=['onu'], names=dict(onu='Onu-Wahi'), cell=rc, nx=rnx, nz=rnz), materials=[dict(name='cave rock')],
            landmarks=[dict(id=i, name=n, kind='place', region='onu', at=g(a), reach=r) for i, n, a, r in PLACES] + [dict(id=m['id'], name=m['name'], kind='tunnel', region='onu', at=m['arrive'], reach=14) for m in mouths],
            underground=dict(rock=ROCK, floor=dict(**fgrid(nxf, nyf, H := .5), min=fmin, step=STEP, rock=65535, many=65534), roof=dict(**fgrid(nx, ny, 1.), min=fmin, step=STEP), max=geo['max'], lights=lights, mouths=mouths, start='po_mouth', lift=LIFT, crabs=CRABS, geo=dict(cell=geo['cell'], stats=geo['stats'], materials=geo['materials'], primitives=geo['primitives'])))
json.dump(meta, open(f'{OUT}/onu.json', 'w'), separators=(',', ':')); shutil.copyfile('out/geo.bin', f'{OUT}/geo.bin')
print({f: os.path.getsize(f'{OUT}/{f}') for f in sorted(os.listdir(OUT)) if os.path.isfile(f'{OUT}/{f}')}, 'many', int(many.sum()), [(m['id'], m['at'], m['facing']) for m in mouths])
