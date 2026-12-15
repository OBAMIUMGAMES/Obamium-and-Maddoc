"""
THE CORRECTIVE PASS'S BEFORE / AFTER SHEETS (design/mata-nui/MATA_NUI_CORRECTIVE_PASS.md, "Before and after").

    python3 tools/matanui/correctivesheets.py --manifest=<json> --out=<dir> [--width=960]

The manifest is a list of sheets: { "name", "title", "pairs": [ { "caption", "before", "after" }, ... ] } - paths
relative to the repository (or absolute). Each sheet is written as <out>/<name>.jpg: its title over one row per pair,
the before picture on the left and the after on the right, each scaled to `width` / 2 and labelled, the pair's caption
under them. A pair with no before picture (null: nothing of the kind existed before the pass) shows the after alone,
labelled so. Observations only: it lays pictures side by side and judges nothing.
"""
import argparse
import json
import os

from PIL import Image, ImageDraw

BG, FG, DIM = (18, 18, 20), (240, 240, 240), (150, 150, 155)


def label(im, text):
    """`text` in a dark box at the picture's top left (drawn into it)."""
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 7 * len(text) + 14, 20], fill=(0, 0, 0))
    d.text((7, 4), text, fill=FG)
    return im


def fit(path, w):
    """The picture at `path` scaled to `w` wide (its own proportions), or None."""
    if not path or not os.path.exists(path):
        return None
    im = Image.open(path).convert('RGB')
    return im.resize((w, max(1, round(im.height * w / im.width))), Image.LANCZOS)


def sheet(spec, root, width):
    """One sheet: its title, then a row per pair (before | after) with its caption under it."""
    half = width // 2
    rows = []
    for p in spec['pairs']:
        b, a = fit(p.get('before') and os.path.join(root, p['before']), half), fit(os.path.join(root, p['after']), half)
        if a is None:
            raise SystemExit(f"{spec['name']}: no after picture {p['after']}")
        h = max(a.height, b.height if b else 0)
        row = Image.new('RGB', (width, h + 26), BG)
        if b:
            row.paste(label(b, 'BEFORE (0.26.4)'), (0, 0))
        else:
            d = ImageDraw.Draw(row)
            d.text((12, h // 2 - 6), 'before: nothing of this kind (new in the pass)', fill=DIM)
        row.paste(label(a, 'AFTER (corrective pass)'), (half, 0))
        ImageDraw.Draw(row).text((8, h + 7), p['caption'], fill=FG)
        rows.append(row)
    head = 30
    out = Image.new('RGB', (width, head + sum(r.height + 6 for r in rows)), BG)
    ImageDraw.Draw(out).text((8, 9), spec['title'], fill=FG)
    y = head
    for r in rows:
        out.paste(r, (0, y))
        y += r.height + 6
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--manifest', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--width', type=int, default=960)
    ap.add_argument('--root', default=os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    with open(a.manifest) as f:
        specs = json.load(f)
    for s in specs:
        im = sheet(s, a.root, a.width)
        im.save(os.path.join(a.out, s['name'] + '.jpg'), quality=84)
        print(s['name'], im.size)


if __name__ == '__main__':
    main()
