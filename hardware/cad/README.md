# SES-Lab AI Sticker Box — integrated CAD, revision A (PROVISIONAL)

This is the actual CAD interpretation of the approved concept: a white KNAON Y813BT as the main device, existing yellow/black enclosed Raspberry Pi mounted upright on its right, a small microphone at the front of the side chamber, and a 10-inch-class tablet above the printer. The original printer and Pi do not need to be drilled or altered. Device solids are simplified clearance envelopes, not manufacturer CAD or printable replacements. The output slot and Pi face are visual-only markers.

## Files
- `assembly.step`: complete, colored CAD assembly (including reference envelopes); import into FreeCAD, Fusion or other STEP-compatible CAD.
- `assembly.glb`: rotatable visualization, units converted from mm to metres.
- `STL/`: individual printable components, normalized to bed Z=0. Hardware envelopes are not exported here.
- `STEP/`: editable solid geometry of each printable component.
- `source/build.py`: editable parametric CadQuery source; change the parameter dictionary and dependent mounting geometry after measurement. Run with CadQuery, trimesh, NumPy and Pillow. Rendering additionally uses DejaVu Sans fonts installed in the original environment; substitute local fonts if necessary.
- `bom.csv`, `measurements.md`, `validation.json`: quantities, measurement requirements and recorded geometry tests.

## Geometry and assumptions (mm)
- Printer nominal envelope: 182 across × 99 deep × 87 high, from the existing repository's provisional profile; verify orientation and all exterior dimensions on the actual device.
- Pi case: **assumed** 108 high × 76 deep × 34 thick, mounted with the broad ventilated face outward.
- Tablet: **assumed** 245 × 155 × 12 outer envelope; 10-inch-class display, not a measured model. Fixed 15° rearward tilt from vertical. Two rear towers transfer the load to the base; nothing is screwed into the printer lid.
- Microphone: **assumed** 12 mm diameter × 30 mm long compact cylindrical module; removable slotted saddle. If actual microphone is a PCB or a different shape, revise this component.
- Main base 204 × 146, side base 66 × 146, assembled nominal footprint 270 × 146; rear stabilizers extend overall depth to 193. The tablet is centered over the printer, not the entire base. 12 mm underside clearance before rubber pads.
- All components fit a nominal 220 × 220 × 250 mm bed in at least one axis-aligned orientation. This is a geometric check, not a printability or support/orientation guarantee.

## Intended assembly (design review only)
1. Bolt the main and side bases together using two seam bridges with M4 bolts, washers and locking nuts. Fit underside feet with nonslip rubber pads; mount rear stabilizers beneath the two tower feet with shared through bolts. Verify fasteners do not protrude into hardware.
2. Install the two printer stops on the front rail; use padded retention appropriate to the measured printer feet. Do not cover the bottom vent, paper exit, rear feed, switch, connectors, or lid release. Rear feed path remains open between the towers; actual loading sweep is unverified. A final retention design depends on the real device measurements.
3. Bolt the Pi cradle to the side base, insert the original enclosed Pi and secure it with suitable soft retention straps through the corner slots only if clear of the actual vents and ports. No screw should enter the Pi case. Confirm both broad faces have adequate airflow and full connector clearance.
4. Install the small mic saddle on the slotted front region. Seat the actual microphone and use a suitably sized compliant retainer. Ensure mic inlet remains open and cable strain is relieved.
5. Install two rear display towers. Bolt the two inclined display arms to the towers. The tablet rests on padded lower shelves and is held by the two adjustable top clips. Do not clamp active glass; verify actual bezel dimensions and use protective pads. Confirm screw/nut access before the display is fitted. The model's upper clips are provisional; do not load them until checked.
6. Fit cable clips using suitable screws and route cables outside paper/lid/vent keepouts. Use separate manufacturer-approved supplies; no wiring changes to mains equipment.
7. Complete the measurement worksheet, update CAD and perform fit, strength, tipping, thermal, lid-clearance and supervised safety tests before mounting hardware. Do not rely on the CAD rendering to approve fabrication or child use.

## Validation performed
- CadQuery solid validity before export; STL export for all 12 part types.
- STL watertightness, single connected component, positive volume and nominal build-volume check.
- BRep nominal device-envelope vs printed-structure intersection check (threshold 0.1 mm³): no reported overlaps.
- These checks do not certify complete assembly fastener clearances, structural strength, printing orientation, tolerances, printer paper/cover motion, actual fit, ventilation, thermal safety or child safety. No physical hardware was tested. The rear stabilizers reduce tipping risk by increasing the footprint; they do not establish stability. Keep device under adult supervision and obtain engineering review before fabrication/use.
