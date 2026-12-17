#!/usr/bin/env python3
"""Markdown comparison of foliage benchmark runs.

Reads the summary.json files written by native-godot/tests/reborn/foliage_bench.gd and prints one table:
rows = metrics, columns = runs. Optional --route limits the frame statistics to one route (le_walk, le_canopy, le_aerial)
instead of the aggregate over all measured frames. Also lists the screenshot file names and the run labels.

    python3 -I tools/reborn/foliage_bench_report.py production/qa/evidence/reborn/fol0_base_r1 \
        production/qa/evidence/reborn/fol0_base_r2 [--route le_walk] [--delta]

Each argument is a run folder or a summary.json path. With --delta a last column shows run N relative to run 1.

Matrix mode reads every fol4_* run of the matrix script (tools/reborn/foliage_bench_matrix.sh) and prints the per-config table, the deltas
against the clean baseline and the current default, the noise band from the repeats and a per-flag verdict:

    python3 -I tools/reborn/foliage_bench_report.py --matrix production/qa/evidence/reborn [--route le_walk]

A flag is ENABLE BY DEFAULT only when its draws or its median frame time improve beyond the noise band while draws, primitives and p95 do
not regress beyond it; otherwise KEEP OFF. The stills (fol4_s_* runs, identical shader TIME) are compared pixel by pixel when Pillow is present.
Frame times from a software rasteriser (llvmpipe under Xvfb) are NOT mobile numbers; draws, primitives, objects,
instances and memory are exact renderer counters. Original code, no third-party dependencies.
"""
import argparse
import json
import os
import re
import sys

ROUTES = ("le_walk", "le_canopy", "le_aerial")


def load(path):
    if os.path.isdir(path):
        path = os.path.join(path, "summary.json")
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    data["_path"] = path
    return data


def pick(summary, route):
    """Frame statistics block of one route, or the aggregate when route is None."""
    if route:
        return summary.get("routes", {}).get(route, {})
    return summary.get("all", {})


def get(block, *keys):
    cur = block
    for k in keys:
        if not isinstance(cur, dict) or k not in cur:
            return None
        cur = cur[k]
    return cur


def fmt(v, digits=2):
    if v is None:
        return "-"
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, int):
        return f"{v:,}"
    if isinstance(v, float):
        if abs(v) >= 1000:
            return f"{v:,.0f}"
        return f"{v:.{digits}f}"
    return str(v)


def delta(a, b):
    if a is None or b is None or not isinstance(a, (int, float)) or not isinstance(b, (int, float)):
        return "-"
    if a == 0:
        return "-" if b == 0 else "n/a"
    return f"{(b - a) / abs(a) * 100:+.1f}%"


def metrics(summary, route):
    blk = pick(summary, route)
    st = lambda *k: get(blk, *k)  # noqa: E731
    head = summary.get("headline", {})
    peak = summary.get("peak_mb", {})
    rows = [
        ("frames measured", st("frames"), 0),
        ("frame ms p50", st("ms", "p50"), 2),
        ("frame ms p90", st("ms", "p90"), 2),
        ("frame ms p95", st("ms", "p95"), 2),
        ("frame ms p99", st("ms", "p99"), 2),
        ("frame ms max", st("ms", "max"), 2),
        ("frame ms mean", st("ms", "mean"), 2),
        ("draw calls mean", st("draws", "mean"), 1),
        ("draw calls p95", st("draws", "p95"), 0),
        ("draw calls max", st("draws", "max"), 0),
        ("primitives mean", st("prims", "mean"), 0),
        ("primitives max", st("prims", "max"), 0),
        ("objects in frame mean", st("objs", "mean"), 1),
        ("objects in frame max", st("objs", "max"), 0),
        ("scatter instances (max, route)", st("scatter_instances_max"), 0),
        ("scatter chunks (max, route)", st("chunks_max"), 0),
        ("streaming spikes (>3x median)", st("spike_count"), 0),
        ("peak static mem MB (run)", peak.get("mem_static_mb"), 1),
        ("peak texture mem MB (run)", peak.get("mem_tex_mb"), 1),
        ("peak buffer mem MB (run)", peak.get("mem_buf_mb"), 1),
        ("peak video mem MB (run)", peak.get("mem_vid_mb"), 1),
        ("peak RSS MB (run)", peak.get("rss_mb"), 1),
        ("scatter instances (peak, run)", summary.get("scatter_instances_peak"), 0),
        ("cold load ms (first stable frame)", get(summary, "load", "ms"), 0),
        ("cold load frames", get(summary, "load", "frames"), 0),
        ("cold load capped", get(summary, "load", "capped"), 0),
        ("cold terrain load ms (sync)", get(summary, "load", "terrain_ms"), 0),
        ("cold scatter flush ms (all builds)", get(summary, "load", "flush_ms"), 0),
        ("cold flush instances", get(summary, "load", "flush_instances"), 0),
        ("cold flush chunks (MultiMeshes)", get(summary, "load", "flush_chunks"), 0),
        ("scatter builds (run)", get(summary, "scatter_stats", "builds"), 0),
        ("scatter worst single build ms", None if get(summary, "scatter_stats", "build_usec_max") is None else get(summary, "scatter_stats", "build_usec_max") / 1000.0, 1),
        ("scatter instance buffers MB", None if get(summary, "scatter_stats", "buffer_bytes") is None else get(summary, "scatter_stats", "buffer_bytes") / 1048576.0, 2),
        ("scatter draw estimate (all live)", get(summary, "scatter_stats", "draw_estimate"), 0),
        ("AABB volume legacy (m3, sum)", get(summary, "scatter_stats", "aabb_vol_legacy"), 0),
        ("AABB volume conservative (m3, sum)", get(summary, "scatter_stats", "aabb_vol_cons"), 0),
    ]
    for rn in ROUTES:
        if rn in summary.get("settle", {}):
            rows.append((f"settle after teleport to {rn} ms", summary["settle"][rn].get("ms"), 0))
    shots = summary.get("shots", {})
    for view in ("ground", "canopy", "aerial"):
        if view in shots:
            rows.append((f"still {view}: draws", shots[view].get("draws"), 0))
            rows.append((f"still {view}: primitives", shots[view].get("prims"), 0))
            rows.append((f"still {view}: objects", shots[view].get("objs"), 0))
    return rows


def group_of(tag):
    """fol4_cell32_r2 -> cell32: repeats of one configuration share a group."""
    name = tag[len("fol4_"):] if tag.startswith("fol4_") else tag
    return re.sub(r"_r\d+$", "", name)


def route_metrics(summary, route):
    """The scalar metrics of one run for one route (or None per metric when absent)."""
    blk = pick(summary, route)
    peak = summary.get("peak_mb", {})
    st = summary.get("scatter_stats", {})
    return {
        "p50": get(blk, "ms", "p50"), "p95": get(blk, "ms", "p95"), "p99": get(blk, "ms", "p99"), "max": get(blk, "ms", "max"),
        "mean": get(blk, "ms", "mean"), "draws": get(blk, "draws", "mean"), "prims": get(blk, "prims", "mean"),
        "tex": peak.get("mem_tex_mb"), "buf": peak.get("mem_buf_mb"), "static": peak.get("mem_static_mb"), "rss": peak.get("rss_mb"),
        "spikes": get(blk, "spike_count"), "flush": get(summary, "load", "flush_ms"), "load": get(summary, "load", "ms"), "inst": get(blk, "scatter_instances_max"),
        "instbuf": None if st.get("buffer_bytes") is None else st["buffer_bytes"] / 1048576.0,
    }


def mean(vals):
    vals = [v for v in vals if v is not None]
    return sum(vals) / len(vals) if vals else None


def spread_pct(vals):
    vals = [v for v in vals if v is not None]
    if len(vals) < 2 or mean(vals) in (None, 0):
        return None
    return (max(vals) - min(vals)) / mean(vals) * 100.0


def rel(a, b):
    """b relative to a in percent; None when undefined."""
    if a is None or b is None or a == 0:
        return None
    return (b - a) / abs(a) * 100.0


def pct(v):
    return "-" if v is None else f"{v:+.1f}%"


def still_diff(root, tag_a, tag_b):
    """Fraction of pixels differing by more than 8/255 per channel for the three stills, or None without Pillow / files."""
    try:
        from PIL import Image, ImageChops
    except ImportError:
        return None
    out = {}
    for view in ("ground", "canopy", "aerial"):
        pa = os.path.join(root, tag_a, f"{view}_{tag_a}.png")
        pb = os.path.join(root, tag_b, f"{view}_{tag_b}.png")
        if not (os.path.isfile(pa) and os.path.isfile(pb)):
            return None
        a = Image.open(pa).convert("RGB")
        b = Image.open(pb).convert("RGB")
        d = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 8 else 0)
        px = d.get_flattened_data() if hasattr(d, "get_flattened_data") else d.getdata()   # getdata is deprecated in Pillow 14
        out[view] = sum(1 for v in px if v) / float(a.size[0] * a.size[1]) * 100.0
    return out


def matrix(root, route):
    runs = {}
    for d in sorted(os.listdir(root)):
        sp = os.path.join(root, d, "summary.json")
        if d.startswith("fol4_") and os.path.isfile(sp):
            runs[d] = load(sp)
    groups = {}
    for tag, sm in runs.items():
        g = group_of(tag)
        if g.startswith("canopy_") or g in ("idle",) or g.startswith("s_"):
            continue
        groups.setdefault(g, []).append((tag, sm))
    if "base" not in groups or "cur_default" not in groups:
        print("matrix needs base_r* and cur_default_r* runs", file=sys.stderr)
        return 1
    per = {g: [route_metrics(sm, route) for _t, sm in lst] for g, lst in groups.items()}
    avg = {g: {k: mean([r[k] for r in lst]) for k in lst[0]} for g, lst in per.items()}

    # noise band: the largest relative spread among the 3-repeat configurations (base, cur_default) per metric
    keys = ("p50", "p95", "p99", "max", "mean", "draws", "prims", "flush", "rss")
    band = {}
    for k in keys:
        sp = [spread_pct([r[k] for r in per[g]]) for g in ("base", "cur_default")]
        sp = [x for x in sp if x is not None]
        band[k] = max(sp) if sp else 0.0
    print(f"### Matrix, route {route or 'all'}: desktop software GL (llvmpipe), not a mobile number; GPU time is unavailable in gl_compatibility")
    print()
    print("Noise band (largest (max-min)/mean over the repeats of base_main and cur_default; a delta inside it is noise):")
    print()
    print("| metric | " + " | ".join(keys) + " |")
    print("|---|" + "---:|" * len(keys))
    print("| band | " + " | ".join(f"{band[k]:.1f}%" for k in keys) + " |")
    print()
    for g in ("base", "cur_default"):
        print(f"- `{g}` repeats ({len(per[g])}): p50 " + ", ".join(fmt(r["p50"]) for r in per[g]) + " ms; p95 " + ", ".join(fmt(r["p95"]) for r in per[g])
              + " ms; draws " + ", ".join(fmt(r["draws"], 1) for r in per[g]))
    flag_pairs = [(g, spread_pct([r["p50"] for r in per[g]])) for g in per if g not in ("base", "cur_default") and len(per[g]) > 1]
    if flag_pairs:
        print("- spread of p50 between the repeats of each flag run: " + ", ".join(f"{g} {sp:.1f}%" for g, sp in flag_pairs if sp is not None))
    print()
    order = ["base", "cur_default"] + [g for g in groups if g not in ("base", "cur_default")]
    print("| config | runs | p50 ms | p95 ms | p99 ms | max ms | draws mean | prims mean | tex MB | static MB | buf MB | RSS MB | spikes | cold flush ms | cold load ms | "
          "d p50 vs base | d p50 vs cur | d draws vs cur | d prims vs cur |")
    print("|---|---:|" + "---:|" * 17)
    b, c = avg["base"], avg["cur_default"]
    for g in order:
        a = avg[g]
        print(f"| {g} | {len(per[g])} | {fmt(a['p50'])} | {fmt(a['p95'])} | {fmt(a['p99'])} | {fmt(a['max'])} | {fmt(a['draws'], 1)} | {fmt(a['prims'], 0)} | "
              f"{fmt(a['tex'], 1)} | {fmt(a['static'], 1)} | {fmt(a['buf'], 1)} | {fmt(a['rss'], 0)} | {fmt(a['spikes'], 1)} | {fmt(a['flush'], 0)} | {fmt(a['load'], 0)} | "
              f"{pct(rel(b['p50'], a['p50']))} | {pct(rel(c['p50'], a['p50']))} | {pct(rel(c['draws'], a['draws']))} | {pct(rel(c['prims'], a['prims']))} |")
    print()
    print("Verdicts (reference = cur_default; band = the noise band above; exact counters use a 0.5 % floor):")
    print()
    print("| flag run | draws | p50 | p95 | prims | memory (tex/buf/RSS) | stills vs cur_default (% px > 8/255: ground/canopy/aerial) | verdict |")
    print("|---|---|---|---|---|---|---|---|")
    for g in order[2:]:
        a = avg[g]
        dd, dp50, dp95, dpr = rel(c["draws"], a["draws"]), rel(c["p50"], a["p50"]), rel(c["p95"], a["p95"]), rel(c["prims"], a["prims"])
        floor = max(band["draws"], 0.5)
        better_draws = dd is not None and dd < -floor
        better_cpu = dp50 is not None and dp50 < -band["p50"]
        worse = [n for n, v, bd in (("draws", dd, floor), ("p95", dp95, band["p95"]), ("prims", dpr, max(band["prims"], 0.5))) if v is not None and v > bd]
        memd = [rel(c[k], a[k]) for k in ("tex", "buf", "rss")]
        sd = still_diff(root, "fol4_s_cur_default", f"fol4_s_{g}") if os.path.isdir(os.path.join(root, f"fol4_s_{g}")) else None
        sd_txt = "n/a" if sd is None else "/".join(f"{sd[v]:.2f}" for v in ("ground", "canopy", "aerial"))
        perf_ok = (better_draws or better_cpu) and not worse
        if perf_ok and sd is not None and max(sd.values()) < 0.5:
            verdict = "ENABLE BY DEFAULT (stills match)"
        elif perf_ok:
            verdict = "PERF-ELIGIBLE, visual sign-off needed (" + ("stills differ" if sd is not None else "no stills") + ")"
        else:
            why = "regresses " + ",".join(worse) if worse else "within noise"
            verdict = f"KEEP OFF ({why})"
        print(f"| {g} | {pct(dd)} | {pct(dp50)} | {pct(dp95)} | {pct(dpr)} | " + " / ".join(pct(x) for x in memd) + f" | {sd_txt} | {verdict} |")
    stills = {d[len("fol4_s_"):]: load(os.path.join(root, d, "summary.json")) for d in sorted(os.listdir(root))
              if d.startswith("fol4_s_") and os.path.isfile(os.path.join(root, d, "summary.json"))}
    if stills:
        print()
        print("Still views (exact counters, no noise; fixed frame sequence, so shader TIME is identical across configs):")
        print()
        print("| config | ground draws | ground prims | canopy draws | canopy prims | aerial draws | aerial prims | draws vs cur (g/c/a) | prims vs cur (g/c/a) | px differing vs cur (g/c/a) |")
        print("|---|---:|---:|---:|---:|---:|---:|---|---|---|")
        ref = stills.get("cur_default")
        for g, sm in stills.items():
            sh = sm.get("shots", {})
            cells, dd, dp = [], [], []
            for v in ("ground", "canopy", "aerial"):
                cells += [fmt(get(sh, v, "draws"), 0), fmt(get(sh, v, "prims"), 0)]
                dd.append(pct(rel(get(ref or {}, "shots", v, "draws"), get(sh, v, "draws"))))
                dp.append(pct(rel(get(ref or {}, "shots", v, "prims"), get(sh, v, "prims"))))
            sd = still_diff(root, "fol4_s_cur_default", f"fol4_s_{g}")
            print(f"| {g} | " + " | ".join(cells) + " | " + " / ".join(dd) + " | " + " / ".join(dp) + " | " + ("n/a" if sd is None else "/".join(f"{sd[v]:.2f}%" for v in ("ground", "canopy", "aerial"))) + " |")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--matrix", metavar="DIR", help="matrix mode: DIR holds the fol4_* run folders (see the module docstring)")
    ap.add_argument("runs", nargs="*", help="run folders (production/qa/evidence/reborn/<tag>) or summary.json files")
    ap.add_argument("--route", choices=ROUTES, help="statistics of one route only (default: all measured frames)")
    ap.add_argument("--delta", action="store_true", help="add a column: last run relative to the first")
    args = ap.parse_args(argv)

    if args.matrix:
        return matrix(args.matrix, args.route)
    if not args.runs:
        ap.error("give run folders, or --matrix DIR")
    sums = [load(p) for p in args.runs]
    names = [s.get("tag", os.path.basename(os.path.dirname(s["_path"]))) for s in sums]
    cols = [metrics(s, args.route) for s in sums]
    label_rows = cols[0]

    print(f"### Foliage benchmark ({args.route or 'all routes'})")
    print()
    for s in sums:
        flag = s.get("foliage_cfg", "n/a")
        clock = s.get("clock", {})
        print(f"- `{s.get('tag')}`: route={s.get('route')} frames/route={s.get('frames_per_route')} only='{s.get('only', '')}' "
              f"flags=`{flag}` {s.get('foliage_note', '')} | {s.get('renderer')} | {s.get('adapter')} | {s.get('resolution')} | "
              f"fixed 1/30 clock: {fmt(clock.get('fixed_1_30'))} | {s.get('label', '')}")
    print()
    head = "| metric | " + " | ".join(names) + (" | last vs first |" if args.delta and len(sums) > 1 else " |")
    print(head)
    print("|---|" + "---:|" * (len(sums) + (1 if args.delta and len(sums) > 1 else 0)))
    for idx, (label, _v, digits) in enumerate(label_rows):
        vals = [c[idx][1] if idx < len(c) else None for c in cols]
        line = f"| {label} | " + " | ".join(fmt(v, digits) for v in vals)
        if args.delta and len(sums) > 1:
            line += " | " + delta(vals[0], vals[-1])
        print(line + " |")
    print()
    print("Screenshots:")
    for s, n in zip(sums, names):
        shots = s.get("shots", {})
        if not shots:
            print(f"- {n}: none")
            continue
        files = ", ".join(f"{k}: {v.get('file')}" for k, v in shots.items())
        print(f"- {n}: {files}")
    spikes = [(n, sp) for s, n in zip(sums, names) for sp in get(pick(s, args.route), "spikes") or []]
    if spikes:
        print()
        print("Streaming spikes (first 8 per run; frame ms vs rolling median, camera position):")
        shown = {}
        for n, sp in spikes:
            shown[n] = shown.get(n, 0) + 1
            if shown[n] <= 8:
                print(f"- {n} frame {sp['frame']} [{sp['seg']}]: {sp['ms']:.1f} ms vs {sp['median_ms']:.1f} ms at {sp['pos']} (queued jobs {sp['pend']}, terrain {sp['tpend']})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
