# Extra first-hand tests for keyword-driven pages (GitHub Actions windows-2025):
# Windows' own taskbar color and transparency settings, registry tweaks people
# search for, TranslucentTB resource use under load, and TaskbarX on build 26100.
# Output: verify/extra-results/.
$OutName = 'extra-results'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'lib.ps1')

Get-Process WindowsTerminal, conhost, OpenConsole -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [N]::ShowWindow($_.MainWindowHandle, 6) | Out-Null }
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$wp = Join-Path $env:TEMP 'ttb-wallpaper.png'
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::FromArgb(13, 20, 36))
foreach ($s in @(@(-0.08, 0.45, 0.42, 240, 138, 75), @(0.62, -0.25, 0.40, 76, 199, 176), @(0.40, 0.70, 0.26, 244, 211, 94), @(0.80, 0.72, 0.18, 232, 234, 240), @(0.20, 0.82, 0.12, 109, 141, 255))) {
  $d = [int]($s[2] * $b.Width); $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($s[3], $s[4], $s[5]))), [int]($s[0] * $b.Width), [int]($s[1] * $b.Height), $d, $d)
}
for ($x = 0; $x -lt $b.Width; $x += 60) { $g.FillRectangle([System.Drawing.Brushes]::White, $x, $b.Height - 70, 20, 70) }
$bmp.Save($wp, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
[N]::SystemParametersInfo(20, 0, $wp, 3) | Out-Null
[N]::SetCursorPos([int]($b.Width / 2), [int]($b.Height / 3)) | Out-Null

$pers = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
$adv = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
$advLM = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
function Broadcast { Add-Type -Namespace W -Name M -MemberDefinition '[DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,UIntPtr w,string l,uint f,uint t,out UIntPtr r);' -ErrorAction SilentlyContinue; $r = [UIntPtr]::Zero; [W.M]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [UIntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r) | Out-Null }
function Restart-Explorer { Stop-Process -Name explorer -Force; Start-Sleep 6; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe; Start-Sleep 6 } }
function SetReg($path, $name, $val) { if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }; Set-ItemProperty -Path $path -Name $name -Value $val -Type DWord -Force }
$facts.registryBefore = Get-ItemProperty $pers -ErrorAction SilentlyContinue | Select-Object AppsUseLightTheme, SystemUsesLightTheme, EnableTransparency, ColorPrevalence | Out-String

# ── 1. Windows' own taskbar looks ───────────────────────────────────────
SetReg $pers 'EnableTransparency' 0; Broadcast; Start-Sleep 3
Shot 'w01-light-transparency-off'
SetReg $pers 'EnableTransparency' 1; Broadcast; Start-Sleep 3
Shot 'w02-light-transparency-on'
SetReg $pers 'SystemUsesLightTheme' 0; SetReg $pers 'AppsUseLightTheme' 0; Broadcast; Start-Sleep 4
Shot 'w03-dark-transparency-on'
SetReg $pers 'EnableTransparency' 0; Broadcast; Start-Sleep 3
Shot 'w04-dark-transparency-off'
SetReg $pers 'EnableTransparency' 1; Broadcast; Start-Sleep 2

# Windows accent color on the taskbar (only allowed with dark Windows mode)
SetReg 'HKCU:\Software\Microsoft\Windows\DWM' 'AccentColor' 0xffd77800
SetReg $pers 'ColorPrevalence' 1; Broadcast; Start-Sleep 4
Shot 'w05-dark-accent-on-taskbar'
Start-Process 'ms-settings:colors'; Start-Sleep 7
Shot 'w06-settings-colors-dark-accent'
Get-Process SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force
SetReg $pers 'ColorPrevalence' 0
SetReg $pers 'SystemUsesLightTheme' 1; SetReg $pers 'AppsUseLightTheme' 1; Broadcast; Start-Sleep 3
Start-Process 'ms-settings:colors'; Start-Sleep 7
Shot 'w07-settings-colors-light-accent-greyed'
Get-Process SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force

# ── 2. Registry tweaks that tutorials recommend ─────────────────────────
SetReg $pers 'SystemUsesLightTheme' 0; Broadcast; Start-Sleep 3
Shot 'w10-dark-before-oled-tweak'
SetReg $advLM 'UseOLEDTaskbarTransparency' 1; Restart-Explorer; Broadcast; Start-Sleep 3
Shot 'w11-dark-UseOLEDTaskbarTransparency-1'
Remove-ItemProperty -Path $advLM -Name 'UseOLEDTaskbarTransparency' -ErrorAction SilentlyContinue
SetReg $adv 'TaskbarAcrylicOpacity' 0; Restart-Explorer; Start-Sleep 3
Shot 'w12-dark-TaskbarAcrylicOpacity-0'
Remove-ItemProperty -Path $adv -Name 'TaskbarAcrylicOpacity' -ErrorAction SilentlyContinue
SetReg 'HKLM:\SOFTWARE\Microsoft\Windows\Dwm' 'ForceEffectMode' 2; Restart-Explorer; Start-Sleep 3
Shot 'w13-dark-ForceEffectMode-2'
Remove-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\Dwm' -Name 'ForceEffectMode' -ErrorAction SilentlyContinue
Restart-Explorer; Start-Sleep 2
SetReg $pers 'SystemUsesLightTheme' 1; Broadcast; Start-Sleep 2
Get-Process WindowsTerminal, conhost, OpenConsole -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [N]::ShowWindow($_.MainWindowHandle, 6) | Out-Null }

# ── 3. TranslucentTB: resource use under load ───────────────────────────
$rel = 'https://github.com/TranslucentTB/TranslucentTB/releases/download'; $dl = Join-Path $env:TEMP 'ttb'; New-Item -ItemType Directory -Force $dl | Out-Null
foreach ($f in @(@('2026.4', 'bundle.msixbundle'), @('2024.3', 'vclibs-desktop-x64.appx'), @('2024.3', 'vclibs-uwp-x64.appx'), @('2026.1', 'winui-x64.appx'))) { Invoke-WebRequest "$rel/$($f[0])/$($f[1])" -OutFile (Join-Path $dl $f[1]) }
$explorerBefore = [math]::Round((Get-Process explorer | Select-Object -First 1).PrivateMemorySize64 / 1MB, 1)
Add-AppxPackage -Path (Join-Path $dl 'bundle.msixbundle') -DependencyPath (Join-Path $dl 'vclibs-desktop-x64.appx'), (Join-Path $dl 'vclibs-uwp-x64.appx'), (Join-Path $dl 'winui-x64.appx')
$pfn = '28017CharlesMilette.TranslucentTB_v826wp6bftszj'
$settings = Join-Path $env:LOCALAPPDATA "Packages\$pfn\RoamingState\settings.json"
New-Item -ItemType Directory -Force (Split-Path $settings) | Out-Null
Set-Content $settings '{ "desktop_appearance": { "accent": "clear", "color": "#00000000" }, "visible_window_appearance": { "enabled": true, "accent": "blur", "color": "#00000020", "blur_radius": 30 }, "maximized_window_appearance": { "enabled": true, "accent": "opaque", "color": "#1B1E26FF" } }' -Encoding utf8
Start-Process explorer.exe "shell:AppsFolder\$pfn!TranslucentTB"; Start-Sleep 10
$p = Get-Process TranslucentTB
$sample = { param($label, $secs) $c0 = $p.TotalProcessorTime.TotalMilliseconds; $mem = @(); for ($i = 0; $i -lt $secs; $i++) { Start-Sleep 1; $p.Refresh(); $mem += [math]::Round($p.PrivateMemorySize64 / 1MB, 1) }; $p.Refresh(); [ordered]@{ label = $label; seconds = $secs; cpuMs = [math]::Round($p.TotalProcessorTime.TotalMilliseconds - $c0, 1); privateMBmin = ($mem | Measure-Object -Minimum).Minimum; privateMBmax = ($mem | Measure-Object -Maximum).Maximum; workingSetMB = [math]::Round($p.WorkingSet64 / 1MB, 1); handles = $p.HandleCount; threads = $p.Threads.Count } }
$perf = @()
$perf += & $sample 'idle, desktop' 30
# load: open, maximize, restore and close windows repeatedly for 30 s
$job = Start-Job -ScriptBlock {
  Add-Type -Namespace U -Name S -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);'
  $end = (Get-Date).AddSeconds(30); $n = 0
  while ((Get-Date) -lt $end) { $np = Start-Process notepad -PassThru; Start-Sleep -Milliseconds 700; $h = (Get-Process -Id $np.Id).MainWindowHandle; [U.S]::ShowWindow($h, 3) | Out-Null; Start-Sleep -Milliseconds 500; [U.S]::ShowWindow($h, 9) | Out-Null; Start-Sleep -Milliseconds 400; Stop-Process -Id $np.Id -Force; $n++ }
  $n
}
$perf += & $sample 'busy: notepad opened, maximized, restored and closed in a loop' 30
$cycles = Receive-Job $job -Wait; Remove-Job $job
$perf += & $sample 'idle again' 30
$explorerAfter = [math]::Round((Get-Process explorer | Select-Object -First 1).PrivateMemorySize64 / 1MB, 1)
$facts.performance = [ordered]@{ samples = $perf; windowCycles = $cycles; explorerPrivateMBBefore = $explorerBefore; explorerPrivateMBAfter = $explorerAfter; cpuCount = [Environment]::ProcessorCount }
$facts.processStartupTimes = (Get-Process TranslucentTB | Select-Object -ExpandProperty StartTime).ToString('o')
Shot 'p01-ttb-running'
# Exit cleanly so Windows' own taskbar returns before the TaskbarX test.
Get-Process TranslucentTB | Stop-Process -Force; Start-Sleep 4
Remove-AppxPackage (Get-AppxPackage *TranslucentTB*).PackageFullName; Start-Sleep 8

# ── 4. TaskbarX 1.7.8.0 on build 26100 ──────────────────────────────────
try {
  $tx = Join-Path $env:TEMP 'taskbarx'
  Invoke-WebRequest 'https://github.com/ChrisAnd1998/TaskbarX/releases/download/1.7.8.0/TaskbarX_1.7.8.0_x64.zip' -OutFile "$tx.zip"
  Expand-Archive "$tx.zip" $tx -Force
  Get-ChildItem $tx -Recurse | Select-Object Name, Length | Format-Table | Out-String | Set-Content (Join-Path $out 'taskbarx-files.txt')
  $exe = Get-ChildItem $tx -Recurse -Filter 'TaskbarX.exe' | Select-Object -First 1
  $facts.taskbarxExe = [bool]$exe
  if ($exe) {
    Start-Process $exe.FullName -ArgumentList '-tbs=1', '-tbr=0', '-cib=1' ; Start-Sleep 12
    Shot 't01-taskbarx-transparent-center'
    $facts.taskbarxRunning = [bool](Get-Process TaskbarX -ErrorAction SilentlyContinue)
    Get-Process TaskbarX -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Process $exe.FullName -ArgumentList '-stop'; Start-Sleep 5
  }
} catch { Log "TaskbarX test failed: $_"; $facts.taskbarxError = "$_" }

$facts | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $out 'facts.json')
Log 'done'
