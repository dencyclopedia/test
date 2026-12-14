# T31 (Windows): reproduce "not recognized" causes with a clean PATH (no user Scripts folder) and capture exact messages in pwsh 7, Windows PowerShell 5.1 and cmd.
$out = Join-Path (Get-Location) "results\windows"; New-Item -ItemType Directory -Force $out | Out-Null; $log = Join-Path $out "t31.log"
$pydir = Split-Path (Get-Command python).Source
$userScripts = & python -c "import sysconfig;print(sysconfig.get_path('scripts','nt_user'))"
$clean = "$pydir;$pydir\Scripts;C:\Windows\System32;C:\Windows;C:\Windows\System32\WindowsPowerShell\v1.0;C:\Program Files\PowerShell\7"
function Run([string]$name, [string]$shell, [string]$cmd) {
  $f = Join-Path $out ("_c_" + ($name -replace '[^A-Za-z0-9]','_')); $env:PATH = $clean
  switch ($shell) {
    "pwsh" { $p = "$f.ps1"; Set-Content $p $cmd -Encoding utf8; $o = & pwsh -NoProfile -File $p 2>&1 | Out-String }
    "ps5"  { $p = "$f.ps1"; Set-Content $p $cmd -Encoding utf8; $o = & powershell -NoProfile -ExecutionPolicy Bypass -File $p 2>&1 | Out-String }
    "cmd"  { $p = "$f.cmd"; Set-Content $p "@echo off`r`n$cmd" -Encoding ascii; $o = & cmd /c $p 2>&1 | Out-String }
  }
  $code = $LASTEXITCODE
  Add-Content $log ("### $name [$shell]`n$ " + ($cmd -replace "`r?`n","`n$ ") + "`n" + $o.TrimEnd() + "`n[exit $code]`n") -Encoding utf8
}
Add-Content $log ("date: " + (Get-Date -Format yyyy-MM-dd) + "`nuser scripts folder: $userScripts`n") -Encoding utf8
Run "python" "pwsh" 'python --version; (Get-Command python).Source; py -0p'
Run "user-install" "pwsh" 'python -m pip install --user markitdown 2>&1 | Select-String -Pattern "WARNING|Successfully installed" | ForEach-Object { $_.Line.Substring(0, [Math]::Min(330, $_.Line.Length)) }'
Run "where-installed" "pwsh" 'python -m pip show -f markitdown | Select-String -Pattern "^Version|^Location|Scripts.markitdown"'
Run "not-recognized-pwsh7" "pwsh" 'markitdown --version'
Run "not-recognized-ps5" "ps5" 'markitdown --version'
Run "not-recognized-cmd" "cmd" 'markitdown --version'
Run "get-command-pwsh" "pwsh" 'Get-Command markitdown'
Run "where-cmd" "cmd" 'where markitdown'
Run "python-m" "pwsh" 'python -m markitdown --version; py -m markitdown --version'
Run "python-m-convert" "pwsh" 'python -m markitdown "$env:GITHUB_WORKSPACE\markitdown\corpus\synthetic\csv-semicolon.csv" | Select-Object -First 4'
Run "fix-path" "pwsh" "`$env:PATH = `"$userScripts;`$env:PATH`"; markitdown --version; (Get-Command markitdown).Source; markitdown `"$env:GITHUB_WORKSPACE\markitdown\corpus\synthetic\csv-semicolon.csv`" | Select-Object -First 4"
Run "venv-not-active-pwsh" "pwsh" 'python -m venv v | Out-Null; .\v\Scripts\pip.exe install -q markitdown 2>&1 | Select-Object -Last 1; markitdown --version 2>&1 | Select-Object -First 3'
Run "venv-by-path" "pwsh" '.\v\Scripts\markitdown.exe --version; "--- active:"; .\v\Scripts\Activate.ps1; markitdown --version; (Get-Command markitdown).Source'
Run "pip-python-mismatch" "pwsh" '.\v\Scripts\pip.exe --version; python -m pip --version'
Get-ChildItem $out -Filter "_c_*" | Remove-Item -Force
