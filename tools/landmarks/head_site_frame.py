"""The stone head site's frame (metres; Blender: z up, the head's face toward -y): shared by head_site.py (the build)
and head_compose.py (the presentation scene)."""
from mathutils import Vector

DECK = -7.5                     # the viaduct's walking level (and the landing's), under the terrace
C = Vector((0.0, -31.0, 0.0))  # the round dais (drum) in front of the head: its middle
R_IN, R_OUT = 7.2, 10.8         # the drum's wall; the curved flights' outer edge
LANDING_Y = -44.0               # the landing's front edge = the viaduct's near end
HALF_W = 5.55                   # the viaduct's half width (11.1 m, as kit_kini_nui bridge_a was)
# seven arches: from the landing all the way to Kini-Nui's forecourt (the far abutment's end, y = FAR_Y, is the
# forecourt's edge), over the river's widened reach; Kini-Nui's own kit bridge is not placed (09_structures.py)
SPAN, PIER, ABUT, NARCH = 10.0, 2.4, 4.0, 7
LENGTH = 2 * ABUT + NARCH * SPAN + (NARCH - 1) * PIER
FAR_Y = LANDING_Y - LENGTH
FOOT = -27.0                    # the piers' feet (bedded under the river's bed)
