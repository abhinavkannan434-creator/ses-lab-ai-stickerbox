#!/usr/bin/env python3
"""Provision or rotate the local adult credential; no secret in argv or logs."""
import getpass
import grp
import hashlib
import hmac
import os
from pathlib import Path
import re
import stat
import sys
import tempfile


def main():
    if os.geteuid() != 0 or not sys.stdin.isatty():
        sys.exit("Run from an adult-controlled local terminal using sudo.")
    directory = Path("/etc/ai-stickerbox")
    group = grp.getgrnam("ai-stickerbox").gr_gid
    info = directory.lstat()
    if not (stat.S_ISDIR(info.st_mode) and info.st_uid == 0
            and info.st_gid == group and stat.S_IMODE(info.st_mode) == 0o750):
        sys.exit("Install first; the protected application configuration is required.")
    pin = getpass.getpass("New adult PIN (8-16 digits): ")
    if not re.fullmatch(r"[0-9]{8,16}", pin) or not hmac.compare_digest(
            pin.encode(), getpass.getpass("Confirm PIN: ").encode()):
        sys.exit("PINs must match and contain 8-16 digits. No changes made.")
    salt = os.urandom(16)
    digest = hashlib.scrypt(pin.encode(), salt=salt, n=32768, r=8, p=1,
                            dklen=32, maxmem=67108864)
    with tempfile.NamedTemporaryFile(dir=directory, delete=False) as out:
        temp = Path(out.name)
        try:
            out.write(f"s1:{salt.hex()}:{digest.hex()}\n".encode("ascii"))
            out.flush()
            os.fchown(out.fileno(), 0, group)
            os.fchmod(out.fileno(), 0o640)
            os.fsync(out.fileno())
            os.replace(temp, directory / "admin-pin")
        finally:
            temp.unlink(missing_ok=True)
    print("Adult PIN installed. Existing sessions are invalidated.")


if __name__ == "__main__":
    main()
