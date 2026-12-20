"""
RESTORE THE EXTERNAL SOURCE ASSETS of the Mata Nui overhaul into a library outside the repository, or check that they
are there. Run it at the start of every environment-building task (CLAUDE.md, "Asset availability"):

    python3 -I tools/envassets/restore_sources.py --check            # report only; exit 1 if anything is missing
    python3 -I tools/envassets/restore_sources.py                    # restore the `env` group (MegaKit + Folder A)
    python3 -I tools/envassets/restore_sources.py --groups env,natenv,onu [--lib DIR] [--full]
    python3 -I tools/envassets/restore_sources.py --discover natenv  # list a Drive group's files, record them

What it does, per file of tools/envassets/sources.json (fixed files) and per file a group's Drive folders hold
(discovered files, recorded in sources.json by --discover with their size and SHA-256 once fetched):
  1. downloads it from the owner's public Drive link (drive.usercontent.google.com, `confirm=t` for files too large
     for Drive's virus scan) into LIB/<store>, through a .part file; no credentials, no cookies, a generic User-Agent;
  2. checks the byte count and the SHA-256 recorded in sources.json; a mismatch is an error, never accepted;
     a file already in place with the right size and hash is not fetched again; at most two retries per file;
  3. extracts the members the pipeline reads (the MegaKit: glTF/, Blends/textures/, its licence and previews;
     --full extracts the whole archive);
  4. links the paths the build scripts expect: LIB/lib/<pack> (the `--lib` of stylized_rocks.py and friends) and
     tools/envassets/cache/megakit (stylized_flora.py), the cache being git-ignored;
  5. writes LIB/STATUS.json: every file, its state (ok / missing / bad size / bad hash / failed) and why.

If Drive refuses a file (a removed share, a quota page instead of the bytes), the file is reported with the exact
reason and the script exits 1: the blocker is reported, nothing is substituted. The library defaults to
/home/user/asset-sources (MATANUI_ASSET_LIB or --lib override it); it must be outside the repository.
"""
import argparse
import hashlib
import html
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', '..'))
SOURCES = os.path.join(HERE, 'sources.json')
UA = os.environ.get('ENVASSETS_UA', 'mobile-game-asset-pipeline/1.0')
RETRIES = 2
CHUNK = 1 << 20
ONU_MODELS = r'^Onu-(Wahi|Koro)-.*(Assets|Kit-V2|Entrances)\.zip$'   # the model archives, not the review renders


def load():
    with open(SOURCES, encoding='utf-8') as f:
        return json.load(f)


def save(cfg):
    with open(SOURCES, 'w', encoding='utf-8') as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
        f.write('\n')


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(CHUNK), b''):
            h.update(b)
    return h.hexdigest()


def fetch(url, dest):
    """Streams url to dest via dest.part; returns the byte count. Raises on HTTP errors and on an HTML page served
    in place of a binary (Drive's quota / permission pages)."""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    part = dest + '.part'
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    n = 0
    with urllib.request.urlopen(req, timeout=300) as r, open(part, 'wb') as out:
        ctype = r.headers.get('Content-Type', '')
        first = True
        for b in iter(lambda: r.read(CHUNK), b''):
            if first and 'text/html' in ctype and not dest.endswith(('.html', '.md', '.txt', '.csv', '.json', '.py')):
                raise RuntimeError('Drive served an HTML page instead of the file (removed share, quota or sign-in '
                                   'page): ' + re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', b[:2000].decode('utf-8', 'replace'))))[:200])
            first = False
            out.write(b)
            n += len(b)
    os.replace(part, dest)
    return n


def list_folder(cfg, folder_id):
    """[(kind, id, title)] of a public Drive folder, from its embedded view (no API key, no sign-in)."""
    url = cfg['drive_folder_listing'].format(id=folder_id)
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        t = r.read().decode('utf-8', 'replace')
    out = []
    for m in re.finditer(r'href="https://drive\.google\.com/(file/d|drive/folders)/([A-Za-z0-9_-]+)[^"]*".*?'
                         r'flip-entry-title">([^<]*)', t, re.S):
        out.append(('folder' if m.group(1) == 'drive/folders' else 'file', m.group(2), html.unescape(m.group(3))))
    return out


def walk(cfg, folder_id, prefix='', depth=0):
    for kind, fid, title in list_folder(cfg, folder_id):
        if kind == 'folder':
            if depth < 4:
                yield from walk(cfg, fid, prefix + title + '/', depth + 1)
        else:
            yield fid, prefix + title


def safe(rel):
    rel = rel.replace('\\', '/')
    parts = [p for p in rel.split('/') if p not in ('', '.', '..')]
    return '/'.join(re.sub(r'[^\w .()\[\]+-]', '_', p) for p in parts)


def discover(cfg, group):
    """Adds every file of the group's Drive folders to sources.json (size and hash are filled by the next restore)."""
    known = {f['drive_id'] for f in cfg['files']}
    found = []
    if group == 'natenv':
        found = [(fid, 'natenv/' + safe(path)) for fid, path in walk(cfg, cfg['folders']['natenv']['id'])]
    elif group == 'onu':
        for kind, fid, title in list_folder(cfg, cfg['folders']['B']['id']):
            if kind == 'file' and re.match(ONU_MODELS, title):
                found.append((fid, 'onu/' + safe(title)))
            elif kind == 'folder' and title.startswith('Onu-Koro'):
                found += [(f, 'onu/' + safe(p)) for f, p in walk(cfg, fid) if re.match(ONU_MODELS, p.rsplit('/', 1)[-1])]
    else:
        sys.exit(f'--discover takes natenv or onu, not {group}')
    added = 0
    for fid, store in found:
        if fid in known:
            continue
        cfg['files'].append({'key': re.sub(r'\W+', '_', store.lower()).strip('_'), 'group': group, 'drive_id': fid,
                             'name': store.rsplit('/', 1)[-1], 'bytes': None, 'sha256': '', 'store': store})
        added += 1
    save(cfg)
    print(f'{group}: {len(found)} files on Drive, {added} newly recorded in {os.path.relpath(SOURCES, REPO)}')


def link(lib, links):
    for dst, src in (links or {}).items():
        target = os.path.join(lib, src)
        path = os.path.join(REPO, dst[5:]) if dst.startswith('REPO:') else os.path.join(lib, dst)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.islink(path):
            if os.readlink(path) == target:
                continue
            os.unlink(path)
        elif os.path.exists(path):
            print(f'  ! {path} exists and is not a link; left as it is')
            continue
        os.symlink(target, path)


def extract(lib, f, full):
    ex = f.get('extract')
    if not ex:
        return
    to = os.path.join(lib, ex['to'])
    stamp = os.path.join(to, '.extracted-' + f['sha256'][:16] + ('-full' if full else ''))
    if os.path.exists(stamp):
        return
    root = os.path.realpath(to)
    with zipfile.ZipFile(os.path.join(lib, f['store'])) as z:
        for m in z.infolist():
            if not full and not any(m.filename == p or m.filename.startswith(p) for p in ex['members']):
                continue
            out = os.path.realpath(os.path.join(to, m.filename))
            if not out.startswith(root + os.sep):
                raise RuntimeError(f'unsafe path in archive: {m.filename}')
            if m.is_dir():
                os.makedirs(out, exist_ok=True)
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with z.open(m) as s, open(out, 'wb') as d:
                shutil.copyfileobj(s, d, CHUNK)
    open(stamp, 'w').close()


def state_of(lib, f):
    p = os.path.join(lib, f['store'])
    if not os.path.isfile(p):
        return 'missing', 'not in the library'
    size = os.path.getsize(p)
    if f.get('bytes') and size != f['bytes']:
        return 'bad size', f'{size} bytes, sources.json says {f["bytes"]}'
    return 'present', f'{size} bytes'


def main():
    ap = argparse.ArgumentParser(prog='restore_sources.py')
    ap.add_argument('--lib', default=None)
    ap.add_argument('--groups', default='env')
    ap.add_argument('--check', action='store_true', help='report only (size check); exit 1 if a file is missing')
    ap.add_argument('--verify', action='store_true', help='with --check: also hash every file')
    ap.add_argument('--full', action='store_true', help='extract whole archives')
    ap.add_argument('--discover', default='')
    a = ap.parse_args()
    cfg = load()
    lib = os.path.abspath(a.lib or os.environ.get(cfg['library_env']) or cfg['library_default'])
    if os.path.commonpath([lib, REPO]) == REPO:
        sys.exit(f'the library ({lib}) must be outside the repository ({REPO}): sources never enter git')
    if a.discover:
        discover(cfg, a.discover)
        return
    groups = set(a.groups.split(','))
    files = [f for f in cfg['files'] if f['group'] in groups]
    report, bad, changed = [], 0, False
    for f in files:
        st, why = state_of(lib, f)
        if a.check:
            if st == 'present' and a.verify and f.get('sha256'):
                h = sha256_of(os.path.join(lib, f['store']))
                st, why = ('ok', why) if h == f['sha256'] else ('bad hash', f'sha256 {h}')
            elif st == 'present':
                st = 'ok'
        else:
            dest = os.path.join(lib, f['store'])
            for attempt in range(RETRIES + 1):
                try:
                    if st != 'present':
                        print(f'  fetching {f["name"]} ...', flush=True)
                        fetch(cfg['drive_download'].format(id=f['drive_id']), dest)
                    h = sha256_of(dest)
                    size = os.path.getsize(dest)
                    if f.get('bytes') and size != f['bytes']:
                        raise RuntimeError(f'{size} bytes, sources.json says {f["bytes"]}')
                    if f.get('sha256') and h != f['sha256']:
                        raise RuntimeError(f'sha256 {h}, sources.json says {f["sha256"]}')
                    if not f.get('sha256'):
                        f['bytes'], f['sha256'], changed = size, h, True
                    extract(lib, f, a.full)
                    link(lib, f.get('links'))
                    st, why = 'ok', f'{size} bytes, sha256 {h[:16]}..'
                    break
                except (urllib.error.URLError, OSError, RuntimeError, zipfile.BadZipFile) as e:
                    st, why = 'failed', f'{type(e).__name__}: {e}'
                    if os.path.exists(dest) and 'sources.json says' in str(e):
                        os.replace(dest, dest + '.rejected')     # kept aside for inspection, never used
                    if attempt < RETRIES:
                        time.sleep(3 * (attempt + 1))
                        st = 'missing' if not os.path.exists(dest) else 'present'
        if st != 'ok':
            bad += 1
        report.append({'key': f['key'], 'group': f['group'], 'name': f['name'], 'drive_id': f['drive_id'],
                       'store': f['store'], 'state': st, 'detail': why})
        print(f'  {st:9s} {f["group"]:6s} {f["store"]}  ({why})')
    if a.check:
        for f in files:
            for dst, src in (f.get('links') or {}).items():
                p = os.path.join(REPO, dst[5:]) if dst.startswith('REPO:') else os.path.join(lib, dst)
                if not os.path.exists(p):
                    print(f'  link missing: {p} -> {os.path.join(lib, src)} (run without --check to restore)')
                    bad += 1
    if changed:
        save(cfg)
    if not a.check:
        os.makedirs(lib, exist_ok=True)
        with open(os.path.join(lib, 'STATUS.json'), 'w', encoding='utf-8') as fh:
            json.dump({'when': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'groups': sorted(groups),
                       'files': report}, fh, indent=1)
    print(f'{len(files) - bad}/{len(files)} files ok in {lib} (groups: {",".join(sorted(groups))})')
    if bad:
        print('ASSETS UNAVAILABLE: the files above that are not "ok" are blockers. Report them; do not substitute '
              'procedural replacements.')
        sys.exit(1)


if __name__ == '__main__':
    main()
