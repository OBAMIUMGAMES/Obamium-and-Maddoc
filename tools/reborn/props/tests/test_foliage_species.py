"""Checks reborn/data/foliage_species.json against reborn/terrain/scatter.gd.

python3 -I test_foliage_species.py [repo_root]    (exit 0 = pass)

- strict JSON: no comments, NaN/Infinity or duplicate keys
- every "glb" of BASE_KINDS has an entry and every entry is used (no orphans)
- value ranges: stiffness 0..1.5, gust 0..1.5, amp 0..0.3, root_lock 0..0.9, flutter/shelter 0..1, tint fields in their ranges
- wind.enabled = false kinds carry zeros; enabled kinds have amp > 0
- the ground layer (eye level) moves at least as much per height as the giants
Original code, this repository."""
import json, re, sys, os

root = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
game = os.path.join(root, "native-godot", "game", "reborn")


def no_dupes(pairs):
    d = {}
    for k, v in pairs:
        if k in d:
            raise ValueError("duplicate key " + k)
        d[k] = v
    return d


def bad_const(c):
    raise ValueError("non-finite constant " + c)


data = json.loads(open(os.path.join(game, "data", "foliage_species.json")).read(), object_pairs_hook=no_dupes, parse_constant=bad_const)
src = open(os.path.join(game, "terrain", "scatter.gd")).read()
blk = src[src.index("const BASE_KINDS"):src.index("const PROP_SHADER")]
glbs = set(re.findall(r'\{"glb": "([a-z0-9_]+)"', blk))
kinds = data["kinds"]
errs = []
for g in sorted(glbs - set(kinds)):
    errs.append(f"BASE_KINDS glb without species entry: {g}")
for g in sorted(set(kinds) - glbs):
    errs.append(f"species entry without BASE_KINDS glb: {g}")
RANGE = {"stiffness": (0, 1.5), "gust": (0, 1.5), "amp": (0, 0.3), "root_lock": (0, 0.9), "flutter": (0, 1), "canopy_shelter": (0, 1)}
TINT = {"hue_jitter": (0, 0.3), "moisture_response": (0, 1), "altitude_response": (0, 1), "vigour_amp": (0, 0.3)}
for k, e in kinds.items():
    w, t = e["wind"], e["tint"]
    if not e.get("why"):
        errs.append(k + ": missing why")
    for f, (lo, hi) in RANGE.items():
        if not (lo <= w[f] <= hi):
            errs.append(f"{k}: wind.{f}={w[f]} outside {lo}..{hi}")
    for f, (lo, hi) in TINT.items():
        if not (lo <= t[f] <= hi):
            errs.append(f"{k}: tint.{f}={t[f]} outside {lo}..{hi}")
    if w["enabled"]:
        if w["amp"] <= 0:
            errs.append(k + ": wind enabled with amp 0")
    elif any(w[f] != 0 for f in RANGE):
        errs.append(k + ": wind disabled but non-zero numbers")
# eye-level layer must out-move the giants (amp is a height fraction)
giants = [kinds[k]["wind"]["amp"] for k in ("rf_ceiba", "rf_banyan", "rf_gelmi")]
floor = [kinds[k]["wind"]["amp"] for k in ("rf_patch_a", "rf_patch_b", "fern_02", "rf_treefern_a", "rf_herb_b")]
if min(floor) <= max(giants):
    errs.append("floor-layer amp must exceed the giants' amp")
print(f"{len(glbs)} BASE_KINDS glbs, {len(kinds)} species entries, {sum(1 for e in kinds.values() if e['wind']['enabled'])} wind-enabled")
for e in errs:
    print("FAIL:", e)
sys.exit(1 if errs else 0)
