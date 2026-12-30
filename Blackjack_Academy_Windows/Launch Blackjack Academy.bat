@echo off
setlocal
set "APP=%~dp0Blackjack_Academy_Animated.html"
set "APP_URL=file:///%APP:\=/%"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="%APP_URL%" --window-size=1280,900
) else (
  start "" "%APP%"
)
endlocal
