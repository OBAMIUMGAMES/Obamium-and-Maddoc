#!/usr/bin/env python3
"""Reproducible download of the owner-named Sketchfab tree models (CC BY 4.0) into tools/reborn/assets_src/sketchfab/ (git-ignored).

    python3 -I tools/reborn/assets/fetch_sketchfab.py [uid ...]        # default: every uid in CANDIDATES

Needs the Sketchfab API token, which this script never reads: the cloud session's network proxy adds the
`Authorization: Token <key>` header to requests to api.sketchfab.com. Downloads go through curl (the proxy's CA is
already trusted). For each model the script records, in tools/reborn/assets/sketchfab.json (committed):
uid, name, author, author profile, licence label and URL, model page URL, the API download endpoint, the archive format
taken, its byte size and SHA-256. The signed storage URL the API returns is short-lived and is not recorded.
Credits for the registry: design/mata-nui-reborn/ASSET-REGISTRY.md ("Sketchfab tree models").
Downloaded archives are untrusted data: each goes in its own directory and is unpacked into a separate one; nothing
inside is executed. Prefer glb (one file), else the gltf zip."""
import hashlib
import json
import os
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DST = os.path.normpath(os.path.join(HERE, '..', 'assets_src', 'sketchfab'))
MANIFEST = os.path.join(HERE, 'sketchfab.json')
API = 'https://api.sketchfab.com/v3/models/'
CANDIDATES = [
    '9142b8f06e384f1c9554c9b10da79d2a',  # Ceiba Pentandra Tree (Valery.Li)
    '2a0dbcdf8f5d48f5ad79987c7a8170ce',  # Chinese Banyan (Valery.Li)
    '46f83ec5f6c04abf9d509c1070f67d1e',  # Jungle Tree (kobaltsecond)
    '7c008a7022874ea3a05654850b8f13df',  # Moreton Bay Fig Tree 5 (b_nealie)
    'fde4ceab6eb645a2b42fdbf9c638c1a5',  # Moreton Bay Fig Tree 6 (b_nealie)
    'e6fac27a832f4eec8b8ca49f4da26fbc',  # Jungle tree scan (stuff scanner)
    'eaa67d8bee7542598adccca2a03cd85f',  # Ponga (toAflame)
    'b760147faadf41eabb2bb6cb85274d8a',  # Jungle Tree (gelmi.com.br)
    '2f093afb792742438f0f7ba7eaab90f0',  # Tropical Plants Pack M02P (MozzarellaARC)
]


def get_json(url):
    out = subprocess.run(['curl', '-fsS', '-m', '60', url], capture_output=True, check=True).stdout
    return json.loads(out)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def fetch(uid, rows):
    meta = get_json(API + uid)
    lic = meta.get('license') or {}
    row = {'uid': uid, 'name': meta.get('name'), 'author': meta['user'].get('displayName'),
           'author_url': meta['user'].get('profileUrl'), 'licence': lic.get('label'), 'licence_url': lic.get('url'),
           'model_url': meta.get('viewerUrl'), 'download_api': API + uid + '/download',
           'faces': meta.get('faceCount'), 'vertices': meta.get('vertexCount')}
    if not str(row['licence']).startswith('CC Attribution') or not meta.get('isDownloadable'):
        print('SKIP', uid, row['licence'], 'downloadable' if meta.get('isDownloadable') else 'not downloadable')
        return
    links = get_json(API + uid + '/download')
    fmt = 'glb' if 'glb' in links else 'gltf'
    d = os.path.join(DST, uid)
    os.makedirs(d, exist_ok=True)
    arc = os.path.join(d, 'model.glb' if fmt == 'glb' else 'model_gltf.zip')
    if not os.path.exists(arc) or os.path.getsize(arc) != links[fmt].get('size', -1):
        subprocess.run(['curl', '-fsS', '-m', '900', '-o', arc, links[fmt]['url']], check=True)
    row.update({'format': fmt, 'bytes': os.path.getsize(arc), 'sha256': sha256(arc)})
    if fmt == 'gltf':
        ex = os.path.join(d, 'gltf')
        os.makedirs(ex, exist_ok=True)
        with zipfile.ZipFile(arc) as z:
            for n in z.namelist():                # refuse absolute paths and parent escapes
                t = os.path.normpath(os.path.join(ex, n))
                if not t.startswith(ex + os.sep) and t != ex:
                    raise SystemExit('unsafe path in archive: ' + n)
            z.extractall(ex)
    rows[uid] = row
    print('OK', uid, row['name'], '|', row['author'], '|', row['licence'], '|', fmt, row['bytes'], row['sha256'][:12])


def main():
    uids = sys.argv[1:] or CANDIDATES
    rows = {}
    if os.path.exists(MANIFEST):
        rows = {r['uid']: r for r in json.load(open(MANIFEST))}
    for uid in uids:
        fetch(uid, rows)
    with open(MANIFEST, 'w') as f:
        json.dump([rows[u] for u in CANDIDATES if u in rows], f, indent=1)
        f.write('\n')


if __name__ == '__main__':
    main()
