@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动本地预览，地址：http://localhost:8080
echo 关闭此窗口即可停止服务。
start "" cmd /c "timeout /t 1 /nobreak >nul & start "" http://localhost:8080"
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server 8080
) else (
  python -m http.server 8080
)
pause
