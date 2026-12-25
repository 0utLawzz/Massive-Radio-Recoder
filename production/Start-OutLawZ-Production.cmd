@echo off
cd /d "%~dp0.."
where node >nul 2>nul || (echo Node.js is required. & pause & exit /b 1)
where ffmpeg >nul 2>nul || (echo FFmpeg is required and must be on PATH. & pause & exit /b 1)
where ffprobe >nul 2>nul || (echo FFprobe is required and must be on PATH. & pause & exit /b 1)
set OUTLAWZ_OPEN=1
node production\worker.mjs
pause
