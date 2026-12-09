@echo off
title Clawd Desktop Pet v1.4 - Dev Mode
set CARGO_BUILD_JOBS=4
call npm install
call npm run tauri dev
pause
