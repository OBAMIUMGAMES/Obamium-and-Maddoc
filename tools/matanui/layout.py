"""
The authored layout of Mata Nui, in MAP UNITS (world.py): regions, landmarks, water, routes.

Every position here was read off the reference maps (design/mata-nui/reference/00-island/) or decided
as a design interpretation; `ev` says which (the world bible explains the levels):
    'map'     read off the comparative map (the label's own marker or the painted feature)
    'early'   read off Faber's early island design (the cut-off north and south)
    'canon'   stated by a written source, placed by its description (not marked on the map we have)
    'design'  a gameplay / layout decision of this project
The terrain, the placement of villages, the in-game map and the world bible's gazetteer all read
this one file.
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
MANGAI = {'at': (505, 630), 'height': 255.0, 'apron': 120.0, 'crater_r': 30.0, 'crater_depth': 42.0}
# Mount Ihu: the summit and the ridges that run off it (heights in metres along each ridge)
IHU = {
    'summit': (410, 470), 'height': 345.0,
    'ridges': [
        {'pts': [(410, 470), (365, 440), (320, 410), (280, 375)], 'h': [345, 290, 245, 185]},   # north-west
        {'pts': [(410, 470), (430, 425), (455, 380), (470, 335)], 'h': [345, 300, 260, 170]},   # north
        {'pts': [(410, 470), (470, 462), (525, 450), (575, 430)], 'h': [345, 285, 225, 150]},   # east, to the Hura-Mafa's head
        {'pts': [(410, 470), (440, 515), (462, 552)], 'h': [345, 280, 200]},                    # south-east, down to the North March
        {'pts': [(410, 470), (350, 490), (295, 505), (262, 535)], 'h': [345, 285, 235, 185]},   # west: the glacier wall south of Ko-Koro
        {'pts': [(320, 410), (270, 440), (235, 440)], 'h': [245, 210, 165]},                    # the spur over the Drifts: the wall north of Ko-Koro
        {'pts': [(350, 490), (340, 545), (318, 585)], 'h': [285, 215, 150]},                    # south spur, above Kini-Nui's valley
    ],
}

# ---------------------------------------------------------------------------------------------
# WATER AND LAVA
# ---------------------------------------------------------------------------------------------
LAKES = {
    'kanae': {'name': 'LAKE KANAE', 'poly': [(455, 842), (470, 822), (492, 812), (508, 822), (506, 845), (488, 866), (466, 868)],
              'level': 2.0, 'depth': 3.5, 'ev': 'map'},
    'pala': {'name': 'LAKE PALA', 'poly': [(640, 722), (628, 705), (640, 688), (660, 672), (676, 668), (682, 680), (670, 698), (656, 716)],
             'level': 15.0, 'depth': 3.0, 'ev': 'map'},
}
# The Lake of Fire (lava) around Ta-Koro; the village's rock stands in it
LAKE_OF_FIRE = {'at': (790, 535), 'radius_m': 96.0, 'level': 4.0, 'island_r_m': 48.0, 'island_h': 11.0, 'ev': 'map'}
RIVERS = {
    # the Hura-Mafa: from the east flank of Mount Ihu north to Naho Bay, over Naho Falls
    'hura_mafa': {'name': 'HURA-MAFA RIVER', 'pts': [(604, 446), (610, 420), (612, 388), (606, 352), (602, 324), (600, 306), (600, 300)],
                  'width_m': 13.0, 'head': 46.0, 'lip': 21.0, 'ev': 'map'},
    # Lake Kanae's outlet, south-west through the delta
    'kanae_out': {'name': None, 'pts': [(462, 862), (440, 892), (410, 918), (372, 936), (335, 958)], 'width_m': 10.0, 'ev': 'map'},
    # the stream that feeds Lake Kanae from the Fau Swamp
    'fau': {'name': None, 'pts': [(340, 742), (372, 762), (410, 782), (452, 800), (478, 814)], 'width_m': 7.0, 'ev': 'map'},
    # the stream of Kini-Nui's valley, west along the foot of the snow massif to the inlet on the west coast
    'kini': {'name': None, 'pts': [(436, 616), (408, 630), (378, 632), (336, 626), (296, 612), (262, 598), (236, 594)],
             'width_m': 6.0, 'head': 47.0, 'ev': 'map'},
}
LAVA = {
    # from the crater's east notch down to the Lake of Fire; the Tren Krom Break is the rift it runs through
    'flow': {'pts': [(516, 627), (548, 628), (590, 640), (628, 650), (668, 632), (706, 600), (742, 568), (770, 548)], 'width_m': 12.0, 'ev': 'early'},
    # the lake's outflow: the Tren Krom Break reaches the sea south of Ta-Wahi Beach
    'outflow': {'pts': [(846, 540), (866, 544), (886, 546), (904, 550)], 'width_m': 11.0, 'ev': 'canon'},
    # the Mangai Lava Falls, south-east of the cone
    'falls': {'pts': [(628, 650), (662, 656), (694, 668), (714, 686)], 'width_m': 9.0, 'ev': 'map'},
}

# ---------------------------------------------------------------------------------------------
# CARVED LANDFORMS
# ---------------------------------------------------------------------------------------------
# The Po-Wahi Quarry: a canyon-enclosed pit off the desert (the giant Kanohi stand around its walls)
QUARRY = {'at': (560, -52), 'r': 58.0, 'depth': 16.0, 'mouth': (530, -18)}
TIRO_CANYON = {'pts': [(352, 196), (392, 176), (430, 162), (470, 158), (512, 168), (548, 186), (578, 204)],
               'depth': 34.0, 'floor_m': 16.0, 'rim_m': 46.0, 'ev': 'map'}

# ---------------------------------------------------------------------------------------------
# VILLAGE AND TEMPLE SITES: flattened pads the settlements are built on (radius in metres)
# ---------------------------------------------------------------------------------------------
SITES = {
    'ta_koro': {'at': (790, 535), 'r': 48.0},     # on its rock in the Lake of Fire (LAKE_OF_FIRE)
    'ga_koro': {'at': (660, 274), 'r': 70.0, 'water': True},  # floats on Naho Bay's inner basin
    'po_koro': {'at': (455, 45), 'r': 75.0, 'level': 40.0},
    'le_koro': {'at': (428, 852), 'r': 70.0, 'level': 6.0},   # the ground under the village's trees
    'ko_koro': {'at': (215, 500), 'r': 62.0, 'level': 104.0},
    'onu_koro': {'at': (300, 215), 'r': 60.0, 'underground': True},
    'kini_nui': {'at': (390, 640), 'r': 78.0, 'level': 44.0},
}
# The Fau Swamp: a waterlogged flat with standing pools
FAU_SWAMP = {'at': (332, 742), 'r': 125.0, 'level': 2.4}
# Naho Falls: the Hura-Mafa drops over the bay's south cliff here (the cliff is raised around it)
NAHO_FALLS = {'at': (600, 302), 'cliff': 24.0, 'r': 150.0}

# ---------------------------------------------------------------------------------------------
# NATURAL ROUTES: valleys, passes and shore passages the terrain keeps walkable (never roads).
# Each is a chain of map points; the terrain step grades the ground along it.
# ---------------------------------------------------------------------------------------------
ROUTES = {
    'ta_beach':   [(772, 512), (790, 490), (812, 470), (826, 458)],                                   # Ta-Koro's bridge head - Charred Forest - the beach
    'ta_ga':      [(812, 470), (800, 430), (775, 385), (752, 345), (738, 318), (716, 308)],           # the east coast, north to Ga-Wahi's beach
    'ga_west':    [(716, 308), (680, 312), (640, 314), (606, 316), (570, 306), (536, 292), (506, 270)],  # along the bay's south cliffs, past Naho Falls, to its head
    'ga_po':      [(506, 270), (500, 240), (520, 215), (556, 196), (600, 176), (640, 150), (650, 110), (620, 76), (570, 58), (520, 50)],  # round the bay's head and up into the desert
    'po_tiro':    [(470, 70), (462, 110), (452, 140), (440, 160)],                                    # Po-Koro down into Tiro Canyon
    'tiro_onu':   [(352, 196), (322, 200), (296, 190), (286, 160), (298, 136)],                       # the canyon's west end to the Onu-Wahi coast
    'onu_ko':     [(322, 200), (300, 250), (262, 300), (228, 352), (212, 410), (214, 460), (215, 492)],  # the west-coast pass up to Ko-Koro
    'ko_le':      [(215, 508), (228, 548), (250, 584), (286, 612), (330, 630), (372, 640)],           # down the southern snowfields to Kini-Nui's valley
    'kini_le':    [(392, 662), (398, 712), (408, 760), (420, 806), (428, 838)],                       # the jungle floor south to Le-Koro
    'kini_ta':    [(412, 648), (440, 690), (480, 722), (540, 742), (600, 742), (648, 728)],           # round Mangai's southern foot to Lake Pala
    'pala_ta':    [(668, 708), (706, 672), (742, 628), (764, 590), (772, 560)],                       # Lake Pala north-east to the Lake of Fire
    'ihu_pass':   [(412, 632), (436, 606), (472, 588), (512, 572), (552, 530), (578, 470)],           # the North March: the saddle between Ihu and the Mangai, to the Hura-Mafa's head
    'hura_ga':    [(578, 470), (600, 440), (622, 410), (626, 380), (622, 350), (624, 324)],           # down the river valley to Ga-Wahi
    'le_south':   [(428, 866), (432, 920), (428, 980), (418, 1040), (410, 1100)],                     # Le-Koro to the southern cape
    'le_east':    [(470, 880), (520, 884), (580, 870), (640, 850), (700, 800), (740, 740), (770, 680), (792, 620), (790, 590)],  # the south-east lowlands, up the coast to Ta-Wahi
    'po_north':   [(500, 30), (520, -10), (530, -18), (580, -70), (640, -104), (700, -130)],          # the desert north past the Quarry's mouth to Leva Bay and the spit
    'po_dock':    [(520, 50), (580, 62), (640, 84), (700, 110), (744, 120)],                          # the Path of Prophecies' far end, east to the dock
}

# ---------------------------------------------------------------------------------------------
# LANDMARKS (the gazetteer). kind: koro | kini | mountain | lake | bay | river | landform | shore |
# structure | region. `layer`: 'surface' or 'under'.
# ---------------------------------------------------------------------------------------------
LANDMARKS = [
    # Ta-Wahi
    {'id': 'ta_koro', 'name': 'TA-KORO', 'kind': 'koro', 'region': 'ta', 'at': (790, 535), 'ev': 'map'},
    {'id': 'lake_of_fire', 'name': 'LAKE OF FIRE', 'kind': 'lake', 'region': 'ta', 'at': (806, 566), 'ev': 'canon'},
    {'id': 'mangai', 'name': 'MANGAI VOLCANO', 'kind': 'mountain', 'region': 'ta', 'at': (505, 630), 'ev': 'map'},
    {'id': 'tren_krom_break', 'name': 'TREN KROM BREAK', 'kind': 'landform', 'region': 'ta', 'at': (620, 650), 'ev': 'map'},
    {'id': 'lava_falls', 'name': 'MANGAI LAVA FALLS', 'kind': 'landform', 'region': 'ta', 'at': (700, 672), 'ev': 'map'},
    {'id': 'lake_pala', 'name': 'LAKE PALA', 'kind': 'lake', 'region': 'le', 'at': (656, 698), 'ev': 'map'},
    {'id': 'ta_kini', 'name': 'TA-KINI', 'kind': 'kini', 'region': 'ta', 'at': (640, 603), 'ev': 'map'},
    {'id': 'charred_forest', 'name': 'CHARRED FOREST', 'kind': 'landform', 'region': 'ta', 'at': (806, 490), 'ev': 'canon'},
    {'id': 'ta_beach', 'name': 'TA-WAHI BEACH', 'kind': 'shore', 'region': 'ta', 'at': (824, 462), 'ev': 'map'},
    {'id': 'great_telescope', 'name': 'GREAT TELESCOPE', 'kind': 'structure', 'region': 'ta', 'at': (838, 474), 'ev': 'canon'},
    # Ga-Wahi
    {'id': 'ga_koro', 'name': 'GA-KORO', 'kind': 'koro', 'region': 'ga', 'at': (660, 274), 'ev': 'map'},
    {'id': 'naho_bay', 'name': 'NAHO BAY', 'kind': 'bay', 'region': 'ga', 'at': (630, 228), 'ev': 'map'},
    {'id': 'naho_falls', 'name': 'NAHO FALLS', 'kind': 'landform', 'region': 'ga', 'at': (600, 302), 'ev': 'canon'},
    {'id': 'hura_mafa', 'name': 'HURA-MAFA RIVER', 'kind': 'river', 'region': 'ga', 'at': (602, 380), 'ev': 'map'},
    {'id': 'ga_beach', 'name': 'GA-WAHI BEACH', 'kind': 'shore', 'region': 'ga', 'at': (708, 298), 'ev': 'map'},
    {'id': 'ga_kini', 'name': 'GA-KINI', 'kind': 'kini', 'region': 'ga', 'at': (712, 182), 'ev': 'map'},
    # Po-Wahi
    {'id': 'po_koro', 'name': 'PO-KORO', 'kind': 'koro', 'region': 'po', 'at': (455, 45), 'ev': 'map'},
    {'id': 'motara', 'name': 'MOTARA DESERT', 'kind': 'landform', 'region': 'po', 'at': (615, 30), 'ev': 'map'},
    {'id': 'tiro_canyon', 'name': 'TIRO CANYON', 'kind': 'landform', 'region': 'po', 'at': (452, 160), 'ev': 'map'},
    {'id': 'quarry', 'name': 'PO-WAHI QUARRY', 'kind': 'structure', 'region': 'po', 'at': (560, -52), 'ev': 'design'},
    {'id': 'po_dock', 'name': 'PO-WAHI DOCK', 'kind': 'shore', 'region': 'po', 'at': (750, 118), 'ev': 'canon'},
    {'id': 'path_of_prophecies', 'name': 'PATH OF PROPHECIES', 'kind': 'structure', 'region': 'po', 'at': (516, 50), 'ev': 'design'},
    {'id': 'leva_bay', 'name': 'LEVA BAY', 'kind': 'bay', 'region': 'po', 'at': (640, -128), 'ev': 'design'},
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
    {'id': 'north_march', 'name': 'NORTH MARCH', 'kind': 'landform', 'region': 'ko', 'at': (492, 574), 'ev': 'canon'},
    {'id': 'drifts', 'name': 'THE DRIFTS', 'kind': 'landform', 'region': 'ko', 'at': (300, 452), 'ev': 'canon'},
    {'id': 'ko_beach', 'name': 'KO-WAHI BEACH', 'kind': 'shore', 'region': 'ko', 'at': (186, 350), 'ev': 'map'},
    {'id': 'ko_kini', 'name': 'KO-KINI', 'kind': 'kini', 'region': 'ko', 'at': (410, 425), 'ev': 'map'},
    # Onu-Wahi
    {'id': 'onu_koro', 'name': 'ONU-KORO', 'kind': 'koro', 'region': 'onu', 'at': (300, 215), 'ev': 'map', 'layer': 'under'},
    {'id': 'papa_nihu', 'name': 'PAPA NIHU REEF', 'kind': 'shore', 'region': 'onu', 'at': (150, 150), 'ev': 'map'},
    {'id': 'onu_beach', 'name': 'ONU-WAHI COAST', 'kind': 'shore', 'region': 'onu', 'at': (298, 134), 'ev': 'map'},
    # the centre
    {'id': 'kini_nui', 'name': 'KINI-NUI', 'kind': 'kini', 'region': 'le', 'at': (390, 640), 'ev': 'map'},
]
