@echo off
setlocal

rem --- SETTINGS ---------------------------------------------------------------

rem Folder the app writes its CSV data to (searched recursively); default: app\output_data in this repository
set "INPUT_DIR=C:\Users\a47_nb_admin\Documents\GitHub\Respy\Code\app\output_data"

rem Folder the CSV files are copied to
set "BACKUP_DIR=C:\Respy\data\csv_backup"

rem 1 = keep this window open at the end, 0 = close it
set "PAUSE_AT_END=1"

rem ----------------------------------------------------------------------------

if "%INPUT_DIR:~-1%"=="\" set "INPUT_DIR=%INPUT_DIR%."
if "%BACKUP_DIR:~-1%"=="\" set "BACKUP_DIR=%BACKUP_DIR%."

set ARGS=--input "%INPUT_DIR%" --backup "%BACKUP_DIR%"
pushd "%~dp0"
python backup_csvs.py %ARGS% %*
set "RC=%ERRORLEVEL%"
popd

echo.
if "%RC%"=="0" (echo Finished without errors.) else (echo Finished with warnings or errors, see above.)
if "%PAUSE_AT_END%"=="1" pause

endlocal & exit /b %RC%
