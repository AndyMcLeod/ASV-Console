@echo off
setlocal
title Helper - measure the model

REM Scores the model on the question set: each question in questions\ask_manuals_eval.json that
REM reaches the model is answered, and every summary is checked against the manuals. It prints
REM how many passed every check the first time, and how long each took.
REM
REM It takes a while - about 30 model answers, from seconds to a minute or two each - so leave it
REM running. It writes measure_results.txt (what is on the screen) and measure_results.json
REM (every summary, refused ones too). Bring both back to the PC with the console.

cd /d "%~dp0"
where python >nul 2>&1 && (set PY=python) || (set PY=py)
where %PY% >nul 2>&1 || goto :nopython
powershell -NoProfile -ExecutionPolicy Bypass -Command "& '%PY%' -u ask_manuals.py --helper --eval questions\ask_manuals_eval.json --answers --save measure_results.json | Tee-Object -FilePath measure_results.txt"
goto :done

:nopython
echo  Python is not installed on this PC, or not on its PATH.
echo  Install it from python.org (tick "Add python.exe to PATH"), then try again.

:done
echo.
pause
