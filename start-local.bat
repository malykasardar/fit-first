@echo off
rem Serves the Fit-First prototype on this computer so the photo check and live camera work.
rem Close this window to stop it.
cd /d "%~dp0"
start "" http://localhost:8000/index.html
python -m http.server 8000
