@echo off
setlocal

rem --- SETTINGS ---------------------------------------------------------------

rem Folder the app writes its CSV data to (searched recursively); default: app\output_data in this repository
set "INPUT_DIR=%~dp0..\..\app\output_data"

rem Folder the CSV files are copied to
set "BACKUP_DIR=C:\Respy\data\csv_backup"

rem Files modified less than this many seconds ago are skipped (the app may still be writing them)
set "MIN_AGE_SECS=60"

rem 1 = keep this window open at the end, 0 = close it
set "PAUSE_AT_END=1"

rem ----------------------------------------------------------------------------

if "%INPUT_DIR:~-1%"=="\" set "INPUT_DIR=%INPUT_DIR%."
if "%BACKUP_DIR:~-1%"=="\" set "BACKUP_DIR=%BACKUP_DIR%."

set ARGS=--input "%INPUT_DIR%" --backup "%BACKUP_DIR%" --min_age %MIN_AGE_SECS%

pushd "%~dp0"
python backup_csvs.py %ARGS% %*
set "RC=%ERRORLEVEL%"
popd

echo.
if "%RC%"=="0" (echo Finished without errors.) else (echo Finished with warnings or errors, see above.)
if "%PAUSE_AT_END%"=="1" pause

endlocal & exit /b %RC%
