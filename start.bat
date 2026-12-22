@echo off
title Bach to Basics - Launcher

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"
set "PY=%BACKEND%\.venv\Scripts\python.exe"
set "AUDIVERIS_DIR=D:\work\project\audiveris-launcher"

REM ---- 兼容 WorkBuddy 内置 Node：pnpm 常只在其版本目录里，未进系统 PATH ----
set "WB_NODE_DIR="
for /d %%D in ("%USERPROFILE%\.workbuddy\binaries\node\versions\*") do (
  if exist "%%D\pnpm.cmd" set "WB_NODE_DIR=%%D"
)
if defined WB_NODE_DIR set "PATH=%WB_NODE_DIR%;%PATH%"

REM ---- 前置检查：后端虚拟环境 ----
if not exist "%PY%" (
  echo [错误] 未找到后端虚拟环境: %PY%
  echo         请先执行: cd backend, python -m venv .venv, .venv\Scripts\pip install -r requirements.txt
  pause
  exit /b 1
)

REM ---- 前置检查：前端依赖（vite 本体）----
set "VITE_JS=%FRONTEND%\node_modules\vite\bin\vite.js"
if not exist "%VITE_JS%" (
  echo [错误] 前端依赖未安装: %VITE_JS%
  echo         请先在项目根目录执行: pnpm install
  pause
  exit /b 1
)

REM ---- 前端启动命令：有 pnpm 用 pnpm dev；没有则用 node 直跑本地 Vite ----
where pnpm >nul 2>&1
if errorlevel 1 goto use_node
set "FRONTEND_CMD=pnpm dev"
goto frontend_ready

:use_node
where node >nul 2>&1
if errorlevel 1 (
  echo [错误] 未找到 node 与 pnpm，请先安装 Node.js
  pause
  exit /b 1
)
set "FRONTEND_CMD=node "%VITE_JS%" --port 5173"
echo [提示] 未找到 pnpm，改用 node 直接启动本地 Vite

:frontend_ready
REM ---- 注入 Audiveris（PDF -> MusicXML 的 OMR 引擎依赖）----
if exist "%AUDIVERIS_DIR%" (
  set "PATH=%AUDIVERIS_DIR%;%PATH%"
) else (
  echo [警告] 未找到 Audiveris 启动器: %AUDIVERIS_DIR% -- PDF 导入将不可用（MXL/MIDI 不受影响）
)

REM ---- 分别在两个窗口启动，关掉对应窗口即停止该服务 ----
echo [启动] 后端 FastAPI  -^> http://localhost:8000
start "BtB-Backend" /D "%BACKEND%" cmd /k ""%PY%" -m uvicorn main:app --reload --port 8000"

echo [启动] 前端 Vite      -^> http://localhost:5173
start "BtB-Frontend" /D "%FRONTEND%" cmd /k "%FRONTEND_CMD%"

echo [就绪] 浏览器打开 http://localhost:5173
echo         关闭 "BtB-Backend" / "BtB-Frontend" 窗口即可停止对应服务
timeout /t 3 >nul
