# Dimension profiles

- `provisional.scad` is a visualization/prototype fixture. It must not be used
  as evidence of fit or for fabrication. The Y813BT nominal envelope comes
  from the project-supplied manual-based value (182 × 99 × 87 mm), not a direct
  measurement. The Pi case and printer feet are unknown; their drawing values
  are explicitly illustrative. The official Raspberry Pi 5 85 × 56 mm drawing
  is for its PCB, not the existing enclosure.
- `measured.json` is the commissioning input template, intentionally incomplete
  and containing nulls. After filling and recording all values from the exact
  physical units, change `profile_status` to `measured` and
  `pi_vent_zones_measured` to `true`. Keep the method/date in the file; do not
  treat PCB dimensions as enclosure dimensions.
- `validate_profile.py --profile measured` rejects any missing or invalid
  required data. Do not weaken that validator. It verifies internal geometry
  and clearances, not the quality of the measurements or real-world safety.
- Set `mic_holder_enabled` explicitly. When false, mic dimensions are not used
  and the measured build omits the optional holder STL. When true, measure the
  exact microphone body before validation.

Coordinates use the printer's paper-feed direction as +X and its front edge as
the sign reference for Y. Record the orientation before measuring. The center
of the measured printer bottom outline is (0,0); foot and vent coordinates are
center locations. Use the worksheet in `hardware/measurement-worksheet.md`.
Pi case vent/port coordinates use the measured case center as (0,0), oriented
with its long axis parallel to printer +X. Printer port, control and access
rectangles are plan-view envelopes relative to the printer origin; record their
face and include the full connector, cable bend, and movement sweep. Unknown or
occluded zones must not be recorded as clear.
