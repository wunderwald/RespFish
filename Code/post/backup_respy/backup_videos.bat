@echo off
setlocal

rem --- SETTINGS ---------------------------------------------------------------

rem Folder VideoSync Pro saves its recordings in (searched recursively)
set "INPUT_DIR=C:\Users\a47_nb_admin\Videos\VideoSyncPro"

rem Folder the videos are copied to
set "BACKUP_DIR=C:\Respy\data\video_backup"

rem Videos modified less than this many seconds ago are skipped (still recording)
set "MIN_AGE_SECS=120"

rem 1 = keep this window open at the end, 0 = close it
set "PAUSE_AT_END=1"

rem ----------------------------------------------------------------------------

if "%INPUT_DIR:~-1%"=="\" set "INPUT_DIR=%INPUT_DIR%."
if "%BACKUP_DIR:~-1%"=="\" set "BACKUP_DIR=%BACKUP_DIR%."

set ARGS=--input "%INPUT_DIR%" --backup "%BACKUP_DIR%" --min_age %MIN_AGE_SECS%

pushd "%~dp0"
python backup_videos.py %ARGS% %*
set "RC=%ERRORLEVEL%"
popd

echo.
if "%RC%"=="0" (echo Finished without errors.) else (echo Finished with warnings or errors, see above.)
if "%PAUSE_AT_END%"=="1" pause

endlocal & exit /b %RC%
