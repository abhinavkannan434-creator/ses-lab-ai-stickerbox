"""Use exactly the repository's pinned Whisper source/model URLs and digests."""
import importlib.util
import pathlib
import shutil
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('runtime_assets', ROOT / 'scripts/runtime-assets.py')
if spec is None or spec.loader is None:
    raise SystemExit('Repository runtime asset manifest unavailable')
assets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assets)
variant = sys.argv[1] if len(sys.argv) == 2 else ''
if variant not in ('tiny', 'base'):
    raise SystemExit('Use tiny or base (multilingual)')
out = pathlib.Path('/opt/virtual-whisper')
out.mkdir(parents=True, exist_ok=True)
for name in (assets.WHISPER, f'ggml-{variant}.bin'):
    url, algorithm, expected = assets.ASSETS[name]
    path = out / name
    partial = path.with_suffix(path.suffix + '.partial')
    try:
        print(f'Provisioning {name}', flush=True)
        with urllib.request.urlopen(url, timeout=120) as source, partial.open('wb') as target:
            shutil.copyfileobj(source, target, 1024 * 1024)
        assets.verify(partial, algorithm, expected)
        partial.replace(path)
        print(f'Integrity verified: {name}', flush=True)
    finally:
        partial.unlink(missing_ok=True)
