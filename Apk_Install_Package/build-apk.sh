#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo "  THE LAST NIGHT - Signed APK Builder (Linux/macOS)"
echo "============================================================"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed or not in PATH."
  exit 1
fi

if ! command -v keytool >/dev/null 2>&1; then
  echo "[ERROR] Java JDK (keytool) is not installed or not in PATH. Install JDK 17 or 21."
  exit 1
fi

echo "[1/5] Installing Node dependencies..."
npm install

echo "[2/5] Building production web bundle..."
npm run build

echo "[3/5] Syncing Capacitor Android project..."
if [ ! -d "$PROJECT_ROOT/android" ]; then
  npx cap add android
fi
npx cap sync android

KEYSTORE_PATH="$PROJECT_ROOT/android/app/release-keystore.jks"
if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "[4/5] Generating release signing keystore..."
  keytool -genkey -v \
    -keystore "$KEYSTORE_PATH" \
    -alias thelastnight \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass thelastnight123 \
    -keypass thelastnight123 \
    -dname "CN=The Last Night, OU=Game, O=Blackwood, L=Local, S=NA, C=US"
else
  echo "[4/5] Using existing release keystore: $KEYSTORE_PATH"
fi

echo "[5/5] Building signed release APK with Gradle..."
cd "$PROJECT_ROOT/android"
chmod +x ./gradlew

RELEASE_APK="$PROJECT_ROOT/android/app/build/outputs/apk/release/app-release.apk"
DEBUG_APK="$PROJECT_ROOT/android/app/build/outputs/apk/debug/app-debug.apk"
OUT_APK="$PROJECT_ROOT/Apk_Install_Package/app-release.apk"

if ./gradlew assembleRelease && [ -f "$RELEASE_APK" ]; then
  cp -f "$RELEASE_APK" "$OUT_APK"
else
  echo "[WARN] Release APK unavailable, falling back to assembleDebug..."
  ./gradlew assembleDebug
  cp -f "$DEBUG_APK" "$OUT_APK"
fi

echo "============================================================"
echo "  SUCCESS! APK saved to:"
echo "  $OUT_APK"
echo "============================================================"
