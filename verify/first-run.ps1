# Repeats TranslucentTB's first run: install, start, press Continue on the
# Welcome page, check that the app stays alive, start it again if it does not,
# uninstall. Usage: first-run.ps1 -Version 2026.4 -Press invoke|mouse -Cycles 8
param([string]$Version = '2026.4', [string]$Press = 'invoke', [int]$Cycles = 8)
$OutName = 'first-run-results'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'lib.ps1')
$rel = 'https://github.com/TranslucentTB/TranslucentTB/releases/download'; $dl = Join-Path $env:TEMP 'ttb'; New-Item -ItemType Directory -Force $dl | Out-Null
foreach ($f in @(@($Version, 'bundle.msixbundle'), @('2024.3', 'vclibs-desktop-x64.appx'), @('2024.3', 'vclibs-uwp-x64.appx'), @('2026.1', 'winui-x64.appx'))) { Invoke-WebRequest "$rel/$($f[0])/$($f[1])" -OutFile (Join-Path $dl $f[1]) }
$pfn = '28017CharlesMilette.TranslucentTB_v826wp6bftszj'
$settings = Join-Path $env:LOCALAPPDATA "Packages\$pfn\RoamingState\settings.json"
function Alive { [bool](Get-Process TranslucentTB -ErrorAction SilentlyContinue) }
function Start-App { Start-Process explorer.exe "shell:AppsFolder\$pfn!TranslucentTB" }
$rows = @()
for ($n = 1; $n -le $Cycles; $n++) {
  $t0 = Get-Date
  Add-AppxPackage -Path (Join-Path $dl 'bundle.msixbundle') -DependencyPath (Join-Path $dl 'vclibs-desktop-x64.appx'), (Join-Path $dl 'vclibs-uwp-x64.appx'), (Join-Path $dl 'winui-x64.appx')
  Start-App
  $w = FindName 'Welcome to TranslucentTB!' 30; Start-Sleep 2
  $row = [ordered]@{ cycle = $n; version = (Get-AppxPackage *TranslucentTB*).Version; press = $Press; welcome = [bool]$w; pressed = $false }
  $c = FindName 'Continue' 10
  if ($c) {
    if ($Press -eq 'mouse') { $r = $c.Current.BoundingRectangle; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)) $false; $row.pressed = $true }
    else { $row.pressed = Invoke-El $c }
  }
  Start-Sleep 6
  $row.aliveAfterContinue = Alive
  $row.settingsWritten = Test-Path $settings
  if (-not $row.aliveAfterContinue) {
    Shot "c$n-after-crash"
    Start-App; Start-Sleep 7
    $row.aliveAfterSecondStart = Alive
    $row.welcomeAgain = [bool](FindName 'Welcome to TranslucentTB!' 1)
    Shot "c$n-second-start"
  }
  $row.crashEvents = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1000; ProviderName = 'Application Error'; StartTime = $t0 } -ErrorAction SilentlyContinue | Where-Object Message -match 'TranslucentTB.exe' | ForEach-Object { if ($_.Message -match 'Exception code: (\S+)[\s\S]*?Fault offset: (\S+)') { "$($Matches[1]) at $($Matches[2])" } })
  Log ($row | ConvertTo-Json -Compress)
  $rows += $row
  Get-Process TranslucentTB -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1
  Get-AppxPackage *TranslucentTB* | Remove-AppxPackage; Start-Sleep 7
}
$rows | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'first-run.json')
Log 'done'
