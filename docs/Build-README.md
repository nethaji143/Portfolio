# Portfolio 0.5.0 build guide

Build the Spring Boot service and its bundled browser UI from this repository, or build the checked-in Flutter client for web, Android, iOS, macOS and Windows (with an optional Linux desktop runner). Use [Deployment-README.md](Deployment-README.md) to deploy the API and PostgreSQL before testing client sign-in. Follow [Development-Standards.md](Development-Standards.md) and [Feature-Development-Guide.md](Feature-Development-Guide.md) for changes.

## Choose your starting machine

Both workflows cover the same deliverables. Choose a starting machine for your daily work, then run each command on the build host listed below.

| Output | Starting on a Mac | Starting on Linux | Artifact |
| --- | --- | --- | --- |
| macOS desktop | Build on the Mac | Send source to your Mac and build there | `.app` bundle |
| iPhone | Build and sign on the Mac with Xcode | Send source to your Mac and build and sign there | `.ipa` and `.xcarchive` |
| Android | Build on the Mac with Android SDK | Build on Linux with Android SDK | `.apk` and optional `.aab` |
| Windows desktop | Build on a Windows PC, Windows VM, or hosted Windows runner | Same Windows build hosts | EXE with DLLs and data directory (or Store MSIX) |
| Web | Build on the Mac with Maven or Docker | Build on Linux with Maven or Docker | Spring Boot JAR or Docker image serving the installable PWA |

### Workflow A — start on macOS

1. **Set up the Mac.** Use the Apple Silicon Flutter SDK (CI reference 3.50.4; minimum `>=3.47.0`), full Xcode, Android Studio and Android SDK, and either Java 17 plus Maven or Docker Desktop for the backend. Launch Xcode once, select its developer tools and check your toolchains.
   ```bash
   xcodebuild -version
   xcode-select -p
   flutter doctor -v
   ```
   Follow the [iOS tooling checklist](https://docs.flutter.dev/platform-integration/ios/setup) and [Android tooling checklist](https://docs.flutter.dev/platform-integration/android/setup) for missing components.
2. **Web.** From the repository root, run the [API and web build](#1-build-the-api-and-browser-ui). Use [Web deployment](#web-app-build-deployment-and-installation) to check HTTPS and browser installation.
3. **Prepare native targets.** The Android, iOS, macOS, Windows and web runners are committed under `flutter/`. From `flutter/`, run `flutter pub get` and `flutter analyze` as described in the [Flutter setup](#2-prepare-flutter-on-each-build-host); keep existing runners unless intentionally updating platform scaffolding.
4. **macOS and iPhone.** Follow [macOS APP](#6-macos-app) and [iPhone IPA](#4-iphone-ipa-on-macos). Check the test device's installed iOS version against the Runner deployment target, connect for a signed device test, then choose the distribution export.
5. **Android.** Follow [Android APK and AAB](#3-android-apk-and-aab) on the Mac.
6. **Windows.** Transfer the same source to a Windows host and follow [Windows EXE](#5-windows-exe). Use an x64 Windows PC or hosted x64 Windows runner for x64 distribution; verify any VM output architecture.

### Workflow B — start on Linux

1. **Set up Linux.** Install Flutter for your CPU architecture, Android Studio and Android SDK, and either Java 17 plus Maven or Docker Engine with the Compose plugin. Run `flutter doctor -v` and complete the Android tooling checks.
2. **Web.** From the repository root, run the [API and web build](#1-build-the-api-and-browser-ui) and [web deployment checks](#web-app-build-deployment-and-installation).
3. **Android.** From `flutter/`, the Android runner is committed; run `flutter pub get`, then follow [Android APK and AAB](#3-android-apk-and-aab). Keep the same application ID and signing key as Mac builds when updating an existing installation.
4. **macOS and iPhone.** Use a Mac as the Apple build host; copy the same source via private transfer, run the tooling/preparation steps from Workflow A, build and sign there, and keep signing credentials on the authorized build host.
5. **Windows.** Transfer the same source to a Windows PC/VM or authorized Windows CI runner and follow [Windows EXE](#5-windows-exe).

The [Linux desktop bundle](#7-linux-desktop) is an optional additional output built on Linux.

## 1. Build the API and browser UI

From the repository root:

```bash
java -version
mvn -version
mvn -f backend/pom.xml clean verify
ls -lh backend/target/portfolio-0.5.0.jar
jar tf backend/target/portfolio-0.5.0.jar | grep -E 'BOOT-INF/classes/(static/index.html|schema.sql)'
```

The JAR filename follows the Maven POM version (`0.5.0`). The web UI ships inside this JAR. For a local run outside Docker, with PostgreSQL provisioned and the required password/bootstrap variables already set:

```bash
export SPRING_DATASOURCE_URL='jdbc:postgresql://127.0.0.1:5432/portfolio'
java -jar backend/target/portfolio-0.5.0.jar
```

The database and role both default to `portfolio`. Supply `POSTGRES_PASSWORD` and, for an empty database, `PORTFOLIO_ADMIN_PASSWORD` in the process environment. For the VM deployment image, run `bash scripts/run.sh` or `docker compose build --pull --no-cache app` after preparing `.env` as described in the deployment guide. The Dockerfile builds the JAR using Maven and packages it with a Java 17 runtime on Ubuntu 24.04 LTS (`eclipse-temurin:17-jre-noble`). Runtime OS packages are updated while building; minimum known fixed package versions are checked. See [CI-README.md](CI-README.md) and [Security.md](Security.md) for the scan gate.

## Web app build, deployment and installation

The web app uses the unified Life-style HTML, CSS and JavaScript in `backend/src/main/resources/static/` (`index.html`, `life.css`, `life-core.js`, `life-views.js`, `portfolio-views.js`, `study-views.js`, `vault.js`, `life-app.js`, `install.js`, `life.html` redirect, PWA manifest/worker/icons). Maven and the Docker build include these files. Build and redeploy using the same Compose project and PostgreSQL volume. See [Deployment-README.md](Deployment-README.md) for VM and HTTPS setup. From the repository root of the running deployment:

```bash
docker compose build --pull --no-cache app
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:8080/portfolio.webmanifest
curl -fsS http://127.0.0.1:8080/portfolio-worker.js -o /dev/null
```

On a client connected to the private network or VPN, open the VM's trusted HTTPS URL in a normal browser window. Localhost also works for development.

| Device | Install steps |
| --- | --- |
| iPhone | In Safari, tap **Share → Add to Home Screen**, then tap **Add**. Enable **Open as Web App** if that switch is shown. |
| Android | In Chrome, tap **Install Portfolio** when shown, or use the browser menu's **Install app** or **Add to Home screen**. |
| Windows, Linux, macOS | In a supporting Chrome or Edge version, use the address bar install control, the browser menu, or the in-page button. Safari on macOS Sonoma or later also offers **File → Add to Dock**. |

Menu wording and standalone installation depend on the browser. The same HTTPS URL serves the full browser app if you choose a tab. Open the installed app, sign in, and verify that Notes and portfolio records load from the same account. The installed app may ask you to sign in separately from a browser tab. `/life.html` redirects to `/#today` for old bookmarks.

Use browser DevTools to check the manifest and service-worker registration. Verify that opening the installed app without the VM connection shows the retry page once the worker controls the app. The web app requires a reachable backend to read or change records. The service worker does not cache pages, API responses or credentials. See [MDN web app installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

## 2. Prepare Flutter on each build host

The repository includes generated runners under `flutter/android`, `flutter/ios`, `flutter/macos`, `flutter/windows` and `flutter/web`, together with `.metadata` and `pubspec.lock`. The Flutter package name is `family_portfolio`, organisation `com.family.portfolio`, version `0.5.0+6`, and visible app labels/titles are `Portfolio`. Signing keys, keystores, provisioning profiles and store metadata are intentionally not committed.

Install Flutter 3.50.4 (the CI reference SDK), or a compatible stable Flutter version `>=3.47.0`, and the platform tools below. From `flutter/` in the repository root, install dependencies, analyse, test and build the targets supported by the current host:

```bash
flutter --version
flutter doctor -v
flutter pub get
flutter analyze
flutter test
flutter build web --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
```

Do not regenerate committed runners unless intentionally updating platform scaffolding or adding an uncommitted target. The optional Linux desktop runner is not committed; on Linux you may add it with `flutter create --platforms=linux --org com.yourorganisation .` in `flutter/`, then verify existing app files and other runners remain intact and review the generated files before committing. The committed Flutter project covers `flutter/lib/main.dart`, feature-first modules under `flutter/lib/`, `pubspec.yaml`, `pubspec.lock`, `test/app_test.dart` and the five platform runners above. See [Testing.md](Testing.md) for which platform builds were actually executed in the current workspace.

Replace `https://portfolio.example.net` in the commands below with the VM's trusted HTTPS hostname. The build value seeds the sign-in screen; the endpoint can also be edited there. Keep credentials and signing secrets out of build arguments. For release updates, increment the build number in `pubspec.yaml` and keep application IDs and signing identities consistent.

## 3. Android APK and AAB

1. Install Android Studio, the Android SDK Platform and command-line tools, platform-tools, and the JDK required by the generated Gradle wrapper. Run `flutter doctor --android-licenses` and `flutter doctor -v`.
2. The committed `android/app/src/main/AndroidManifest.xml` already declares the internet permission directly under `<manifest>`, outside `<application>`:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   ```
   Keep it when updating the manifest.
3. Set the production application ID in the generated app Gradle configuration. Generate or reuse the keystore, define local `android/key.properties`, configure release signing, and keep the keystore/properties private. For Play, use Play App Signing and sign the AAB with the upload key. [Flutter Android signing and release](https://docs.flutter.dev/deployment/android)
4. Build and test:
   ```bash
   flutter build apk --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   adb install -r build/app/outputs/flutter-apk/app-release.apk
   flutter build appbundle --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```
   The AAB is in `build/app/outputs/bundle/release/`. Use a Play internal test track to test distribution. For APK updates reuse the signing key and verify with `apksigner verify --print-certs`.

## 4. iPhone IPA on macOS

1. Install Xcode and its iOS platform tools. Run `xcodebuild -version`, `flutter doctor -v`, and `flutter devices`. Pair and trust the iPhone in Xcode. Enable Developer Mode if required for a development build. Check the device iOS version against the Runner deployment target and selected Flutter/Xcode toolchain.
2. Open `ios/Runner.xcworkspace`. Under **Runner → Signing & Capabilities**, set a unique Bundle Identifier, select the Apple development team, and configure signing/provisioning.
3. For a connected device test:
   ```bash
   flutter run -d YOUR_DEVICE_ID --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```
4. For TestFlight/App Store distribution, use an Apple Developer Program team, register the Bundle ID, create the App Store Connect record, and build:
   ```bash
   flutter build ipa --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```
   Review `build/ios/archive/` and `build/ios/ipa/`, upload through Xcode Organizer or Transporter and test through TestFlight. [Flutter iOS release](https://docs.flutter.dev/deployment/ios)

## 5. Windows EXE

Use an x64 Windows PC, VM or runner with Visual Studio's **Desktop development with C++** workload, the Windows SDK and Flutter on PATH. Run `flutter doctor -v`. From the repository root in PowerShell:

```powershell
.\scripts\build-windows.ps1 -PortfolioUrl 'https://portfolio.example.net'
```

Replace the example URL with the Portfolio server's HTTPS URL. The script requires the committed Windows runner, builds one release, checks the executable/runtime files, and writes a ZIP under `dist/windows-x64-*/`. Extract the whole ZIP before running `family_portfolio.exe`; keep DLLs and the `data` directory beside the EXE. Install the supported x64 Microsoft Visual C++ Redistributable on the target if needed. This ZIP is a portable distribution; an installer EXE or MSI would be separately packaged.

### Package the same build for Microsoft Store

1. In Partner Center, create/open the Portfolio listing. Copy its **Package Identity Name**, **Publisher**, and **Publisher Display Name** exactly. Choose an increasing four-part Store package version with final component zero.
2. On the Windows build host:
   ```powershell
   .\scripts\build-windows.ps1 `
     -PortfolioUrl 'https://portfolio.example.net' `
     -StoreIdentityName 'YOUR.PACKAGE.IDENTITY' `
     -StorePublisher 'CN=YOUR-PUBLISHER-ID' `
     -StorePublisherDisplayName 'Your publisher display name' `
     -StoreVersion '0.5.0.0'
   ```
   Replace the example identity/version with values for your listing. The script produces the direct ZIP and `Portfolio-Store-x64.msix` from the same compiled release. MSIX mode adds the pinned `msix:3.18.0` packaging dependency to the local Flutter project. It packages the release without recompiling.
3. The MSIX is an unsigned submission artifact. Upload it through Partner Center, complete Store listing/privacy disclosures/certification checks, and test through the Store before releasing. The script creates local files and does not upload them.
4. Test direct and Store distributions on the same private network/VPN with the same Portfolio account.

[Microsoft Store distribution options](https://learn.microsoft.com/en-us/windows/apps/distribute-through-store/how-to-distribute-your-win32-app-through-microsoft-store) · [Flutter Windows distribution](https://docs.flutter.dev/deployment/windows) · [MSIX packaging flags](https://pub.dev/packages/msix)

## 6. macOS APP

1. On macOS install Xcode, use the committed macOS runner, and check `flutter doctor -v`. Both `macos/Runner/DebugProfile.entitlements` and `macos/Runner/Release.entitlements` already include the network client entitlement required for API access; retain it when changing signing:
   ```xml
   <key>com.apple.security.network.client</key>
   <true/>
   ```
2. Set the production identifier and signing team in the Runner target. Build and open:
   ```bash
   flutter build macos --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   open build/macos/Build/Products/Release/*.app
   ```
3. For sharing outside the Mac App Store, sign with Developer ID, notarize and staple. For Mac App Store distribution, archive/upload through Xcode with the correct team and profile. [Flutter macOS release](https://docs.flutter.dev/deployment/macos)

## 7. Linux desktop

On Ubuntu install Flutter Linux desktop prerequisites (adjust for your distribution per the [Flutter Linux setup guide](https://docs.flutter.dev/platform-integration/linux/setup)):

```bash
sudo apt-get update
sudo apt-get install clang cmake ninja-build pkg-config libgtk-3-dev libstdc++-12-dev
```

After generating the Linux runner and checking `flutter doctor -v`:

```bash
flutter build linux --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
find build/linux -type d -name bundle
```

Run the executable from the resulting release bundle and keep sibling libraries/assets together when copying. Verify on the target Linux architecture and distribution. [Flutter Linux release](https://docs.flutter.dev/deployment/linux)

## Release verification

- Check package version, app identifier, target architecture and signing on the receiving device/OS.
- Launch a clean installation, connect over trusted HTTPS, sign in to the test deployment, create a portfolio record and a note, then confirm the note reappears after relaunch and is private to its owner.
- Verify upgrade of a prior installation where applicable with consistent identifiers/signing.
- Archive source revision, Flutter version, platform SDK versions, exact build command and output checksum. Keep private signing keys separate.
- Native platform packages and signed binaries are not all built or tested in this workspace; record actual results in [Testing.md](Testing.md).
