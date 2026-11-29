# SES-Lab modular desktop fixture — prototype CAD

This is an editable, parametric **prototype fixture**, not a printer enclosure or a
released-fit design. It leaves the printer's bottom open, supports it only at
measured original feet, keeps the paper path and service access open, and carries
the already-enclosed Pi separately. The printer and Pi bodies in the assembly
preview are visualization-only and must never be printed.

## Status and source of dimensions

`profiles/provisional.scad` uses the 182 × 99 × 87 mm Y813BT nominal envelope
reported in the supplied project requirements. It is provisional, manual-based,
and must be confirmed against the exact printer and orientation. The Pi PCB's
official 85 × 56 mm size is not the case size. The Pi case placeholder dimensions
and provisional printer-foot positions are illustrative only; they are not
measurements, fit allowances, or a basis for fabrication. No photographs were
scaled.

Dimension references: the Raspberry Pi 5 board outline is documented at
<https://www.raspberrypi.com/documentation/computers/sbcs.html>; it does not
specify the existing case dimensions used here. The provisional Y813BT envelope
is cited in the project requirements from
<https://manuals.plus/knaon/knaon-y813bt-bluetooth-thermal-label-printer-user-manual>;
the vendor's manual/driver page is
<https://knaon.com/pages/knaon-y813-bt-user-manual>. The CAD source records
182 × 99 × 87 mm only as provisional nominal values, not verified dimensions.

`profiles/measured.json` is intentionally incomplete. A measured-fit build is
refused until all required dimensions are entered and pass `validate_profile.py`.
That validation checks numeric ranges, foot/vent separation, paper/port keep-outs,
access sweep, cable bend radius, cradle and component envelopes, and the declared
build volume. Passing it means only that the supplied numbers are internally
consistent; it does not prove measurement accuracy, physical fit, load safety,
thermal behavior, vibration resistance, or child safety.

The display remains on its own independently supported stand. The small
accessory interface is for cable routing or a future independently assessed
stand-side accessory only; it is not a display bracket, VESA mount, or monitor
support. No device is drilled, modified, or enclosed. Keep both manufacturer
power supplies external, separate, and ventilated. Do not add mains wiring.

The printer tray's low rounded ribs join each pad to its nearest side rail.
A low return joins the rails outside the −X body edge; there is no crossbar
at the +X paper exit. Real underside vent and service clearance remain unknown.
Measured profiles screen the pad and rib footprints against declared vents,
ports and access keep-outs with a 2 mm margin. The printer tray and Pi
cradle are separate removable subassemblies. Each uses
the same two-piece modular rail pair and four soft feet; the Pi module is not
connected to the printer frame and must remain independently stable. This
avoids transferring an unmeasured Pi-case load to the printer tray.

## Files and exports

- `assembly.scad`: part selector and exploded, visualization-only assembly.
- `dimensions.scad`, `profiles/`, and `parts/`: editable parameter and geometry
  sources in millimetres.
- `drawing.scad`: parametric, dimension-annotated SVG plan view.
- [Provisional printer and Pi plan sheet](drawings/provisional-plans.svg):
  locally authored nominal XY diagrams, not OpenSCAD projections. The tray
  has four pad ribs and one rear return; their nominal envelopes overlap
  their mating features. That does not establish load capacity.
- `validate_profile.py`: fail-closed final-fit profile and bed-envelope checks.
- `mesh_check.py`: dependency-free STL size, volume, watertight-edge, and bed
  envelope check for generated meshes.
- `../bom.csv`, `../assembly.md`, `../fit-check.md`, and
  `../measurement-worksheet.html`: printable one-page A4 landscape worksheet;
  `../measurement-worksheet.md` gives the detailed procedure.
- `../exports/`: generated outputs only. The build script does not make fake
  exports if OpenSCAD is missing.

## Reproducible commands

From the repository root on a system with Python 3 and OpenSCAD in `PATH`:

```sh
bash scripts/build-cad.sh --profile provisional
bash scripts/build-cad.sh --profile provisional --check-only
```

The first command exports individual provisional prototype STLs, two dimensioned
SVG plans, and a PNG assembly preview, then checks generated STL meshes. **Do not print
the provisional STLs.** A provisional export is useful only for reviewing
adjustability, separation, assembly sequence, and approximate desktop layout.
The second command checks the source/profile and reports the provisional state
without requiring OpenSCAD.

After measurement and adult/engineering review, enter the measured values in
`profiles/measured.json`, then run:

```sh
bash scripts/build-cad.sh --profile measured
```

Missing, null, nonnumeric, nonpositive, implausible, mutually inconsistent, or
out-of-bed parameters stop the measured build before OpenSCAD is invoked. Never
change the profile state to measured merely to bypass this validator. Actual
fabrication still requires the fit and safety checks in `hardware/fit-check.md`.

Defaults assume a 220 × 220 × 250 mm build volume only for software envelope
screening; enter the actual machine's usable build volume before a measured
release. OpenSCAD and a printer are not assumed installed. The build exits with
an explicit blocker when exports are requested without OpenSCAD.

The [dedicated CAD workflow](../../.github/workflows/cad.yml) requests an
Ubuntu OpenSCAD render for mechanical pull requests or manual dispatch. It
starts with no prior provisional output directory, treats OpenSCAD warnings as
errors, checks STL edge pairing/direction, exactly one edge-connected surface
per individual part (separate closed shells or point contact fail), signed volume and XYZ bounds, then
checks the exact default bundle (10 parts, two SVGs, PNG and status notice).
It checks for SVG paths and decodes the 1200 × 900 preview to reject a uniform
image; these checks do not establish assembly clearance or joint strength.
Successful runs retain a review-only Actions artifact
for seven days, not a release. No run or archived output is claimed here.

## Print/process assumptions (not validated)

Use PETG or another material selected for the actual environment only after
checking its datasheet, printer capability, and the temperature limits of all
nearby components. This prototype is not a safety-rated part and has no verified
temperature limit. Avoid PLA near warm equipment unless its actual temperature
margin is established. Use a 0.4 mm nozzle, 0.2 mm layers, 3 perimeters, and
25–35% infill only as starting slicer assumptions, not tested settings. Orient
rails and stops flat on the bed; print a fit coupon first. The model rounds
exposed edges geometrically; deburr every fabricated edge and inspect for cracks
or delamination. Use M4 fasteners and broad washers where shown, tighten only
enough to retain the module, and keep fasteners clear of device surfaces.

The cable guide spaces two soft tie-down rests from the measured bend radius;
it cannot force a cable to keep that radius, so leave a generous, visually
verified loop and never pull on a connector. The CAD does not model a strap
material, fastener strength, desk stability, paper loading sweep, or actual
component tolerances. The printer's hot
head and moving feed remain manufacturer-designed; adult-only paper changes and
jam clearing are required. No child use is approved.
