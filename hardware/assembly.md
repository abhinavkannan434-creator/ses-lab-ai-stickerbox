# Mechanical assembly sequence — prototype only

The CAD is an independent desktop fixture around the existing Y813BT and its
already-enclosed Pi. It is not a housing. **Do not assemble against the devices
until the measurement worksheet is complete and the measured profile validates.**
The first version keeps the large display on its own independent stand.

## Parts and fasteners

See `bom.csv`. Printed modules are separate, replaceable items: tray frame,
adjustable stops, modular rails and splice plates, anti-slip feet, Pi cradle,
cable saddles, optional microphone holder, and fit coupon. The display-side
interface is cable management only. No monitor, PSU, printer body, Pi, or
microphone model is intended to be printed.

M4 screws, nuts and broad washers are provisional fastener choices; confirm
lengths from actual printed thickness and use a retention method suitable for
the application. Do not overtighten polymer parts. Soft straps/pads are
non-structural, separately sourced consumables and must be checked for
temperature, abrasion, retention and age suitability. No adhesive is specified.

## Assembly sequence after measurement and approval

1. Print only a fit coupon in the selected material. Measure the coupon and
   adjust slicer/profile tolerances before any structural prototype print.
2. Join each pair of modular base-rail segments with splice plates and M4
   hardware. Install the four soft anti-slip feet under the rail ends. Keep the
   base low, stable and free of sharp hardware edges.
3. Attach the open printer tray frame to the rails. Verify the open center,
   separated end-corner supports, actual original-foot contact and vent zones,
   including the 2 mm CAD support margin.
   The frame must not contact the printer underside except at the original feet.
4. Position four stops with their M4 slots. Keep clearance from the actual
   paper-feed/exit, opening latch, controls, connectors, cable bends and all
   ventilation. Stops are retainers only; do not pinch or clamp the printer.
5. Assemble the Pi cradle on its own pair of modular base rails and four soft
   feet. It remains separate from the printer frame. Confirm it supports only the
   external case surfaces, preserves case ventilation and microSD/port access,
   and does not load connectors. Route independent USB-C power and data cables.
6. Attach open cable saddles near cable exits, then add strain relief with soft
   ties. Respect the measured bend radius and do not pull on connectors.
7. If required, fit the microphone holder separately after measurement. Keep
   microphones and cables removable and do not assume any GPIO pinout.
8. Leave the display on its existing independent stand. The accessory interface
   may manage stand cables only; it must not carry or constrain the monitor.
9. Keep the printer's 24 V supply and Pi's correct USB-C supply separate,
   external and ventilated. Do not enclose mains terminals or create mains
   wiring. No wire may cross the paper path or become a trip/entanglement hazard.

Adults only for paper loading, jam clearing, stop adjustment, maintenance and
commissioning. Keep the print head and moving feed parts as accessible only as
the manufacturer designed; do not add guards that interfere with those
mechanisms. Printed parts do not establish that labels/adhesive are suitable
for children, skin contact or food.
