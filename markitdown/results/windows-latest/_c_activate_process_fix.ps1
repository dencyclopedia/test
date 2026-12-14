Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force; .\v\Scripts\Activate.ps1; Get-Command python | Select-Object -ExpandProperty Source
