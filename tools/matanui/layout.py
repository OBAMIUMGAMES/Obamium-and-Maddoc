"""
The authored layout of Mata Nui, in MAP UNITS (world.py): regions, landmarks, water, routes.

Every position here was read off the reference maps (design/mata-nui/reference/00-island/) or decided
as a design interpretation; `ev` says which (the world bible explains the levels):
    'map'     read off the comparative map (the label's own marker or the painted feature)
    'early'   read off Faber's early island design (the cut-off north and south)
    'text'    stated by a written source (a wiki digest of the primary media), placed by its description:
              the place exists, the exact spot is ours (not marked on the map we have)
    'design'  a gameplay / layout decision of this project
The terrain, the placement of villages, the in-game map and the world bible's gazetteer all read
this one file.

Units. Positions are map units, and so is every length that belongs to the island's geography (keys ending in
`_mu`: a beach's reach, a river's width, a mountain's foot): they grow with the island (world.SCALE). Heights,
and the sizes of what is built for bodies (a village's ground, a crossing), are metres and do not (keys without
`_mu`). The owner's size targets of 2026-12-03 are written where they apply.
"""

# ---------------------------------------------------------------------------------------------
# REGIONS (Wahi): rough polygons; the terrain step turns them into soft, noisy weights, so the
# borders in the world are gradual and irregular, never these straight edges.
# ---------------------------------------------------------------------------------------------
REGIONS = {
    'po': [(330, -260), (1000, -260), (1000, 150), (760, 150), (700, 170), (600, 195), (540, 215),
           (470, 240), (400, 225), (345, 170), (330, 60)],
    'onu': [(60, -30), (330, -30), (330, 60), (345, 170), (400, 225), (430, 290), (330, 300),
            (215, 305), (60, 300)],
    'ko': [(60, 300), (215, 305), (330, 300), (430, 290), (500, 290), (560, 325), (600, 400),
           (600, 480), (570, 540), (520, 580), (470, 600), (430, 610), (300, 612), (200, 605), (60, 600)],
    'ga': [(470, 240), (540, 215), (600, 195), (700, 170), (760, 150), (1000, 150), (1000, 440),
           (815, 440), (740, 470), (680, 470), (600, 480), (600, 400), (560, 325), (500, 290)],
    'ta': [(470, 600), (520, 580), (570, 540), (600, 480), (680, 470), (740, 470), (815, 440),
           (1000, 440), (1000, 600), (880, 600), (790, 640), (720, 720), (640, 745), (560, 720),
           (500, 700), (455, 670), (440, 630)],
    'le': [(60, 600), (200, 605), (300, 612), (430, 610), (440, 630), (455, 670), (500, 700),
           (560, 720), (640, 745), (720, 720), (790, 640), (880, 600), (1000, 600), (1000, 1260), (60, 1260)],
}
REGION_NAMES = {'ta': 'TA-WAHI', 'ga': 'GA-WAHI', 'po': 'PO-WAHI', 'le': 'LE-WAHI', 'ko': 'KO-WAHI', 'onu': 'ONU-WAHI'}
REGION_ORDER = ['ta', 'ga', 'po', 'le', 'ko', 'onu']

# ---------------------------------------------------------------------------------------------
# MOUNTAINS
# ---------------------------------------------------------------------------------------------
# (owner's target: 350-450 m)
MANGAI = {'at': (505, 630), 'height': 420.0, 'apron_mu': 75.0, 'crater_r_mu': 18.75, 'crater_depth': 62.0}
# Mount Ihu: the summit (owner's target: 600-700 m) and the ridges that run off it (`h`: each ridge point's
# height as a share of the summit's)
IHU = {
    'summit': (410, 470), 'height': 700.0,   # (the massif's own crest stands a little under this: about 650 m as built)
    'ridges': [
        {'pts': [(410, 470), (365, 440), (320, 410), (280, 375)], 'h': [1, 0.841, 0.71, 0.536]},   # north-west
        {'pts': [(410, 470), (430, 425), (455, 380), (470, 335)], 'h': [1, 0.87, 0.754, 0.493]},   # north
        {'pts': [(410, 470), (470, 462), (525, 450), (575, 430)], 'h': [1, 0.826, 0.652, 0.435]},   # east, to the Hura-Mafa's head
        {'pts': [(410, 470), (440, 515), (462, 552)], 'h': [1, 0.812, 0.58]},                    # south-east, down to the North March
        {'pts': [(410, 470), (350, 490), (295, 505), (262, 535)], 'h': [1, 0.826, 0.681, 0.536]},   # west: the glacier wall south of Ko-Koro
        {'pts': [(320, 410), (270, 440), (235, 440)], 'h': [0.71, 0.609, 0.478]},                    # the spur over the Drifts: the wall north of Ko-Koro
        {'pts': [(350, 490), (340, 545), (318, 585)], 'h': [0.826, 0.623, 0.435]},                    # south spur, above Kini-Nui's valley
    ],
}

# ---------------------------------------------------------------------------------------------
# WATER AND LAVA
# ---------------------------------------------------------------------------------------------
LAKES = {
    # (its north-west arm reaches toward the Fau Swamp: written sources; the arm's shape is ours)
    'kanae': {'name': 'LAKE KANAE', 'poly': [(452, 846), (447, 828), (432, 808), (412, 792), (420, 784), (442, 795), (464, 811),
                                             (492, 812), (508, 822), (506, 845), (488, 866), (466, 868)],
              'level': 2.0, 'depth': 3.5, 'ev': 'map'},
    'pala': {'name': 'LAKE PALA', 'poly': [(640, 722), (628, 705), (640, 688), (660, 672), (676, 668), (682, 680), (670, 698), (656, 716)],
             'level': 20.0, 'depth': 3.0, 'ev': 'map'},
}
# The Lake of Fire (lava) around Ta-Koro; the village's rock stands in it. One bridge crosses it, on the
# north-north-east side: whoever comes from the beach sees the fortress with the Mangai behind it.
# `bridge`: the bearing of the bridge from the rock's centre, as a unit vector in map units (design); the lake
# and the rock are ovals, longer across the bridge's line, so the fortress shows its long side to the approach.
# `size`: the lake, shore to shore, with the rock in it (owner's target: 320 x 280 m); `rock`: the rock itself;
# `usable`: the level ground on it for building (owner's target: 180 x 150 m). `level`: the lava's surface;
# `rock_h`: the rock's top; `rim_h`: how high the basin's rim stands over the lava. All metres.
# `gullies`: the basin's wall is cut by spurs and gullies (metres between them, metres in and out) - one smooth sweep
# round the lake, 40-55 m high on its north and east, read as a clay bowl from Ta-Koro's walls (at 4 m in and out the
# spurs did not show from there); `bare`: within this many metres of the shore its faces are bare basalt down to the
# lava, no crust and none of the lava's scorched red (fading out over the next 20 m) - the crust drawn up the face
# ended in steps of the ground's grid, a zig-zag across the caldera, and the scorch made the wall brown (02_surface.py
# lava_crust_share, scorch_share; production/ta-koro-overhaul/TAKORO-CHECKPOINT.md, TK 3). The wall's faces carry
# the island's cliffs (06_scatter.py `wall_free`), nothing else stands on the rim.
LAKE_OF_FIRE = {'at': (790, 535), 'size': (320.0, 280.0), 'rock': (198.0, 168.0), 'usable': (180.0, 150.0), 'level': 5.0, 'rock_h': 14.0,
                'rim_h': 9.0, 'bridge': (0.25, -0.97), 'gullies': (24.0, 7.0), 'bare': 40.0, 'ev': 'text'}
RIVERS = {
    # the Hura-Mafa: from the east flank of Mount Ihu north to Naho Bay, over Naho Falls
    'hura_mafa': {'name': 'HURA-MAFA RIVER', 'pts': [(604, 446), (610, 420), (612, 388), (606, 352), (602, 324), (600, 306), (600, 300)],
                  'width_mu': 8.1, 'head': 62.0, 'lip': 28.0, 'ev': 'map'},
    # Lake Kanae's outlet, south-west through the delta
    'kanae_out': {'name': None, 'pts': [(462, 862), (440, 892), (410, 918), (372, 936), (335, 958)], 'width_mu': 6.25, 'ev': 'map'},
    # the stream that feeds Lake Kanae from the Fau Swamp
    'fau': {'name': None, 'pts': [(340, 742), (372, 762), (410, 782), (452, 800), (478, 814)], 'width_mu': 4.4, 'ev': 'map'},
    # the stream of Kini-Nui's valley, west along the foot of the snow massif to the inlet on the west coast
    # (`fall`: where along it, 0..1, it drops over a ledge, and by how many metres: the waterfall near the temple)
    'kini': {'name': None, 'pts': [(436, 616), (408, 630), (378, 632), (336, 626), (296, 612), (262, 598), (236, 594)],
             'width_mu': 3.75, 'head': 59.2, 'fall': (0.37, 15.0), 'ev': 'map'},   # (its head lies just under Kini-Nui's ground, 60 m)
    # the stream on the floor of Tiro Canyon, out into Naho Bay's north-west corner (`along`: it follows the
    # canyon's own line from that fraction of its length on; `pts`: from the canyon's end to the shore)
    'tiro': {'name': None, 'along': 0.4, 'pts': [(578, 204), (588, 214), (594, 224)], 'width_mu': 3.1, 'ev': 'map'},
}
LAVA = {
    # from the crater's east notch down to the Lake of Fire; the Tren Krom Break is the rift it runs through
    'flow': {'pts': [(516, 627), (548, 628), (590, 640), (628, 650), (668, 632), (706, 600), (752, 560)], 'width_mu': 7.5, 'ev': 'early'},
    # the lake's outflow: the Tren Krom Break reaches the sea south of Ta-Wahi Beach
    'outflow': {'pts': [(840, 540), (860, 544), (878, 546)], 'width_mu': 6.9, 'ev': 'text', 'to': 'sea'},
    # the Mangai Lava Falls, south-east of the cone: the stream drops into a pit (`pool`: its radius, and how far
    # the lava falls, metres)
    'falls': {'pts': [(628, 650), (662, 656), (694, 668), (714, 686)], 'width_mu': 5.6, 'ev': 'map',
              'pool': {'r_mu': 13.0, 'drop': 20.0}},
}
# Where a lava stream runs under a roof of cooled crust for a stretch (a lava tube): the only places a body can
# cross it. `at`: the middle of the roofed stretch, `r`: half its length along the stream (metres). Design.
LAVA_CROSSINGS = [
    {'id': 'tren_krom_arch', 'flow': 'flow', 'at': (722, 586), 'r': 26.0},
]

# ---------------------------------------------------------------------------------------------
# CARVED LANDFORMS
# ---------------------------------------------------------------------------------------------
# The Po-Wahi Quarry: a canyon-enclosed pit off the desert (the giant Kanohi stand around its walls)
# (placed by description: "a large, canyon-enclosed area" inside the Motara, reached by a branch path)
QUARRY = {'at': (644, 69), 'r_mu': 32.5, 'depth': 22.0, 'mouth': (619, 50)}
TIRO_CANYON = {'pts': [(352, 196), (392, 176), (430, 162), (470, 158), (512, 168), (548, 186), (578, 204)],
               'depth': 50.0, 'floor_mu': 10.0, 'rim_mu': 28.75, 'ev': 'map'}

# ---------------------------------------------------------------------------------------------
# VILLAGE AND TEMPLE SITES. `size`: the ground a settlement is built on, metres (long side, short side): the
# owner's targets of 2026-12-03, set against the characters and not grown with the island. `axis`: the long
# side's direction as a map vector (default east-west). With `level` the terrain step lays that ground level
# there ('ground': at the land's own height, within `min`..`max`), easing it into the land around.
# ---------------------------------------------------------------------------------------------
SITES = {
    'ta_koro': {'at': (790, 535), 'size': (180.0, 150.0), 'axis': (0.97, 0.25)},   # on its rock in the Lake of Fire (LAKE_OF_FIRE)
    'telescope': {'at': (853, 503), 'size': (36.0, 36.0), 'level': 17.0, 'snap': 40.0},   # the Great Telescope's bluff over the beach
    'ga_koro': {'at': (660, 274), 'size': (200.0, 180.0), 'water': True},          # floats on Naho Bay
    'po_koro': {'at': (455, 45), 'size': (250.0, 200.0), 'level': 'ground'},
    'le_koro': {'at': (428, 852), 'size': (220.0, 220.0), 'clear': 68.0},         # no pad: its trees stand in the marsh (MARSHES); `clear`: the jungle comes this near its middle (its decks end at 58 m)
    'ko_koro': {'at': (215, 500), 'size': (180.0, 150.0), 'level': 'ground', 'min': 110.0, 'max': 135.0},   # high over the sea, low enough to be walked up to
    'onu_koro': {'at': (300, 215), 'size': (250.0, 200.0), 'underground': True},   # the main cavern, without its tunnels and mines
    'kini_nui': {'at': (390, 640), 'size': (120.0, 120.0), 'level': 60.0, 'clear': 110.0},   # the temple complex; its valley is wider. `clear`: the valley floor is open (bible 5.7: long sightlines; planting at the valley's edge only)
}
# Ground laid by hands: inside a site's building ground the terrain is flagstones (the ground material `paving`),
# level to the stone, toned to the place: `tone` times the paving's own colour (sRGB). Ta-Koro: the 2001 game's
# screen shows dark grey flags (bible 5.1). No tone below 0.66: the game bends a texture no further.
PAVED = {'ta_koro': {'tone': (0.70, 0.68, 0.68)}}
# The Fau Swamp: a waterlogged flat with standing pools; and the marsh at Lake Kanae's west shore, where
# Le-Koro's trees stand in the water (written sources put the village over the swamp and its trees in the lake)
FAU_SWAMP = {'at': (332, 742), 'r_mu': 100.0, 'level': 2.4}
MARSHES = [dict(FAU_SWAMP, id='fau'), {'id': 'kanae_marsh', 'at': (430, 842), 'r_mu': 66.0, 'level': 2.5}]
# Naho Falls: the Hura-Mafa drops over the bay's south cliff here (the cliff is raised around it)
NAHO_FALLS = {'at': (600, 302), 'cliff': 32.0, 'r_mu': 59.4}

# ---------------------------------------------------------------------------------------------
# SHORES. The terrain step makes each region's coast low or steep by its own character and by noise; these
# are the shores that must be gentle, landable beaches. `ev`: as for the landmarks.
# ---------------------------------------------------------------------------------------------
BEACHES = [
    {'id': 'ta_beach', 'at': (822, 453), 'r_mu': 59.4, 'ev': 'map'},       # Ta-Wahi Beach: black sand below the telescope's bluff
    {'id': 'ga_beach', 'at': (688, 299), 'r_mu': 68.75, 'ev': 'design'},   # Naho Bay's south shore, south-east of Ga-Koro
    {'id': 'leva_dock', 'at': (688, -31), 'r_mu': 53.0, 'ev': 'design'},   # Leva Bay's inner shore, where the dock is
    {'id': 'ko_beach', 'at': (198, 360), 'r_mu': 65.6, 'ev': 'map'},      # Ko-Wahi Beach (the map's "Kopaka's landing site"): the cove below the ice cliffs
    {'id': 'onu_cove', 'at': (253, 141), 'r_mu': 37.5, 'ev': 'design'},    # Onua's landing: the cove of the Onu-Wahi coast
]

# ---------------------------------------------------------------------------------------------
# NATURAL ROUTES: valleys, passes and shore passages the terrain keeps walkable (never roads).
# Each is a chain of map points; the terrain step grades the ground along it.
# ---------------------------------------------------------------------------------------------
ROUTES = {
    'ta_beach':   [(804, 480), (812, 468), (819, 457)],                                               # Ta-Koro's bridge head (on the lake's shore) to the beach
    'ta_forest':  [(804, 480), (784, 470), (760, 478), (735, 492), (712, 512), (700, 519)],           # the bridge head west along the lake's north shore into the Charred Forest
    'pala_ta':    [(668, 708), (702, 708), (734, 700), (748, 672), (742, 640), (730, 612), (722, 590), (716, 560), (708, 535), (700, 519)],  # Lake Pala, east of the lava falls' pit, over the crust arch of the lava river, to the Charred Forest
    'ta_ga':      [(819, 457), (806, 432), (784, 392), (760, 352), (738, 322), (718, 305)],           # the east coast, north to Ga-Wahi's beach
    'ga_west':    [(718, 305), (690, 308), (655, 312), (620, 318), (585, 312), (552, 298), (522, 280), (506, 268)],  # the beach, the cliff top past Naho Falls, to the bay's head
    'ga_po':      [(506, 268), (500, 240), (520, 215), (556, 196), (592, 172), (586, 138), (572, 100), (565, 60), (569, 25)],  # round the bay's head and up into the desert, to the junction of the Motara
    'po_path':    [(455, 45), (500, 48), (540, 40), (569, 25)],                                       # Po-Koro, the Path of Prophecies, the junction
    'po_leva':    [(569, 25), (610, 5), (650, -10), (686, -24)],                                      # the junction to the dock of Leva Bay
    'po_quarry':  [(569, 25), (595, 40), (619, 50)],                                                  # the junction to the Quarry's mouth
    'po_tiro':    [(470, 70), (462, 110), (452, 140), (440, 160)],                                    # Po-Koro down into Tiro Canyon
    'tiro_onu':   [(352, 196), (322, 200), (296, 190), (278, 168), (262, 150), (255, 143)],           # the canyon's west end to the cove of the Onu-Wahi coast
    'onu_ko':     [(322, 200), (300, 250), (262, 300), (228, 352), (212, 410), (214, 460), (215, 492)],  # the west-coast pass up to Ko-Koro
    'ko_beach':   [(240, 322), (226, 336), (212, 352), (200, 364)],                                   # down from the pass to Ko-Wahi Beach
    'ko_le':      [(215, 508), (232, 545), (262, 580), (296, 606), (336, 626), (372, 640)],           # down the southern snowfields to Kini-Nui's valley
    'kini_le':    [(392, 662), (398, 712), (408, 760), (420, 806), (428, 838)],                       # the jungle floor south to Le-Koro
    'kini_ta':    [(412, 648), (440, 690), (480, 722), (540, 742), (600, 742), (648, 728)],           # round Mangai's southern foot to Lake Pala
    'ihu_pass':   [(412, 632), (436, 606), (472, 588), (512, 572), (552, 530), (578, 470)],           # the North March: the saddle between Ihu and the Mangai, to the Hura-Mafa's head
    'hura_ga':    [(578, 470), (600, 440), (622, 410), (626, 380), (622, 350), (624, 324)],           # down the river valley to Ga-Wahi
    'le_south':   [(428, 866), (432, 920), (428, 980), (418, 1040), (410, 1100)],                     # Le-Koro to the southern cape
    'le_east':    [(470, 880), (520, 884), (580, 870), (640, 850), (700, 800), (740, 750), (754, 712), (750, 680)],  # the south-east lowlands, north to the way round the lava falls
}

# The steepest each route may climb along its line (rise over run) where it is not the terrain step's general
# figure: the mountain ways of Ko-Wahi are steep (a body still climbs them; it slows above 0.7).
ROUTE_GRADES = {'onu_ko': 0.5, 'ko_le': 0.5, 'ko_beach': 0.45}

# ---------------------------------------------------------------------------------------------
# LANDMARKS (the gazetteer). kind: koro | kini | mountain | lake | bay | river | landform | shore |
# structure | region. `layer`: 'surface' or 'under'. `at` is where the name belongs (the in-game map writes it
# there); the export step adds `stand`, the nearest ground beside it a body can stand on.
# ---------------------------------------------------------------------------------------------
LANDMARKS = [
    # Ta-Wahi
    {'id': 'ta_koro', 'name': 'TA-KORO', 'kind': 'koro', 'region': 'ta', 'at': (790, 535), 'ev': 'map'},
    {'id': 'lake_of_fire', 'name': 'LAKE OF FIRE', 'kind': 'lake', 'region': 'ta', 'at': (800, 574), 'ev': 'text'},
    {'id': 'mangai', 'name': 'MANGAI VOLCANO', 'kind': 'mountain', 'region': 'ta', 'at': (505, 630), 'ev': 'map'},
    {'id': 'tren_krom_break', 'name': 'TREN KROM BREAK', 'kind': 'landform', 'region': 'ta', 'at': (620, 650), 'ev': 'map'},
    {'id': 'lava_falls', 'name': 'MANGAI LAVA FALLS', 'kind': 'landform', 'region': 'ta', 'at': (700, 672), 'ev': 'map'},
    {'id': 'lake_pala', 'name': 'LAKE PALA', 'kind': 'lake', 'region': 'le', 'at': (656, 698), 'ev': 'map'},
    {'id': 'ta_kini', 'name': 'TA-KINI', 'kind': 'kini', 'region': 'ta', 'at': (640, 603), 'ev': 'map'},
    {'id': 'charred_forest', 'name': 'CHARRED FOREST', 'kind': 'landform', 'region': 'ta', 'at': (700, 519), 'ev': 'text'},
    {'id': 'ta_beach', 'name': 'TA-WAHI BEACH', 'kind': 'shore', 'region': 'ta', 'at': (822, 453), 'ev': 'map'},
    {'id': 'great_telescope', 'name': 'GREAT TELESCOPE', 'kind': 'structure', 'region': 'ta', 'at': (853, 503), 'ev': 'text', 'site': 'telescope'},
    # Ga-Wahi
    {'id': 'ga_koro', 'name': 'GA-KORO', 'kind': 'koro', 'region': 'ga', 'at': (660, 274), 'ev': 'map'},
    {'id': 'naho_bay', 'name': 'NAHO BAY', 'kind': 'bay', 'region': 'ga', 'at': (630, 228), 'ev': 'map'},
    {'id': 'naho_falls', 'name': 'NAHO FALLS', 'kind': 'landform', 'region': 'ga', 'at': (600, 302), 'ev': 'text'},
    {'id': 'hura_mafa', 'name': 'HURA-MAFA RIVER', 'kind': 'river', 'region': 'ga', 'at': (602, 380), 'ev': 'map'},
    {'id': 'ga_beach', 'name': 'GA-WAHI BEACH', 'kind': 'shore', 'region': 'ga', 'at': (700, 299), 'ev': 'design'},
    {'id': 'gali_landing', 'name': "GALI'S LANDING", 'kind': 'shore', 'region': 'ga', 'at': (705, 227), 'ev': 'map'},
    # (the comparative map marks it "(underwater)": the anchor is put in the water beside the map's marker)
    {'id': 'ga_kini', 'name': 'GA-KINI', 'kind': 'kini', 'region': 'ga', 'at': (712, 182), 'ev': 'map', 'under_water': True},
    # Po-Wahi
    {'id': 'po_koro', 'name': 'PO-KORO', 'kind': 'koro', 'region': 'po', 'at': (455, 45), 'ev': 'map'},
    {'id': 'motara', 'name': 'MOTARA DESERT', 'kind': 'landform', 'region': 'po', 'at': (700, 40), 'ev': 'map'},
    {'id': 'tiro_canyon', 'name': 'TIRO CANYON', 'kind': 'landform', 'region': 'po', 'at': (452, 160), 'ev': 'map'},
    {'id': 'quarry', 'name': 'PO-WAHI QUARRY', 'kind': 'structure', 'region': 'po', 'at': (644, 69), 'ev': 'text'},
    {'id': 'po_dock', 'name': 'PO-WAHI DOCK', 'kind': 'shore', 'region': 'po', 'at': (688, -31), 'ev': 'text'},
    {'id': 'po_junction', 'name': 'MOTARA CROSSING', 'kind': 'landform', 'region': 'po', 'at': (569, 25), 'ev': 'text'},
    {'id': 'path_of_prophecies', 'name': 'PATH OF PROPHECIES', 'kind': 'structure', 'region': 'po', 'at': (516, 50), 'ev': 'design'},
    {'id': 'leva_bay', 'name': 'LEVA BAY', 'kind': 'bay', 'region': 'po', 'at': (656, -75), 'ev': 'text'},
    # Le-Wahi
    {'id': 'le_koro', 'name': 'LE-KORO', 'kind': 'koro', 'region': 'le', 'at': (428, 852), 'ev': 'map'},
    {'id': 'lake_kanae', 'name': 'LAKE KANAE', 'kind': 'lake', 'region': 'le', 'at': (482, 840), 'ev': 'map'},
    {'id': 'fau_swamp', 'name': 'FAU SWAMP', 'kind': 'landform', 'region': 'le', 'at': (332, 740), 'ev': 'map'},
    {'id': 'kanae_bay', 'name': 'KANAE BAY', 'kind': 'bay', 'region': 'le', 'at': (596, 964), 'ev': 'map'},
    {'id': 'kumu_islets', 'name': 'KUMU ISLETS', 'kind': 'shore', 'region': 'le', 'at': (540, 1212), 'ev': 'early'},
    {'id': 'le_kini', 'name': 'LE-KINI', 'kind': 'kini', 'region': 'le', 'at': (410, 745), 'ev': 'map'},
    # Ko-Wahi
    {'id': 'ko_koro', 'name': 'KO-KORO', 'kind': 'koro', 'region': 'ko', 'at': (215, 500), 'ev': 'map'},
    {'id': 'mount_ihu', 'name': 'MOUNT IHU', 'kind': 'mountain', 'region': 'ko', 'at': (410, 470), 'ev': 'map'},
    {'id': 'north_march', 'name': 'NORTH MARCH', 'kind': 'landform', 'region': 'ko', 'at': (492, 574), 'ev': 'text'},
    {'id': 'drifts', 'name': 'THE DRIFTS', 'kind': 'landform', 'region': 'ko', 'at': (300, 452), 'ev': 'text'},
    {'id': 'ko_beach', 'name': 'KO-WAHI BEACH', 'kind': 'shore', 'region': 'ko', 'at': (197, 366), 'ev': 'map'},
    {'id': 'ko_kini', 'name': 'KO-KINI', 'kind': 'kini', 'region': 'ko', 'at': (428, 440), 'ev': 'map'},
    # Onu-Wahi
    {'id': 'onu_koro', 'name': 'ONU-KORO', 'kind': 'koro', 'region': 'onu', 'at': (300, 215), 'ev': 'map', 'layer': 'under'},
    {'id': 'onu_kini', 'name': 'ONU-KINI', 'kind': 'kini', 'region': 'onu', 'at': (470, 290), 'ev': 'map', 'layer': 'under'},
    {'id': 'papa_nihu', 'name': 'PAPA NIHU REEF', 'kind': 'shore', 'region': 'onu', 'at': (150, 150), 'ev': 'map'},
    {'id': 'onu_beach', 'name': 'ONU-WAHI COAST', 'kind': 'shore', 'region': 'onu', 'at': (253, 141), 'ev': 'map'},
    # the centre
    {'id': 'kini_nui', 'name': 'KINI-NUI', 'kind': 'kini', 'region': 'le', 'at': (390, 640), 'ev': 'map'},
]
