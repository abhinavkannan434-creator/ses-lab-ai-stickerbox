# Hardware integration and measurement requirements

## Evidence boundary

No target devices were available or inspected during this delivery. All hardware, mechanical, electrical, media, airflow, display, microphone, stability, print, thermal and vibration behavior is **NOT TESTED**. Do not infer a pass from Linux commands or mock output.

## Provisional system picture

Use the existing Raspberry Pi and its existing ventilated case, the existing KNAON Y813BT printer, separate approved power supplies, the 10-inch-class tablet display (independently supported until its [Revision A bracket](../hardware/cad/README.md) is validated) and the actual lab microphone. Keep all components unmodified. Connect printer to its own manufacturer supply and (once confirmed) USB data; the Pi uses its correct USB-C supply. Never power the printer from GPIO, open or enclose mains terminals, splice mains wiring, or obstruct airflow.

Keep the printer's label path/exit, lid/release latch, controls, USB/power ports, underside vents and feet accessible. Keep Pi vents, SD card, ports and cable bends clear. Preserve printer cooling and service access; do not make a sealed box. Use guarded/managed wiring and strain relief only after dimensions are measured. Do not load the tablet onto its provisional printed bracket until measured mount, load and stability checks pass. Do not assume VESA holes, mass, center of gravity or touch capability. No I2S/GPIO microphone pinout is assumed; use a known class-compliant USB device or exact module documentation.

## Dimension status

| Item | Value | Evidence class | Action before fit release |
|---|---:|---|---|
| Raspberry Pi 5 PCB | 85 x 56 mm | Official board size cited in project requirements; **not** case size | Check current official mechanical drawing and actual case |
| Y813BT body envelope | 182 x 99 x 87 mm | Provisional manual-based value, not verified for unit/variant/orientation | Confirm vendor manual and measure actual unit |
| Pi enclosure dimensions, ports and vent clearances | Unknown | Not measured | Worksheet below |
| Printer feet, vents, access sweep, lid and paper path | Unknown | Not measured | Worksheet below |
| Stock size, printable area, DPI, margins | Unknown | Not detected/configured | Inspect exact media and driver; adult calibration |
| Display size, mass, stand, connectors/touch | Unknown | Not identified | Keep independently supported; measure for placement |
| Microphone, cable bend radius, connectors | Unknown | Not identified | Inspect manufacturer datasheet/device enumeration |
| Available print bed, material and orientation | Unknown | Not inspected | Verify slicer/build volume and material limitations |

These are not CAD dimensions or acceptance measurements. Do not scale photographs into dimensions. A final-fit CAD generator must reject missing measured values rather than substitute provisional estimates.

## Adult measurement worksheet for commissioning

Use calipers/ruler with devices powered down and disconnected where appropriate. Record units, instrument and date. Do not send device identifiers or photos publicly without permission.

| Measurement | Record |
|---|---|
| Printer exact model/variant, outer L x W x H, orientation | |
| Printer foot positions/size and underside vent locations/clearances | |
| Paper roll/media width, label width/length, gap/mark, loaded roll envelope | |
| Lid/latch/control/label access sweep and exit clearance | |
| Printer port positions, connector dimensions, cable bend radius | |
| Pi case outer L x W x H, feet, vents, SD/USB/HDMI/power access | |
| Pi cable connector positions and bend radii | |
| Tablet model, outer dimensions, mass, bezel and mount geometry, port positions, cable exit, touch status | |
| Microphone model, mount/clip dimensions, connector and cable | |
| Printer bed usable XYZ and slicer/material/orientation constraints | |
| Room placement, cable pull/tip hazards, adult service access | |

## Software/hardware discovery

`scripts/doctor.sh` is intended to report OS/model/RAM/architecture, disk and best-effort audio/display/CUPS presence. Detection is not functional verification: audio device listing does not prove a recording; CUPS queue does not prove media or output; display session presence does not prove touch or fit. The script does not change settings or submit a print.

The [official KNAON Raspberry Pi guide](https://knaon.com/blogs/knaon-y813-bt/how-to-use-printer-on-linux-raspberrypi-via-usb-cable), checked 2026-11-29, states that its driver applies exclusively to Raspberry Pi `aarch64`/ARM64 and links `Knaon-RasPi-Driver-Latest_Ver1.1.1.run`. Its described procedure is interactive: download/run the `.run` file, then add the Y813BT via the desktop print settings; the guide mentions a 30–60 second device search. The page does not document unattended setup, so unattended support remains **unverified**. The binary was not downloaded or inspected; checksum/signature, license, PPD/options and actual unit compatibility remain **unverified**. Do not invent installer flags or redistribute the driver. Do not replace/modify unrelated queues.

## Mechanical/material constraints

Any later modular tray/cradle/rails/cable guide design remains a supervised prototype. Prefer rounded/deburred edges, a low center of gravity, removable modules, non-slip feet, controlled cable strain relief and airflow. Do not obstruct ports, vents, feed/latch/cover motions. Keep small detachable pieces away from children. Do not represent a printed monitor mount or untested part as load bearing. Select material/fasteners, orientation and supports only after actual print-bed and device measurements; review temperature limits against manufacturer data. Material, fastener size, actual clearance, fit, strength, tipping and thermal behavior are presently unknown and untested.

## Physical acceptance checklist (NOT TESTED)

- [ ] Correct printer variant, manufacturer's supply and USB interface confirmed.
- [ ] Printer/Pi case measurements and all service clearances recorded.
- [ ] Stable placement, tipping/cable-pull/retention hazards reviewed.
- [ ] Paper path, lid/latch, ports, SD, feet and vents remain unobstructed.
- [ ] Sharp edges, accessible small parts, hot head and feed pinch points assessed.
- [ ] Actual stock/adhesive suitability reviewed for intended use; no child/food-safe assumption.
- [ ] Adult supervised microphone, display, test raster and single-label print verified.
- [ ] Thermal behavior and any manufacturer-based thresholds assessed.
- [ ] Operator distinguishes queue state from observed physical output.
- [ ] University safety/privacy approval and supervision documented.
