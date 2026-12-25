"""What is shown and tested: every move with the obstacles it is fitted to (sizes in the fighter's own heights)."""


def short(w):
    small, big = w == 'tonua', w == 'dreadnought'
    return [('Narrow fence', dict(kind='hurdle', h=0.28 if not big else 0.24, d=0.06)),
            ('Low wall', dict(kind='step' if big else 'speed', h=0.40 if not big else 0.36, d=0.16 if not big else 0.20, **({'spin': 360} if small else {}))),
            ('Low rock', dict(kind='speed' if small else 'step', h=0.33, d=0.36, rough=0.03))]


def wide(w):
    if w == 'dreadnought': return [('Wide rock', dict(kind='over', h=0.36, d=0.62, rough=0.03)), ('Wide boulder', dict(kind='over', h=0.42, d=1.0, rough=0.03))]
    return [('Wide rock', dict(h=0.36, d=0.68, rough=0.03)), ('Wide boulder', dict(h=0.44, d=0.98, rough=0.03, flip=w == 'tonua'))]


def slide_(w): return [('Under a trunk', dict(dist=1.45, beam=0.50 if w != 'dreadnought' else 0.56)), ('Open ground', dict(dist=2.1 if w != 'dreadnought' else 1.7))]


def vslide(w): return [('Rock, then a gap', dict(h=0.34, d=0.60, dist=1.35, beam=0.50 if w != 'dreadnought' else 0.56)), ('Wide rock', dict(h=0.40, d=0.85, dist=1.6))]


def up(w): return [('Chest height', dict(h=0.72, rough=0.02)), ('Head height', dict(h=1.0, rough=0.03))]


def climbs(w): return [('One step', dict(h=1.28 if w != 'dreadnought' else 1.12)), ('Two holds', dict(h=2.1 if w != 'dreadnought' else 1.85)), ('Tall face', dict(h=2.9 if w != 'dreadnought' else 2.4))]


def ledges(w): return [('Just out of reach', dict(h=1.32 if w != 'dreadnought' else 1.10)), ('High ledge', dict(h=1.62 if w != 'dreadnought' else 1.30))]


def downs(w): return [('Low ledge', dict(h=1.35)), ('High ledge', dict(h=2.0 if w != 'dreadnought' else 1.75))]


def dives(w): return [('From a ledge', dict(h=0.75 if w != 'dreadnought' else 0.6)), ('Off a wall', dict(off='wall'))]


def falls(w): return [('Small drop', dict(drop=0.40, speed=0.9)), ('Straight down', dict(drop=1.15 if w != 'dreadnought' else 0.95, speed=0.12 if w != 'dreadnought' else 0.35)), ('High and fast', dict(drop=1.7 if w != 'dreadnought' else 1.25, speed=1.0))] + ([('Rolling instead', dict(drop=1.25, speed=1.0, roll=True))] if w == 'dreadnought' else [])



TALL = dict(tonua=1.75, tahu=3.0, toaku=3.6, dreadnought=5.2)


def choose(w, h, d=9.0, rough=0.03):
    """The move this fighter answers an obstacle with (its height and depth in metres): the rule the game is to use."""
    H = TALL[w]
    h, d = h / H, d / H
    big, small = w == 'dreadnought', w == 'tonua'
    if h <= 0.30 and d <= 0.32: return dict(fn='short_vault', kind='hurdle', h=h, d=d, rough=rough)
    if h <= 0.50 and d <= 1.15:
        if big: return dict(fn='short_vault', kind='step', h=h, d=d, rough=rough) if d <= 0.5 else dict(fn='wide_vault', kind='over', h=h, d=d, rough=rough)
        if d <= 0.26 or (small and d <= 0.4): return dict(fn='short_vault', kind='speed', h=h, d=d, rough=rough)
        if d <= 0.52: return dict(fn='short_vault', kind='step', h=h, d=d, rough=rough)
        return dict(fn='wide_vault', h=h, d=d, rough=rough)
    if h <= 1.05: return dict(fn='mantle', h=h, rough=rough)
    if h <= (1.35 if big else 1.65): return dict(fn='ledge_ascent', h=h, rough=rough)
    return dict(fn='wall_climb', h=h, rough=rough)


def same(w): return [('Boulder 0.85 m high, 1.5 m wide', choose(w, 0.85, 1.5)), ('Wall 2.5 m high', choose(w, 2.5)), ('Cliff 4.4 m high', choose(w, 4.4))]


CATALOGUE = [
    ('short_vault', 'Short vault', short),
    ('wide_vault', 'Long vault', wide),
    ('vault_slide', 'Vault into slide', vslide),
    ('mantle', 'Mantle', up),
    ('wall_climb', 'Wall climb', climbs),
    ('ledge_ascent', 'Ledge ascent', ledges),
    ('ledge_descent', 'Ledge descent', downs),
    ('ground_slide', 'Ground slide', slide_),
    ('wall_dive', 'Wall dive', dives),
    ('landing', 'Landing', falls),
    ('same', 'Same rock, four bodies', same),
]
