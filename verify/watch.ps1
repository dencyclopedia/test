# Runs beside a test: records every change of the TranslucentTB and Explorer
# process IDs and keeps copies of TranslucentTB's own logs.
param($Out)
New-Item -ItemType Directory -Force $Out | Out-Null
$last = ''
while ($true) {
  $now = (Get-Process TranslucentTB, explorer -ErrorAction SilentlyContinue | Sort-Object ProcessName, Id | ForEach-Object { "$($_.ProcessName):$($_.Id)" }) -join ' '
  if ($now -ne $last) { Add-Content (Join-Path $Out 'processes.txt') ("[{0:HH:mm:ss.f}] {1}" -f (Get-Date), $now); $last = $now }
  Get-ChildItem "$env:LOCALAPPDATA\Packages\28017CharlesMilette.TranslucentTB_v826wp6bftszj\TempState\*.log", "$env:TEMP\TranslucentTB\*.log" -ErrorAction SilentlyContinue | Copy-Item -Destination $Out -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 300
}
