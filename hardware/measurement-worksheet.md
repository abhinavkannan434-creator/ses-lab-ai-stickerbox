# Caliper worksheet — final mechanical fit (one-page field sheet)

**Do not measure or change hardware now.** Complete during authorized,
adult-supervised commissioning. Use millimetres. Record instrument/method, date,
printer label/variant and orientation; do not scale photos.

**Date:** __________ **Instrument/method:** __________________ **Measured by:** __________________

Printable one-page A4 landscape sheet: `measurement-worksheet.html`.

**Printer orientation:** paper feed/exit = +X, front edge = +Y. Measure the
bottom outline with its center as (0,0). **Variant/label:** __________________

| Measurement | Value / coordinates (mm) |
|---|---|
| Printer body L × W × H | __________ × __________ × __________ |
| Four original foot centers (x,y), each contact L × W × H | 1 __________ / 2 __________ / 3 __________ / 4 __________ |
| Underside vent rectangles (center x,y; L × W) | 1 __________ 2 __________ 3 __________ |
| Paper feed/exit and loading sweep keep-out rectangle(s) | __________________________________ |
| Lid/latch/opening sweep and control access keep-out(s) | __________________________________ |
| USB/data, power and other ports: face, center, opening L × W | __________________________________ |
| Cable exit direction and minimum bend radius per cable | __________________________________ |

| Existing Pi enclosure / accessories | Value |
|---|---|
| Pi case outer L × W × H (not PCB dimensions) | __________ × __________ × __________ |
| Pi case vent zones, SD access and every port/connector opening/offset | __________________________________ |
| Microphone body diameter × length; cable bend radius | __________ × __________; __________ |
| Display remains on independent stand? Stand/cable dimensions if applicable | Yes / No: __________________ |
| Display mass / mount geometry (record only; CAD does NOT support monitor) | __________ / __________________ |
| Printer usable bed X × Y × Z; nozzle/build plate limitations | __________ × __________ × __________ |

**Inspection notes / unclear areas / measurement uncertainty:** ________________________________

**Before a fit trial:** fill `hardware/cad/profiles/measured.json`; confirm vent,
access, feet and cable data; run the measured validator; print/measure the
tolerance coupon; independently review the generated mesh. Do not proceed if
any required value is unknown or any device/child safety question is unresolved.
This sheet and a validator pass do not demonstrate fit or safe use.
