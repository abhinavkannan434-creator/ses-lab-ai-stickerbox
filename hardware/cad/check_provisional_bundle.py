"""Check the fresh default provisional bundle after build-cad.sh's mesh checks."""

import sys
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image


def check(folder):
    parts = ("printer_tray printer_stop base_rail rail_splice anti_slip_foot "
             "pi_cradle cable_guide stand_cable_interface fit_coupon mic_holder").split()
    plans = ("dimensioned_layout.svg", "pi_cradle_dimensioned.svg")
    expected = {p + ".stl" for p in parts} | set(plans) | {"PROFILE_STATUS.txt", "assembly_preview.png"}
    actual = {f.name for f in folder.iterdir()}
    if expected != actual:
        raise ValueError(f"missing={expected - actual}; unexpected={actual - expected}")
    if any((folder / f).stat().st_size == 0 for f in expected):
        raise ValueError("empty artifact")
    if "NOT FOR FABRICATION" not in (folder / "PROFILE_STATUS.txt").read_text():
        raise ValueError("missing provisional status warning")
    for name in plans:
        root = ET.parse(folder / name).getroot()
        ns = "{http://www.w3.org/2000/svg}"
        if root.tag != ns + "svg" or not any(p.get("d", "").strip() for p in root.iter(ns + "path")):
            raise ValueError(f"{name}: no SVG path geometry")
    with Image.open(folder / "assembly_preview.png") as preview:
        if preview.format != "PNG" or preview.size != (1200, 900):
            raise ValueError("wrong assembly preview format or dimensions")
        if all(lo == hi for lo, hi in preview.convert("RGB").getextrema()):
            raise ValueError("uniform assembly preview")
    print("Default provisional inventory, SVG path presence and decoded preview checks passed.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
