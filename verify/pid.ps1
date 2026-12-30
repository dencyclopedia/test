$OutName = 'pid-results'
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'lib.ps1')
$b = [N]::TaskbarPid(); Log "before $b $((Get-Process -Id $b).ProcessName)"
Start-Process explorer.exe 'C:\'; Start-Sleep 5
Log "after opening a folder window $([N]::TaskbarPid())"
Stop-Process -Id $b -Force; Start-Sleep 8
$a = [N]::TaskbarPid(); Log "after restart $a $((Get-Process -Id $a).ProcessName) changed=$($a -ne $b) start=$((Get-Process -Id $a).StartTime.ToString('o'))"
