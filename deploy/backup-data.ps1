# Atomic backup for WISE² BLOCK WARZ persistent data directory on Windows
param(
  [string]$DataDir = ".\data",
  [string]$BackupDir = ".\backups"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$out = Join-Path $BackupDir "blockwarz-data-$stamp.zip"
if (Test-Path $DataDir) {
  Compress-Archive -Path (Join-Path $DataDir "*") -DestinationPath $out -Force
  Write-Output "Backup saved to $out"
} else {
  Write-Output "No data directory found at $DataDir"
}
