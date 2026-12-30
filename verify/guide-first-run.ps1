# The first steps of guide.ps1 (winget install, Start menu search, start, Continue)
# for one TranslucentTB version, then: did the app survive, and does a second start work?
param([string]$Version = '2026.4')
# Step-by-step screenshots for the translucenttb.dev guides, captured on a real
# Windows machine (GitHub Actions windows-2025). Output: verify/guide-results/.
$OutName = 'guide-results'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'lib.ps1')

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Disp {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra; public int dmFields;
    public int dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
    public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels; public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
    public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool EnumDisplaySettings(string d, int mode, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int ChangeDisplaySettings(ref DEVMODE dm, int flags);
  public static int Set(int w, int h) {
    DEVMODE dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettings(null, -1, ref dm)) return -99;
    dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmFields = 0x80000 | 0x100000;
    return ChangeDisplaySettings(ref dm, 1);
  }
}
"@
foreach ($r in @(@(1600, 900), @(1440, 900), @(1366, 768), @(1280, 800))) {
  $res = [Disp]::Set($r[0], $r[1]); Log "ChangeDisplaySettings $($r[0])x$($r[1]) -> $res"
  if ($res -eq 0) { break }
}
Start-Sleep 3
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
Log "screen now $($b.Width)x$($b.Height)"

# Minimize consoles, transparency on, wallpaper.
Get-Process WindowsTerminal, conhost, OpenConsole -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [N]::ShowWindow($_.MainWindowHandle, 6) | Out-Null }
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize' -Name EnableTransparency -Value 1 -Type DWord -ErrorAction SilentlyContinue
$wp = Join-Path $env:TEMP 'ttb-wallpaper.png'
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::FromArgb(13, 20, 36))
foreach ($s in @(@(-0.08, 0.45, 0.42, 240, 138, 75), @(0.62, -0.25, 0.40, 76, 199, 176), @(0.40, 0.70, 0.26, 244, 211, 94), @(0.80, 0.72, 0.18, 232, 234, 240), @(0.20, 0.82, 0.12, 109, 141, 255))) {
  $d = [int]($s[2] * $b.Width); $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($s[3], $s[4], $s[5]))), [int]($s[0] * $b.Width), [int]($s[1] * $b.Height), $d, $d)
}
$bmp.Save($wp, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
[N]::SystemParametersInfo(20, 0, $wp, 3) | Out-Null
[N]::SetCursorPos([int]($b.Width / 2), [int]($b.Height / 3)) | Out-Null
Start-Sleep 2
Shot 'g00-desktop-before'

$pfn = '28017CharlesMilette.TranslucentTB_v826wp6bftszj'
function Console($name, [string[]]$lines) {
  $f = Join-Path $env:TEMP "$name.ps1"
  $body = @('$Host.UI.RawUI.WindowTitle = "Windows PowerShell"', 'try { $Host.UI.RawUI.BufferSize = New-Object Management.Automation.Host.Size(120, 3000); $Host.UI.RawUI.WindowSize = New-Object Management.Automation.Host.Size(120, 34) } catch { }', 'Clear-Host')
  foreach ($l in $lines) { $body += ('Write-Host ' + "'PS> " + $l.Replace("'", "''") + "'" + ' -ForegroundColor Yellow'); $body += $l }
  Set-Content -Path $f -Value $body -Encoding utf8
  return Start-Process powershell.exe -ArgumentList '-NoExit', '-NoLogo', '-ExecutionPolicy', 'Bypass', '-File', $f -PassThru
}
$settings = Join-Path $env:LOCALAPPDATA "Packages\$pfn\RoamingState\settings.json"

# ── Install with winget, in a visible window ────────────────────────────
$wg = Console 'wg' @("winget install --id CharlesMilette.TranslucentTB -e --source winget --version $($Version).0.0 --accept-package-agreements --accept-source-agreements")
$end = (Get-Date).AddMinutes(4)
while ((Get-Date) -lt $end -and -not (Get-AppxPackage *TranslucentTB*)) { Start-Sleep 3 }
Start-Sleep 4
Shot 'g01-winget-install'
$facts.wingetInstalled = [bool](Get-AppxPackage *TranslucentTB*)
if (-not $facts.wingetInstalled) {
  Log 'winget install did not finish; installing the MSIX directly'
  $rel = 'https://github.com/TranslucentTB/TranslucentTB/releases/download'; $dl = Join-Path $env:TEMP 'ttb'; New-Item -ItemType Directory -Force $dl | Out-Null
  foreach ($f in @(@('2026.4', 'bundle.msixbundle'), @('2024.3', 'vclibs-desktop-x64.appx'), @('2024.3', 'vclibs-uwp-x64.appx'), @('2026.1', 'winui-x64.appx'))) { Invoke-WebRequest "$rel/$($f[0])/$($f[1])" -OutFile (Join-Path $dl $f[1]) }
  Add-AppxPackage -Path (Join-Path $dl 'bundle.msixbundle') -DependencyPath (Join-Path $dl 'vclibs-desktop-x64.appx'), (Join-Path $dl 'vclibs-uwp-x64.appx'), (Join-Path $dl 'winui-x64.appx')
}
Stop-Process -Id $wg.Id -Force -ErrorAction SilentlyContinue
Get-Process WindowsTerminal, conhost, OpenConsole -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [N]::ShowWindow($_.MainWindowHandle, 6) | Out-Null }

# ── Start it from the Start menu ────────────────────────────────────────
Key @(0x5B); Start-Sleep 2
[System.Windows.Forms.SendKeys]::SendWait('TranslucentTB'); Start-Sleep 3
Shot 'g02-start-menu-search'
Key @(0x1B); Start-Sleep 1
Start-Process explorer.exe "shell:AppsFolder\$pfn!TranslucentTB"
$w = FindName 'Welcome to TranslucentTB!' 40; Start-Sleep 2
Shot 'g03-welcome-page'
$cont = FindName 'Continue' 15
if ($cont) { Invoke-El $cont | Out-Null }
Start-Sleep 2
Shot 'g04-tray-notification'
Start-Sleep 5

Start-Sleep 2
function Alive { [bool](Get-Process TranslucentTB -ErrorAction SilentlyContinue) }
$facts.version = (Get-AppxPackage *TranslucentTB*).Version
$facts.windows = (Get-CimInstance Win32_OperatingSystem).BuildNumber + '.' + (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').UBR
$facts.pressedContinue = [bool]$cont
$facts.aliveAfterContinue = Alive
$facts.settingsWritten = Test-Path $settings
if (-not $facts.aliveAfterContinue) {
  Start-Process explorer.exe "shell:AppsFolder\$pfn!TranslucentTB"; Start-Sleep 8
  $facts.aliveAfterSecondStart = Alive
  $facts.welcomeAgain = [bool](FindName 'Welcome to TranslucentTB!' 1)
  Shot 'g05b-second-start'
}
$facts.crashEvents = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1000; ProviderName = 'Application Error'; StartTime = (Get-Date).AddMinutes(-10) } -ErrorAction SilentlyContinue | Where-Object Message -match 'TranslucentTB.exe' | ForEach-Object { if ($_.Message -match 'Exception code: (\S+)[\s\S]*?Fault offset: (\S+)') { "$($Matches[1]) at $($Matches[2])" } })
$facts | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'facts.json')
Log ($facts | ConvertTo-Json -Compress)
