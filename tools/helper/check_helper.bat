@echo off
setlocal
title Helper - check

REM Checks everything the helper's settings name: Python, the model, the folder of manuals, the
REM applications. Then it asks one question, which goes to the model and takes up to a minute or two.
REM Each line says ok, FAIL (to put right) or -- (worth knowing, not wrong).

cd /d "%~dp0"
where python >nul 2>&1 && (set PY=python) || (set PY=py)
where %PY% >nul 2>&1 || goto :nopython
%PY% ask_manuals.py --helper --check "What does Return-to-Home do?"
goto :done

:nopython
echo  Python is not installed on this PC, or not on its PATH.
echo  Install it from python.org (tick "Add python.exe to PATH"), then try again.

:done
echo.
pause
