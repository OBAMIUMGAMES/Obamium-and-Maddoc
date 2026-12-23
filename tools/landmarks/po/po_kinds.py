"""The huts, as domes: x, y, z0 of the foot, half widths, height, lean of the top, the shoulder's fullness; what is cut in each.
Ta-Koro's measures: large 8.5 x 9.3 x 6.7, small 6.3 x 7.0 x 5.4, tall 7.7 x 8.4 x 10.1, the Turaga's 18.5 x 11.1 x 9.6."""
def dome(x, y, kind='large', z=0.0, lean=(0, 0), door=None, eyes=(), slits=(), k=1.0, dw=None, H=None):
    a, b, h, w, dh = dict(large=(4.25, 4.55, 6.7, 1.7, 2.7), small=(3.15, 3.4, 5.4, 1.45, 2.35), tall=(3.85, 4.1, 10.1, 1.7, 2.7), low=(3.3, 3.5, 3.9, 1.45, 2.2), great=(5.0, 5.2, 9.6, 2.3, 3.5), side=(3.4, 3.7, 6.2, 1.45, 2.35))[kind]
    return dict(x=x, y=y, z=z, a=a * k, b=b * k, H=(H or h * k), lean=lean, door=door, eyes=eyes, slits=slits, dw=dw or w, dh=dh, kind=kind)
D = dome
KINDS = {
    'one':   [D(0, 0, 'large', lean=(.2, -.5), door=90, eyes=((28, .62),), slits=((28, .34), (200, .40)))],
    'small': [D(0, 0, 'small', lean=(-.2, -.4), door=90, eyes=((150, .60),), slits=((25, .45),))],
    'low':   [D(0, 0, 'low', lean=(.3, -.2), door=90, eyes=((40, .60), (215, .6)))],
    'tall':  [D(0, 0, 'tall', lean=(.3, -.7), door=90, eyes=((60, .56), (190, .60)), slits=((60, .36), (150, .45)))],
    'pair':  [D(-2.2, 0, 'large', lean=(-.3, -.5), door=96, eyes=((140, .62),), slits=((140, .36),)),
              D(4.1, .9, 'small', lean=(.5, -.2), door=62, eyes=((105, .66),), slits=((20, .42),))],
    'three': [D(-3.6, .8, 'large', lean=(-.6, -.3), door=100, eyes=((150, .60),), slits=((150, .36),)),
              D(2.6, -3.0, 'tall', lean=(.2, -.8), eyes=((75, .70),), slits=((75, .55), (330, .5))),
              D(4.8, 2.6, 'small', lean=(.5, .2), door=70, eyes=((115, .64),), slits=((15, .42),))],
    'four':  [D(-4.6, 1.4, 'large', lean=(-.6, 0), door=104, eyes=((158, .60),), slits=((158, .36),)),
              D(4.3, .4, 'large', lean=(.5, -.2), door=80, eyes=((36, .62),), slits=((36, .37),)),
              D(-.4, -4.6, 'tall', lean=(0, -.8), eyes=((92, .74),), slits=((92, .60), (240, .4))),
              D(-7.6, -4.6, 'small', lean=(-.4, -.3), door=170, eyes=((215, .62),))],
    'five':  [D(-5.6, 1.9, 'large', lean=(-.7, .1), door=108, eyes=((160, .60),), slits=((160, .36),)),
              D(1.6, 2.9, 'small', lean=(.1, .4), door=90, eyes=((40, .66),)),
              D(-1.2, -3.4, 'tall', lean=(-.2, -.6), eyes=((105, .72),), slits=((105, .58), (250, .42))),
              D(6.4, -.7, 'large', lean=(.6, -.1), door=50, eyes=((82, .64),), slits=((82, .40),)),
              D(4.3, -6.3, 'large', z=2.6, lean=(.3, -.5), eyes=((60, .70),), slits=((60, .50), (300, .4)))],
    'pile':  [D(-7.4, 2.6, 'large', lean=(-.8, .2), door=112, eyes=((62, .64),), slits=((62, .40),)),      # the 2000 drawing's: one on another, up the rock behind
              D(.2, 3.6, 'large', lean=(0, .4), door=86, eyes=((130, .64), (40, .64)), slits=((130, .42),)),
              D(7.2, 2.2, 'small', lean=(.6, .2), door=66, eyes=((20, .62),), slits=((110, .5),)),
              D(-4.0, -3.6, 'tall', lean=(-.3, -.5), eyes=((100, .74),), slits=((100, .60), (190, .5))),
              D(4.0, -3.0, 'large', z=3.6, lean=(.2, -.3), eyes=((85, .62),), slits=((85, .42),)),
              D(1.0, -7.4, 'large', z=7.0, lean=(0, -.4), eyes=((92, .60),), slits=((92, .38), (10, .45))),
              D(9.6, -4.4, 'large', lean=(.7, -.2), eyes=((30, .6),), slits=((30, .36),)),
              D(-10.2, -3.0, 'small', lean=(-.5, 0), eyes=((130, .64),))],
    'row':   [D(-6.8, 0, 'tall', lean=(-.4, -.4), door=95, eyes=((60, .60),), slits=((130, .42), (60, .44))),
              D(-.6, .5, 'large', lean=(0, -.2), door=88, eyes=((128, .66),), slits=((52, .46),)),
              D(5.4, .9, 'small', lean=(.4, 0), door=84, eyes=((40, .62),), slits=((40, .38),)),
              D(10.0, .8, 'low', lean=(.4, 0), eyes=((70, .60),))],
    'onewa': [D(0, 0, 'great', lean=(0, -.7), door=90, eyes=((38, .50), (142, .50)), slits=((38, .30), (142, .30), (270, .4))),
              D(-5.85, -.9, 'side', lean=(-.5, 0), eyes=((118, .64),), slits=((118, .40), (190, .4))),
              D(5.85, -.9, 'side', lean=(.5, 0), eyes=((62, .64),), slits=((62, .40), (350, .4)))],
}

# ---- what is cut in each dome (side, height, kind of opening): a face here and there, mostly not
WIN = {
 'one': [[(28, .60, 'odd'), (200, .42, 'slits')]], 'small': [[(150, .56, 'one'), (25, .50, 'slits2')]], 'low': [[(40, .56, 'row'), (215, .55, 'one')]], 'tall': [[(60, .62, 'stack'), (190, .55, 'arch'), (130, .36, 'slits')]],
 'pair': [[(140, .52, 'arch'), (200, .45, 'one')], [(105, .62, 'one'), (20, .45, 'slits2')]],
 'three': [[(150, .60, 'eyes'), (150, .36, 'slits')], [(75, .72, 'one'), (330, .5, 'slot'), (110, .55, 'slits2')], [(115, .58, 'odd'), (15, .45, 'one')]],
 'four': [[(158, .50, 'row')], [(36, .55, 'arch'), (120, .66, 'one')], [(80, .72, 'odd'), (130, .52, 'arch'), (240, .4, 'one')], [(215, .55, 'slits2')]],
 'five': [[(160, .56, 'odd')], [(40, .60, 'slits2')], [(105, .74, 'stack'), (250, .42, 'slits')], [(82, .60, 'one'), (10, .5, 'arch')], [(60, .66, 'row'), (300, .4, 'slits'), (120, .6, 'one')]],
 'pile': [[(62, .58, 'arch')], [(130, .56, 'slits'), (40, .62, 'one')], [(20, .56, 'row')], [(100, .76, 'one'), (190, .5, 'slits2')], [(80, .56, 'arch'), (128, .60, 'slits2')], [(92, .58, 'odd'), (10, .45, 'slits2')], [(30, .55, 'one')], [(130, .56, 'stack')]],
 'row': [[(60, .60, 'stack'), (130, .42, 'slits')], [(128, .60, 'one'), (52, .50, 'slits2')], [(40, .58, 'arch')], [(70, .52, 'row')]],
 'onewa': [[(38, .50, 'eyes'), (142, .50, 'eyes'), (38, .30, 'slits'), (142, .30, 'slits'), (270, .4, 'arch')], [(118, .56, 'arch'), (190, .4, 'one')], [(62, .56, 'arch'), (350, .4, 'slits2')]]}
for k, L in KINDS.items():
    for q, w in zip(L, WIN[k]): q['win'] = w
# ---- the same clusters the other way round, cut otherwise
W2 = {'one': [[(60, .50, 'arch'), (180, .60, 'one')]], 'pair': [[(40, .60, 'stack'), (320, .45, 'slits2')], [(75, .55, 'row'), (160, .5, 'one')]], 'three': [[(30, .52, 'slot')], [(105, .72, 'odd'), (210, .5, 'slits')], [(65, .60, 'one'), (165, .45, 'slits2')]],
      'four': [[(22, .60, 'one'), (300, .5, 'slits2')], [(144, .52, 'slits')], [(88, .72, 'row'), (300, .4, 'arch')], [(-35, .55, 'one')]], 'five': [[(20, .50, 'arch')], [(140, .60, 'one')], [(75, .72, 'one'), (120, .50, 'slits2'), (290, .42, 'slot')], [(98, .58, 'slits2'), (170, .5, 'one')], [(120, .64, 'one'), (240, .4, 'row')]], 'pile': [[(118, .56, 'slits2')], [(50, .58, 'arch'), (140, .6, 'one')], [(160, .5, 'slits')], [(80, .74, 'stack')], [(70, .60, 'arch'), (128, .45, 'one')], [(88, .60, 'row'), (170, .45, 'slits2')], [(150, .55, 'slot')], [(50, .56, 'odd')]], 'row': [[(120, .64, 'one'), (50, .42, 'slot')], [(52, .55, 'row')], [(140, .55, 'slits2')], [(110, .52, 'one')]]}
for k, w2 in W2.items():
    KINDS[k + '2'] = [dict(q, x=-q['x'], lean=(-q['lean'][0], q['lean'][1]), door=None if q['door'] is None else 180 - q['door'], win=w) for q, w in zip(KINDS[k], w2)]

for k, i, w in (('row', 1, (268, .55, 'slits2')), ('row', 2, (275, .5, 'one')), ('row2', 0, (262, .6, 'one')), ('row2', 3, (280, .5, 'slits')), ('four', 0, (265, .5, 'arch')), ('five', 0, (255, .55, 'one')), ('five2', 1, (280, .55, 'slits2')), ('four2', 2, (270, .62, 'odd')), ('three', 0, (262, .5, 'one')), ('three2', 1, (275, .6, 'slits2')), ('pair', 0, (268, .5, 'slits')), ('pair2', 1, (262, .5, 'one'))): KINDS[k][i]['win'] = KINDS[k][i]['win'] + [w]
