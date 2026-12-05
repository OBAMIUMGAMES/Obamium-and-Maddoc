"""
THE ENVIRONMENT OVERHAUL'S BEFORE / AFTER PAIRS (MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Before and after").

    python3 tools/matanui/envcompare.py --before=<envshots dir> --after=<envshots dir> --out=<dir> [--night=<dir>]

For each fixed camera of tools/matanui/envshots.cjs that both folders hold (<name>.jpg), writes <out>/<name>.jpg: the
before picture over the after one, each labelled, at the after picture's width; with --night, the after folder's
night picture (<name>-night.jpg in the night folder, or <name>.jpg there) is added below as a third row. Also writes
<out>/numbers.md: per camera, envshots.json's triangles, draw calls, programs, textures and render ms before and
after (observations only: SwiftShader on a desktop CPU, never a phone's frame rate).
"""
import argparse
import json
import os

from PIL import Image, ImageDraw


def label(im, text):
    d = ImageDraw.Draw(im)
    w = 9 * len(text) + 12
    d.rectangle([0, 0, w, 22], fill=(0, 0, 0))
    d.text((6, 5), text, fill=(255, 255, 255))
    return im


def night_picture(n, night_dir, after_path, exists=os.path.exists, same=os.path.samefile):
    """The night picture of camera `n`: <n>-night.jpg in the night folder, or else <n>.jpg there; None if neither.
    Never the after picture itself: when the night folder is the after folder, a camera with no night shot (the
    dense ones) has no night row, instead of its day picture labelled as the night."""
    for cand in (f'{n}-night.jpg', f'{n}.jpg'):
        p = os.path.join(night_dir, cand)
        if exists(p) and not same(p, after_path):
            return p
    return None


def shot_rows(d):
    """An envshots.json's shots by camera name ({} for none): under "shots" in a merged folder (before/, after/), under
    "results" as envshots.cjs writes them, or a bare list."""
    rows = (d.get('shots') or d.get('results')) if isinstance(d, dict) else d
    return {s.get('shot', s.get('name')): s for s in rows or []}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--before', required=True)
    ap.add_argument('--after', required=True)
    ap.add_argument('--night')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    names = sorted(f[:-4] for f in os.listdir(a.after) if f.endswith('.jpg') and os.path.exists(os.path.join(a.before, f)))
    for n in names:
        after = Image.open(os.path.join(a.after, n + '.jpg')).convert('RGB')
        before = Image.open(os.path.join(a.before, n + '.jpg')).convert('RGB').resize(after.size)
        rows = [label(before, f'BEFORE  {n}'), label(after, f'AFTER  {n}')]
        if a.night:
            p = night_picture(n, a.night, os.path.join(a.after, n + '.jpg'))
            if p:
                rows.append(label(Image.open(p).convert('RGB').resize(after.size), f'AFTER, NIGHT 22:30  {n}'))
        sheet = Image.new('RGB', (after.width, after.height * len(rows)))
        for i, r in enumerate(rows):
            sheet.paste(r, (0, i * after.height))
        sheet.save(os.path.join(a.out, n + '.jpg'), quality=84)
    nb = json.load(open(os.path.join(a.before, 'envshots.json'))) if os.path.exists(os.path.join(a.before, 'envshots.json')) else {}
    na = json.load(open(os.path.join(a.after, 'envshots.json'))) if os.path.exists(os.path.join(a.after, 'envshots.json')) else {}
    sb, sa = shot_rows(nb), shot_rows(na)
    keys = ['triangles', 'calls', 'programs', 'textures', 'textureMB', 'renderMsMedian']
    lines = ['| camera | ' + ' | '.join(f'{k} before | {k} after' for k in keys) + ' |', '|---|' + '---|' * (2 * len(keys))]
    for n in names:
        b, f = sb.get(n, {}), sa.get(n, {})
        lines.append(f'| {n} | ' + ' | '.join(f'{b.get(k, "-")} | {f.get(k, "-")}' for k in keys) + ' |')
    open(os.path.join(a.out, 'numbers.md'), 'w').write('\n'.join(lines) + '\n')
    print(f'{len(names)} pairs -> {a.out}')


if __name__ == '__main__':
    main()
