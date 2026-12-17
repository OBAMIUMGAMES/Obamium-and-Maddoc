"""Po-Wahi stratigraphic column, shared by the terrain generator, the formation generator and the placement script.

Heights are metres above the Po-Koro plateau top (P = 0, which sits at 30.9 m a.s.l. in the terrain). Every mesa, butte, spire and
the carved basin wall read the SAME column by world elevation, so a bed contact lines up from one formation to the next
(art-director visual-direction.md section 3A). hard 1 = cliff former, 0 = slope former.
"""
import numpy as np

PLATEAU_M = 30.9

# (name, bottom, top, hardness, colour sRGB). Colours mirror PO_COL in native-godot/game/reborn/shaders/po_strata.gdshaderinc;
# keep the two in step (art review 1, P1: oxide reds held near S 0.5, thick beds buff and tan).
BEDS = [
    ("B0 coastal platform", -60.0, -22.0, 0.9, (0.60, 0.53, 0.43)),
    ("B1 chocolate siltstone", -22.0, -12.0, 0.15, (0.40, 0.27, 0.21)),
    ("B2 buff sandstone", -12.0, 0.0, 0.85, (0.80, 0.66, 0.48)),
    ("B3 maroon mudstone", 0.0, 14.0, 0.18, (0.56, 0.30, 0.23)),
    ("B4 russet sandstone", 14.0, 32.0, 0.9, (0.70, 0.44, 0.29)),
    ("B5 lilac-grey shale", 32.0, 42.0, 0.15, (0.60, 0.51, 0.43)),
    ("B6 ochre sandstone", 42.0, 54.0, 0.88, (0.80, 0.56, 0.34)),
    ("B7 thin maroon", 54.0, 62.0, 0.2, (0.55, 0.34, 0.27)),
    ("B8 caprock", 62.0, 80.0, 1.0, (0.84, 0.72, 0.54)),
    ("B9 maroon mudstone", 80.0, 92.0, 0.18, (0.52, 0.31, 0.25)),
    ("B10 pale sandstone", 92.0, 112.0, 0.9, (0.78, 0.63, 0.46)),
    ("B11 lilac-grey shale", 112.0, 122.0, 0.15, (0.60, 0.51, 0.43)),
    ("B12 upper caprock", 122.0, 146.0, 1.0, (0.83, 0.70, 0.52)),
    ("B13 maroon mudstone", 146.0, 158.0, 0.18, (0.55, 0.34, 0.27)),
    ("B14 pale sandstone", 158.0, 184.0, 0.92, (0.80, 0.65, 0.48)),
    ("B15 lilac-grey shale", 184.0, 196.0, 0.15, (0.60, 0.51, 0.43)),
    ("B16 ochre sandstone", 196.0, 230.0, 0.9, (0.80, 0.57, 0.35)),
    ("B17 maroon mudstone", 230.0, 242.0, 0.18, (0.52, 0.31, 0.25)),
    ("B18 summit caprock", 242.0, 420.0, 1.0, (0.83, 0.70, 0.52)),
]
DIP_DEG = 2.5            # beds tilt toward the SSE so contacts are traceable from one formation to the next
DIP_DIR = np.array([0.45, 0.89])  # x, z of the dip direction (SSE on a north-up map: +x east, +z south)


def dip_shift(x, z):
    """Vertical shift of every bed contact at world (x, z) relative to the basin centre (positive = beds sit higher)."""
    t = np.tan(np.radians(DIP_DEG))
    return -((np.asarray(x) - (-140.0)) * DIP_DIR[0] + (np.asarray(z) - (-1316.0)) * DIP_DIR[1]) * t


def bed_index(rel):
    """Index of the bed holding relative height `rel` (array)."""
    rel = np.asarray(rel)
    idx = np.zeros(rel.shape, dtype=np.int32)
    for i, b in enumerate(BEDS):
        idx = np.where(rel >= b[1], i, idx)
    return idx


def hardness(rel, soft_ramp=2.0):
    """Smooth hardness (0 slope former .. 1 cliff former) of the column at relative height(s) `rel`."""
    rel = np.asarray(rel, dtype=np.float64)
    h = np.zeros_like(rel)
    for b in BEDS:
        lo = np.clip((rel - b[1]) / soft_ramp + 0.5, 0.0, 1.0)
        hi = np.clip((b[2] - rel) / soft_ramp + 0.5, 0.0, 1.0)
        h = np.maximum(h, lo * hi * b[3])
    return h


def colour(rel):
    """sRGB colour (n, 3) of the column at relative heights `rel` (blended across contacts over ~1.2 m)."""
    rel = np.asarray(rel, dtype=np.float64).ravel()
    out = np.zeros((rel.size, 3))
    wsum = np.zeros(rel.size)
    for b in BEDS:
        lo = np.clip((rel - b[1]) / 1.2 + 0.5, 0.0, 1.0)
        hi = np.clip((b[2] - rel) / 1.2 + 0.5, 0.0, 1.0)
        w = lo * hi
        out += w[:, None] * np.array(b[4])[None, :]
        wsum += w
    return out / np.maximum(wsum, 1e-6)[:, None]
