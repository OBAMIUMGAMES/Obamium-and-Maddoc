#!/usr/bin/env python3
"""Re-download the FLOOR2 ground-material files and verify their sha256.

Sources (all CC0, approved hosts only): dl.polyhaven.org, ambientcg.com (redirects to
acg-download.struffelproductions.com). No secrets, no API keys. Uses urllib, so it honours
HTTPS_PROXY / SSL_CERT_FILE from the environment.

Usage:
    python3 fetch_floor2.py                 # into tools/reborn/assets_src/floor2 (git-ignored)
    python3 fetch_floor2.py --dest <dir>    # into another directory (e.g. to prove reproducibility)

Behaviour: a file that already exists with the right sha256 is kept. ambientCG zips are
untrusted data: they are only read with zipfile (never executed), and only the three named
members (Color, NormalGL, Roughness) are written, to <id>/extracted/, using the fixed basename.
Exit code 0 only if every file matches its pinned sha256.
Asset list and rationale: design/mata-nui-reborn/reference/FLOOR2-ASSETS.md
"""
import argparse, hashlib, os, sys, urllib.request, zipfile

UA = {"User-Agent": "mnr-floor2-fetch/1.0"}
# asset, url, path (relative to dest), sha256, kind (file | zip | extracted), member (extracted only)
ENTRIES = [
 {
  "asset": "mud_forest",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_diff_1k.jpg",
  "path": "mud_forest/mud_forest_diff_1k.jpg",
  "sha256": "6b874ef298dd06671624032311e0dd1456251a92e396883852bf5ec75cd099eb",
  "kind": "file"
 },
 {
  "asset": "mud_forest",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_nor_gl_1k.jpg",
  "path": "mud_forest/mud_forest_nor_gl_1k.jpg",
  "sha256": "7ccce706a05d804ecf961c4c6be2ab5f496e717e05b13bd87fa086c9e082c3cf",
  "kind": "file"
 },
 {
  "asset": "mud_forest",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_rough_1k.jpg",
  "path": "mud_forest/mud_forest_rough_1k.jpg",
  "sha256": "311356ce27ac527a429184145a5939c015b6f1671886e6f6370591cb03331861",
  "kind": "file"
 },
 {
  "asset": "roots",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_diff_1k.jpg",
  "path": "roots/roots_diff_1k.jpg",
  "sha256": "0093e1ffafc90d1013cf3f28b40e295171e9d7e0e00da59ba3d9e94fb7569e58",
  "kind": "file"
 },
 {
  "asset": "roots",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_nor_gl_1k.jpg",
  "path": "roots/roots_nor_gl_1k.jpg",
  "sha256": "8dcbb042fb451d6fbabb6ceb1773ddd93cde1623a3dd890829a12ec18385e74d",
  "kind": "file"
 },
 {
  "asset": "roots",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_rough_1k.jpg",
  "path": "roots/roots_rough_1k.jpg",
  "sha256": "6c7da3213fa656819bd1fcfbc8799bd22b8f96e0c119d4c2a1da442e73e7c3bc",
  "kind": "file"
 },
 {
  "asset": "mossy_rock",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_diff_1k.jpg",
  "path": "mossy_rock/mossy_rock_diff_1k.jpg",
  "sha256": "4dbf37f1b0465c9c8914213163923be159716f5b97fb6946437b6c5e143ef540",
  "kind": "file"
 },
 {
  "asset": "mossy_rock",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_nor_gl_1k.jpg",
  "path": "mossy_rock/mossy_rock_nor_gl_1k.jpg",
  "sha256": "232cdd6a9fdfd01bb8bb1f8f604c53dbca79fa0d3d7995edf85c9945757aa8df",
  "kind": "file"
 },
 {
  "asset": "mossy_rock",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_rough_1k.jpg",
  "path": "mossy_rock/mossy_rock_rough_1k.jpg",
  "sha256": "0a18bdeb08444b730170b0477f13940ce6cd4d82d06137df661f96d1e2a6a66e",
  "kind": "file"
 },
 {
  "asset": "brown_mud_03",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_diff_1k.jpg",
  "path": "brown_mud_03/brown_mud_03_diff_1k.jpg",
  "sha256": "6da4fbd6fc5d21044dcbdbd96e098fb464ed544b42c982e72ce8ccd1d53686c5",
  "kind": "file"
 },
 {
  "asset": "brown_mud_03",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_nor_gl_1k.jpg",
  "path": "brown_mud_03/brown_mud_03_nor_gl_1k.jpg",
  "sha256": "b53758dbc93f1ab3ad2884ca07a217dd90450e6a70d055f34573573668812a2a",
  "kind": "file"
 },
 {
  "asset": "brown_mud_03",
  "url": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_rough_1k.jpg",
  "path": "brown_mud_03/brown_mud_03_rough_1k.jpg",
  "sha256": "e1eff4cb387ab1211b473df6c1e3e280e4d18defdcc8b68ca0791bcd9f3c22da",
  "kind": "file"
 },
 {
  "asset": "Ground023",
  "url": "https://ambientcg.com/get?file=Ground023_1K-JPG.zip",
  "path": "Ground023/Ground023_1K-JPG.zip",
  "sha256": "ba1b8ccaf4558b6f72e3e6af98189f33a35e9757e721ef20eaec1297f306ddc2",
  "kind": "zip"
 },
 {
  "asset": "Ground023",
  "url": None,
  "path": "Ground023/extracted/Ground023_1K-JPG_Color.jpg",
  "sha256": "458156780810eefc52a945b55f11d02571042fcd077134b59bb330335f68571a",
  "kind": "extracted",
  "member": "Ground023_1K-JPG_Color.jpg"
 },
 {
  "asset": "Ground023",
  "url": None,
  "path": "Ground023/extracted/Ground023_1K-JPG_NormalGL.jpg",
  "sha256": "7dcdf120d837ccbd48de1a46619fa2b21d2988adf48ce9712a0028448719dc1c",
  "kind": "extracted",
  "member": "Ground023_1K-JPG_NormalGL.jpg"
 },
 {
  "asset": "Ground023",
  "url": None,
  "path": "Ground023/extracted/Ground023_1K-JPG_Roughness.jpg",
  "sha256": "639ab71c514098ba7cb1ebd017f1c7a20b7fd0e38a7ac2c5ff55e7bf2ae2f3d7",
  "kind": "extracted",
  "member": "Ground023_1K-JPG_Roughness.jpg"
 },
 {
  "asset": "Moss001",
  "url": "https://ambientcg.com/get?file=Moss001_1K-JPG.zip",
  "path": "Moss001/Moss001_1K-JPG.zip",
  "sha256": "9caff8a76c050c551fa45bfba6794fbb9e9182194cc4440a8258badda750ce40",
  "kind": "zip"
 },
 {
  "asset": "Moss001",
  "url": None,
  "path": "Moss001/extracted/Moss001_1K-JPG_Color.jpg",
  "sha256": "cbea8a60833b60f8bdc3073e48ba9d3963efe35dc5cca9c4d47a5a6874c6f898",
  "kind": "extracted",
  "member": "Moss001_1K-JPG_Color.jpg"
 },
 {
  "asset": "Moss001",
  "url": None,
  "path": "Moss001/extracted/Moss001_1K-JPG_NormalGL.jpg",
  "sha256": "007cc53876eeca3a522d84e99a9495584fc15ce7e21f8b0e24dd266f2f7e591a",
  "kind": "extracted",
  "member": "Moss001_1K-JPG_NormalGL.jpg"
 },
 {
  "asset": "Moss001",
  "url": None,
  "path": "Moss001/extracted/Moss001_1K-JPG_Roughness.jpg",
  "sha256": "87b6db5661b864bd47578171c171dbe0cbfbfb62a144302f50d432a45dc23e77",
  "kind": "extracted",
  "member": "Moss001_1K-JPG_Roughness.jpg"
 },
 {
  "asset": "Gravel042",
  "url": "https://ambientcg.com/get?file=Gravel042_1K-JPG.zip",
  "path": "Gravel042/Gravel042_1K-JPG.zip",
  "sha256": "a3ba0c5c7ddf7b06a45ce0736cd413546920f282a7b6a300d271c2a8d651b6a6",
  "kind": "zip"
 },
 {
  "asset": "Gravel042",
  "url": None,
  "path": "Gravel042/extracted/Gravel042_1K-JPG_Color.jpg",
  "sha256": "2530ede77c6a893499ac68fe832094da4afbeb26a5ad99f1bd5484f2c40db8ef",
  "kind": "extracted",
  "member": "Gravel042_1K-JPG_Color.jpg"
 },
 {
  "asset": "Gravel042",
  "url": None,
  "path": "Gravel042/extracted/Gravel042_1K-JPG_NormalGL.jpg",
  "sha256": "2e55eba4eb81349b49b80672f68c845badea076298405489f9b3fdb41c934b77",
  "kind": "extracted",
  "member": "Gravel042_1K-JPG_NormalGL.jpg"
 },
 {
  "asset": "Gravel042",
  "url": None,
  "path": "Gravel042/extracted/Gravel042_1K-JPG_Roughness.jpg",
  "sha256": "bce78468219f5896d538276097d8d6aed927dd78a842776078bdcebea7f1177e",
  "kind": "extracted",
  "member": "Gravel042_1K-JPG_Roughness.jpg"
 },
 {
  "asset": "Ground024",
  "url": "https://ambientcg.com/get?file=Ground024_1K-JPG.zip",
  "path": "Ground024/Ground024_1K-JPG.zip",
  "sha256": "3ba55fb6fd9628bf215307c482fb53799435d135e5e08bda28bfa25291e97ca0",
  "kind": "zip"
 },
 {
  "asset": "Ground024",
  "url": None,
  "path": "Ground024/extracted/Ground024_1K-JPG_Color.jpg",
  "sha256": "e1814ec5ed772066736baf0a475af8bbffc8771cfabef399f0c80eb51ae519f9",
  "kind": "extracted",
  "member": "Ground024_1K-JPG_Color.jpg"
 },
 {
  "asset": "Ground024",
  "url": None,
  "path": "Ground024/extracted/Ground024_1K-JPG_NormalGL.jpg",
  "sha256": "a9fef33810ec7d7336886998f6818e1b7c1a4a065d0e09ce3f5af2386392067c",
  "kind": "extracted",
  "member": "Ground024_1K-JPG_NormalGL.jpg"
 },
 {
  "asset": "Ground024",
  "url": None,
  "path": "Ground024/extracted/Ground024_1K-JPG_Roughness.jpg",
  "sha256": "bc6341a03d90a2e9707446871082482168f271fab92a38c18f193dc9921f8b72",
  "kind": "extracted",
  "member": "Ground024_1K-JPG_Roughness.jpg"
 }
]


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r, open(tmp, "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    os.replace(tmp, dest)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--dest", default=os.path.join(here, "..", "assets_src", "floor2"))
    dest_root = os.path.abspath(ap.parse_args().dest)
    bad = 0
    for e in ENTRIES:
        path = os.path.join(dest_root, e["path"])
        if e["kind"] == "extracted":
            zpath = os.path.join(dest_root, e["asset"], e["asset"] + "_1K-JPG.zip")
            if not (os.path.exists(path) and sha256_of(path) == e["sha256"]):
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with zipfile.ZipFile(zpath) as zf:
                    names = [n for n in zf.namelist() if os.path.basename(n) == e["member"]]
                    if not names:
                        print("MISSING MEMBER", e["member"]); bad += 1; continue
                    with open(path, "wb") as out:
                        out.write(zf.read(names[0]))
        elif not (os.path.exists(path) and sha256_of(path) == e["sha256"]):
            download(e["url"], path)
        got = sha256_of(path)
        ok = got == e["sha256"]
        bad += 0 if ok else 1
        print(("OK   " if ok else "FAIL ") + e["path"] + ("" if ok else "  got " + got))
    print("all %d files match" % len(ENTRIES) if not bad else "%d file(s) FAILED" % bad)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
