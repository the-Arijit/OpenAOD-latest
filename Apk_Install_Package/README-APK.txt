THE LAST NIGHT — ANDROID APK BUILD & INSTALL PACKAGE
=====================================================

The Android Capacitor project (`android/` and `capacitor.config.json`) and
compiled web assets (`dist/`) are pre-configured and synced. Because the
cloud coding container has no Java JDK or Android SDK installed, choose
either Option A (cloud build on GitHub, no Android Studio needed) or Option B
(one-click local build on your PC).

----------------------------------------------------------------------
OPTION A: Cloud Build via GitHub Actions (No Android Studio Required)
----------------------------------------------------------------------
1. Upload/push this project folder to a GitHub repository.
2. Configure GitHub Secrets (Repository Settings -> Secrets and variables -> Actions):
   - `RELEASE_KEYSTORE_BASE64`: Base64 encoded `.jks` keystore file (optional)
   - `KEYSTORE_PASSWORD`: Keystore password
   - `KEY_ALIAS`: Key alias
   - `KEY_PASSWORD`: Key password
3. Open the repository on GitHub and click the "Actions" tab.
4. Select the "Build Signed Android APK" workflow and click "Run workflow".
5. When finished, download the "TheLastNight-Signed-APK" artifact zip,
   extract `app-release.apk`, and install it on your Android device.

----------------------------------------------------------------------
OPTION B: One-Click Local Build on Your PC
----------------------------------------------------------------------
Prerequisites: Node.js 20+, Java JDK 17 or 21, and Android SDK (or Android
Studio with SDK Platform 35 installed).

Windows:
  Double-click or run in Command Prompt:
    Apk_Install_Package\build-apk.bat

Linux / macOS:
  chmod +x Apk_Install_Package/build-apk.sh
  ./Apk_Install_Package/build-apk.sh

The script automatically installs dependencies, builds `dist/`, syncs
`android/`, creates a release signing keystore (`android/app/release-keystore.jks`)
if one does not exist, compiles the signed APK, and places it at:
  Apk_Install_Package/app-release.apk

