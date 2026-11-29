#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
CAD_DIR="$ROOT/hardware/cad"
EXPORT_ROOT="$ROOT/hardware/exports"
VALIDATOR="$CAD_DIR/validate_profile.py"
MESH_CHECK="$CAD_DIR/mesh_check.py"
ASSEMBLY="$CAD_DIR/assembly.scad"
DRAWING="$CAD_DIR/drawing.scad"
PYTHON="${PYTHON:-python3}"
OPENSCAD_BIN="${OPENSCAD_BIN:-openscad}"
PROFILE="provisional"
CHECK_ONLY=0
BED_X=220
BED_Y=220

usage() {
    cat <<'EOF'
Usage: bash scripts/build-cad.sh [--profile provisional|measured]
                                [--bed-x mm] [--bed-y mm] [--check-only]

provisional is a visualization/prototype profile, not for printing or fit.
measured requires all data in hardware/cad/profiles/measured.json.
Default software envelope is 220 x 220 x 250 mm; override XY with actual usable
bed dimensions. The measured JSON also requires its actual usable Z dimension.
EOF
}

run_scad() {
    QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-offscreen}" "$OPENSCAD_BIN" --hardwarnings "$@"
}

while (($#)); do
    case "$1" in
        --profile)
            (($# >= 2)) || { usage >&2; exit 2; }
            PROFILE="$2"
            shift 2
            ;;
        --bed-x)
            (($# >= 2)) || { usage >&2; exit 2; }
            BED_X="$2"
            shift 2
            ;;
        --bed-y)
            (($# >= 2)) || { usage >&2; exit 2; }
            BED_Y="$2"
            shift 2
            ;;
        --check-only)
            CHECK_ONLY=1
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            printf 'Unknown option: %s\n' "$1" >&2
            usage >&2
            exit 2
            ;;
    esac
done

if [[ "$PROFILE" != "provisional" && "$PROFILE" != "measured" ]]; then
    printf 'PROFILE REJECTED: choose provisional or measured.\n' >&2
    exit 2
fi

for source in "$ASSEMBLY" "$DRAWING" "$CAD_DIR/dimensions.scad" \
    "$CAD_DIR/profiles/provisional.scad" "$CAD_DIR/profiles/measured.json" \
    "$CAD_DIR/parts/printer_tray.scad" "$CAD_DIR/parts/base.scad" \
    "$CAD_DIR/parts/pi_cradle.scad" "$CAD_DIR/parts/cable_guide.scad" \
    "$CAD_DIR/parts/mic_holder.scad" "$CAD_DIR/parts/fit_coupon.scad"; do
    [[ -s "$source" ]] || { printf 'Missing/empty CAD source: %s\n' "$source" >&2; exit 2; }
done

command -v "$PYTHON" >/dev/null 2>&1 || {
    printf 'BLOCKED: Python 3 not found (set PYTHON to a Python 3 executable).\n' >&2
    exit 2
}

PROFILE_DEFINES_TEXT="$("$PYTHON" "$VALIDATOR" --profile "$PROFILE" \
    --bed-x "$BED_X" --bed-y "$BED_Y" --emit-defines)"
PROFILE_DEFINES=()
PROFILE_BED_X="$BED_X"
PROFILE_BED_Y="$BED_Y"
PROFILE_BED_Z=250
MIC_ENABLED="true"
while IFS= read -r definition; do
    [[ -n "$definition" ]] || continue
    PROFILE_DEFINES+=(-D "$definition")
    case "$definition" in
        bed_x=*) PROFILE_BED_X="${definition#bed_x=}" ;;
        bed_y=*) PROFILE_BED_Y="${definition#bed_y=}" ;;
        bed_z=*) PROFILE_BED_Z="${definition#bed_z=}" ;;
        mic_holder_enabled=*) MIC_ENABLED="${definition#mic_holder_enabled=}" ;;
    esac
done <<< "$PROFILE_DEFINES_TEXT"

if [[ "$PROFILE" == "provisional" ]]; then
    "$PYTHON" "$VALIDATOR" --profile provisional
else
    "$PYTHON" "$VALIDATOR" --profile measured --bed-x "$BED_X" --bed-y "$BED_Y"
fi

if ((CHECK_ONLY)); then
    printf 'CAD source/profile checks complete. No OpenSCAD export or mesh check was run.\n'
    exit 0
fi

command -v "$OPENSCAD_BIN" >/dev/null 2>&1 || {
    printf 'BLOCKED: OpenSCAD not found. No STL/SVG/PNG export or mesh validation was run.\n' >&2
    printf 'Install OpenSCAD from its official distribution, then rerun this command.\n' >&2
    exit 2
}

OUT="$EXPORT_ROOT/$PROFILE"
mkdir -p "$OUT"
PARTS=(printer_tray printer_stop base_rail rail_splice anti_slip_foot pi_cradle cable_guide stand_cable_interface fit_coupon)
if [[ "$MIC_ENABLED" == "true" ]]; then
    PARTS+=(mic_holder)
fi
if [[ "$PROFILE" == "provisional" ]]; then
    cat > "$OUT/PROFILE_STATUS.txt" <<'EOF'
PROVISIONAL VISUALIZATION / PROTOTYPE GEOMETRY ONLY
NOT FOR FABRICATION OR DEVICE FIT.
Printer-foot, Pi-case, microphone, cable and access dimensions are illustrative.
No physical, load, thermal, vibration, or child-safety tests have been performed.
EOF
else
    cat > "$OUT/PROFILE_STATUS.txt" <<'EOF'
MEASURED INPUT PROFILE — NOT PHYSICAL FIT APPROVAL
Measurement values passed internal profile/bed checks only.
Physical fit, access, clearance, load, thermal, vibration, and child safety remain NOT TESTED.
EOF
fi

for part in "${PARTS[@]}"; do
    echo "Exporting $PROFILE/$part.stl"
    run_scad -o "$OUT/$part.stl" -D "part=\"$part\"" \
        "${PROFILE_DEFINES[@]}" "$ASSEMBLY"
    "$PYTHON" "$MESH_CHECK" "$OUT/$part.stl" \
        --bed-x "$PROFILE_BED_X" --bed-y "$PROFILE_BED_Y" --bed-z "$PROFILE_BED_Z"
done

echo "Exporting dimensioned printer tray plan SVG"
run_scad -o "$OUT/dimensioned_layout.svg" \
    "${PROFILE_DEFINES[@]}" "$DRAWING"
echo "Exporting dimensioned Pi cradle plan SVG"
run_scad -o "$OUT/pi_cradle_dimensioned.svg" \
    -D 'draw_target="pi"' "${PROFILE_DEFINES[@]}" "$DRAWING"
echo "Exporting exploded assembly preview PNG (includes visualization-only placeholders)"
run_scad --viewall --autocenter --imgsize=1200,900 \
    -o "$OUT/assembly_preview.png" -D 'part="assembly_preview"' \
    "${PROFILE_DEFINES[@]}" "$ASSEMBLY"

printf 'Export and per-part STL checks complete for profile=%s.\n' "$PROFILE"
printf 'Prototype parts are not evidence of physical fit, load, thermal, vibration, or child safety.\n'
