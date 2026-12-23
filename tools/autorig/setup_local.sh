#!/usr/bin/env bash
# Fetches SkinTokens (code and weights, MIT licence) for skintokens_local.py into a folder of its own, outside the
# repository, with a Python environment beside it. Needs about 5 GB of disk and no account. Safe to run again.
#
#   tools/autorig/setup_local.sh <dir>
set -euo pipefail
[ $# -eq 1 ] || { sed -n 2,6p "$0"; exit 1; }
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; dir=$(cd "$1" && pwd)
case "$dir/" in "$(cd "$here/../.." && pwd)"/*) echo "choose a folder outside the repository: nothing of this may be committed" >&2; exit 1;; esac
hub=https://huggingface.co; code=1f4445ba2afc15adec83eb4108f893066dc2f61b; weights=79736cad0fd84de384d5eede659b4ebd24effe33
[ -d "$dir/space/.git" ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q "$hub/spaces/VAST-AI/SkinTokens" "$dir/space"
git -C "$dir/space" checkout -q "$code"
get() { # url, file, sha256
  if [ ! -f "$2" ] || ! echo "$3  $2" | sha256sum -c --status; then mkdir -p "$(dirname "$2")"; curl -fL --retry 4 -C - -o "$2" "$1"; echo "$3  $2" | sha256sum -c --status || { echo "$2 is not the file it should be" >&2; exit 1; }; fi
}
e=experiments/articulation_xl_quantization_256_token_4/grpo_1400.ckpt; get "$hub/VAST-AI/SkinTokens/resolve/$weights/$e" "$dir/space/$e" f4e4706a11cfb520cdde65156a0358545e4fbf8f36237aca01ea5e79d5cb5692
e=experiments/skin_vae_2_10_32768/last.ckpt; get "$hub/VAST-AI/SkinTokens/resolve/$weights/$e" "$dir/space/$e" 4843f49e58afff88345806b94ca82e6cc9d8def6e7432e2853c677b154de0ed4
# (only the shape of the language model: its weights are in the first file)
mkdir -p "$dir/space/models/Qwen3-0.6B"; [ -f "$dir/space/models/Qwen3-0.6B/config.json" ] || curl -fL --retry 4 -o "$dir/space/models/Qwen3-0.6B/config.json" "$hub/Qwen/Qwen3-0.6B/resolve/main/config.json"
[ -x "$dir/env/bin/python" ] || python3 -m venv "$dir/env"
"$dir/env/bin/pip" install -q --no-cache-dir -r "$here/requirements-local.txt"
echo "ready: $dir/env/bin/python tools/autorig/skintokens_local.py <unrigged.glb> <rigged.glb> --home $dir/space"
