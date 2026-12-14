#!/usr/bin/env python3
"""Read-only analysis of the perflab raw .jsonl files (evidence-quality review).
Usage: python3 -I analyze.py <perflab dir>
Prints: head lines, within-pass repeatability (whole vs scale-1), paired-pass consistency.
"""
import json, sys, os, glob, statistics as st

D = sys.argv[1]

def load(fn):
    rows = [json.loads(l) for l in open(os.path.join(D, fn)) if l.strip()]
    head = rows[0]
    scenes = {r['scene']: r for r in rows[1:] if 'scene' in r}
    extra = [r for r in rows[1:] if 'scene' not in r]
    return head, scenes, extra

def whole(r): return r['whole']['ms']
def scale1(r):
    # the scale-curve point at scale 1 (the same frame measured again, later in the pass)
    for q in r.get('scales', []):
        if abs(q['scale'] - 1) < 1e-9:
            return q['ms']
    return None
def kept(r):
    s = scale1(r)
    w = whole(r)
    return min(w, s) if s is not None else w

print('=== HEAD LINES ===')
for fn in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    h, sc, ex = load(os.path.basename(fn))
    print(f"{os.path.basename(fn):44s} dist={h.get('dist')!s:28s} size={h.get('size')} frames={h.get('frames')} settle={h.get('settle')} ladder={h.get('ladder')} ratio={h.get('ratio')} settleRatio={h.get('settleRatio')} canvas={h.get('canvas')} views={h.get('views')} scenes={len(sc)} extra={len(ex)} build={h.get('build')}")

print()
print('=== WITHIN-PASS REPEATABILITY: whole vs scale-1 (the same frame, measured twice in one pass) ===')
diffs = []
for fn in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    h, sc, ex = load(os.path.basename(fn))
    for name, r in sc.items():
        s = scale1(r)
        if s is None: continue
        w = whole(r)
        d = (s - w) / w * 100
        diffs.append((os.path.basename(fn), name, w, s, d))
for fn, name, w, s, d in diffs:
    print(f"{fn:44s} {name:18s} whole={w:8.1f} scale1={s:8.1f} diff={d:+6.1f}%")
ad = [abs(x[4]) for x in diffs]
print(f"n={len(ad)} mean|diff|={st.mean(ad):.1f}% median|diff|={st.median(ad):.1f}% max|diff|={max(ad):.1f}%  share>10%={sum(1 for a in ad if a>10)/len(ad)*100:.0f}%  share>15%={sum(1 for a in ad if a>15)/len(ad)*100:.0f}%")
