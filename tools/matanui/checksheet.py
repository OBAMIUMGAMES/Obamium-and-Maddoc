"""
CONTACT SHEETS OF THE IN-GAME NETWORK CHECKS' PICTURES (MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Regression test results").

    python3 tools/matanui/checksheet.py --shots=<locations.spec.cjs --shots folder> --out=<dir> [--width=320]

tests/integration/traversal/locations.spec.cjs --only=network --shots=<folder> writes one picture per step of each
check, named <fighter>-network-<check>[-<step>].png. For each fighter found there, this writes <out>/<fighter>.jpg:
every one of that fighter's pictures, in name order, shrunk to --width and labelled with its name, in a grid of
7 columns. It keeps the pictures' content and order only; it judges nothing (the logs' PASS / FAIL lines are the
result).
"""
import argparse
import os
import re

from PIL import Image

from envcompare import label

COLUMNS = 7
NAME = re.compile(r'^(?P<fighter>[a-z]+)-network-(?P<rest>.+)\.png$')


def by_fighter(names):
    """Groups the folder's picture names by fighter, each group in name order. Names that do not match are left out."""
    out = {}
    for n in sorted(names):
        m = NAME.match(n)
        if m:
            out.setdefault(m.group('fighter'), []).append(n)
    return out


def grid_size(count, columns=COLUMNS):
    """(columns, rows) of a grid holding count pictures, at most `columns` wide."""
    cols = max(1, min(columns, count))
    return cols, -(-count // cols)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shots', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--width', type=int, default=320)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    for fighter, names in by_fighter(os.listdir(a.shots)).items():
        first = Image.open(os.path.join(a.shots, names[0]))
        w = a.width
        h = round(first.height * w / first.width)
        cols, rows = grid_size(len(names))
        sheet = Image.new('RGB', (cols * w, rows * h), (24, 24, 24))
        for i, n in enumerate(names):
            im = Image.open(os.path.join(a.shots, n)).convert('RGB').resize((w, h), Image.LANCZOS)
            label(im, NAME.match(n).group('rest'))
            sheet.paste(im, ((i % cols) * w, (i // cols) * h))
        p = os.path.join(a.out, f'{fighter}.jpg')
        sheet.save(p, quality=85)
        print(f'{p}: {len(names)} pictures, {cols} x {rows}')


if __name__ == '__main__':
    main()
