"""Merge the after pictures' runs into production/qa/evidence/env-overhaul/after/ (envshots.json in the before
folder's format, key "shots"), and compare each camera's counts with the same camera on dist-fix (0.26.1).

    python3 -I merge_after10.py <repo root> <scratchpad> <dist>

The runs, both of tools/matanui/envshots.cjs on <dist> (0.26.3: 0.26.1 with the palms and far trees lit, the lone
trees and palms off the horizon sheet, no vertex without a normal, and Ga-Wahi's flax and bamboo lit from the front),
their logs in <scratchpad>/i10/ and their
pictures in <scratchpad>/i10/pics/<part>/ (integ10.sh):
  f1   ta, ga, po, le by day and at night
  f2   ko, onu, kini by day and at night (beside f1)
dist-fix's runs (integ9, stopped once the palms were found; logs in <scratchpad>/i9/) are read only for the comparison
of counts: 0.26.3 draws the lone trees' far pictures in the horizon ring and leaves them out of the sheet, so a camera
that sees them counts differently; a camera can also differ by what the island still holds from the places a run saw
before it.
"""
import json
import os
import shutil
import sys

ROOT, SP, DIST = sys.argv[1], sys.argv[2], sys.argv[3]
AFTER = os.path.join(ROOT, 'production/qa/evidence/env-overhaul/after')
ORDER = [f'{r}-{k}' for r in ('ta', 'ga', 'po', 'le', 'ko', 'onu', 'kini') for k in ('ground', 'distant', 'dense')]
ORDER += [f'{n}-night' for n in ORDER if not n.endswith('-dense')]
KEYS = ('triangles', 'calls', 'geometries', 'textures', 'textureMB', 'islandGeometryMB')
PARTS = [  # (name, log, picture folder, shots to use or None for all)
    ('stream f1 (Ta-, Ga-, Po-, Le-Wahi by day and at night)', 'envshots-f1.log', 'f1', None),
    ('stream f2 (Ko-, Onu-Wahi, Kini-Nui by day and at night)', 'envshots-f2.log', 'f2', None),
]
FIX = ['envshots-f1.log', 'envshots-f2.log']  # dist-fix's runs (integ9, stopped part way)


def read(log, folder='i10'):
    """The run's head line, its shots, the page's errors, and why it stopped early (a screenshot over its limit)."""
    head, shots, problems, stopped = None, {}, [], None
    if not os.path.exists(os.path.join(SP, folder, log)):
        return None, {}, [], None
    for line in open(os.path.join(SP, folder, log), encoding='utf-8'):
        line = line.strip()
        if not line.startswith('{'):
            if line.startswith(('pageerror', 'error:')):
                problems.append(line[:300])
            elif 'Timeout' in line and stopped is None:
                stopped = line[:200]
            continue
        o = json.loads(line)
        if 'shot' in o:
            shots[o['shot']] = o
        elif 'build' in o and head is None:
            head = o
    return head, shots, problems, stopped


runs, shots, problems, first = [], {}, [], {}
for name, log, folder, use in PARTS:
    head, got, probs, stopped = read(log)
    used = []
    for shot, o in got.items():
        first.setdefault(shot, []).append((name, o))
        if o.get('error') or shot in shots or (use and shot not in use):
            continue
        shots[shot] = o
        used.append(shot)
        if folder:
            shutil.copyfile(os.path.join(SP, 'i10', 'pics', folder, f'{shot}.jpg'), os.path.join(AFTER, f'{shot}.jpg'))
    if head is None and not got:
        continue
    runs.append({'run': name, 'build': head and head.get('build'), 'size': head and head.get('size'),
                 'entered': head and head.get('entered'), 'pageToWorldMs': head and head.get('pageToWorldMs'),
                 'used': used, **({'stopped': stopped} if stopped else {})})
    problems += [f'{name}: {p}' for p in probs]
missing = [n for n in ORDER if n not in shots]
print('missing', missing or 'none')
assert not missing, missing
repeats = []
for shot, seen in first.items():
    if len(seen) > 1:
        (na, a), (nb, b) = seen[0], seen[1]
        diff = {k: (b.get(k), a.get(k)) for k in KEYS if a.get(k) != b.get(k)}
        repeats.append((shot, nb, na, diff))
        print('taken twice', shot, f'({nb}, {na}):', 'same counts' if not diff else diff)
final = {}
for log in FIX:
    for shot, o in read(log, 'i9')[1].items():
        if not o.get('error'):
            final.setdefault(shot, o)
same, differ = [], {}
for n in ORDER:
    if n in final:
        d = {k: (shots[n].get(k), final[n].get(k)) for k in KEYS if shots[n].get(k) != final[n].get(k)}
        (differ.__setitem__(n, d) if d else same.append(n))
print(f'counts against dist-fix: {len(same)} cameras the same, {len(differ)} differ, '
      f'{len([n for n in ORDER if n not in final])} not taken on dist-fix')
for n, d in differ.items():
    print('  differs', n, d)
with open(os.path.join(SP, 'i10', 'vs-fix.json'), 'w', encoding='utf-8') as f:
    json.dump({'same': same, 'differ': differ, 'not_on_fix': [n for n in ORDER if n not in final]}, f, indent=1)
out = {
    'build': f'{DIST}: 0.26.3 (versionCode 33): 0.26.1 with the palms and far trees lit (0.26.0 and 0.26.1 drew the '
             'palms near-black at every distance, the far trees dark from some sides, and the lone trees as black '
             'pyramids on the horizon) and Ga-Wahi\'s flax and bamboo lit from the front (every earlier build, the '
             'baseline included, lit most of their blades from behind)',
    'renderer': 'headless Chromium, SwiftShader (software WebGL2): triangle and draw-call counts are exact; '
                'milliseconds are NOT phone timings',
    'size': '1170x540',
    'hour': '14.8 for the plain pictures, 22.5 for the -night pictures',
    'note': 'Taken by two runs of tools/matanui/envshots.cjs on the same build (see runs), side by side on separate '
            'cores, so their render ms are not comparable with the before folder\'s. A camera taken after other '
            'places can count slightly differently from one taken first (what the island still holds). Every '
            'screenshot was allowed 900 s (--shotTimeout=900): Le-Wahi\'s ground camera had passed the default 240 s '
            'with another run beside it. The 0.26.0 and 0.26.1 pictures are not kept: 0.26.0 drew every scanned rock '
            'beyond the near levels white (fixed in 1bdf39c), and both drew the palms near-black and the far trees dark '
            '(fixed in 0.26.2). 0.26.2 differs from 0.26.3 only in the flax and bamboo; its pictures were stopped part way.',
    'runs': runs,
    'shots': [shots[n] for n in ORDER],
    'problems': problems,
}
with open(os.path.join(AFTER, 'envshots.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, indent=1)
print(len(out['shots']), 'shots ->', os.path.join(AFTER, 'envshots.json'))
print('problems:', problems or 'none')
with open(os.path.join(SP, 'i10', 'repeats.json'), 'w', encoding='utf-8') as f:
    json.dump(repeats, f, indent=1)
