#!/usr/bin/env python3
"""Fail-closed measured CAD profile checks; standard library only."""

import argparse
import json
import math
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
MEASURED = ROOT / "hardware" / "cad" / "profiles" / "measured.json"


def fail(message):
    raise ValueError(message)


def number(obj, name, minimum, maximum):
    value = obj.get(name)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        fail(f"{name}: required measured numeric value is missing or not a number")
    if not math.isfinite(value) or not minimum <= value <= maximum:
        fail(f"{name}: {value!r} is outside the permitted {minimum}..{maximum} mm range")
    return float(value)


def rect(item, name, x_limit, y_limit):
    if not isinstance(item, dict):
        fail(f"{name}: expected an object with center coordinates and dimensions")
    x = number(item, "x", -x_limit, x_limit)
    y = number(item, "y", -y_limit, y_limit)
    length = number(item, "length", 0.1, x_limit * 2)
    width = number(item, "width", 0.1, y_limit * 2)
    if abs(x) + length / 2 > x_limit or abs(y) + width / 2 > y_limit:
        fail(f"{name}: measured rectangle extends outside the device outline")
    return (x - length / 2, y - width / 2, x + length / 2, y + width / 2)


def overlaps(a, b, clearance=0.0):
    return not (
        a[2] + clearance <= b[0]
        or b[2] + clearance <= a[0]
        or a[3] + clearance <= b[1]
        or b[3] + clearance <= a[1]
    )


def measured(args):
    data = json.loads(args.input.read_text(encoding="utf-8"))
    if data.get("profile_status") != "measured" or data.get("units") != "mm":
        fail("profile_status must be 'measured' and units must be 'mm'")
    if not isinstance(data.get("measurement_method"), str) or len(data["measurement_method"].strip()) < 12:
        fail("record the actual measurement method/date before a measured build")
    if data.get("display_stays_on_independent_stand") is not True:
        fail("display_stays_on_independent_stand must remain true; display loads are unsupported")
    if data.get("pi_vent_zones_measured") is not True:
        fail("measure the existing Pi case ventilation zones before a measured build")

    p_len = number(data, "printer_length", 80, 350)
    p_wid = number(data, "printer_width", 50, 220)
    number(data, "printer_height", 40, 180)
    feet = data.get("printer_feet")
    if not isinstance(feet, list) or len(feet) != 4:
        fail("printer_feet must contain the four measured original printer feet")
    foot_boxes = []
    feet_args = []
    foot_sizes_args = []
    for index, foot in enumerate(feet):
        if not isinstance(foot, dict):
            fail(f"printer_feet[{index}] must be a measured object")
        x = number(foot, "x", -p_len / 2, p_len / 2)
        y = number(foot, "y", -p_wid / 2, p_wid / 2)
        length = number(foot, "length", 3, 60)
        width = number(foot, "width", 3, 60)
        height = number(foot, "height", 0.5, 15)
        if abs(x) + length / 2 > p_len / 2 or abs(y) + width / 2 > p_wid / 2:
            fail(f"printer_feet[{index}] is outside the measured printer footprint")
        foot_boxes.append((x - length / 2, y - width / 2, x + length / 2, y + width / 2))
        feet_args.append([x, y])
        foot_sizes_args.append([length, width, height])
    for i, a in enumerate(foot_boxes):
        for j, b in enumerate(foot_boxes[i + 1 :], i + 1):
            if overlaps(a, b):
                fail(f"printer feet {i + 1} and {j + 1} overlap")

    vents = data.get("printer_vent_zones")
    if not isinstance(vents, list) or not vents:
        fail("record at least one measured underside ventilation zone")
    vent_boxes = [rect(v, f"printer_vent_zones[{i}]", p_len / 2, p_wid / 2) for i, v in enumerate(vents)]
    # Conservative XY envelopes of the actual enlarged pads and low ribs.
    # Mirror dimensions.scad and printer_tray.scad; do not subtract roundovers.
    rail_y = p_wid / 2 + 11
    half_rib = 2.5
    outer_x = p_len / 2 + 18
    support_boxes = [(-outer_x + 1, -rail_y, -outer_x + 1 + 2*half_rib, rail_y)]
    for (x, y), (x0, y0, x1, y1) in zip(feet_args, foot_boxes):
        target = -rail_y if y < 0 else rail_y
        support_boxes.extend([(x0-1, y0-1, x1+1, y1+1),
                              (x-half_rib, min(y, target), x+half_rib, max(y, target))])
    for i, vent in enumerate(vent_boxes):
        if any(overlaps(vent, box, clearance=2) for box in support_boxes):
            fail(f"vent zone {i + 1} conflicts with a pad or connecting rib (2 mm margin)")
        for j, other in enumerate(vent_boxes[i + 1 :], i + 1):
            if overlaps(vent, other):
                fail(f"vent zones {i + 1} and {j + 1} overlap; combine/remeasure them")

    keepouts = data.get("printer_keepouts")
    if not isinstance(keepouts, list) or len(keepouts) < 2:
        fail("measure separate paper-path/access and ports/cable keep-out rectangles")
    keepout_boxes = []
    for i, keepout in enumerate(keepouts):
        if not isinstance(keepout, dict) or not isinstance(keepout.get("name"), str) or not keepout["name"].strip():
            fail(f"printer_keepouts[{i}] needs a descriptive name")
        keepout_boxes.append(rect(keepout, f"printer_keepouts[{i}]", p_len / 2 + 300, p_wid / 2 + 300))
    for i, a in enumerate(keepout_boxes):
        for j, b in enumerate(keepout_boxes[i + 1 :], i + 1):
            if overlaps(a, b):
                fail(f"access keep-outs {i + 1} and {j + 1} overlap; revise the measured regions")
        for j, foot in enumerate(foot_boxes):
            if overlaps(a, foot):
                fail(f"access keep-out {i + 1} overlaps foot support {j + 1}")

        # The tray is an open perimeter frame. Reject a paper/port/access
        # envelope that intersects any of its four rails, including margin.
        side_inner = p_wid / 2 + 4
        side_outer = p_wid / 2 + 18
        side_x = p_len / 2 + 18
        frame_bars = [
            (-side_x, -side_outer, side_x, -side_inner),
            (-side_x, side_outer - 14, side_x, side_outer),
        ]
        for end_sign in (-1, 1):
            for side_sign in (-1, 1):
                cx = end_sign * (p_len / 2 + 11)
                cy = side_sign * p_wid / 2
                frame_bars.append((cx - 7, cy - 7, cx + 7, cy + 7))
        if any(overlaps(a, bar, clearance=2) for bar in frame_bars + support_boxes):
            fail(f"access keep-out {i + 1} intersects the tray frame/stop region; change layout or revise CAD")
        stop_x = p_len / 2 + 11
        stop_boxes = [
            (x - 16, y - 9, x + 16, y + 9)
            for x in (-stop_x, stop_x) for y in (-p_wid / 2, p_wid / 2)
        ]
        if any(overlaps(a, stop, clearance=2) for stop in stop_boxes):
            fail(f"access keep-out {i + 1} intersects an adjustable-stop envelope")

    ports = data.get("printer_ports")
    if not isinstance(ports, list) or len(ports) < 4:
        fail("measure printer data/power ports, controls and latch in printer_ports")
    port_boxes = []
    for i, port in enumerate(ports):
        if not isinstance(port, dict) or not isinstance(port.get("name"), str) or not port["name"].strip():
            fail(f"printer_ports[{i}] needs a descriptive name")
        if port.get("face") not in {"top", "bottom", "left", "right", "front", "rear"}:
            fail(f"printer_ports[{i}].face must identify the measured device face")
        port_boxes.append(rect(port, f"printer_ports[{i}]", p_len / 2 + 300, p_wid / 2 + 300))
    for i, port_box in enumerate(port_boxes):
        if any(overlaps(port_box, bar, clearance=2) for bar in frame_bars + stop_boxes + support_boxes):
            fail(f"printer port/control {i + 1} conflicts with the tray frame/stop envelope")

    pi_l = number(data, "pi_case_length", 70, 220)
    pi_w = number(data, "pi_case_width", 45, 160)
    number(data, "pi_case_height", 20, 100)
    pi_vents = data.get("pi_case_vent_zones")
    if not isinstance(pi_vents, list) or not pi_vents:
        fail("record the existing Pi case vent zones; PCB dimensions do not substitute for case measurements")
    pi_vent_boxes = [
        rect(v, f"pi_case_vent_zones[{i}]", pi_l / 2, pi_w / 2)
        for i, v in enumerate(pi_vents)
    ]
    pi_keepouts = data.get("pi_case_keepouts")
    if not isinstance(pi_keepouts, list) or not pi_keepouts:
        fail("record Pi case SD/port/connector clearance regions")
    pi_keepout_boxes = []
    for i, keepout in enumerate(pi_keepouts):
        if not isinstance(keepout, dict) or not isinstance(keepout.get("name"), str) or not keepout["name"].strip():
            fail(f"pi_case_keepouts[{i}] needs a descriptive name")
        pi_keepout_boxes.append(rect(keepout, f"pi_case_keepouts[{i}]", pi_l / 2 + 150, pi_w / 2 + 150))
    # The cradle has only four corner retention tabs; reject any measured vent
    # or access region that would be touched by those tabs.
    pi_tab_boxes = [
        (sx * pi_l / 2 - 4, sy * pi_w / 2 - 4,
         sx * pi_l / 2 + 4, sy * pi_w / 2 + 4)
        for sx in (-1, 1) for sy in (-1, 1)
    ]
    pi_side_x = pi_l / 2 + 17
    pi_side_inner = pi_w / 2 + 3
    pi_side_outer = pi_w / 2 + 17
    pi_end_inner = pi_l / 2 + 3
    pi_end_outer = pi_l / 2 + 17
    pi_frame_bars = [
        (-pi_side_x, -pi_side_outer, pi_side_x, -pi_side_inner),
        (-pi_side_x, pi_side_inner, pi_side_x, pi_side_outer),
        (-pi_end_outer, -pi_w/2, -pi_end_inner, pi_w/2),
        (pi_end_inner, -pi_w/2, pi_end_outer, pi_w/2),
    ]
    for i, vent in enumerate(pi_vent_boxes):
        if any(overlaps(vent, tab) for tab in pi_tab_boxes):
            fail(f"Pi case vent zone {i + 1} conflicts with a cradle retention tab")
    for i, region in enumerate(pi_keepout_boxes):
        if any(overlaps(region, frame) for frame in pi_frame_bars + pi_tab_boxes):
            fail(f"Pi case access/port keep-out {i + 1} intersects the cradle frame or retention tabs")

    mic_enabled = data.get("mic_holder_enabled")
    if not isinstance(mic_enabled, bool):
        fail("mic_holder_enabled must be an explicit true/false commissioning choice")
    if mic_enabled:
        mic_d = number(data, "mic_body_diameter", 5, 80)
        mic_length = number(data, "mic_body_length", 20, 300)
    else:
        mic_d = 22
        mic_length = 90
    cable_r = number(data, "cable_min_bend_radius", 4, 100)
    cables = data.get("cable_bend_radii")
    if not isinstance(cables, list) or len(cables) < 5:
        fail("measure bend radii for printer power/data, Pi power/data, and microphone cables")
    measured_radii = []
    for i, cable in enumerate(cables):
        if not isinstance(cable, dict) or not isinstance(cable.get("name"), str) or not cable["name"].strip():
            fail(f"cable_bend_radii[{i}] needs a descriptive cable name")
        measured_radii.append(number(cable, "radius", 4, 100))
    required_cables = {"printer power", "printer data", "Pi power", "Pi data", "microphone"}
    if not required_cables.issubset({c["name"] for c in cables}):
        fail("cable_bend_radii must include printer power/data and Pi power/data")
    if cable_r + 0.01 < max(measured_radii):
        fail("cable_min_bend_radius is smaller than a measured cable's minimum bend radius")
    bed_x = number(data, "usable_bed_x", 80, 500)
    bed_y = number(data, "usable_bed_y", 80, 500)
    bed_z = number(data, "usable_bed_z", 40, 500)
    if args.bed_x is not None:
        bed_x = min(bed_x, args.bed_x)
    if args.bed_y is not None:
        bed_y = min(bed_y, args.bed_y)

    # Main side-rail span and open-frame width are the largest printer-tray part.
    tray_x = p_len + 2 * 4 + 2 * 14
    tray_y = p_wid + 2 * 4 + 2 * 14
    pi_x, pi_y = pi_l + 2 * (14 + 3), pi_w + 2 * (14 + 3)
    mic_x = mic_d + 30 if mic_enabled else 34
    cable_x = 2 * cable_r + 48
    limits = {"tray": (tray_x, tray_y, 8), "Pi cradle": (pi_x, pi_y, 12),
              "base rail": (120, 18, 8),
              "cable guide": (cable_x, 28, 13), "printer stop": (32, 18, 16),
              "fit coupon": (74, 36, 5), "rail splice": (46, 18, 4),
              "anti-slip foot": (22, 22, 8)}
    if mic_enabled:
        limits["mic holder"] = (mic_x, mic_x, 36)
    for name, (x, y, z) in limits.items():
        if x > bed_x or y > bed_y or z > bed_z:
            fail(f"{name} envelope {x:.1f} x {y:.1f} x {z:.1f} mm exceeds usable bed {bed_x:.1f} x {bed_y:.1f} x {bed_z:.1f} mm")

    if args.emit_defines:
        defs = {
            "fit_profile": '"measured"',
            "final_fit_valid": "true",
            "printer_length": f"{p_len:.6g}",
            "printer_width": f"{p_wid:.6g}",
            "printer_height": f"{float(data['printer_height']):.6g}",
            "printer_feet": json.dumps(feet_args, separators=(",", ":")),
            "printer_foot_sizes": json.dumps(foot_sizes_args, separators=(",", ":")),
            "pi_case_length": f"{pi_l:.6g}",
            "pi_case_width": f"{pi_w:.6g}",
            "pi_case_height": f"{float(data['pi_case_height']):.6g}",
            "mic_body_diameter": f"{mic_d:.6g}",
            "mic_holder_enabled": str(mic_enabled).lower(),
            "cable_min_bend_radius": f"{cable_r:.6g}",
            "bed_x": f"{bed_x:.6g}",
            "bed_y": f"{bed_y:.6g}",
            "bed_z": f"{bed_z:.6g}",
        }
        if mic_enabled:
            defs["mic_body_length"] = f"{mic_length:.6g}"
        for key, value in defs.items():
            print(f"{key}={value}")
    else:
        print(f"MEASURED PROFILE DATA CHECK: PASS (internal consistency only)")
        print(f"  Printer tray envelope: {tray_x:.1f} x {tray_y:.1f} mm")
        print(f"  Pi cradle envelope: {pi_x:.1f} x {pi_y:.1f} mm")
        print(f"  Assessed usable bed: {bed_x:.1f} x {bed_y:.1f} x {bed_z:.1f} mm")
        print("  Physical fit, clearance validation on device, load, thermal, vibration, and child safety: NOT TESTED")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", choices=("provisional", "measured"), required=True)
    parser.add_argument("--input", type=Path, default=MEASURED)
    parser.add_argument("--bed-x", type=float)
    parser.add_argument("--bed-y", type=float)
    parser.add_argument("--emit-defines", action="store_true")
    args = parser.parse_args()
    try:
        for label, value in (("bed-x", args.bed_x), ("bed-y", args.bed_y)):
            if value is not None and (not math.isfinite(value) or not 80 <= value <= 500):
                fail(f"{label} must be a finite usable-bed measurement from 80 to 500 mm")
        if args.profile == "provisional":
            if args.emit_defines:
                print('fit_profile="provisional"')
                print("final_fit_valid=false")
            else:
                print("PROVISIONAL PROFILE: source checks only; dimensions are not fabrication measurements.")
                print("Physical fit, component clearance, load, thermal, vibration, and child safety: NOT TESTED")
        else:
            measured(args)
    except (OSError, json.JSONDecodeError, ValueError, TypeError) as exc:
        print(f"PROFILE REJECTED: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
