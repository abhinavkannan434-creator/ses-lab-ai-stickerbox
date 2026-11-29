# CAD exports

Generated STL, SVG and PNG exports are intentionally absent in the initial
workspace because OpenSCAD is not installed in the current environment. No
OpenSCAD mesh, projected drawing or rendered assembly has been validated here.
The [source-derived review sheet](../cad/drawings/provisional-plans.svg) is a
separate, dimensioned schematic, not renderer output. Run
`bash scripts/build-cad.sh --profile provisional` on a system
with OpenSCAD and Python 3 to generate a clearly labeled prototype-only export
set. Do not print provisional STLs. Measured exports require a complete,
internally consistent `cad/profiles/measured.json`.
