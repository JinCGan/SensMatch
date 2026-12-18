[CmdletBinding()]
param(
    [switch]$Local,
    [switch]$Store,
    [switch]$Codex
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
$exe = Join-Path $out 'checks.exe'
$files = 'native\SteamLibrary.cs','native\SteamAccount.cs','native\WindowFit.cs','native\PlatformClients.cs','native\CodexQuery.cs','native\LocalBridge.cs','tests\NativeChecks.cs' |
    ForEach-Object { Join-Path $root $_ }
$schema = Join-Path $root 'native\schema.json'
& $compiler /nologo /codepage:65001 /reference:System.Security.dll /reference:System.Web.Extensions.dll "/resource:$schema,SensMatch.schema.json" "/out:$exe" @files
if ($LASTEXITCODE) { throw 'Native test compile failed' }
$checks = @()
if ($Local) { $checks += '--local' }
if ($Store) { $checks += '--store' }
if ($Codex) { $checks += '--codex' }
& $exe @checks
if ($LASTEXITCODE) { throw 'Native tests failed' }
