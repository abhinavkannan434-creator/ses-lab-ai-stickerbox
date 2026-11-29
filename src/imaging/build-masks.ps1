# Developer-only: regenerate the reviewed 640x640 grayscale masters on Windows (WPF).
# The runtime never accepts an SVG or raster from the client.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
$out = Join-Path $PSScriptRoot 'masters'
[void][IO.Directory]::CreateDirectory($out)
foreach ($file in Get-ChildItem (Join-Path $PSScriptRoot '..\..\assets\fixtures\*.svg')) {
    # The later artwork uses the cross-platform renderer in build-library-masks.cjs.
    if ($file.BaseName -notin 'apple','cat','flower','rainbow','robot','star') { continue }
    $bytes = [Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($file.FullName).Replace("`r`n", "`n"))
    $sourceHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
    [xml]$doc = [Text.Encoding]::UTF8.GetString($bytes)
    $visual = [Windows.Media.DrawingVisual]::new()
    $ctx = $visual.RenderOpen()
    $white = [Windows.Media.Brushes]::White
    $ctx.DrawRectangle($white,$null,[Windows.Rect]::new(0,0,640,640))
    foreach ($g in $doc.svg.g) {
        $brush = if ($g.fill -eq '#fff') { $white } elseif ($g.fill -ne 'none') { throw 'unsupported fill' }
        $ink = [Windows.Media.SolidColorBrush]::new([Windows.Media.Color]::FromRgb(17,17,17))
        $pen = [Windows.Media.Pen]::new($ink, [double]$g.'stroke-width')
        if ($g.'stroke-linecap' -eq 'round') { $pen.StartLineCap = $pen.EndLineCap = 'Round' }
        if ($g.'stroke-linejoin' -eq 'round') { $pen.LineJoin = 'Round' }
        foreach ($el in $g.ChildNodes) {
            switch ($el.LocalName) {
                path { $ctx.DrawGeometry($brush,$pen,[Windows.Media.Geometry]::Parse($el.d)) }
                rect { $ctx.DrawRoundedRectangle($brush,$pen,[Windows.Rect]::new($el.x,$el.y,$el.width,$el.height),$el.rx,$el.rx) }
                circle { $ctx.DrawEllipse($brush,$pen,[Windows.Point]::new($el.cx,$el.cy),$el.r,$el.r) }
                default { throw 'unsupported geometry' }
            }
        }
    }
    $ctx.Close()
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(640,640,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    [byte[]]$rgba = [byte[]]::new(640*640*4)
    $bitmap.CopyPixels($rgba,2560,0)
    [byte[]]$gray = [byte[]]::new(640*640)
    for ($i=0; $i -lt $gray.Length; $i++) { $gray[$i] = $rgba[4*$i] }
    $rawHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($gray)).ToLowerInvariant()
    $path = Join-Path $out "$sourceHash.gray.gz"
    $fs = [IO.File]::Create($path)
    $gz = [IO.Compression.GZipStream]::new($fs,[IO.Compression.CompressionLevel]::Optimal)
    try { $gz.Write($gray,0,$gray.Length) } finally { $gz.Dispose(); $fs.Dispose() }
    Write-Output "$($file.BaseName) $sourceHash $rawHash"
}
