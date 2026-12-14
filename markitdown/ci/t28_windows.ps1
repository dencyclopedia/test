# T28: Windows-specific checks for the install page. Writes results/<label>/t28.log (sections "### name", "[exit n]") and t28.json.
param([string]$Label = "win")
$ErrorActionPreference = "Continue"
$out = Join-Path (Get-Location) "results\$Label"; New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out "t28.log"; $json = @()
function Run([string]$name, [string]$shell, [string]$cmd) {
  $f = Join-Path $out ("_c_" + ($name -replace '[^A-Za-z0-9]','_'))
  switch ($shell) {
    "pwsh"  { $p = "$f.ps1"; Set-Content $p $cmd -Encoding utf8; $o = & pwsh -NoProfile -File $p 2>&1 | Out-String }
    "ps5"   { $p = "$f.ps1"; Set-Content $p $cmd -Encoding utf8; $o = & powershell -NoProfile -ExecutionPolicy Bypass -File $p 2>&1 | Out-String }
    "ps5restricted" { $p = "$f.ps1"; Set-Content $p $cmd -Encoding utf8; $o = & powershell -NoProfile -Command "Set-ExecutionPolicy -Scope Process -ExecutionPolicy Restricted -Force; & '$p'" 2>&1 | Out-String }
    "cmd"   { $p = "$f.cmd"; Set-Content $p "@echo off`r`n$cmd" -Encoding ascii; $o = & cmd /c $p 2>&1 | Out-String }
    "bash"  { $p = "$f.sh"; [IO.File]::WriteAllText($p, $cmd.Replace("`r`n","`n")); $o = & bash $p 2>&1 | Out-String }
  }
  $code = $LASTEXITCODE
  Add-Content $log ("### " + $name + " [" + $shell + "]`n$ " + ($cmd -replace "`r?`n","`n$ ") + "`n" + $o.TrimEnd() + "`n[exit $code]`n") -Encoding utf8
  $script:json += [pscustomobject]@{ name = $name; shell = $shell; command = $cmd; exit = $code; output = $o.TrimEnd() }
}
Add-Content $log ("date: " + (Get-Date -Format yyyy-MM-dd) + "`nlabel: $Label`n") -Encoding utf8
Run "os" "pwsh" '[System.Environment]::OSVersion.VersionString; (Get-CimInstance Win32_OperatingSystem).Caption; $env:PROCESSOR_ARCHITECTURE; python --version; python -c "import platform;print(platform.machine(), platform.platform())"; (Get-ExecutionPolicy -List | Out-String)'
Run "versions" "cmd" 'ver'
# --- virtual environment + install; quoting matrix ---
Run "venv" "pwsh" 'python -m venv v; Get-ChildItem v | Select-Object -ExpandProperty Name'
$forms = @{ double = '"markitdown[pdf]"'; single = "'markitdown[pdf]'"; none = 'markitdown[pdf]' }
foreach ($k in $forms.Keys) {
  $f = $forms[$k]
  Run "quote-pwsh-$k" "pwsh" ".\v\Scripts\pip.exe install --dry-run -q $f"
  Run "quote-ps5-$k" "ps5" ".\v\Scripts\pip.exe install --dry-run -q $f"
  Run "quote-cmd-$k" "cmd" "v\Scripts\pip.exe install --dry-run -q $f"
  Run "quote-bash-$k" "bash" "./v/Scripts/pip.exe install --dry-run -q $f"
}
# --- activation ---
Run "activate-restricted" "ps5restricted" '.\v\Scripts\Activate.ps1'
Run "activate-process-fix" "ps5" 'Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force; .\v\Scripts\Activate.ps1; Get-Command python | Select-Object -ExpandProperty Source'
Run "activate-bash-style-pwsh" "pwsh" 'source v/bin/activate'
Run "activate-bash-style-cmd" "cmd" 'source v/bin/activate'
Run "activate-cmd" "cmd" 'call v\Scripts\activate.bat && where python'
# --- install into venv, verify, first conversion, redirect basics ---
Run "install-all" "pwsh" '.\v\Scripts\pip.exe install "markitdown[all]" 2>&1 | Select-Object -Last 3; .\v\Scripts\markitdown.exe --version'
Run "venv-script-path" "pwsh" '(Get-Command .\v\Scripts\markitdown.exe).Source; .\v\Scripts\python.exe -m markitdown --version'
# --- PATH warning with a user install (no venv) ---
Run "user-install" "pwsh" 'python -m pip install --user "markitdown" 2>&1 | Select-String -Pattern "WARNING|Successfully" ; markitdown --version'
Run "user-scripts-dir" "pwsh" 'python -c "import site,sysconfig;print(sysconfig.get_path(''scripts'',''nt_user''))"; $env:PATH -split ";" | Select-String -SimpleMatch "Scripts" | Select-Object -First 5'
# --- paths: spaces, non-ASCII names, UNC, mapped drive, device path, CRLF, long path ---
New-Item -ItemType Directory -Force "p a t h" | Out-Null
Copy-Item "$env:GITHUB_WORKSPACE\markitdown\corpus\synthetic\report.docx" "p a t h\my report 東京.docx" -ErrorAction SilentlyContinue
Run "path-spaces-nonascii" "pwsh" '.\v\Scripts\markitdown.exe "p a t h\my report 東京.docx" -o "p a t h\out 東京.md"; $b=[IO.File]::ReadAllBytes("p a t h\out 東京.md"); "bytes=$($b.Length) crlf=" + (([regex]::Matches([Text.Encoding]::UTF8.GetString($b), "`r`n")).Count) + " bom=" + ($b[0] -eq 0xEF)'
$abs = (Resolve-Path "p a t h\my report 東京.docx").Path
$unc = "\\localhost\" + $abs.Substring(0,1) + "`$" + $abs.Substring(2)
Run "unc-path" "pwsh" ".\v\Scripts\markitdown.exe `"$unc`" 2>&1 | Select-Object -First 6"
Run "device-path" "pwsh" ".\v\Scripts\markitdown.exe `"\\?\$abs`" 2>&1 | Select-Object -First 6"
Run "mapped-drive" "cmd" "net use Z: `"\\localhost\$($abs.Substring(0,1))`$`" >nul && v\Scripts\markitdown.exe `"Z:$($abs.Substring(2))`" 2>&1 | more +0"
Run "unc-pythonapi" "pwsh" ".\v\Scripts\python.exe -c `"from markitdown import MarkItDown; print(MarkItDown().convert(r'$unc').markdown[:60])`" 2>&1 | Select-Object -Last 4"
# older release for UNC comparison
Run "unc-0.1.7" "pwsh" "python -m venv v7; .\v7\Scripts\pip.exe install -q `"markitdown[docx]==0.1.7`"; .\v7\Scripts\markitdown.exe `"$unc`" 2>&1 | Select-Object -First 4"
# --- winget: package identifiers ---
Run "winget-version" "pwsh" 'winget --version'
foreach ($id in "Python.Python.3.13","Gyan.FFmpeg","OliverBetz.ExifTool","astral-sh.uv","Microsoft.WindowsTerminal") { Run "winget-show-$id" "pwsh" "winget show --id $id --exact --accept-source-agreements 2>&1 | Select-Object -First 12" }
Run "winget-search-markitdown" "pwsh" 'winget search markitdown --accept-source-agreements 2>&1 | Select-Object -Last 3'
Run "winget-search-microsoft-markitdown" "pwsh" 'winget search "microsoft markitdown" --source msstore --accept-source-agreements 2>&1 | Select-Object -Last 3'
# --- python install sources: winget install and machine/user PATH afterwards ---
Run "winget-install-python" "pwsh" 'winget install --id Python.Python.3.12 --exact --silent --accept-package-agreements --accept-source-agreements 2>&1 | Select-Object -Last 4; $u=[Environment]::GetEnvironmentVariable("Path","User"); $m=[Environment]::GetEnvironmentVariable("Path","Machine"); "user path python entries: " + (($u -split ";") | Where-Object { $_ -match "Python3" }); "machine path python entries: " + (($m -split ";") | Where-Object { $_ -match "Python3" }); py -0p'
Run "winget-ffmpeg-exiftool" "pwsh" 'winget install --id Gyan.FFmpeg --exact --silent --accept-package-agreements --accept-source-agreements 2>&1 | Select-Object -Last 2; winget install --id OliverBetz.ExifTool --exact --silent --accept-package-agreements --accept-source-agreements 2>&1 | Select-Object -Last 2; $env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User"); (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source; (Get-Command exiftool -ErrorAction SilentlyContinue).Source; ffmpeg -version | Select-Object -First 1; exiftool -ver'
Run "markitdown-sees-ffmpeg" "pwsh" '$env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User"); Copy-Item "$env:GITHUB_WORKSPACE\markitdown\corpus\synthetic\*.mp3" . -ErrorAction SilentlyContinue; Get-ChildItem *.mp3 | Select-Object -First 1 | ForEach-Object { .\v\Scripts\markitdown.exe $_.Name 2>&1 | Select-Object -First 5 }'
$json | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out "t28.json") -Encoding utf8
Get-ChildItem $out -Filter "_c_*" | Remove-Item -Force
