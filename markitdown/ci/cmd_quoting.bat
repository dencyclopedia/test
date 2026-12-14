@echo off
mkdir results\%LABEL% 2>nul
set L=results\%LABEL%\cmd.log
ver > %L%
echo $ pip install --dry-run markitdown[all] >> %L%
python -m pip install --dry-run markitdown[all] > cmd-out1.txt 2>&1
echo [exit %ERRORLEVEL%] >> %L%
findstr /i "Would error warning" cmd-out1.txt >> %L%
echo $ pip install --dry-run markitdown[pdf,docx] >> %L%
python -m pip install --dry-run markitdown[pdf,docx] > cmd-out2.txt 2>&1
echo [exit %ERRORLEVEL%] >> %L%
findstr /i "Would error warning" cmd-out2.txt >> %L%
echo $ where markitdown >> %L%
where markitdown >> %L% 2>&1
type %L%
exit /b 0
