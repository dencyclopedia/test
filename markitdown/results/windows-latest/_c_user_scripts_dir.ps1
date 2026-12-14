python -c "import site,sysconfig;print(sysconfig.get_path('scripts','nt_user'))"; $env:PATH -split ";" | Select-String -SimpleMatch "Scripts" | Select-Object -First 5
