@echo off
rem Opens the team's window. Everything else happens in the browser.
if not exist "%~dp0files\plugins\team-sync\dist\panel.mjs" (
  start "" powershell -NoProfile -WindowStyle Hidden -Command "Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show([regex]::Unescape('\u05e6\u05e8\u05d9\u05da \u05e7\u05d5\u05d3\u05dd \u05dc\u05d7\u05dc\u05e5 \u05d0\u05ea \u05d4\u05ea\u05d9\u05e7\u05d9\u05d9\u05d4: \u05dc\u05d7\u05d9\u05e6\u05d4 \u05d9\u05de\u05e0\u05d9\u05ea \u05e2\u05dc \u05d4\u05e7\u05d5\u05d1\u05e5 \u05d5\u05d1\u05d7\u05d9\u05e8\u05d4 \u05d1\u05d7\u05d9\u05dc\u05d5\u05e5 \u05d4\u05db\u05dc.'))"
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=19)?0:1)" >nul 2>nul
if errorlevel 1 (
  start "" "%~dp0files\missing-node.html"
  exit /b 1
)
node "%~dp0files\plugins\team-sync\dist\panel.mjs"
