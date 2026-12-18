[CmdletBinding()]
param(
    [string] $HtmlPath,
    [string] $OutputPath,
    [string] $IconPath
)

$ErrorActionPreference = 'Stop'
if (!$HtmlPath) { $HtmlPath = Join-Path $PSScriptRoot '..\SensMatch.html' }
if (!$OutputPath) { $OutputPath = Join-Path $PSScriptRoot '..\SensMatch.exe' }
if (!$IconPath) { $IconPath = Join-Path $PSScriptRoot 'app.ico' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}

$html = Get-Item -LiteralPath $HtmlPath
if ($html.PSIsContainer -or !$html.Length) { throw "Expected non-empty HTML at $HtmlPath" }
$out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
if ([IO.Path]::GetExtension($out) -ne '.exe') { throw 'OutputPath must end in .exe.' }

$options = @(
    '/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/codepage:65001',
    '/reference:System.Windows.Forms.dll', '/reference:System.Security.dll', '/reference:System.Web.Extensions.dll',
    "/resource:$(Join-Path $PSScriptRoot 'schema.json'),SensMatch.schema.json",
    "/resource:$($html.FullName),SensMatch.html", "/out:$out"
)
if ((Test-Path -LiteralPath $IconPath -PathType Leaf) -or $PSBoundParameters.ContainsKey('IconPath')) {
    $options += "/win32icon:$((Get-Item -LiteralPath $IconPath).FullName)"
}
$sources = 'Launcher.cs', 'LocalBridge.cs', 'SteamLibrary.cs', 'SteamAccount.cs', 'WindowFit.cs', 'PlatformClients.cs', 'CodexQuery.cs' | ForEach-Object { Join-Path $PSScriptRoot $_ }
& $compiler @options @sources
if ($LASTEXITCODE -ne 0) { throw "C# compiler failed (exit $LASTEXITCODE)." }
Get-Item -LiteralPath $out
