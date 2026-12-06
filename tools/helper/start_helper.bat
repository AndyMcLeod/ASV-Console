@echo off
setlocal
title Helper - ask the manuals

REM Starts the helper: the manuals' question box, with the local model, in the browser.
REM Leave this window open - it IS the helper. Close it, or press Ctrl+C, to stop it.
REM Anything after the name is passed on: "start_helper.bat --host 0.0.0.0" lets other PCs on the
REM network open the page too (to ask questions; the settings still change only on this PC).

cd /d "%~dp0"
where python >nul 2>&1 && (set PY=python) || (set PY=py)
where %PY% >nul 2>&1 || goto :nopython
%PY% ask_manuals.py --helper %*
goto :done

:nopython
echo  Python is not installed on this PC, or not on its PATH.
echo  Install it from python.org (tick "Add python.exe to PATH"), then try again.

:done
echo.
echo  The helper has stopped.
pause
