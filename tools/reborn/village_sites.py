"""Write design/mata-nui-reborn/data/village-sites.json: the village placement registry.

Reads the blueprint (design/mata-nui-reborn/blueprint/blueprint.json) and the generated height/mask grids
(tools/reborn/out/<tag>/), then measures each reserved footprint (elevation, slope, region) and lists the access routes
that pass within reach. Nothing is built from this; it only reserves the ground and feeds the developer marker layer.

python3 tools/reborn/village_sites.py [tag]      # default v3
"""
import json, math, sys, os
import numpy as np

TAG = sys.argv[1] if len(sys.argv) > 1 else "v3"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bp = json.load(open(f"{ROOT}/design/mata-nui-reborn/blueprint/blueprint.json"))
meta = json.load(open(f"{ROOT}/tools/reborn/out/{TAG}/meta.json"))
H = np.load(f"{ROOT}/tools/reborn/out/{TAG}/height.npy")
_z = np.load(f"{ROOT}/tools/reborn/out/{TAG}/masks.npz")
M = {k: np.asarray(_z[k], dtype=np.float32) for k in ["slope_deg"] + ["region_" + r for r in ("ta", "ga", "po", "le", "ko", "onu")]}
cell, x0, z0 = meta["cell_m"], meta["x0"], meta["z0"]
REG = ["ta", "ga", "po", "le", "ko", "onu"]

STATUS = {
    "ta_koro": ("APPROVED MODEL EXISTS (not integrated)", "rock island in the Lake of Fire; one bridge to the shore"),
    "ga_koro": ("APPROVED MODEL EXISTS (not integrated)", "sheltered Naho Bay; floating village, beach connection preserved"),
    "onu_koro": ("APPROVED ASSETS EXIST (not integrated)", "underground; surface tunnel entrances only (Ta, Le flat ground; Po, Ko in rock faces)"),
    "po_koro": ("UNDESIGNED, adjustable", "broad naturally enclosed desert basin with a narrow entrance to the Path of Prophecies (owner interpretation, not canon)"),
    "le_koro": ("UNDESIGNED, adjustable", "very large modular trees around Lake Kanae; platforms, huts, bridges, elevators"),
    "ko_koro": ("UNDESIGNED, adjustable", "sheltered valley between large glacial formations"),
    "kini_nui": ("UNDESIGNED", "protected central valley, stream, waterfall; temple, ceremony ground, underground access"),
    "telescope": ("LANDMARK SITE (not built)", "Great Telescope site on the Ta-Wahi coast"),
}


def sample(a, x, z):
    i = (z - z0) / cell
    j = (x - x0) / cell
    i = min(max(int(round(i)), 0), a.shape[0] - 1)
    j = min(max(int(round(j)), 0), a.shape[1] - 1)
    return float(a[i, j])


def stats(at, size, ax):
    """Elevation and slope over the rotated footprint rectangle, sampled every 6 m."""
    ux, uz = ax
    vx, vz = -uz, ux
    hs, ss = [], []
    n_u, n_v = max(2, int(size[0] / 6)), max(2, int(size[1] / 6))
    for a in np.linspace(-size[0] / 2, size[0] / 2, n_u):
        for b in np.linspace(-size[1] / 2, size[1] / 2, n_v):
            x, z = at[0] + ux * a + vx * b, at[1] + uz * a + vz * b
            hs.append(sample(H, x, z))
            ss.append(sample(M["slope_deg"], x, z))
    hs, ss = np.array(hs), np.array(ss)
    return {
        "ground_m": {"centre": round(sample(H, at[0], at[1]), 1), "min": round(float(hs.min()), 1),
                     "max": round(float(hs.max()), 1), "mean": round(float(hs.mean()), 1)},
        "slope_deg": {"mean": round(float(ss.mean()), 1), "p90": round(float(np.percentile(ss, 90)), 1),
                      "max": round(float(ss.max()), 1)},
        "flat_fraction_under_8deg": round(float((ss < 8).mean()), 2),
        "underwater_fraction": round(float((hs < 0).mean()), 2),
    }


def region_of(at):
    w = [sample(M["region_" + r], at[0], at[1]) for r in REG]
    return REG[int(np.argmax(w))], {r: round(v, 2) for r, v in zip(REG, w)}


def routes_near(at, reach):
    out = []
    for rid, r in bp["routes"].items():
        d = min(math.hypot(p[0] - at[0], p[1] - at[1]) for p in r["path_m"])
        if d <= reach:
            out.append({"route": rid, "nearest_point_m": round(d, 1), "max_grade": r.get("max_grade")})
    return sorted(out, key=lambda e: e["nearest_point_m"])


sites = {}
for sid, s in bp["village_sites"].items():
    foot = s["footprint_m"]
    reach = max(foot) * 1.1
    st, concept = STATUS.get(sid, ("UNDESIGNED", ""))
    reg, w = region_of(s["at"])
    rec = {
        "id": sid, "design_status": st, "terrain_concept": concept,
        "world_xz_m": s["at"], "yaw_deg_from_east_toward_south": s["yaw_deg_from_east_toward_south"],
        "long_axis": s["long_axis"], "reserved_footprint_m": foot,
        "usable_construction_area_m": [round(foot[0] * 0.8, 1), round(foot[1] * 0.8, 1)],
        "region": reg, "region_weights": w, "terrain_constraint": s["constraint"],
        "measured": stats(s["at"], foot, s["long_axis"]),
        "access_routes": routes_near(s["at"], reach),
        "clearance_m": s["constraint"].get("clear", round(max(foot) * 0.5, 1)),
        "future_requirements": {
            "collision": "static proxies per building; terrain collision stays independent (collide_radius 360 m)",
            "navigation": "navmesh baked per village sector, joined to the open-world grid at the access routes",
            "connection_points": "access route ends listed above; underground sites list surface entrances separately",
        },
        "adjustable": st.startswith("UNDESIGNED"),
    }
    if sid == "ta_koro":
        lf = bp["lake_of_fire"]
        rec["lake_of_fire"] = {"rock_m": lf["rock_m"], "usable_m": lf["usable_m"], "rock_top_m": lf["rock_top_m"],
                               "lava_level_m": lf["lava_level_m"], "bridge_direction": lf["bridge_direction"]}
    if sid == "ga_koro":
        rec["water_level_m"] = 0.0
    sites[sid] = rec

doc = {"schema": 1, "generated_from": {"blueprint": "design/mata-nui-reborn/blueprint/blueprint.json",
                                       "terrain_tag": TAG, "seed": meta["seed"]},
       "frame": bp["frame"], "no_buildings_in_normal_play": True, "sites": sites}
dst = f"{ROOT}/design/mata-nui-reborn/data"
os.makedirs(dst, exist_ok=True)
json.dump(doc, open(f"{dst}/village-sites.json", "w"), indent=1)
for sid, r in sites.items():
    m = r["measured"]
    print(f"{sid:10s} {r['region']:3s} ground {m['ground_m']['centre']:7.1f} m  mean slope {m['slope_deg']['mean']:5.1f}  flat<8deg {m['flat_fraction_under_8deg']:.2f}  under water {m['underwater_fraction']:.2f}  routes {[e['route'] for e in r['access_routes'][:3]]}")
