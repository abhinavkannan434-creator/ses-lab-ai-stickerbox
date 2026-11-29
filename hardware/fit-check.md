# Mechanical fit and safety gate

**Status: NOT TESTED.** The exact printer variant/orientation, printer feet and
vents, Pi case, microphone, cables, bed, material, and assembled devices have
not been measured or physically inspected in this workspace. The provisional
profile is for software visualization only. No fit, load, thermal, vibration,
stability, child-safety, or regulatory claim is made.

## Before any device fit

The [two-plan review sheet](cad/drawings/provisional-plans.svg) shows the
four pad ribs and the rear rail return. Check their footprints against the
measured vents, paper access and cables before any device trial. A connected
surface does not establish that a thin joint can carry the device.

- Complete `measurement-worksheet.md` for the actual printer, Pi case, cables,
  microphone and printer bed. Record method/date and the printer orientation.
- Enter values in `cad/profiles/measured.json`; run
  `python3 hardware/cad/validate_profile.py --profile measured`.
- A validator pass is only an internal geometry check. Review the device
  manufacturer's access and safety requirements and visually verify every
  dimension and keep-out. Do not treat unknown or obscured regions as clear.
- Run `bash scripts/build-cad.sh --profile measured` only if OpenSCAD and a
  declared usable bed volume are available. Inspect all individual meshes and
  the dimension drawing. Start with the coupon, not the assembly.

## Bench sequence (adult supervised)

1. Inspect material specification, slicer orientation, print quality, layer
   bonding, cracks, burrs, fastener edges and all small parts. Deburr exposed
   surfaces. No loose small parts may be accessible to children.
2. Verify printer's original feet sit only on their four support pads. Use a
   light check first; no force, adhesives or modifications. Confirm no tray
   section overlaps bottom vents or catches under the printer. Confirm actual
   paper loading, cover/latch movement, control reach, paper exit, ports,
   cables and service access throughout their full sweep.
3. Verify the Pi cradle supports the existing enclosure without pressure on
   ports, microSD, vents, or the case seams. Check cables at their measured
   minimum bend radius.
4. Check fasteners remain secure without cracking polymer; straps cannot slide
   into ports, vents, paper path, controls or hot/moving parts. Verify cable
   pull does not load a connector or tip the unit.
5. With devices powered in their normal configuration, monitor temperatures
   only using supported instrumentation and compare to manufacturer limits.
   No thresholds are defined by this prototype. Stop if anything is warmer than
   expected, airflow is impaired, adhesive softens, or a component moves.
6. Assess low center of gravity, desk slip, tipping, cable pull, finger access,
   paper-feed hazards, material/adhesive suitability, label edges and adult
   paper-change/jam-clearing access. Keep the display independently supported.
7. Record actual measured results and deviations before considering a revised
   CAD version. No unsupervised child operation. Software/mesh checks do not
   establish physical or regulatory conformity.

| Gate | State before physical commissioning |
|---|---|
| CAD source exists and is parametric | Implemented; source checks only |
| Provisional STL/export generation | NOT TESTED (OpenSCAD unavailable in current environment) |
| Measured profile | Intentionally incomplete; final-fit build rejected |
| STL watertightness/build-volume check | NOT TESTED (no STL generated) |
| Device dimensional fit / access / airflow | NOT TESTED |
| Load, stability, cable-pull and vibration | NOT TESTED |
| Thermal/material/adhesive suitability | NOT TESTED |
| Child access, hazards, age suitability, regulatory review | NOT TESTED |

Any safety or fit failure blocks use. Do not remedy a conflict by narrowing
ventilation, blocking access, drilling the printer/case, moving mains, or
supporting the display with a printed part.

## Execution record for this workspace

| Command/check | Result |
|---|---|
| `Get-Command openscad` | NOT FOUND |
| `Get-Command python` | WindowsApps alias found, but execution failed: `python.exe` could not be accessed |
| `Get-Command bash` / `Get-Command sh` | NOT FOUND |
| `wsl --list --quiet` | NOT RUNNABLE: Windows Subsystem for Linux is not installed |
| `Get-Content -Raw hardware/cad/profiles/measured.json \| ConvertFrom-Json` | PASS: JSON syntax parsed; fields remain intentionally null |
| `Get-Content -Raw hardware/bom.csv \| ConvertFrom-Csv` | PASS: parsed 17 rows with the expected four headers |
| Worksheet A4 landscape rule check | PASS: CSS requests A4 landscape; browser pagination/render NOT TESTED |
| `bash scripts/build-cad.sh --profile provisional --check-only` | NOT RUN: no Bash/Python runtime |
| `bash scripts/build-cad.sh --profile provisional` | NOT RUN: no Bash/Python/OpenSCAD runtime |
| Headless STL/SVG/PNG export and `mesh_check.py` | NOT RUN; there are no generated mesh/export files |
| `.\hardware\cad\check_tray_overlap.ps1` | PASS (exit 0): five provisional rib footprints match the SVG. Eight pad-rib/rail joints and two rear-return joints each have a conservative 3 × 4.5 × 0.5 mm common interior box. Analytical dimensions only, not a rendered mesh. |
| Dedicated CAD CI / archived review bundle | Configured, NOT RUN in this workspace |
| Measured profile validation | NOT RUN; profile intentionally incomplete and tool unavailable |

No OpenSCAD syntax compilation, mesh checks, or geometry assertions have been
claimed as passing. Provisioning a CAD runtime is the next software-only step
before an export attempt; physical commissioning remains a separate gate.
