@echo off
rem Abre o deCloud no navegador. Deixe esta janela aberta enquanto usa; feche para desligar.
cd /d "%~dp0.."
where py >nul 2>nul && (py -3 server.py --abrir) || (python server.py --abrir)
pause
