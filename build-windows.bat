@echo off
title Build Clawd Desktop Pet v1.4 (.exe / .msi)
set CARGO_BUILD_JOBS=4

echo ==================================================
echo   CLAWD DESKTOP PET v1.4 - WINDOWS BUILDER
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Chua cai Node.js! Tai tai https://nodejs.org/
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Chua cai Rust/Cargo! Tai tai https://rustup.rs/
    pause
    exit /b 1
)

rustup show active-toolchain | findstr /i "msvc" >nul
if errorlevel 1 (
    echo [CANH BAO] Rust dang khong dung toolchain MSVC!
    echo Hay chay lenh sau trong PowerShell roi thu lai:
    echo   rustup toolchain install stable-x86_64-pc-windows-msvc
    echo   rustup default stable-x86_64-pc-windows-msvc
    pause
    exit /b 1
)

echo [1/3] Chay Rust unit tests (Physics + WASAPI Audio + Workspace Tools + Stockfish)...
cd src-tauri
cargo test
if errorlevel 1 (
    echo [ERROR] Unit test that bai!
    pause
    exit /b 1
)
cd ..

echo [2/3] Cai dat npm dependencies...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install that bai!
    pause
    exit /b 1
)

echo [3/3] Build ung dung Windows (.exe / .msi / NSIS)...
call npm run tauri build
if errorlevel 1 (
    echo [ERROR] Build that bai!
    pause
    exit /b 1
)

echo.
echo [DONE] Build v1.4 thanh cong!
explorer "src-tauri\target\release\bundle"
pause
