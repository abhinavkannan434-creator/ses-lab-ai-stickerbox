"""Fetch or read prepositioned release files, verifying pinned upstream digests."""
import argparse
import hashlib
from pathlib import Path
import shutil
import tempfile
import urllib.request

NODE = "node-v22.23.5-linux-arm64.tar.xz"
WHISPER = "whisper.cpp-4979e04.tar.gz"
MODEL_REV = "5359861c739e955e79d9a303bcbc70fb988958b1"
ASSETS = {
    NODE: ("https://nodejs.org/dist/v22.23.5/" + NODE, "sha256",
           "2babb9eb5264860d540849f4b064a6fbdebcdc323657d9d382ce23d313fd5e09"),
    "pnpm-10.20.0.tgz": ("https://registry.npmjs.org/pnpm/-/pnpm-10.20.0.tgz", "sha512",
                         "cf9998222162dd85864d0a8102e7892e7ba4ceadebbf5a31f9c2fce48dfce317a9c53b9f6464d1ef9042cba2e02ae02a9f7c143a2b438cd93c91840f0192b9dd"),
    WHISPER: ("https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/4979e04f5dcaccb36057e059bbaed8a2f5288315",
              "sha256", "ec8e33f4c838ed459ad0a23da255c0262f150a6f54839a17e504ddf1495305d5"),
    **{f"ggml-{name}.bin": (
        f"https://huggingface.co/ggerganov/whisper.cpp/resolve/{MODEL_REV}/ggml-{name}.bin",
        "sha256", checksum)
       for name, checksum in {
           "tiny": "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21",
           "base": "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe",
       }.items()},
}


def verify(path, algorithm, expected):
    h = hashlib.new(algorithm)
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            h.update(chunk)
    if h.hexdigest() != expected:
        raise ValueError(f"Integrity mismatch for {path.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--model", choices=("tiny", "base", "none"), default="tiny")
    parser.add_argument("--offline", type=Path, metavar="DIRECTORY",
                        help="Read all inputs from DIRECTORY with networking disabled")
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    names = [NODE, "pnpm-10.20.0.tgz"]
    if args.model != "none":
        names.extend([WHISPER, f"ggml-{args.model}.bin"])
    for name in names:
        url, algorithm, expected = ASSETS[name]
        dest = args.destination / name
        if dest.exists():
            verify(dest, algorithm, expected)
            continue
        with tempfile.NamedTemporaryFile(dir=args.destination, delete=False) as out:
            pending = Path(out.name)
        try:
            if args.offline:
                shutil.copyfile(args.offline / name, pending)
            else:
                print(f"Downloading {name}", flush=True)
                with urllib.request.urlopen(url, timeout=90) as response, pending.open("wb") as out:
                    shutil.copyfileobj(response, out, 1024 * 1024)
            verify(pending, algorithm, expected)
            pending.replace(dest)
        finally:
            pending.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
