# Generate the app icon and the identical 256 px browser icon without external assets.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function New-SensMatchPng([int] $Size) {
    $bitmap = [Drawing.Bitmap]::new($Size, $Size)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $outline = [Drawing.Drawing2D.GraphicsPath]::new()
    $background = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#0d161b'))
    $accent = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#45efbd'))
    # Thicker lines and larger gaps keep the ticks distinct at taskbar sizes.
    $stroke = if ($Size -eq 16) { 20 } elseif ($Size -eq 32) { 16 } else { 14 }
    $gap = if ($Size -eq 16) { 25 } elseif ($Size -eq 32) { 21 } else { 18 }
    $pen = [Drawing.Pen]::new($accent, $stroke)
    $stream = [IO.MemoryStream]::new()
    try {
        $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
        $graphics.ScaleTransform(($Size / 256), ($Size / 256))
        $outline.AddArc(0, 0, 108, 108, 180, 90)
        $outline.AddArc(148, 0, 108, 108, 270, 90)
        $outline.AddArc(148, 148, 108, 108, 0, 90)
        $outline.AddArc(0, 148, 108, 108, 90, 90)
        $outline.CloseFigure()
        $graphics.FillPath($background, $outline)

        $pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
        foreach ($angle in 0, 90, 180, 270) {
            $graphics.DrawArc($pen, 55, 55, 146, 146, ($angle + $gap), (90 - 2 * $gap))
        }
        $graphics.DrawLine($pen, 128, 33, 128, 75)
        $graphics.DrawLine($pen, 128, 181, 128, 223)
        $graphics.DrawLine($pen, 33, 128, 75, 128)
        $graphics.DrawLine($pen, 181, 128, 223, 128)
        $graphics.FillEllipse($accent, 112, 112, 32, 32)
        $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        return ,$stream.ToArray()
    }
    finally {
        $stream.Dispose()
        $pen.Dispose()
        $accent.Dispose()
        $background.Dispose()
        $outline.Dispose()
        $graphics.Dispose()
        $bitmap.Dispose()
    }
}

$sizes = 16, 32, 48, 64, 128, 256
$frames = @{}
$buffer = [IO.MemoryStream]::new()
$writer = [IO.BinaryWriter]::new($buffer)
try {
    $writer.Write([uint16] 0)
    $writer.Write([uint16] 1)
    $writer.Write([uint16] $sizes.Count)
    # ICONDIR has a 6-byte header and one 16-byte entry per PNG payload.
    $offset = 6 + $sizes.Count * 16
    foreach ($size in $sizes) {
        $frames[$size] = New-SensMatchPng $size
        $writer.Write([byte] ($size % 256))
        $writer.Write([byte] ($size % 256))
        $writer.Write([uint16] 0)
        $writer.Write([uint16] 1)
        $writer.Write([uint16] 32)
        $writer.Write([uint32] $frames[$size].Length)
        $writer.Write([uint32] $offset)
        $offset += $frames[$size].Length
    }
    foreach ($size in $sizes) {
        $writer.Write([byte[]] $frames[$size])
    }
    $writer.Flush()
    [IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'app.ico'), $buffer.ToArray())
    [IO.File]::WriteAllBytes((Join-Path $PSScriptRoot 'icon.png'), $frames[256])
}
finally {
    $writer.Dispose()
    $buffer.Dispose()
}
