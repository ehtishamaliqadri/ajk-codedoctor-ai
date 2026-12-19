<#
.SYNOPSIS
  Authenticode code-signing script for AJK CodeDoctor AI Windows x64 binaries.
  Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.

.DESCRIPTION
  Signs unpacked binaries and final NSIS/Portable/Inno Setup installers using
  Windows SDK signtool.exe and an RFC 3161 trusted timestamp server.
  Reads certificate credentials strictly from environment variables; never hardcodes
  passwords or generates fake/self-signed production certificates.

.ENVIRONMENT
  AJK_CERT_PATH        Path to .pfx/.p12 OV or EV code-signing certificate (option 1)
  AJK_CERT_PASSWORD    Password protecting the .pfx/.p12 file (option 1)
  AJK_CERT_THUMBPRINT  SHA-1 thumbprint in Windows Certificate Store / HSM (option 2, e.g. EV token)
  AJK_TIMESTAMP_URL    RFC 3161 TSA URL (defaults to http://timestamp.digicert.com)
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $false)]
  [string[]]$Targets = @(
    "release\AJK-CodeDoctor-AI-Setup-0.1.0.exe",
    "release\AJK-CodeDoctor-AI-Portable-0.1.0.exe"
  )
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$TimestampUrl = if ($env:AJK_TIMESTAMP_URL) { $env:AJK_TIMESTAMP_URL } else { "http://timestamp.digicert.com" }
$SignTool = Get-Command "signtool.exe" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source

if (-not $SignTool) {
  $KitRoot = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
  if (Test-Path $KitRoot) {
    $SignTool = Get-ChildItem -Path $KitRoot -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "\\x64\\signtool\.exe$" } |
      Sort-Object FullName -Descending |
      Select-Object -First 1 -ExpandProperty FullName
  }
}

if (-not $SignTool) {
  throw "signtool.exe not found. Install Windows 10/11 SDK Signing Tools and add x64 bin to PATH."
}

$UsePfx = [bool]($env:AJK_CERT_PATH -and $env:AJK_CERT_PASSWORD)
$UseThumbprint = [bool]$env:AJK_CERT_THUMBPRINT

if (-not $UsePfx -and -not $UseThumbprint) {
  throw "No signing certificate configured. Set AJK_CERT_PATH + AJK_CERT_PASSWORD or AJK_CERT_THUMBPRINT."
}

foreach ($Target in $Targets) {
  if (-not (Test-Path $Target)) {
    Write-Warning "Skipping missing target: $Target"
    continue
  }

  Write-Host "Signing $Target ..."
  if ($UseThumbprint) {
    & $SignTool sign /sha1 $env:AJK_CERT_THUMBPRINT /fd SHA256 /tr $TimestampUrl /td SHA256 /d "AJK CodeDoctor AI" $Target
  } else {
    & $SignTool sign /f $env:AJK_CERT_PATH /p $env:AJK_CERT_PASSWORD /fd SHA256 /tr $TimestampUrl /td SHA256 /d "AJK CodeDoctor AI" $Target
  }

  if ($LASTEXITCODE -ne 0) {
    throw "signtool sign failed for $Target (exit $LASTEXITCODE)"
  }

  Write-Host "Verifying Authenticode signature for $Target ..."
  & $SignTool verify /pa /v $Target
  if ($LASTEXITCODE -ne 0) {
    throw "signtool verify failed for $Target (exit $LASTEXITCODE)"
  }
}

Write-Host "All specified Windows targets signed and verified cleanly."
