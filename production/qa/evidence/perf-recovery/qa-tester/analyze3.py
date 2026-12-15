#!/usr/bin/env python3
"""Third pass: the 'view' claims (one setting changed inside a pass) against BOTH baselines (whole = first measurement,
matched scale point = last measurement of the same frame).
Usage: python3 -I analyze3.py <perflab dir>
"""
import json, sys, os, math

D = sys.argv[1]

def load(fn):
    rows = [json.loads(l) for l in open(os.path.join(D, fn)) if l.strip()]
    return rows[0], {r['scene']: r for r in rows[1:] if 'scene' in r}

def matched(head, r):
    ratio = head.get('ratio')
    w, h = [int(x) for x in head['size'].split('x')]
    want = [math.floor(w * ratio), math.floor(h * ratio)]
    for q in r.get('scales', []):
        if list(q['buffer']) == want:
            return q['ms']
    return None

def views(fn, names):
    h, sc = load(fn)
    print(f"--- {fn}")
    print(f"{'scene':16s} {'whole':>8s} {'last':>8s} " + ' '.join(f"{n:>26s}" for n in names))
    for s, r in sc.items():
        w = r['whole']['ms']; l = matched(h, r)
        cells = []
        for n in names:
            v = (r.get('views') or {}).get(n)
            if not v or 'ms' not in v:
                cells.append(f"{'-':>26s}")
                continue
            dw = (v['ms'] - w) / w * 100
            dl = (v['ms'] - l) / l * 100 if l else float('nan')
            both = 'BOTH' if (dw <= -10 and dl <= -10) else ('both>=+10' if (dw >= 10 and dl >= 10) else 'noise')
            cells.append(f"{v['ms']:7.0f} {dw:+5.0f}%/{dl:+5.0f}% {both:>7s}")
        print(f"{s:16s} {w:8.1f} {l if l is not None else float('nan'):8.1f} " + ' '.join(f"{c:>26s}" for c in cells))

views('run9-0.31.1-b-order-parts.jsonl', ['coverorder', 'propsorder', 'rocksafter'])
views('run10-rocks-before.jsonl', ['rocksbefore'])
views('T1-0.31.1-b-full-quality.jsonl', ['aniso1', 'groundaniso2', 'detail30', 'nodetail'])

# other built-in A/B items in every pass: noShadowPass, drawOrderOff, drawOrderAllOff vs whole (adjacent measurements)
print()
print('--- run8 (1316x823) shadow pass / draw-order items against whole (adjacent measurements in one pass)')
for fn in ['run8-1-0.31.1.jsonl', 'run8-2-0.31.0.jsonl', 'run8-3-0.31.0.jsonl', 'run8-4-0.31.1.jsonl']:
    h, sc = load(fn)
    print(fn)
    for s, r in sc.items():
        w = r['whole']['ms']
        out = []
        for k in ('noShadowPass', 'drawOrderOff', 'drawOrderAllOff'):
            if k in r:
                out.append(f"{k}:{(r[k]['ms']-w)/w*100:+5.0f}%")
        print(f"  {s:16s} whole={w:7.1f} " + ' '.join(out))

# the shader rung: rung 6 against rung 5 (different files = different passes)
print()
print('--- shader rung: rung5 vs rung6 at 1027x642 (single pass each; kept = min(whole, last))')
h5, s5 = load('run10-rung5.jsonl'); h6, s6 = load('run10-rung6.jsonl')
for s in s5:
    if s not in s6: continue
    a = min(s5[s]['whole']['ms'], matched(h5, s5[s])); b = min(s6[s]['whole']['ms'], matched(h6, s6[s]))
    aw = s5[s]['whole']['ms']; bw = s6[s]['whole']['ms']
    print(f"  {s:16s} rung5 whole={aw:7.1f} last={matched(h5,s5[s]):7.1f} kept={a:7.1f} | rung6 whole={bw:7.1f} last={matched(h6,s6[s]):7.1f} kept={b:7.1f} | kept {(b/a-1)*100:+5.0f}%  whole-only {(bw/aw-1)*100:+5.0f}%  last-only {(matched(h6,s6[s])/matched(h5,s5[s])-1)*100:+5.0f}%")

# the tablet-buffer before/after table (section 1.2): reproduction of each cell with the kept rule
print()
print('--- section 1.2 reproduction (kept rule): 0.31.0 full / 0.31.0 9of9 / 0.31.1 full / 0.31.1 last rung')
def k(fn, s):
    h, sc = load(fn)
    if s not in sc: return None
    m = matched(h, sc[s]); w = sc[s]['whole']['ms']
    return min(w, m) if m is not None else w
rows = [('beach-to-takoro', ['T4-0.31.0-full-quality.jsonl'], ['T3-0.31.0-9of9.jsonl']),
        ('approach', ['run11-0.31.0-full-quality.jsonl'], ['run11-0.31.0-9of9.jsonl']),
        ('bridge', ['T4-0.31.0-full-quality.jsonl'], ['T3-0.31.0-9of9.jsonl']),
        ('gate', ['run11-0.31.0-full-quality.jsonl'], ['run11-0.31.0-9of9.jsonl']),
        ('court', ['T4-0.31.0-full-quality.jsonl'], ['T3-0.31.0-9of9.jsonl']),
        ('lavafalls', ['run11-0.31.0-full-quality.jsonl'], ['run11-0.31.0-9of9.jsonl']),
        ('ga-wahi-far', ['run11-0.31.0-full-quality.jsonl'], ['run11-0.31.0-9of9.jsonl'])]
for s, f0, f9 in rows:
    a = k(f0[0], s); b = k(f9[0], s); c = k('run10-full-quality.jsonl', s); d = k('run10-last-rung.jsonl', s)
    print(f"  {s:16s} 0.31.0 full={a:7.0f}  0.31.0 9/9={b:7.0f}  0.31.1 full={c:7.0f}  0.31.1 last={d:7.0f}   full {(c/a-1)*100:+4.0f}%  last-rung {(d/b-1)*100:+4.0f}%   | 0.31.1 last vs 0.31.0 9/9 = {b/d:4.1f}x")
