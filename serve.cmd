@echo off
REM Static server for GIFcanvas. No Python/Node needed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
