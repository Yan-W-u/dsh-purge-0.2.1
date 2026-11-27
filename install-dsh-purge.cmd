@echo off
setlocal
chcp 65001 >nul 2>&1

set "SCRIPT_DIR=%~dp0"
set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
set "PS1=%SCRIPT_DIR%\install-dsh-purge.ps1"
set "DRY="

if /i "%~1"=="--dry-run" set "DRY=-DryRun"
if /i "%~1"=="-n" set "DRY=-DryRun"

echo ============================================================
echo   dsh-purge installer  (dsh 0.2.x)
echo ============================================================
echo.

if not exist "%PS1%" (
  echo [ERROR] install-dsh-purge.ps1 not found next to this file.
  echo         Expected: %PS1%
  echo.
  echo         Keep both files in the same folder and run again.
  echo.
  pause
  exit /b 1
)

if defined DRY (
  echo MODE: dry run - nothing will be changed.
  echo.
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" %DRY%
set "RC=%ERRORLEVEL%"

echo.
echo ============================================================
if "%RC%"=="0" (
  echo   Done. Restart dsh, then open a NEW session.
) else (
  echo   Failed with exit code %RC%.
  echo   Scroll up: the step that failed is marked FAIL.
)
echo ============================================================
echo.
pause
exit /b %RC%
