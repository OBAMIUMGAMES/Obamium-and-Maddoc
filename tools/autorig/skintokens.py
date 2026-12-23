#!/usr/bin/env python3
"""Sends an unrigged GLB to the hosted SkinTokens application and fetches the rigged GLB (tools/autorig/README.md).

    python tools/autorig/skintokens.py check
    python tools/autorig/skintokens.py rig <unrigged.glb> <rigged.glb> [--seed-tag b] [--set num_beams=10 ...]

A development tool: it needs `pip install -r tools/autorig/requirements.txt` in an environment of its own, and nothing
of it goes into the game. The Space runs on Hugging Face's shared GPUs ("ZeroGPU"), free within a daily allowance.

What it never does:
  * spend money. An account that could be billed past its allowance (PRO, Team, Enterprise) is refused unless
    --allow-paid is given, which needs the owner's approval first;
  * spend the allowance twice on one question: results are kept by the input's hash and settings (tools/.cache/autorig);
  * push on when it is refused: a rate limit or a used-up allowance ends the run with a message and exit code 3;
  * print the token. HF_TOKEN is read from the environment, and only whether there is one is ever shown.
"""
import argparse, hashlib, json, os, shutil, sys, time
from pathlib import Path

SPACE = 'VAST-AI/SkinTokens'
ENDPOINT = '/run_gradio'
CACHE = Path(__file__).resolve().parent.parent / '.cache' / 'autorig'
# the Space's own defaults, but for use_transfer: the skeleton comes back in the input's own scale and place
SETTINGS = dict(top_k=5, top_p=0.95, temperature=1.0, repetition_penalty=2.0, num_beams=10,
                use_skeleton=False, use_transfer=True, use_postprocess=False)
REFUSED = 3
LIMIT_WORDS = ('quota', 'rate limit', '429', 'too many requests')


def parse_settings(pairs):
    """`name=value` pairs over SETTINGS, each in its default's type; an unknown name is an error."""
    out = dict(SETTINGS)
    for pair in pairs:
        name, _, value = pair.partition('=')
        if name not in out or not value:
            raise SystemExit(f'--set {pair}: one of {", ".join(out)} = a value')
        kind = type(SETTINGS[name])
        out[name] = value.lower() in ('1', 'true', 'yes') if kind is bool else kind(value)
    return out


def cache_key(data, settings, tag=''):
    """The name a result is kept under: the input's bytes, the settings and the tag (another tag asks for another try)."""
    return hashlib.sha256(data + json.dumps(settings, sort_keys=True).encode() + tag.encode()).hexdigest()[:24]


def may_bill(who):
    """Whether an account (huggingface_hub `whoami`) could be charged for GPU time past its free allowance."""
    if not who:
        return False
    return bool(who.get('isPro') or who.get('canPay') or any(o.get('plan') or o.get('isEnterprise') for o in who.get('orgs', [])))


def is_limit(error):
    """Whether an error says the service has had enough of us (as against a fault worth reporting as one)."""
    return any(w in str(error).lower() for w in LIMIT_WORDS)


def glb(path):
    data = Path(path).read_bytes()
    if data[:4] != b'glTF':
        raise SystemExit(f'{path}: not a binary glTF')
    return data


def connect(allow_paid):
    try:
        from gradio_client import Client
        from huggingface_hub import HfApi
    except ImportError:
        raise SystemExit('gradio_client is missing: pip install -r tools/autorig/requirements.txt (in its own venv)')
    token = os.environ.get('HF_TOKEN') or None
    if token:
        who = HfApi(token=token).whoami()
        if may_bill(who) and not allow_paid:
            print('REFUSED: this HF_TOKEN\'s account can be billed past its free allowance; ask the owner, then --allow-paid', file=sys.stderr)
            raise SystemExit(REFUSED)
    print('account:', 'a token from HF_TOKEN' if token else 'none (anonymous: the smallest allowance, lowest priority)')
    return Client(SPACE, token=token or False, verbose=False)


def check(args):
    client = connect(args.allow_paid)
    ends = client.view_api(return_format='dict', print_info=False)['named_endpoints']
    if ENDPOINT not in ends:
        raise SystemExit(f'the Space changed: {ENDPOINT} is not among {list(ends)}')
    have = {p['parameter_name'] for p in ends[ENDPOINT]['parameters']}
    missing = [n for n in ['files', *SETTINGS] if n not in have]
    if missing:
        raise SystemExit(f'the Space changed: {ENDPOINT} no longer takes {missing}; it takes {sorted(have)}')
    print(f'{SPACE} {ENDPOINT}: reachable, takes what this tool sends')


def rig(args):
    settings, data = parse_settings(args.set), glb(args.src)
    out = Path(args.out)
    if out.resolve() == Path(args.src).resolve():
        raise SystemExit('the output would replace the input')
    kept = CACHE / f'{cache_key(data, settings, args.seed_tag)}.glb'
    if not kept.exists():
        client = connect(args.allow_paid)
        from gradio_client import handle_file
        CACHE.mkdir(parents=True, exist_ok=True)
        send = CACHE / 'model.glb'                                 # (a plain name: the original's is not sent)
        send.write_bytes(data)
        t = time.time()
        status, files = client.predict(files=[handle_file(str(send))], **settings, api_name=ENDPOINT)
        files = files if isinstance(files, list) else [files] if files else []
        print(f'{time.time() - t:.0f} s:', str(status).strip()[:600])
        if not files:
            raise SystemExit('no file came back')
        glb(files[0])
        shutil.copyfile(files[0], kept)
    else:
        print('kept from an earlier run: no GPU time used')
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(kept, out)
    print(f'{out} ({out.stat().st_size} bytes)')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--allow-paid', action='store_true', help='only with the owner\'s approval')
    sub = ap.add_subparsers(required=True)
    sub.add_parser('check').set_defaults(run=check)
    r = sub.add_parser('rig'); r.set_defaults(run=rig)
    r.add_argument('src'); r.add_argument('out')
    r.add_argument('--set', action='append', default=[], metavar='NAME=VALUE')
    r.add_argument('--seed-tag', default='', help='another tag: another try (the sampling is random), more GPU time')
    args = ap.parse_args()
    try:
        args.run(args)
    except SystemExit:
        raise
    except Exception as e:                                         # (gradio raises its own kinds for all of these)
        limited = is_limit(e)
        print(('REFUSED by the service: ' if limited else 'FAILED: ') + f'{type(e).__name__}: {str(e)[:500]}', file=sys.stderr)
        raise SystemExit(REFUSED if limited else 1)


if __name__ == '__main__':
    main()
