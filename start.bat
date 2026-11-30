@echo off
REM Jalankan aplikasi di komputer sendiri: http://localhost:8000
cd /d "%~dp0"
echo Buka http://localhost:8000 di browser. Tutup jendela ini untuk berhenti.
start "" http://localhost:8000
python -m http.server 8000 || py -m http.server 8000
pause
