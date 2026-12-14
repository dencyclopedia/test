@echo off
net use Z: "\\localhost\D$" >nul && v\Scripts\markitdown.exe "Z:\a\test\test\markitdown\p a t h\my report ??.docx" 2>&1 | more +0
