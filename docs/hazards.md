# Prototype hazard register

**Scope:** preliminary hazards only, not a formal safety assessment. Severity and likelihood are unscored because the actual hardware, layout, user group, environment and mechanical design have not been measured. Residual risk is **unknown** for every row. Owner is the project lead/operator unless university review assigns otherwise. No mitigation has been physically verified.

| Hazard | Potential harm | Severity / likelihood | Mitigation required | Verification evidence required | Owner / status |
|---|---|---|---|---|---|
| Hot thermal print head | Burn | Unknown / unknown | Adult-only paper/jam handling; retain manufacturer guards; no child reach | Actual unit assessment, observed use, manufacturer limits | Project lead / NOT TESTED |
| Moving feed/roller or paper exit | Pinch/entanglement | Unknown / unknown | Keep access controlled; no altered safety mechanism; adult operation | Reach/access assessment during feed | Project lead / NOT TESTED |
| Unstable printer/Pi/display or cable pull | Tipping, impact, device damage | Unknown / unknown | Low stable placement, independent display support until Revision A bracket validation, measured strain relief, secure fasteners | Stability/tip/pull assessment on actual surface | Project lead / NOT TESTED |
| Obstructed cooling/vents | Overheating, failure | Unknown / unknown | Preserve all vents; ventilated components; monitor only per vendor-supported thresholds | Clearance and thermal observation against vendor data | Project lead / NOT TESTED |
| Mains/power supply handling | Shock/fire | Unknown / unknown | Manufacturer-approved external supplies; no custom mains wiring or enclosure | Electrical inspection by qualified/authorized person | Authorized technician / NOT TESTED |
| Incorrect supply/GPIO power | Damage, heat/fire | Unknown / unknown | Separate correct Pi and printer supplies; never printer via GPIO | Label/rating and connection review | Project lead / NOT TESTED |
| Sharp printed edge/small component | Cut, ingestion/choking | Unknown / unknown | Rounded/deburred parts; avoid accessible detachable small parts; supervised prototype | Inspection and age-appropriate small-part review | Mechanical owner / NOT TESTED |
| Cable loop or unguarded connector | Trip, snag, strain | Unknown / unknown | Route/protect wiring and provide strain relief after measurement | Cable pull/access check | Mechanical owner / NOT TESTED |
| Unsuitable label stock/adhesive | Skin contact or misuse | Unknown / unknown | Review exact manufacturer stock/adhesive; no child/food-safe assumption | Current product documentation and institutional assessment | Project lead / NOT TESTED |
| Unsafe image/prompt reaches child/print | Emotional or physical risk | Unknown / unknown | Server-side allowlist, evaluated fail-closed output moderation, adult print approval | Safety suite and independent moderation evaluation | Safety owner / NOT VERIFIED |
| Provider data or billing misuse | Privacy or financial harm | Unknown / unknown | No cloud by default, verified free terms/limits, adult one-call approval, no fallback | Current account/quota review and egress tests | Project lead / NOT TESTED |
| Recording/data retained or exposed | Privacy harm | Unknown / unknown | Local bounded capture, cleanup, no raw logs/history, protected diagnostics | Storage/log/backup inspection and deletion tests | Privacy owner / NOT VERIFIED |

## Go/no-go

Current decision: **NO-GO for child use, live generation, unsupervised printing, or production mechanical deployment.** An adult-operated offline prototype is not certified or verified by this deployment task. Reassess after the application/CAD review, measured fit, safety implementation, physical evaluation, institutional review and documented test evidence. Do not assign numerical risk ratings without a defined method and evidence.
