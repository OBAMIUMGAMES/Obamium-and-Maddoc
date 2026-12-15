#!/usr/bin/env python3
"""Second pass: matched-buffer repeatability and reproduction of the report's paired tables.
Usage: python3 -I analyze2.py <perflab dir>
"""
import json, sys, os, glob, math, statistics as st

D = sys.argv[1]

def load(fn):
    rows = [json.loads(l) for l in open(os.path.join(D, fn)) if l.strip()]
    head = rows[0]
    scenes = {r['scene']: r for r in rows[1:] if 'scene' in r}
    return head, scenes

def matched_scale(head, r):
    """the scale point whose buffer equals the buffer `whole` was drawn at"""
    ratio = head.get('ratio')
    if not ratio:
        return None
    w, h = [int(x) for x in head['size'].split('x')]
    want = [math.floor(w * ratio), math.floor(h * ratio)]
    for q in r.get('scales', []):
        if list(q['buffer']) == want:
            return q['ms']
    return None

def whole(r): return r['whole']['ms']
def kept(head, r):
    s = matched_scale(head, r)
    w = whole(r)
    return min(w, s) if s is not None else w

print('=== A. MATCHED-BUFFER repeatability (whole vs the same-buffer scale point, same pass) ===')
allrel = []
byfile = {}
for fn in sorted(glob.glob(os.path.join(D, '*.jsonl'))):
    b = os.path.basename(fn)
    h, sc = load(b)
    rel = []
    for name, r in sc.items():
        s = matched_scale(h, r)
        if s is None: continue
        w = whole(r)
        rel.append((name, (s - w) / w * 100))
    byfile[b] = rel
    allrel += [x[1] for x in rel]
print(f"n={len(allrel)} mean|d|={st.mean(abs(x) for x in allrel):.1f}% median|d|={st.median(abs(x) for x in allrel):.1f}% p90|d|={sorted(abs(x) for x in allrel)[int(0.9*len(allrel))]:.1f}% max|d|={max(abs(x) for x in allrel):.1f}%  share>10%={sum(1 for a in allrel if abs(a)>10)/len(allrel)*100:.0f}%  share>15%={sum(1 for a in allrel if abs(a)>15)/len(allrel)*100:.0f}%  signed-mean={st.mean(allrel):+.1f}% (negative = the later measurement is faster)")
for b, rel in byfile.items():
    if rel: print(f"  {b:44s} " + ' '.join(f"{n[:8]}:{d:+.0f}%" for n, d in rel))

SCENES = ['beach-to-takoro', 'approach', 'bridge', 'gate', 'court', 'lavafalls', 'ga-wahi-far']

def paired(title, files, labels):
    """files: 4 files in pass order; labels: build of each pass, e.g. ['A','B','B','A']"""
    print()
    print(f"=== {title} ===")
    data = {}
    for f in files:
        h, sc = load(f)
        data[f] = (h, sc)
    names = set(labels)
    for mode in ('kept', 'whole'):
        print(f"-- value rule: {mode}")
        print(f"{'scene':16s} " + ' '.join(f"{f.split('-')[1] + '-' + labels[i]:>9s}" for i, f in enumerate(files)) + "   mean(X)  mean(Y)  Y vs X   adj-pair ratios (pass1/2, pass3/4)   spread X  spread Y")
        for s in SCENES:
            vals = []
            ok = True
            for f in files:
                h, sc = data[f]
                if s not in sc: ok = False; break
                vals.append(kept(h, sc[s]) if mode == 'kept' else whole(sc[s]))
            if not ok: continue
            xs = [v for v, l in zip(vals, labels) if l == sorted(names)[0]]
            ys = [v for v, l in zip(vals, labels) if l == sorted(names)[1]]
            mx, my = st.mean(xs), st.mean(ys)
            sx = abs(xs[0] - xs[1]) / mx * 100
            sy = abs(ys[0] - ys[1]) / my * 100
            # adjacent pairs: (pass1 vs pass2) and (pass3 vs pass4): ratio of Y over X
            def ratio(i, j):
                a, b = vals[i], vals[j]
                x = a if labels[i] == sorted(names)[0] else b
                y = b if labels[i] == sorted(names)[0] else a
                return (y / x - 1) * 100
            print(f"{s:16s} " + ' '.join(f"{v:9.1f}" for v in vals) + f"  {mx:8.1f} {my:8.1f} {(my/mx-1)*100:+6.1f}%   {ratio(0,1):+6.1f}% {ratio(2,3):+6.1f}%   {sx:6.1f}%  {sy:6.1f}%")

# run8: passes in order: 1=0.31.1, 2=0.31.0, 3=0.31.0, 4=0.31.1 ; X = 0.31.0 (sorted first label '0'), Y = 0.31.1
paired('run 8: 0.31.1 (Y) vs 0.31.0 (X) on 1316x823, order Y X X Y',
       ['run8-1-0.31.1.jsonl', 'run8-2-0.31.0.jsonl', 'run8-3-0.31.0.jsonl', 'run8-4-0.31.1.jsonl'],
       ['Y', 'X', 'X', 'Y'])
# for sorting labels: sorted(['X','Y']) = X,Y so X first -> ok
paired('run 12 Ga-Wahi only: order X Y Y X (X=0.31.0, Y=0.31.1)',
       ['run12-5-0.31.0.jsonl', 'run12-6-0.31.1.jsonl', 'run12-7-0.31.1.jsonl', 'run12-8-0.31.0.jsonl'],
       ['X', 'Y', 'Y', 'X'])
paired('run 10f: grain fix cost: X=0.31.1-c (without), Y=0.31.1 (with), order X Y Y X',
       ['run10f-1-0.31.1-c.jsonl', 'run10f-2-0.31.1.jsonl', 'run10f-3-0.31.1.jsonl', 'run10f-4-0.31.1-c.jsonl'],
       ['X', 'Y', 'Y', 'X'])
