$L = Join-Path $PWD 'results/t08/windows.log'; New-Item -ItemType Directory -Force (Split-Path $L) | Out-Null
function Run($title, [scriptblock]$sb) {
  "### $title" | Out-File -Append -Encoding utf8 $L
  try { & $sb 2>&1 | Out-String | Out-File -Append -Encoding utf8 $L } catch { $_ | Out-String | Out-File -Append -Encoding utf8 $L }
  "" | Out-File -Append -Encoding utf8 $L
}
"PowerShell $($PSVersionTable.PSVersion); Python $(python --version 2>&1)" | Out-File -Encoding utf8 $L
python -m venv v
Run 'PowerShell 7: bash activate syntax' { Invoke-Expression 'source v/bin/activate' }
Run 'PowerShell 7: markitdown is not installed on PATH' { Invoke-Expression 'markitdown --version' }
Run 'cmd.exe: markitdown is not installed on PATH' { cmd /c 'markitdown --version' }
Run 'Windows PowerShell 5.1: markitdown is not installed on PATH' { powershell -NoProfile -Command 'markitdown --version' }
Run 'Windows PowerShell 5.1: Activate.ps1 under the Restricted policy' { powershell -NoProfile -ExecutionPolicy Restricted -Command '& .\v\Scripts\Activate.ps1' }
Run 'PowerShell 7: Activate.ps1 under the AllSigned policy' { pwsh -NoProfile -ExecutionPolicy AllSigned -Command '& .\v\Scripts\Activate.ps1' }
git clone --depth 1 https://github.com/microsoft/markitdown upstream 2>&1 | Out-Null
Push-Location upstream
Run 'PowerShell 7: pip install -e with an escaped bracket' { python -m pip install --dry-run -e 'packages/markitdown\[all\]' }
Run 'cmd.exe: pip install -e with quotes kept' { cmd /c 'python -m pip install --dry-run -e "packages/markitdown[all]"' }
Pop-Location
Get-Content $L
