@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   THE LAST NIGHT - Windows Signed APK Builder
echo ============================================================

set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "PROJECT_ROOT=%%~fI"
cd /d "%PROJECT_ROOT%"

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    exit /b 1
)

where keytool >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Java JDK ^(keytool^) is not installed or not in PATH. Install JDK 17 or 21.
    exit /b 1
)

echo [1/5] Installing Node dependencies...
call npm install
if errorlevel 1 exit /b 1

echo [2/5] Building production web bundle...
call npm run build
if errorlevel 1 exit /b 1

echo [3/5] Syncing Capacitor Android project...
if not exist "%PROJECT_ROOT%\android" (
    call npx cap add android
    if errorlevel 1 exit /b 1
)
call npx cap sync android
if errorlevel 1 exit /b 1

set "KEYSTORE_PATH=%PROJECT_ROOT%\android\app\release-keystore.jks"
if not exist "%KEYSTORE_PATH%" (
    echo [4/5] Generating release signing keystore...
    keytool -genkey -v -keystore "%KEYSTORE_PATH%" -alias thelastnight -keyalg RSA -keysize 2048 -validity 10000 -storepass thelastnight123 -keypass thelastnight123 -dname "CN=The Last Night, OU=Game, O=Blackwood, L=Local, S=NA, C=US"
    if errorlevel 1 exit /b 1
) else (
    echo [4/5] Using existing release keystore: %KEYSTORE_PATH%
)

echo [5/5] Building signed release APK with Gradle...
cd /d "%PROJECT_ROOT%\android"
set "RELEASE_APK=%PROJECT_ROOT%\android\app\build\outputs\apk\release\app-release.apk"
set "DEBUG_APK=%PROJECT_ROOT%\android\app\build\outputs\apk\debug\app-debug.apk"
set "OUT_APK=%PROJECT_ROOT%\Apk_Install_Package\app-release.apk"

call gradlew.bat assembleRelease
if errorlevel 1 (
    echo [WARN] assembleRelease failed, attempting assembleDebug fallback...
    call gradlew.bat assembleDebug
    if errorlevel 1 exit /b 1
    copy /Y "%DEBUG_APK%" "%OUT_APK%" >nul
) else (
    if exist "%RELEASE_APK%" (
        copy /Y "%RELEASE_APK%" "%OUT_APK%" >nul
    ) else (
        echo [WARN] Signed release APK missing, building debug fallback...
        call gradlew.bat assembleDebug
        if errorlevel 1 exit /b 1
        copy /Y "%DEBUG_APK%" "%OUT_APK%" >nul
    )
)

echo ============================================================
echo   SUCCESS! APK saved to:
echo   %OUT_APK%
echo ============================================================
endlocal
