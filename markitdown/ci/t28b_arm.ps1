# T28b: which extras install on Windows 11 ARM64. One fresh venv per spec; log tail of every install.
$ErrorActionPreference = "Continue"
$out = Join-Path (Get-Location) "results"; New-Item -ItemType Directory -Force $out | Out-Null; $log = Join-Path $out "t28b.log"; $rows = @()
Add-Content $log ("date: " + (Get-Date -Format yyyy-MM-dd) + "`n" + (python -c "import platform,sys;print(sys.version);print(platform.machine(), platform.platform())") + "`n") -Encoding utf8
$specs = @("markitdown","markitdown[docx]","markitdown[pptx]","markitdown[xlsx]","markitdown[xls]","markitdown[outlook]","markitdown[pdf]","markitdown[audio-transcription]","markitdown[youtube-transcription]","markitdown[all]")
$i = 0
foreach ($s in $specs) {
  $i++; $v = "v$i"; python -m venv $v | Out-Null
  $t = Measure-Command { $o = & ".\$v\Scripts\pip.exe" install $s 2>&1 | Out-String }; $code = $LASTEXITCODE
  $ver = (& ".\$v\Scripts\python.exe" -m markitdown --version 2>&1 | Out-String).Trim()
  $tail = ($o -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 14) -join "`n"
  Add-Content $log ("### $s [pwsh]`n[exit $code] seconds=" + [math]::Round($t.TotalSeconds,1) + "`nversion: $ver`n$tail`n") -Encoding utf8
  $rows += [pscustomobject]@{ spec = $s; exit = $code; seconds = [math]::Round($t.TotalSeconds,1); version = $ver }
}
# why does cryptography fail: verbose tail, and is a wheel available
$o = & ".\v1\Scripts\pip.exe" install cryptography 2>&1 | Out-String; Add-Content $log ("### pip install cryptography [pwsh]`n[exit $LASTEXITCODE]`n" + (($o -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 25) -join "`n") + "`n") -Encoding utf8
$o = & ".\v1\Scripts\pip.exe" download --only-binary=:all: --no-deps --dest wl cryptography 2>&1 | Out-String; Add-Content $log ("### pip download --only-binary cryptography [pwsh]`n[exit $LASTEXITCODE]`n" + (($o -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 6) -join "`n") + "`n") -Encoding utf8
$o = & ".\v1\Scripts\pip.exe" download --only-binary=:all: --dest wl2 "markitdown[all]" 2>&1 | Out-String; Add-Content $log ("### pip download --only-binary markitdown[all] [pwsh]`n[exit $LASTEXITCODE]`n" + (($o -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -Last 8) -join "`n") + "`n") -Encoding utf8
# the workaround: wheels only
python -m venv vfix | Out-Null
$o = & ".\vfix\Scripts\pip.exe" install --only-binary=:all: "markitdown[all]" 2>&1 | Out-String; $c = $LASTEXITCODE
$ver = (& ".\vfix\Scripts\python.exe" -m markitdown --version 2>&1 | Out-String).Trim()
$conv = (& ".\vfix\Scripts\python.exe" -m markitdown "$env:GITHUB_WORKSPACE\markitdown\corpus\synthetic\report.docx" 2>&1 | Select-Object -First 3 | Out-String).Trim()
$cr = (& ".\vfix\Scripts\pip.exe" list 2>&1 | Select-String "cryptography" | Out-String).Trim()
Add-Content $log ("### pip install --only-binary=:all: markitdown[all] [pwsh]`n[exit $c]`nversion: $ver`n$cr`n--- first lines of a conversion`n$conv`n") -Encoding utf8
$rows | ConvertTo-Json | Set-Content (Join-Path $out "t28b.json") -Encoding utf8
