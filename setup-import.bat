@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
 echo Install Python 3.10+ and add it to PATH first.
 pause
 exit /b 1
)
python -m pip install -r tools\requirements.txt
if errorlevel 1 (
 echo Install failed. Check network or Python environment.
 pause
 exit /b 1
)
echo For screenshots, install Tesseract OCR with chi_sim and eng languages.
echo If needed, set TESSERACT_EXE to its executable path before npm start.
pause
