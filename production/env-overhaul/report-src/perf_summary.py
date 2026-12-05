"""
THE PERFORMANCE SECTION'S SUMMARY ("In short"), written from the final runs (observations only: SwiftShader on a
desktop CPU; nothing here is a phone's frame rate).

    python3 perf_summary.py <repo root> <perf log, 0.26.4> <perf log, 0.25.0> <APK size line> \
        [<memsplit 0.26.4> <memsplit 0.25.0>] > perf_summary.md

Reads the 21 day cameras of the before and after pictures (envshots.json in production/qa/evidence/env-overhaul/before
and after) and the two builds' performance scenes (perfscenes.cjs's JSON lines: the scenes, the straight runs, the
load and the heap). The fourth argument is the APK line as the report gives it (sizes are not measured here). The
optional tools/matanui/memsplit.cjs outputs (JSON) add the textures that only the compiled shaders refer to, which the scenes'
textureMB leaves out.
"""
import json
import os
import statistics
import sys

REGIONS = ['ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini']
KINDS = ['ground', 'distant', 'dense']


def jsonl(p):
    out = []
    with open(p, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line.startswith('{'):
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
    return out


def shots(p):
    with open(p, encoding='utf-8') as f:
        d = json.load(f)
    return {s['shot']: s for s in (d.get('shots') or d.get('results') or []) if 'shot' in s}


def n(v, d=0):
    return f'{v:,.{d}f}'


def x(v):
    return f'×{v:.2f}'


def small(mb):
    return 'under 0.1 MB' if mb < 0.1 else f'{mb:.1f} MB'


def summary(root, perf_new, perf_base, apk_line, ms_new=None, ms_base=None):
    ev = os.path.join(root, 'production/qa/evidence/env-overhaul')
    sb, sa = shots(os.path.join(ev, 'before/envshots.json')), shots(os.path.join(ev, 'after/envshots.json'))
    cams = [f'{r}-{k}' for r in REGIONS for k in KINDS if f'{r}-{k}' in sb and f'{r}-{k}' in sa]
    assert len(cams) == 21, f'{len(cams)} cameras on both builds'
    rt = {c: sa[c]['triangles'] / sb[c]['triangles'] for c in cams}
    rc = {c: sa[c]['calls'] / sb[c]['calls'] for c in cams}
    top_a = max(cams, key=lambda c: sa[c]['triangles'])
    top_b = max(cams, key=lambda c: sb[c]['triangles'])

    pf, pb = jsonl(perf_new), jsonl(perf_base)
    fs = {s['scene']: s for s in pf if 'scene' in s}
    bs = {s['scene']: s for s in pb if 'scene' in s}
    scenes = [s for s in fs if s in bs]
    assert scenes, 'no scene on both builds'
    st = [fs[s]['triangles'] / bs[s]['triangles'] for s in scenes]
    sc = [fs[s]['calls'] / bs[s]['calls'] for s in scenes]
    rm_f = statistics.median(fs[s]['renderMsMedian'] for s in scenes)
    rm_b = statistics.median(bs[s]['renderMsMedian'] for s in scenes)
    rm_top = max(scenes, key=lambda s: fs[s]['renderMsMedian'])

    fr = {(r['run'], r['speed']): r for r in pf if 'run' in r}
    br = {(r['run'], r['speed']): r for r in pb if 'run' in r}
    runs = [k for k in fr if k in br]
    p95 = lambda R, k, w: R[k][w]['p95']
    worst = lambda R, w: max(R[k][w]['max'] for k in runs)
    hf = next((h for h in pf if 'entered' in h), {})
    hb = next((h for h in pb if 'entered' in h), {})
    mem = lambda h: (h.get('memory') or {}).get('world') or {}
    tot = lambda h: mem(h).get('heapMB', 0) + mem(h).get('buffersMB', 0)
    beach = 'ta-wahi-beach-start'

    lines = [
        f"- **What is drawn.** At the 21 fixed cameras, 0.26.4 draws {x(statistics.median(rt.values()))} the triangles of "
        f"0.25.0 at the median ({x(min(rt.values()))} to {x(max(rt.values()))}) with {x(statistics.median(rc.values()))} "
        f"the draw calls ({x(min(rc.values()))} to {x(max(rc.values()))}). Its heaviest frame is `{top_a}`, "
        f"{n(sa[top_a]['triangles'])} triangles in {sa[top_a]['calls']} draw calls; 0.25.0's is `{top_b}`, "
        f"{n(sb[top_b]['triangles'])} in {sb[top_b]['calls']}. At the {len(scenes)} scenes, the triangles are "
        f"{x(statistics.median(st))} at the median ({x(min(st))} to {x(max(st))}) and the draw calls "
        f"{x(statistics.median(sc))} ({x(min(sc))} to {x(max(sc))}).",
        f"- **Time to draw a frame** (SwiftShader on this machine's CPU, which only compares the builds): the median "
        f"over the {len(scenes)} scenes is {rm_f:.1f} ms on 0.26.4 against {rm_b:.1f} ms on 0.25.0; the slowest scene on "
        f"0.26.4 is `{rm_top}`, {fs[rm_top]['renderMsMedian']:.1f} ms ({bs[rm_top]['renderMsMedian']:.1f} ms on 0.25.0).",
        (f"- **Streaming at speed:** over the {len(runs)} straight runs, the island's own work in a frame has a p95 of at "
         f"most {max(p95(fr, k, 'updateMs') for k in runs):.2f} ms on 0.26.4 ({max(p95(br, k, 'updateMs') for k in runs):.2f} ms "
         f"on 0.25.0), and its slowest single frame takes {worst(fr, 'updateMs'):.1f} ms ({worst(br, 'updateMs'):.1f} ms); "
         f"the camera pass's p95 is at most {max(p95(fr, k, 'viewMs') for k in runs):.2f} ms "
         f"({max(p95(br, k, 'viewMs') for k in runs):.2f} ms)." if runs else
         "- **Streaming at speed:** no straight run was measured on both builds."),
        (f"- **Loading:** reading and decoding the island takes {n(hf['entered']['loadMs'])} ms against "
         f"{n(hb['entered']['loadMs'])} ms, and building it round the start {n(hf['entered']['enterMs'])} ms against "
         f"{n(hb['entered']['enterMs'])} ms." if hf.get('entered') and hb.get('entered') else
         "- **Loading:** not measured on both builds."),
        f"- **Memory** at the beach start: "
        + (f"the JS heap (V8 and array buffers) {tot(hb):.1f} MB → {tot(hf):.1f} MB; " if mem(hf) and mem(hb) else '')
        + (f"the textures {ms_base['textures']['allMB']:.1f} MB → {ms_new['textures']['allMB']:.1f} MB, of which the tables "
           f"count {bs[beach]['textureMB']:.1f} MB → {fs[beach]['textureMB']:.1f} MB (the other "
           f"{ms_new['textures']['compiledOnlyMB']:.1f} MB, {small(ms_base['textures']['compiledOnlyMB'])} on 0.25.0, are "
           f"textures that only compiled shaders refer to); the island's geometry "
           f"{bs[beach]['islandGeometryMB']:.1f} MB → {fs[beach]['islandGeometryMB']:.1f} MB."
           if ms_new and ms_base and beach in fs and beach in bs else
           f"the textures {bs[beach]['textureMB']:.1f} MB → {fs[beach]['textureMB']:.1f} MB, the island's geometry "
           f"{bs[beach]['islandGeometryMB']:.1f} MB → {fs[beach]['islandGeometryMB']:.1f} MB." if beach in fs and beach in bs
           else 'the beach start was not measured on both builds.'),
        f"- **Package:** {apk_line}",
        "- **Not measured:** the frame rate on an Android phone. No phone was available, and none of the times above is a "
        "phone's: the counts carry over to a phone, the times do not.",
    ]
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    root, perf_new, perf_base, apk_line = sys.argv[1:5]
    ms = [json.load(open(q, encoding='utf-8')) for q in sys.argv[5:7]] if len(sys.argv) >= 7 else [None, None]
    sys.stdout.write(summary(root, perf_new, perf_base, apk_line, *ms))
