"""
THE ENVIRONMENT OVERHAUL'S EXTERNAL ASSETS: validate, download, record (MATA_NUI_ENVIRONMENT_OVERHAUL.md, 'Asset manifest').

    python3 -I tools/envassets/fetch.py [--list] [--only id,id] [--cache DIR] [--skip-optional]

* Every id of catalog.json is checked against its source's own catalogue first (Poly Haven: api.polyhaven.com/assets;
  ambientCG: its v2 API; OpenGameArt: the page must still offer the file). An id that is gone is replaced by the
  first of its `fallback` ids that exists; with none, it is recorded as unavailable - never retried in a loop.
* Poly Haven models: the 1K glTF and everything it includes (the .bin geometry, its 1K textures). Textures: the 1K
  Diffuse, Displacement, GL normal, roughness and AO JPEGs (whichever exist). ambientCG: the 1K-JPG zip, unpacked.
  OpenGameArt: the pack's zip, unpacked.
* Files go to the cache (default tools/envassets/cache, which git ignores: the sources never enter the repository
  or the APK); a file already there with the right size (and MD5, where the source gives one) is not fetched again.
  A failed download is tried at most twice more, then recorded as failed.
* manifest.json (committed) records per asset: source, page, licence, authors, every file's URL and size, the total,
  and for models the source polycount and dimensions. tools/envassets/process.py adds the optimised sizes.

Requests carry a generic User-Agent (ENVASSETS_UA overrides it): it names the kind of client, nothing about the user.
"""
import argparse
import hashlib
import json
import os
import sys
import time
import urllib.request
import urllib.error
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
CATALOG = os.path.join(HERE, 'catalog.json')
MANIFEST = os.path.join(HERE, 'manifest.json')
UA = os.environ.get('ENVASSETS_UA', 'mobile-game-asset-pipeline/1.0')
PH_API = 'https://api.polyhaven.com'
TEXTURE_MAPS = [('Diffuse', 'diff'), ('Displacement', 'disp'), ('nor_gl', 'nor_gl'), ('Rough', 'rough'), ('AO', 'ao')]
RETRIES = 2
LICENCE = {'polyhaven': 'CC0 1.0 (polyhaven.com/license)', 'ambientcg': 'CC0 1.0 (ambientcg.com/license)', 'opengameart': 'CC0 1.0'}


def get(url, timeout=120):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def get_json(url):
    return json.loads(get(url).decode('utf-8'))


def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def download(url, dest, size=None, md5=None):
    """Fetch url to dest unless it is there already; returns (bytes, status)."""
    if os.path.exists(dest) and (size is None or os.path.getsize(dest) == size) and (md5 is None or md5_of(dest) == md5):
        return os.path.getsize(dest), 'cached'
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    last = None
    for attempt in range(RETRIES + 1):
        try:
            data = get(url, timeout=600)
            if size is not None and len(data) != size:
                raise IOError(f'size {len(data)} != {size}')
            if md5 is not None and hashlib.md5(data).hexdigest() != md5:
                raise IOError('md5 mismatch')
            with open(dest + '.part', 'wb') as f:
                f.write(data)
            os.replace(dest + '.part', dest)
            return len(data), 'fetched'
        except (urllib.error.URLError, IOError, TimeoutError) as e:
            last = e
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f'{url}: {last}')


def ph_files(asset_id):
    return get_json(f'{PH_API}/files/{asset_id}')


def ph_model_files(asset_id):
    """The 1K glTF and its includes: [(relative path, url, size, md5)]."""
    g = ph_files(asset_id)['gltf']['1k']['gltf']
    out = [(f'{asset_id}_1k.gltf', g['url'], g['size'], g.get('md5'))]
    for rel, inc in g.get('include', {}).items():
        out.append((rel, inc['url'], inc['size'], inc.get('md5')))
    return out


def ph_texture_files(asset_id):
    d = ph_files(asset_id)
    out = []
    for key, short in TEXTURE_MAPS:
        node = d.get(key, {}).get('1k', {}).get('jpg')
        if node:
            out.append((f'{asset_id}_{short}_1k.jpg', node['url'], node['size'], node.get('md5')))
    return out


def pick(entry, catalogue):
    """The id to use: the entry's own, else the first fallback the catalogue has, else None."""
    for cand in [entry['id']] + entry.get('fallback', []):
        if cand in catalogue:
            return cand
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--list', action='store_true', help='validate and print sizes, download nothing')
    ap.add_argument('--only', default='', help='comma-separated ids')
    ap.add_argument('--cache', default=os.environ.get('ENVASSETS_CACHE', os.path.join(HERE, 'cache')))
    ap.add_argument('--skip-optional', action='store_true')
    a = ap.parse_args()
    only = set(filter(None, a.only.split(',')))
    cat = json.load(open(CATALOG))
    manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {'assets': {}}
    assets = manifest.setdefault('assets', {})
    report = []

    ph_models = get_json(f'{PH_API}/assets?t=models')
    ph_textures = get_json(f'{PH_API}/assets?t=textures')

    def record(key, rec):
        assets[key] = {**assets.get(key, {}), **rec}

    for kind, entries, catalogue in (('model', cat['polyhaven']['models'], ph_models), ('texture', cat['polyhaven']['textures'], ph_textures)):
        for e in entries:
            if only and e['id'] not in only:
                continue
            use = pick(e, catalogue)
            key = e['id']
            if use is None:
                record(key, {'source': 'polyhaven', 'kind': kind, 'status': 'unavailable', 'requested': e['id']})
                report.append(f'{key}: unavailable, no fallback')
                continue
            info = catalogue[use]
            files = ph_model_files(use) if kind == 'model' else ph_texture_files(use)
            total = sum(f[2] for f in files)
            rec = {
                'source': 'polyhaven', 'kind': kind, 'id': use, 'requested': e['id'], 'replaced': use != e['id'],
                'page': f'https://polyhaven.com/a/{use}', 'api': f'{PH_API}/files/{use}', 'licence': LICENCE['polyhaven'],
                'authors': sorted((info.get('authors') or {}).keys()), 'role': e.get('role') or e.get('use'),
                'regions': e.get('regions') or [e.get('region')],
                'files': [{'path': f[0], 'url': f[1], 'bytes': f[2]} for f in files], 'sourceBytes': total,
            }
            if kind == 'model':
                rec['polycount'] = info.get('polycount')
                rec['dimensionsM'] = [round(v / 1000.0, 3) for v in (info.get('dimensions') or [])]
            if e.get('optional') and (a.skip_optional or total > e.get('maxMB', 1e9) * 1048576):
                rec['status'] = 'skipped (optional, %.0f MB of source over its %s MB limit)' % (total / 1048576, e.get('maxMB')) if total > e.get('maxMB', 1e9) * 1048576 else 'skipped (optional)'
                record(key, rec)
                report.append(f'{key}: {rec["status"]}')
                continue
            if a.list:
                report.append(f'{key}{" -> " + use if use != key else ""}: {kind} {total / 1048576:.1f} MB in {len(files)} files')
                record(key, {**rec, 'status': assets.get(key, {}).get('status', 'listed')})
                continue
            try:
                for rel, url, size, md5 in files:
                    download(url, os.path.join(a.cache, 'polyhaven', use, rel), size, md5)
                rec['status'] = 'downloaded'
                report.append(f'{key}: {total / 1048576:.1f} MB')
            except RuntimeError as err:
                rec['status'] = f'failed: {err}'
                report.append(f'{key}: FAILED {err}')
            record(key, rec)

    for e in cat['ambientcg']:
        if only and e['id'] not in only:
            continue
        d = get_json(f'https://ambientcg.com/api/v2/full_json?id={e["id"]}&include=downloadData')
        found = d.get('foundAssets') or []
        link = None
        if found:
            for c in found[0]['downloadFolders']['default']['downloadFiletypeCategories'].values():
                for f in c['downloads']:
                    if f['attribute'] == e['attribute']:
                        link = (f['downloadLink'], f['size'])
        rec = {'source': 'ambientcg', 'kind': 'texture', 'id': e['id'], 'page': f'https://ambientcg.com/view?id={e["id"]}', 'licence': LICENCE['ambientcg'],
               'role': e['use'], 'regions': [e['region']]}
        if not link:
            rec['status'] = 'unavailable'
            record(e['id'], rec)
            report.append(f'{e["id"]}: unavailable')
            continue
        rec['files'] = [{'path': f'{e["id"]}_{e["attribute"]}.zip', 'url': link[0], 'bytes': link[1]}]
        rec['sourceBytes'] = link[1]
        if not a.list:
            try:
                dest = os.path.join(a.cache, 'ambientcg', e['id'], f'{e["id"]}_{e["attribute"]}.zip')
                download(link[0], dest, None, None)
                with zipfile.ZipFile(dest) as z:
                    z.extractall(os.path.dirname(dest))
                rec['sourceBytes'] = os.path.getsize(dest)
                rec['status'] = 'downloaded'
            except (RuntimeError, zipfile.BadZipFile) as err:
                rec['status'] = f'failed: {err}'
        else:
            rec['status'] = assets.get(e['id'], {}).get('status', 'listed')
        record(e['id'], rec)
        report.append(f'{e["id"]}: {rec["sourceBytes"] / 1048576:.1f} MB {rec["status"]}')

    for e in cat['opengameart']:
        if only and e['id'] not in only:
            continue
        rec = {'source': 'opengameart', 'kind': 'texture-pack', 'id': e['id'], 'page': e['page'], 'licence': LICENCE['opengameart'], 'role': e['use'], 'regions': ['all']}
        page = get(e['page']).decode('utf-8', 'replace')
        if e['url'].split('/')[-1] not in page or 'CC0' not in page:
            rec['status'] = 'unavailable (the page no longer offers the file under CC0)'
        elif not a.list:
            try:
                dest = os.path.join(a.cache, 'opengameart', e['id'], 'pack.zip')
                n, _ = download(e['url'], dest)
                with zipfile.ZipFile(dest) as z:
                    z.extractall(os.path.dirname(dest))
                rec['files'] = [{'path': 'pack.zip', 'url': e['url'], 'bytes': n}]
                rec['sourceBytes'] = n
                rec['status'] = 'downloaded'
            except (RuntimeError, zipfile.BadZipFile) as err:
                rec['status'] = f'failed: {err}'
        else:
            rec['status'] = assets.get(e['id'], {}).get('status', 'listed')
        record(e['id'], rec)
        report.append(f'{e["id"]}: {rec["status"]}')

    # ids looked at and turned down (wrong subject, or far over the size limit): kept in the record with the reason,
    # so that nobody fetches them again thinking they were missed
    for e in cat.get('rejected', []):
        rec = assets.get(e['id'])
        if rec is None:
            record(e['id'], {'id': e['id'], 'status': f'rejected: {e["why"]}'})
        elif rec.get('status') == 'downloaded' or rec.get('status', '').startswith('rejected after review'):
            record(e['id'], {'status': f'rejected after review (downloaded, unused): {e["why"]}'})
        elif not rec.get('status', '').startswith('skipped'):
            record(e['id'], {'status': f'rejected: {e["why"]}'})

    manifest['generated'] = time.strftime('%Y-%m-%d')
    manifest['userAgent'] = 'generic (ENVASSETS_UA)'
    manifest['cache'] = 'tools/envassets/cache (git-ignored)'
    with open(MANIFEST, 'w') as f:
        json.dump(manifest, f, indent=1, sort_keys=False)
        f.write('\n')
    print('\n'.join(report))


if __name__ == '__main__':
    sys.exit(main())
