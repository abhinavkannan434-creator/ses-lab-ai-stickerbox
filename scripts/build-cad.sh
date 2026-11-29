#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
CAD="$ROOT/hardware/cad"
PYTHON="${PYTHON:-python3}"
CHECK_ONLY=0
while (($#)); do
  case "$1" in
    --check-only) CHECK_ONLY=1; shift ;;
    --profile) [[ "${2:-}" == provisional ]] || { echo 'BLOCKED: measured fit profile not implemented; measure and review first.' >&2; exit 2; }; shift 2 ;;
    *) echo "Unsupported argument: $1" >&2; exit 2 ;;
  esac
done
if (( ! CHECK_ONLY )); then
  "$PYTHON" "$CAD/source/build.py"
fi
for part in "$CAD"/STL/*.stl; do
  "$PYTHON" "$CAD/mesh_check.py" "$part" --bed-x 220 --bed-y 220 --bed-z 250
done
"$PYTHON" "$CAD/test_mesh_connectivity.py"
echo 'Provisional geometry only; no physical fit or safety approval.'
