# Analytical check of the provisional plan, not an OpenSCAD evaluation.
$ErrorActionPreference = 'Stop'
$source = (Get-Content "$PSScriptRoot/dimensions.scad" -Raw) + "`n" +
          (Get-Content "$PSScriptRoot/profiles/provisional.scad" -Raw)
[xml]$sheet = Get-Content "$PSScriptRoot/drawings/provisional-plans.svg" -Raw -Encoding UTF8
function ParamValue($name) {
    $match = [regex]::Match($source, "(?m)^$name\s*=\s*([^;]+);")
    if (!$match.Success) { throw "Missing $name" }
    $value = ConvertFrom-Json $match.Groups[1].Value
    if ($value -is [array]) { return ,$value }
    return [double]$value
}
$plan = @($sheet.svg.g)[0]
function AssertRect($nodes, $x, $y, $w, $h) {
    $found = @($nodes | Where-Object {
        [double]$_.x -eq $x -and [double]$_.y -eq $y -and
        [double]$_.width -eq $w -and [double]$_.height -eq $h
    })
    if ($found.Count -ne 1) { throw "Expected one plan rectangle at ($x,$y) size ($w,$h)" }
}
$ribs = $plan.SelectNodes("*[@id='tray-ribs']/*")
$pads = $plan.SelectNodes("*[@class='pad']/*")
$rails = $plan.SelectNodes("*[@class='rail']/*")
$rail = ParamValue 'rail_width'
$railY = (ParamValue 'printer_width')/2 + (ParamValue 'tray_clearance') + $rail/2
$outerX = (ParamValue 'printer_length')/2 + (ParamValue 'tray_clearance') + $rail
$rw = ParamValue 'tray_rib_width'
$rh = ParamValue 'tray_rib_height'
$rr = ParamValue 'tray_rib_radius'
$fr = ParamValue 'edge_radius'
$extra = ParamValue 'foot_pad_extra'
$feet = ParamValue 'printer_feet'
$sizes = ParamValue 'printer_foot_sizes'
if ($ribs.Count -ne 5 -or $feet.Count -ne 4) { throw 'Unexpected provisional inventory' }

# Erode each mating box by its own roundover on all six faces. A positive
# intersection of these inner boxes is material, even with faceted spheres.
$coreZ = [Math]::Min(($rh-$rr), ((ParamValue 'rail_height')-$fr)) - [Math]::Max($fr,$rr)
$railLap = $rail/2 - $rr - $fr
foreach ($sign in -1,1) {
    AssertRect $rails (-$outerX) ($sign*$railY-$rail/2) (2*$outerX) $rail
}
for ($i=0; $i -lt $feet.Count; $i++) {
    $x, $y = $feet[$i]
    $pw = $sizes[$i][0]+$extra
    $ph = $sizes[$i][1]+$extra
    $target = [Math]::Sign($y)*$railY
    # SVG +Y points down.
    AssertRect $pads ($x-$pw/2) (-$y-$ph/2) $pw $ph
    AssertRect $ribs ($x-$rw/2) ([Math]::Min(-$target,-$y)) $rw ([Math]::Abs($target-$y))
    $coreX = [Math]::Min(($rw-2*$rr), ($pw-2*$fr))
    $coreY = [Math]::Min(($ph/2-$rr-$fr),$railLap)
    if ([Math]::Min($coreX,[Math]::Min($coreY,$coreZ)) -le 0) { throw 'No positive joint core' }
    # Conservative X exclusion of all through-bores and strap slots along
    # this rail. The corner-lug bores are beyond the printer body.
    $boreR = (ParamValue 'fastener_clearance')/2
    if ([Math]::Abs([Math]::Abs($x)-50) -le ($rw/2+$boreR) -or
        [Math]::Abs([Math]::Abs($x)-(ParamValue 'printer_length')/3) -le
          ($rw/2+(ParamValue 'strap_slot_length')/2)) { throw 'Rail cut could interrupt joint core' }
    Write-Output "Pad $($i+1): both joint cores at least $coreX x $coreY x $coreZ mm"
}
AssertRect $ribs (-$outerX+1) (-$railY) $rw (2*$railY)
$returnCore = [Math]::Min(($rw-2*$rr), ($rw+1-$rr-$fr))
if ($returnCore -le 0 -or $railLap -le 0 -or $coreZ -le 0) { throw 'No positive return joint core' }
Write-Output "Rear return: both rail joints at least $returnCore x $railLap x $coreZ mm; five drawn ribs match."
