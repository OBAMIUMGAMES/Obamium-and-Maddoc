"""Assemble design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md from the three parts, the generated tables, the route
registry (ROUTES.md) and the final run's results.

    python3 assemble.py <repo root> production/qa/evidence/env-overhaul/checks-264 <0.26.1 results (i9)> \
        <0.26.3 results (i10)> <0.26.4 results (i11)> <out .md>

The checks that drive the game on 0.26.4 are read from the second argument, the evidence folder they are filed in
(net264-<fighter>, old264-<fighter>, collision-spec, smoke264, popin264, combat264: .txt there, or .log in the scratch
folder a run writes to). The route and location checks last ran before on 0.26.0, in i5. The counts of 0.26.1 against 0.26.0 are i9's (vs-final.json).
i10 (0.26.3) gives the baseline's performance scenes (perf-base.log, 0.25.0) and the counts of 0.26.3 against 0.26.1
(vs-fix.json, written by merge_after10.py). Everything else is 0.26.4's (i11): its performance scenes, the unit
tests, Horde and VS, the developer map, and the counts of 0.26.4 against 0.26.3 (vs-263.json, merge_after11.py).
"""
import json
import math
import os
import re
import statistics
import sys

ROOT, RES, RES9, RES10, RES11, OUT = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
HERE = os.path.dirname(os.path.abspath(__file__))
EV = os.path.join(ROOT, 'production/qa/evidence/env-overhaul')
REGIONS = [('ta', 'Ta-Wahi'), ('ga', 'Ga-Wahi'), ('po', 'Po-Wahi'), ('le', 'Le-Wahi'), ('ko', 'Ko-Wahi'), ('onu', 'Onu-Wahi'), ('kini', 'Kini-Nui')]
KINDS = [('ground', 'Ground, third person'), ('distant', 'Distant'), ('dense', 'Dense vegetation')]
FIGHTERS = [('toaku', 'Toaku'), ('tahu', 'Super Tahu'), ('dreadnought', 'Dreadnought')]


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def jsonl(p):
    out = []
    for line in read(p).splitlines():
        line = line.strip()
        if line.startswith('{'):
            try:
                out.append(json.loads(line))
            except ValueError:
                pass
    return out


def n(v, d=0):
    if v is None:
        return '-'
    return f'{v:,.{d}f}'


def ba(b, a, d=0):
    """before -> after"""
    return f'{n(b, d)} → {n(a, d)}'


def ratio(b, a):
    return a / b if b else float('nan')


parts = [read(os.path.join(HERE, f'part{i}.md')) for i in (1, 2, 3)]
doc = '\n'.join(p.rstrip('\n') + '\n' for p in parts)
sub = {}

# --- the generated tables (gen_tables.py): sources, ground, rocks, flora
t = read(os.path.join(HERE, 'tables.md')).split('<!-- split -->')
assert len(t) == 4, len(t)
sub['T_SOURCES'], sub['T_GROUND'], sub['T_ROCKS'], sub['T_FLORA'] = (x.strip('\n') for x in t)

# --- the route registry, as routesdoc.mjs wrote it into ROUTES.md
routes = read(os.path.join(ROOT, 'design/mata-nui/env-overhaul/ROUTES.md'))
m = re.search(r'<!-- registry:begin[^>]*-->\n(.*?)\n<!-- registry:end -->', routes, re.S)
reg = m.group(1).strip('\n')
reg = reg.replace('\n### Per region', '\n### The registry, per region').replace('\n### Routes', '\n### The registry: routes').replace('\n### Vaults', '\n### The registry: vaults')
sub['REGISTRY'] = reg

# --- the 21 cameras: before / after envshots.json
def shots(p):
    d = json.loads(read(p))
    return {s['shot']: s for s in (d.get('shots') or d.get('results') or []) if 'shot' in s}

sb = shots(os.path.join(EV, 'before/envshots.json'))
sa = shots(os.environ.get('AFTER_JSON') or os.path.join(EV, 'after/envshots.json'))
rows = ['| Camera | Triangles | Draw calls | Textures MB | Island geometry MB |', '|---|---|---|---|---|']
rt, rc = [], []
for r, rn in REGIONS:
    for k, kn in KINDS:
        name = f'{r}-{k}'
        b, a = sb.get(name), sa.get(name)
        if not b or not a:
            rows.append(f'| {rn}, {kn.lower()} | (missing) | | | |')
            continue
        rt.append(ratio(b['triangles'], a['triangles']))
        rc.append(ratio(b['calls'], a['calls']))
        rows.append(f"| {rn}, {kn.lower()} | {ba(b['triangles'], a['triangles'])} | {ba(b['calls'], a['calls'])} | "
                    f"{ba(b.get('textureMB'), a.get('textureMB'), 1)} | {ba(b.get('islandGeometryMB'), a.get('islandGeometryMB'), 1)} |")
sub['SHOTS_TABLE'] = '\n'.join(rows) + (
    f"\n\nAcross the 21 cameras, after ÷ before: triangles ×{statistics.median(rt):.2f} at the median "
    f"(×{min(rt):.2f} to ×{max(rt):.2f}), draw calls ×{statistics.median(rc):.2f} at the median "
    f"(×{min(rc):.2f} to ×{max(rc):.2f}).")
SHOT_RATIOS = (rt, rc)

# --- the performance scenes: 0.26.4 (i11 perf-new) / 0.25.0 (i10 perf-base)
pf, pb = jsonl(os.path.join(RES11, 'perf-new.log')), jsonl(os.path.join(RES10, 'perf-base.log'))
scene = lambda L: {x['scene']: x for x in L if 'scene' in x}
run = lambda L: {(x['run'], x['speed']): x for x in L if 'run' in x}
head = lambda L: next((x for x in L if 'entered' in x), {})
fs, bs = scene(pf), scene(pb)
rows = ['| Scene | Triangles | Draw calls | Textures MB | Island geometry MB | Render ms (CPU, median) |', '|---|---|---|---|---|---|']
for name in fs:
    a, b = fs[name], bs.get(name, {})
    rows.append(f"| {name} | {ba(b.get('triangles'), a['triangles'])} | {ba(b.get('calls'), a['calls'])} | "
                f"{ba(b.get('textureMB'), a.get('textureMB'), 1)} | {ba(b.get('islandGeometryMB'), a.get('islandGeometryMB'), 1)} | {ba(b.get('renderMsMedian'), a.get('renderMsMedian'), 1)} |")
sub['PERF_TABLE'] = '\n'.join(rows)

fr, br = run(pf), run(pb)
q = lambda x: f"{x['p50']:.2f} / {x['p95']:.2f} / {x['max']:.2f}" if x else '-'
rows = ['| Run | m/s | Update, 0.25.0 | Update, 0.26.4 | View, 0.25.0 | View, 0.26.4 | Blocks built |', '|---|---|---|---|---|---|---|']
for key in fr:
    a, b = fr[key], br.get(key, {})
    rows.append(f"| {key[0]} | {key[1]} | {q(b.get('updateMs'))} | {q(a.get('updateMs'))} | {q(b.get('viewMs'))} | {q(a.get('viewMs'))} | {ba(b.get('blocksBuilt'), a.get('blocksBuilt'))} |")
sub['RUNS_TABLE'] = '\n'.join(rows)

hf, hb = head(pf), head(pb)
mem = lambda h, w: (h.get('memory') or {}).get(w) or {}
def heap(h, w):
    x = mem(h, w)
    if not x:
        return '-'
    return f"{x['heapMB'] + x['buffersMB']:.1f} ({x['heapMB']:.1f} + {x['buffersMB']:.1f})"
beach = 'ta-wahi-beach-start'
rows = ['| | 0.25.0 | 0.26.4 |', '|---|---|---|',
        f"| Load, ms | {n(hb.get('entered', {}).get('loadMs'))} | {n(hf.get('entered', {}).get('loadMs'))} |",
        f"| Enter, ms | {n(hb.get('entered', {}).get('enterMs'))} | {n(hf.get('entered', {}).get('enterMs'))} |",
        f"| JS heap at the menu, MB (V8 + buffers) | {heap(hb, 'menu')} | {heap(hf, 'menu')} |",
        f"| JS heap in the world, MB (V8 + buffers) | {heap(hb, 'world')} | {heap(hf, 'world')} |",
        f"| Textures at the beach start, MB | {n(bs.get(beach, {}).get('textureMB'), 1)} | {n(fs.get(beach, {}).get('textureMB'), 1)} |",
        f"| Island geometry at the beach start, MB | {n(bs.get(beach, {}).get('islandGeometryMB'), 1)} | {n(fs.get(beach, {}).get('islandGeometryMB'), 1)} |"]
sub['LOAD_TABLE'] = '\n'.join(rows)

# --- the checks' logs
def checklog(name):
    """The path of a check's log in the second argument's folder: <name>.txt (as filed in the evidence folder, the
    repository ignoring *.log) or <name>.log (as a run writes it)."""
    t = os.path.join(RES, name + '.txt')
    return t if os.path.exists(t) else os.path.join(RES, name + '.log')


def passed(p):
    if not os.path.exists(p):
        return None
    m = re.search(r'^(\d+)/(\d+) passed', read(p), re.M)
    return (int(m.group(1)), int(m.group(2))) if m else None

def failed(p):
    """The names the log's last line gives after "FAILED:" (none when every check passed)."""
    if not os.path.exists(p):
        return []
    m = re.search(r'^\d+/\d+ passed - FAILED: (.+)$', read(p), re.M)
    return [x.strip() for x in m.group(1).split(',')] if m else []


rows = ['| Fighter | Network checks | Location checks (0.25.0 list) |', '|---|---|---|']
net, old = [], []
for f, fn in FIGHTERS:
    pn, po = checklog(f'net264-{f}'), checklog(f'old264-{f}')
    a, b = passed(pn), passed(po)
    net.append(a); old.append(b)
    s = lambda x, p: (f'{x[0]}/{x[1]} passed' + (f" (failed: {', '.join(failed(p))})" if x[0] < x[1] else '')
                      if x else 'no result (the run did not finish)')
    rows.append(f'| {fn} | {s(a, pn)} | {s(b, po)} |')
sub['CHECKS_TABLE'] = '\n'.join(rows)
allpass = lambda L: all(x and x[0] == x[1] for x in L)


def phrase(L):
    if allpass(L):
        return f"{', '.join(f'{x[0]}/{x[1]}' for x in L)} passed (Toaku, Super Tahu, Dreadnought)"
    return 'not all passed: see the per-fighter table below'


sub['NET'], sub['OLD'] = phrase(net), phrase(old)
o = passed(os.path.join(RES11, 'other.log'))
sub['OTHER'] = f'{o[0]}/{o[1]} passed: Horde with each fighter, from the island into Horde, a VS match, no page error' if o else 'no result'


# --- the older world checks, last run on 0.23.0 / 0.24.0 and run again on 0.26.4 (beside the in-game checks' logs)
def counted(p):
    """(passed, total) from a "N passed, M failed" line, or None (no log, or the run did not finish)."""
    if not os.path.exists(p):
        return None
    m = re.search(r'^(\d+) passed, (\d+) failed', read(p), re.M)
    return (int(m.group(1)), int(m.group(1)) + int(m.group(2))) if m else None


def fail_names(p):
    """What each FAIL line checked (its text up to the numbers)."""
    return [re.sub(r'\s+[{\[].*$', '', ln[6:]).strip() for ln in read(p).splitlines() if ln.startswith('FAIL  ')]


def problems(p):
    """[] when the log ends "no problems", the PROBLEM lines when it found some, None when there is no ending."""
    if not os.path.exists(p):
        return None
    t = read(p)
    if re.search(r'^no problems$', t, re.M):
        return []
    found = [ln[8:].strip() for ln in t.splitlines() if ln.startswith('PROBLEM ')]
    return found if re.search(r'^\d+ problem', t, re.M) else None


def counted_result(name):
    p = checklog(name)
    c = counted(p)
    if not c:
        return 'no result (the run did not finish)'
    return f'{c[0]}/{c[1]} passed' + (f"; failed: {'; '.join(fail_names(p))}" if c[0] < c[1] else '')


def problems_result(name, ok_text):
    pr = problems(checklog(name))
    if pr is None:
        return 'no result (the run did not finish)'
    if not pr:
        return f'no problems: {ok_text}'
    return f"{len(pr)} problem(s): " + '; '.join(pr[:4]) + ('; …' if len(pr) > 4 else '')


sub['COLLSPEC'] = counted_result('collision-spec')
sub['POPIN'] = counted_result('popin264')


# --- what the smoke check and the combat check found on 0.26.4, against the same scripts on 0.25.0 (the baseline:
# smoke250, combat250) and the checks as amended for 0.26.4 (map264-amended, map250-amended, combat264-amended)
def older_cell(first, base, amended, ok_text, label='as amended'):
    a, b, c = problems(checklog(first)), problems(checklog(base)), problems(checklog(amended))
    if a is None:
        return 'no result (the run did not finish)'
    head = (f'no problems: {ok_text}' if not a else
            f'{len(a)} problem(s) as the check stood; {sum(x in (b or []) for x in a)} of them the same on 0.25.0')
    if c is None:
        tail = f'{label}: no result (the run did not finish)'
    elif not c:
        tail = f'{label}: no problems'
    else:
        tail = f'{label}: {len(c)} problem(s): ' + '; '.join(c[:3]) + ('; …' if len(c) > 3 else '')
    return f'{head}; {tail} (see [What the older checks found](#what-the-older-checks-found))'


sub['SMOKE'] = older_cell('smoke264', 'smoke250', 'map264-amended', 'Horde, VS, the run across the island and every '
                          'site, the map on both layers, the PERF overlay on and off',
                          label='the map section as amended, run again alone')
sub['COMBAT'] = older_cell('combat264', 'combat250', 'combat264-amended', 'the moves landed, and in no run was the '
                           'camera under the ground, in rock, over a cave\'s roof or in something built')

WHO = dict(FIGHTERS)
WHERE = {'beach': 'the beach', 'temple': 'Kini-Nui', 'plaza': "Onu-Koro's plaza", 'tunnel': 'the tunnel'}


def held_light_drift(name):
    """The largest change of a light the combat check judges (fogFar, sun, dark, and ambient above the ground), as a
    fraction of what it was, over every run of a log: '1.9 %', or None when the log has no run."""
    p = checklog(name)
    if not os.path.exists(p):
        return None
    worst, runs, cave = 0.0, 0, False
    for ln in read(p).splitlines():
        if ln.startswith('== '):
            cave = bool(re.search(r'\] in \w+', ln))
        elif ln.strip().startswith('the island afterwards:'):
            runs += 1
            keys = ('fogFar', 'sun', 'dark') if cave else ('fogFar', 'sun', 'ambient', 'dark')
            for k, a, b in re.findall(r'(\w+) (-?[\d.]+) -> (-?[\d.]+)', ln):
                if k in keys and float(a):
                    worst = max(worst, abs(float(b) - float(a)) / abs(float(a)))
    return f'{worst * 100:.1f} %' if runs else None


DRIFT = held_light_drift('combat264-amended')


def cam_diag(name):
    """What the diagnostic run of the combat check (Toaku at Kini-Nui) found at each sample the camera was in a solid:
    how many, which solids, how far above the stone drawn under it the camera was, and how steep that stone is."""
    p = checklog(name)
    if not os.path.exists(p):
        return None
    ds = [json.loads(ln.split('DIAG ', 1)[1]) for ln in read(p).splitlines() if ln.strip().startswith('DIAG ')]
    below = [d['drawnBelow'] for d in ds if d.get('drawnBelow')]
    if not ds or len(below) < len(ds):
        return None
    m = re.search(r'the camera was (\{.*\}) of (\d+) samples', read(p))
    return {'n': len(ds), 'of': int(m.group(2)) if m else None,
            'froms': sorted({h['from'] for d in ds for h in d['hits']}), 'tops': sorted({h['top'] for d in ds for h in d['hits']}),
            'lo': min(b['cameraAbove'] for b in below), 'hi': max(b['cameraAbove'] for b in below),
            'stone': sorted({b['y'] for b in below}), 'what': sorted({b['what'] for b in below}),
            'steep': round(math.degrees(math.acos(max(-1.0, min(1.0, min(b['facingUp'] for b in below)))))) if all(b.get('facingUp') is not None for b in below) else None}


CAM = cam_diag('kini-nui-camera')
if CAM and CAM['lo'] > 0:
    _solid = ' and '.join(f.replace('site kini_nui, its solid', "Kini-Nui's solid") for f in CAM['froms'])
    CAM_WHY = (f"The check. At those {CAM['n']} samples the camera was in the open air, {CAM['lo']:.1f} to {CAM['hi']:.1f} m "
               f"above the stone drawn under it: the sloped side of the temple's platform"
               + (f" (about {CAM['steep']}°)" if CAM['steep'] else '') + f'. It was inside {_solid}, the solid that stands '
               f"over that slope with a flat top at {' and '.join(f'{t:g}' for t in CAM['tops'])} m, the platform's edge. The check takes "
               'any solid for something built, and the frames the game drew there show the slope below the camera '
               '(`kini-nui-camera.txt` and its pictures). As amended, the enemies stand where he faced at the start, the '
               "ultimate's camera takes another path, and it is in no solid. In play the camera can pass over that slope "
               'the same way, and nothing drawn is in its way.')
elif CAM:
    CAM_WHY = (f"The game. At {CAM['n']} samples the camera was inside what is drawn, up to {-CAM['lo']:.2f} m "
               '(`kini-nui-camera.txt` and its pictures).')
else:
    CAM_WHY = 'Not established: the diagnostic run is not filed.'
# (what the check said, the PROBLEM lines that say it, what each line adds, why). The causes were found by reading the
# code and by the diagnostic runs filed beside the logs (kini-nui-camera.txt, tunnel-enemies.txt).
OLDER_KINDS = [
    ("The map's mark is not where the fighter stands", r'^map: ', None,
     'The check. Since the traversal (0.25.0) a fighter eases to a stop after a run: he ran on 0.89 m in the two '
     'steps the check took after closing the map, and it held the mark against where he had got to. The mark is '
     'where he stood while the map was open, to the centimetre.'),
    ('A punch took nothing from an enemy 3.2 m before him', r': a punch took nothing', None,
     'The check. Its enemies appear 3.2 m from him in the frame the punch is pressed. Since 0.25.0 the fight\'s HUD '
     'and keys are his once an enemy is within 24 m, and while he explores they are ignored '
     '(`docs/TRAVERSAL_SYSTEM.md`, "The two HUDs"), so that one press was dropped; the presses after it landed '
     '(`punch x3`). In play, enemies come within 24 m before they are in reach.'),
    ('An ultimate did not start', r': ultimate[^:]* did not start', None,
     'The check. A dodge turned him to the tunnel\'s wall (from −1.57 to 2.35 rad), and the check put the enemies for '
     'the next three moves down the way he then faced: beyond the wall, on the island\'s surface 37 to 41 m above him '
     '(`tunnel-enemies.txt`). Out of the fight, he went back to exploring during the special, and the ultimate was '
     'pressed while he explored, when the fight\'s keys are ignored. Put down the way he faced at the start, the '
     'enemies are before him and it starts.'),
    ("An ultimate's camera was in something", r': ultimate[^:]*: the camera was ',
     lambda t: re.sub(r'^.*the camera was (\{.*\}) of (\d+) samples$', lambda m: ', '.join(f'{k}, {v} of {m.group(2)} samples' for k, v in json.loads(m.group(1)).items()), t),
     CAM_WHY),
    ('A light is not as it was by the end of the run', r': afterwards (sun|ambient|fogFar|dark) is ',
     lambda t: re.sub(r'^.*afterwards (\w+) is ([\d.]+), was ([\d.]+)$', r'\1 \3 → \2', t),
     'The island\'s day (0.26.0) ran on while the check did: 26 minutes, 13 island hours, through the sunset. 0.25.0 '
     'has no day. With the clock held, ' + (f'no light the check judges moved more than {DRIFT} by the end of a run '
     '(it allows 6 %).' if DRIFT else 'the amended run has not finished.')),
]


def older_runs(lines, rx, detail):
    """Where the check said it: 'none', or how many runs and which (every fighter at every place, said so)."""
    hit = [ln for ln in lines if re.search(rx, ln)]
    if not hit:
        return 'none'
    if rx == r'^map: ':
        return f'{len(hit)}: ' + ' and '.join('on the surface' if 'on the surface' in ln else 'under the ground' for ln in hit)
    runs = []
    for ln in hit:
        m = re.match(r'(\w+) at (\w+): (.*)$', ln)
        if not m:
            runs.append(ln)
            continue
        d = detail(m.group(3)) if detail else ''
        runs.append(f'{WHO.get(m.group(1), m.group(1))} at {WHERE.get(m.group(2), m.group(2))}' + (f' ({d})' if d else ''))
    if not detail and len(runs) == len(WHO) * len(WHERE):
        return f'{len(runs)}: every fighter at every place'
    return f'{len(runs)}: ' + '; '.join(runs)


def older_table():
    first = (problems(checklog('smoke264')) or []) + (problems(checklog('combat264')) or [])
    base = (problems(checklog('smoke250')) or []) + (problems(checklog('combat250')) or [])
    amended = (problems(checklog('map264-amended')) or []) + (problems(checklog('combat264-amended')) or [])
    rows = ['| What the check said | First run on 0.26.4 | The same check on 0.25.0 | On 0.23.0 (evidence 314, 315) | Why | '
            'Amended, on 0.26.4 |', '|---|---|---|---|---|---|']
    for what, rx, detail, why in OLDER_KINDS:
        rows.append(f'| {what} | {older_runs(first, rx, detail)} | {older_runs(base, rx, detail)} | none | {why} | '
                    f'{older_runs(amended, rx, detail)} |')
    # (whatever no row above names, said as the check said it)
    other = lambda ls: [ln for ln in ls if not any(re.search(k[1], ln) for k in OLDER_KINDS)]
    if any(other(ls) for ls in (first, base, amended)):
        say = lambda ls: '; '.join(other(ls)) or 'none'
        rows.append(f'| Anything else | {say(first)} | {say(base)} | none | (see the logs) | {say(amended)} |')
    return '\n'.join(rows)


sub['OLDER_TABLE'] = older_table()


def older_summary():
    """The table in a paragraph: what came with the overhaul, what was there before it, and what the amended checks say."""
    first = (problems(checklog('smoke264')) or []) + (problems(checklog('combat264')) or [])
    base = (problems(checklog('smoke250')) or []) + (problems(checklog('combat250')) or [])
    if not first:
        return ''
    light = [x for x in first if re.search(OLDER_KINDS[-1][1], x)]
    rest = [x for x in first if x not in light]
    same = [x for x in rest if x in base]
    new = [x for x in rest if x not in base]
    said = lambda pr, ok: 'no result (the run did not finish)' if pr is None else ok if not pr else f'{len(pr)} problem(s): ' + '; '.join(pr)
    m264, m250, c264 = problems(checklog('map264-amended')), problems(checklog('map250-amended')), problems(checklog('combat264-amended'))
    t = (f"**In short.** Of the {len(first)} problems the two checks found on 0.26.4, {len(light)} are lights that moved "
         "with the island's day (0.26.0), as it was made to. ")
    t += (f'The other {len(rest)} came out the same on 0.25.0, from the same scripts, so they were there before the '
          'overhaul. ' if not new else
          f"{len(same)} of the other {len(rest)} came out the same on 0.25.0; these did not: {'; '.join(new)}. ")
    if not new:
        t += ('None of them is a fault in the game: each is the check meeting what the traversal (0.25.0) changed (a '
              'fighter who eases to a stop, a fight whose keys are his once an enemy is within 24 m, a dodge that turns '
              'him), or taking a solid for something drawn. ')
    t += (f"As amended, the map section finds {said(m264, 'no problems')} on 0.26.4 and {said(m250, 'none')} on 0.25.0, "
          f"and the combat check finds {said(c264, 'no problems')} on 0.26.4. Its camera test reads the solids, not what "
          'is drawn, so a camera inside a plant or a prop that has no solid would not be seen.')
    return t


sub['OLDER_SUMMARY'] = older_summary()

dm = jsonl(os.path.join(RES11, 'devmap.log'))
probs = next((x['problems'] for x in dm if 'problems' in x), None)
counts = next((x['counts'] for x in dm if 'counts' in x), {})
went = next((x for x in dm if x.get('step') == 'go-there'), {})
sub['DEVMAP'] = (f"passed: {counts.get('route')} routes, {counts.get('vault')} vaults and {counts.get('ladder')} ladders drawn; "
                 f"{counts.get('routePass')} and {counts.get('vaultPass')} shown as passing, none failing; GO THERE "
                 f"{'arrived on the ground' if went.get('onGround') else 'did not arrive'}; "
                 f"{'no page error' if probs == [] else 'page errors: ' + str(probs)}")
u = read(os.path.join(RES11, 'unit.log')) if os.path.exists(os.path.join(RES11, 'unit.log')) else ''
up, uf = re.search(r'^# pass (\d+)', u, re.M), re.search(r'^# fail (\d+)', u, re.M)
ut = re.search(r'^# tests (\d+)', u, re.M)
sub['UNIT'] = f'{int(up.group(1)):,} pass, {uf.group(1)} fail' if up and uf else 'no result'
sub['UNIT_TOTAL'] = f'{int(ut.group(1)):,}' if ut else 'the'

# --- the before / after sheets
rel = '../../production/qa/evidence/env-overhaul/compare'
rows = ['| Region | ' + ' | '.join(kn for _, kn in KINDS) + ' |', '|---|---|---|---|']
for r, rn in REGIONS:
    rows.append(f'| {rn} | ' + ' | '.join(f'[{r}-{k}]({rel}/{r}-{k}.jpg)' for k, _ in KINDS) + ' |')
imgs = ['', '### The ground cameras', '',
        'Top: 0.25.0. Middle: 0.26.4 at the same hour. Bottom: 0.26.4 at 22:30.', '']
for r, rn in REGIONS:
    imgs += [f'**{rn}**', '', f'![{rn}, ground camera: before, after, night]({rel}/{r}-ground.jpg)', '']
sub['COMPARE_TABLE'] = '\n'.join(rows) + '\n' + '\n'.join(imgs).rstrip('\n')

# --- the second dense cameras (envshots set 'dense-new', densecams.py): where they stand, what they see, both builds'
# counts and the sheets
DN = os.path.join(EV, 'dense-new')
ch = json.loads(read(os.path.join(DN, 'chosen.json')))
db, da = shots(os.path.join(DN, 'before/envshots.json')), shots(os.path.join(DN, 'after/envshots.json'))
drel = '../../production/qa/evidence/env-overhaul/dense-new/compare'
rows = ["| Region | Stand (x, z) and facing | In the camera's view | Triangles | Draw calls |", '|---|---|---|---|---|']
imgs = []
for r, rn in REGIONS:
    c, name = ch[r], f'{r}-dense-new'
    seen = (f"{c['snagsAndLogsInView']} charred snags and logs" if c['snagsAndLogsInView'] else
            ', '.join(x for x in (f"{c['treesInView']} trees" if c['treesInView'] else '',
                                  f"{c['plantsInView']} plants" if c['plantsInView'] else '') if x))
    b, a = db.get(name, {}), da.get(name, {})
    rows.append(f"| [{rn}]({drel}/{name}.jpg) | ({c['stand'][0]:.0f}, {c['stand'][1]:.0f}), "
                f"{round(math.degrees(c['facing'])) % 360}° | {seen} | {ba(b.get('triangles'), a.get('triangles'))} | "
                f"{ba(b.get('calls'), a.get('calls'))} |")
    imgs += [f'**{rn}**', '', f'![{rn}, second dense camera: before, after]({drel}/{name}.jpg)', '']
sub['DENSE_TABLE'] = ('\n'.join(rows) + '\n\nFacing: 0° looks to +z, 90° to +x. Top of each sheet: 0.25.0. Bottom: 0.26.4, '
                      'at the same hour (14.8 h).\n\n' + '\n'.join(imgs).rstrip('\n'))

# --- by hand: the APK size and the performance summary
extra = json.loads(read(os.path.join(HERE, 'extra.json')))
sub['APK'] = extra['apk']
if 'after_repeat' in extra:
    sub['AFTER_REPEAT'] = extra['after_repeat']
sub['PERF_SUMMARY'] = read(os.path.join(HERE, 'perf_summary.md')).strip('\n')
sub['APK_COMMIT'] = extra['apk_commit']
sub['PLACED_BUILD'] = extra['placed_build']
sub['FIX_SHEET'] = extra['fix_sheet']
sub['FIX2_SHEET'] = extra['fix2_sheet']
sub['FLAX_COMMIT'] = extra['flax_commit']
sub['FLAX_SHEET'] = extra['flax_sheet']
sub['APK_FILES'] = extra['apk_files']
for k in ('canopy_commit', 'canopy_sheet', 'canopy_lum', 'through'):
    sub[k.upper()] = extra[k]

# --- the fix for the white far rocks: each camera's counts on 0.26.1 against the same camera on 0.26.0 (vs_final.py)
HELD = {'geometries': 'the geometries', 'textures': 'the textures', 'textureMB': 'the texture memory',
        'islandGeometryMB': "the island's geometry memory"}
vf = json.loads(read(os.path.join(RES9, 'vs-final.json')))
both = len(vf['same']) + len(vf['differ'])
drawn = [k for k, d in vf['differ'].items() if 'triangles' in d or 'calls' in d]
held = [h for h in HELD if any(h in d for d in vf['differ'].values())]
sub['FIX_COUNTS'] = (
    f"Of the {both} cameras taken on both builds, {both - len(drawn)} draw the same triangles with the same draw "
    f"calls on 0.26.1 as on 0.26.0, and {len(vf['same'])} count the same in everything. "
    + (f"The other {len(vf['differ'])} differ only in what the scene holds ({', '.join(HELD[h] for h in held)}). "
       "That depends on what the island still holds from the places a run saw before, and the runs visited them in "
       "different orders." if not drawn else
       f"{len(drawn)} draw differently: {', '.join(f'`{k}`' for k in drawn)}."))

# --- the fixes for the black palms and far trees: each camera's counts on 0.26.3 against the same camera on 0.26.1
# (vs-fix.json: differ[camera][key] = [0.26.3, 0.26.1]). 0.26.3 counts as 0.26.2 does: its fix (the flax) moves no
# triangle and no draw call
vx = json.loads(read(os.path.join(RES10, 'vs-fix.json')))
on_both = [k for k in vx['same']] + list(vx['differ'])
def delta(k, key):
    d = vx['differ'].get(k, {}).get(key)
    return 0 if d is None else d[0] - d[1]
dc = {k: delta(k, 'calls') for k in on_both}
dt = {k: delta(k, 'triangles') for k in on_both}
def old(k, key):
    d = vx['differ'].get(k, {}).get(key)
    return d[1] if d else None
up_c = sorted(v for v in dc.values() if v > 0)
down_c = sorted(v for v in dc.values() if v < 0)
pct = sorted(100.0 * dt[k] / old(k, 'triangles') for k in on_both if dt[k] and old(k, 'triangles'))
night = [k for k in on_both if k.endswith('-night')]
sub['FIX2_COUNTS'] = (
    "Taken on 0.26.3, whose fix for the flax and bamboo (next section) changes no count: "
    f"against 0.26.1, at the {len(on_both)} cameras taken on both builds "
    + (f"({len(on_both) - len(night)} by day, {len(night)} at night): " if night else "(all by day): ")
    + (f"the draw calls rose at {len(up_c)}, by {up_c[0]} to {up_c[-1]} (median {statistics.median(up_c):g})"
       if up_c else "no camera drew more calls")
    + (f", and fell at {len(down_c)}, by {-down_c[-1]} to {-down_c[0]}" if down_c else ", and fell at none")
    + "; " + (f"the triangles changed at {len(pct)}, by {pct[0]:+.1f} % to {pct[-1]:+.1f} %"
              if pct else "the triangles did not change")
    + '. ' + ('No camera counts the same in everything.' if not vx['same'] else
             '1 camera counts the same in everything.' if len(vx['same']) == 1 else
             f"{len(vx['same'])} count the same in everything."))
ta = 'ta-ground'
ta_new = sa.get(ta, {})
ta_old_t = old(ta, 'triangles') if dt.get(ta) else ta_new.get('triangles')
ta_old_c = old(ta, 'calls') if dc.get(ta) else ta_new.get('calls')
sub['TA_GROUND'] = (f"{n(ta_new.get('triangles'))} triangles and {n(ta_new.get('calls'))} draw calls, against "
                    f"{n(ta_old_t)} and {n(ta_old_c)} on 0.26.1")

# --- the fix for the dark canopy: each camera's counts on 0.26.4 against the same camera on 0.26.3 (vs-263.json:
# differ[camera][key] = [0.26.4, 0.26.3]). The fix changes how a leaf is lit and nothing that is drawn
v4 = json.loads(read(os.path.join(RES11, 'vs-263.json')))
both4 = len(v4['same']) + len(v4['differ'])
drawn4 = [k for k, d in v4['differ'].items() if 'triangles' in d or 'calls' in d]
held4 = [h for h in HELD if any(h in d for d in v4['differ'].values())]
sub['CANOPY_COUNTS'] = (
    f"Of the {both4} cameras taken on both builds, {both4 - len(drawn4)} draw the same triangles with the same draw "
    f"calls on 0.26.4 as on 0.26.3, and {len(v4['same'])} count the same in everything."
    + ('' if not v4['differ'] else
       (f" The other {len(v4['differ'])} differ only in what the scene holds ({', '.join(HELD[h] for h in held4)}), "
        "which depends on the places a run saw before." if not drawn4 else
        f" {len(drawn4)} draw differently: " + '; '.join(
            f"`{k}` " + ', '.join(f"{key} {v[1]:,} → {v[0]:,}" for key, v in v4['differ'][k].items()
                                  if key in ('triangles', 'calls'))
            for k in drawn4) + '.')))

for k, v in sub.items():
    doc = doc.replace('{{' + k + '}}', v)
left = sorted(set(re.findall(r'\{\{([A-Z_0-9]+)\}\}', doc)))
assert not left, f'placeholders left: {left}'
with open(OUT, 'w', encoding='utf-8') as f:
    f.write(doc)
print(f'{OUT}: {len(doc):,} chars, {doc.count(chr(10)):,} lines; shots median tri x{statistics.median(SHOT_RATIOS[0]):.2f}')
