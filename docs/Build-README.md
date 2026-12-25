# Portfolio v0.3 build guide

Build from the extracted `Portfolio-v0.3.1.zip`. The archive contains the
Spring Boot service, its browser UI, and Flutter source. The Flutter platform
projects must be generated before building. Use [Deployment-README.md](Deployment-README.md)
to deploy the API and PostgreSQL before testing client sign-in.

## Choose your starting machine

Both workflows cover the same five deliverables. Choose a starting machine for
your daily work, then run each command on the build host listed below.

| Output | Starting on your MacBook Air M5 | Starting on Linux | Artifact |
| --- | --- | --- | --- |
| macOS desktop | Build on the Mac | Send source to your Mac and build there | `.app` bundle |
| iPhone | Build and sign on the Mac with Xcode | Send source to your Mac and build and sign there | `.ipa` and `.xcarchive` |
| Android | Build on the Mac with Android SDK | Build on Linux with Android SDK | `.apk` and optional `.aab` |
| Windows desktop | Build on a Windows PC, Windows VM, or hosted Windows runner | Same Windows build hosts | EXE with DLLs and data directory |
| Web | Build on the Mac with Maven or Docker | Build on Linux with Maven or Docker | Spring Boot JAR or Docker image serving the installable PWA |

### Workflow A — start on macOS

1. **Set up the Mac.** Use the Apple Silicon Flutter SDK, full Xcode, Android
   Studio and Android SDK, and either Java 17 plus Maven or Docker Desktop for
   the backend. Launch Xcode once, select its developer tools and check your
   toolchains.

   ```bash
   xcodebuild -version
   xcode-select -p
   flutter doctor -v
   ```

   Follow the [iOS tooling checklist](https://docs.flutter.dev/platform-integration/ios/setup)
   and [Android tooling checklist](https://docs.flutter.dev/platform-integration/android/setup)
   for any missing components reported by Flutter. Install the applicable iOS
   platform support in Xcode and CocoaPods if your generated project or plugins
   require it.
2. **Web.** From `Portfolio/`, run the [API and web build](#1-build-the-api-and-browser-ui).
   Use [Web deployment](#web-app-build-deployment-and-installation) to check
   the HTTPS deployment and browser install. For a Linux production VM, build
   the Docker image on the VM or publish one for the VM's architecture. An
   Apple Silicon build can otherwise produce an ARM64 image by default.
3. **Prepare native targets.** Run the [Flutter setup](#2-prepare-flutter-on-each-build-host)
   with `--platforms=android,ios,macos` from `Portfolio/flutter/`.
4. **macOS and iPhone.** Follow [macOS APP](#6-macos-app) and [iPhone IPA](#4-iphone-ipa-on-macos).
   For your iPhone XR, check its installed iOS version against the Runner
   deployment target, connect it for a signed device test, and then choose
   the correct distribution export.
5. **Android.** Follow [Android APK and AAB](#3-android-apk-and-aab) on the Mac.
6. **Windows.** Transfer the same source to a Windows host and follow
   [Windows EXE](#5-windows-exe). An x64 Windows PC or hosted x64 Windows
   runner is the straightforward choice for x64 distribution. If you use
   a Windows VM on the M5, confirm the toolchain and output architecture
   against the intended Windows machines.

### Workflow B — start on Linux

1. **Set up Linux.** Install Flutter for your CPU architecture, Android Studio
   and Android SDK, and either Java 17 plus Maven or Docker Engine with the
   Compose plugin. Run `flutter doctor -v` and complete the Android tooling
   checks. A graphical Linux session or connected Android device is useful for
   testing. The JAR and Docker build can run on a headless Linux host.
2. **Web.** From `Portfolio/`, run the [API and web build](#1-build-the-api-and-browser-ui)
   and the [web deployment checks](#web-app-build-deployment-and-installation).
3. **Android.** From `Portfolio/flutter/`, generate the Android runner
   (`flutter create --platforms=android --org com.yourorganisation .`), run
   `flutter pub get`, then follow [Android APK and AAB](#3-android-apk-and-aab).
   Use the same application ID and the same signing key as your Mac build
   when producing an update for the same installation.
4. **macOS and iPhone.** Use your Mac as the Apple build host. Copy the same
   source ZIP to the Mac via a private file transfer, or download it to the
   Mac from your saved files. For SSH transfer from Linux, enable Remote Login
   on the Mac for your own account and use the normal private-network SSH
   authentication.

   ```bash
   scp Portfolio-v0.3.1.zip your-mac-user@your-mac-host:~/
   ```

   On the Mac, extract that copy to a fresh directory. Run the Apple tooling
   and Flutter preparation steps from Workflow A, then build the APP and
   signed IPA on the Mac. Use the Mac desktop session for Xcode signing,
   device pairing and provisioning. Copy the exported artifacts back to
   Linux if you want a central output folder. Keep signing credentials on
   the authorised build host.
5. **Windows.** Transfer the same source ZIP to a Windows PC or VM, or make
   it available to a Windows CI runner through the authorised repository.
   Run [Windows EXE](#5-windows-exe) on that host. Download the full release
   directory as a ZIP for distribution.

The [Linux desktop bundle](#7-linux-desktop) is an optional additional output.
It builds on Linux, including an architecture-matched Linux VM if your workflow
starts on the Mac.

## 1. Build the API and browser UI

From `Portfolio/`:

```bash
java -version
mvn -version
mvn -f backend/pom.xml clean verify
ls -lh backend/target/portfolio-0.3.1.jar
jar tf backend/target/portfolio-0.3.1.jar | grep -E 'BOOT-INF/classes/(static/index.html|schema.sql)'
```

The JAR filename follows the current Maven POM version. The source release is
v0.3. The web UI ships inside this JAR. For a local run outside Docker, with
PostgreSQL provisioned and the required password and bootstrap variables already set:

```bash
export SPRING_DATASOURCE_URL='jdbc:postgresql://127.0.0.1:5432/portfolio'
java -jar backend/target/portfolio-0.3.1.jar
```

The database and role both default to `portfolio`. Supply `POSTGRES_PASSWORD`
and, for an empty database, `PORTFOLIO_ADMIN_PASSWORD` in the process environment.
For the VM deployment image, run `docker compose build --pull --no-cache app` from `Portfolio/`
after preparing `.env` as described in the deployment guide. The Dockerfile
builds the JAR using Maven and packages it with a Java 17 runtime on Ubuntu 24.04 LTS. Runtime OS
packages are updated while building; minimum known fixed package versions
are checked. See [CI-README.md](CI-README.md) for the scan results and gate.

## Web app build, deployment and installation

The web app uses the HTML, CSS and JavaScript in
`backend/src/main/resources/static/`. Maven and the Docker build above include
these files. Build and redeploy using the same Compose project and PostgreSQL
volume. See [Deployment-README.md](Deployment-README.md) for the VM and HTTPS
setup. From the `Portfolio/` directory of the running deployment:

```bash
docker compose build --pull --no-cache app
docker compose up -d app
docker compose ps
curl -fsS http://127.0.0.1:8080/portfolio.webmanifest
curl -fsS http://127.0.0.1:8080/portfolio-worker.js -o /dev/null
```

On a client connected to the private network or VPN, open the VM's trusted
HTTPS URL in a normal browser window. Localhost also works for development.

| Device | Install steps |
| --- | --- |
| iPhone | In Safari, tap **Share → Add to Home Screen**, then tap **Add**. Enable **Open as Web App** if that switch is shown. |
| Android | In Chrome, tap **Install Portfolio** when shown, or use the browser menu's **Install app** or **Add to Home screen**. |
| Windows, Linux, macOS | In a supporting Chrome or Edge version, use the address bar install control, the browser menu, or the in-page button. Safari on macOS Sonoma or later also offers **File → Add to Dock**. |

Menu wording and standalone installation depend on the browser. The same
HTTPS URL serves the full browser app if you choose to use a tab. Open the
installed app from its icon, sign in, and verify that Notes and portfolio
records load from the same account. The installed app may ask you to sign in
separately from a browser tab.

Use browser DevTools to check the manifest and service-worker registration.
Verify that opening the installed app without the VM connection shows the
retry page once the worker controls the app. The web app requires a reachable
backend to read or change Notes and portfolio records. The service worker
does not cache pages, API responses, or credentials.
[MDN web app installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)

## 2. Prepare Flutter on each build host

Install Flutter 3.50.4 (the CI reference SDK), or a compatible stable Flutter version >=3.47.0, and the platform tools below. From `Portfolio/flutter/`,
generate only the targets you need. For example, on the Mac:

```bash
flutter --version
flutter doctor -v
flutter create --platforms=android,ios,macos --org com.yourorganisation .
flutter pub get
flutter analyze
```

Use a reverse-DNS organisation identifier you control. On Windows use
`--platforms=windows` or `--platforms=android,windows`. On Linux use
`--platforms=linux` or `--platforms=android,linux`. For the five-output Linux workflow, Android alone is sufficient on Linux. Run generation on an
untouched source copy, without `--overwrite`, and verify `lib/main.dart` and
`pubspec.yaml` remain the supplied app files. Retain the generated platform
directories and resolved `pubspec.lock` after signing configuration.

Replace `https://portfolio.example.net` in the commands below with the VM's
trusted HTTPS hostname. The build value seeds the sign-in screen. The endpoint
can also be edited on that screen. Keep credentials and signing secrets out of
build arguments. For release updates, increment the build number in
`pubspec.yaml` and keep application IDs and signing identities consistent.

## 3. Android APK and AAB

1. Install Android Studio, the Android SDK Platform and command-line tools,
   platform-tools, and the JDK required by the generated Gradle wrapper.
   Run `flutter doctor --android-licenses` and `flutter doctor -v`.
2. In `android/app/src/main/AndroidManifest.xml`, add the internet permission
   directly under `<manifest>`, outside `<application>`:

   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   ```

3. Set the production application ID in the generated app Gradle configuration.
   Use the matching Kotlin DSL or Groovy instructions in the official signing
   guide. Generate or reuse the appropriate keystore, define the local
   `android/key.properties`, configure the release signing configuration, and
   point the release build type at it. Back up the key and keep the keystore and
   properties file private. For Play, configure Play App Signing and sign the
   AAB with the upload key. [Flutter Android signing and release](https://docs.flutter.dev/deployment/android)
4. Build and test:

   ```bash
   flutter build apk --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   adb install -r build/app/outputs/flutter-apk/app-release.apk
   flutter build appbundle --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```

   The AAB is in `build/app/outputs/bundle/release/`. Use a Play internal test
   track to test distribution from the bundle. For APK updates, reuse the
   installed app's signing key. Verify the APK signature with the Android SDK's
   `apksigner verify --print-certs` before distribution.

## 4. iPhone IPA on macOS

1. Install Xcode and its iOS platform tools. Run `xcodebuild -version`,
   `flutter doctor -v`, and `flutter devices`. Pair and trust the iPhone in
   Xcode. Enable Developer Mode if required for a device development build.
   Check the iPhone XR's installed iOS version against the Runner deployment
   target and selected Flutter/Xcode toolchain.
2. Open `ios/Runner.xcworkspace`. Under **Runner → Signing & Capabilities**,
   set a unique Bundle Identifier, select the Apple development team, and
   configure signing and provisioning for the intended distribution.
3. For a directly connected device test, run:

   ```bash
   flutter run -d YOUR_DEVICE_ID --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```

4. For TestFlight or App Store distribution, use an Apple Developer Program
   team, register the Bundle ID, and create the App Store Connect app record.
   Build the signed archive and IPA:

   ```bash
   flutter build ipa --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   ```

   Review `build/ios/archive/` and `build/ios/ipa/`. Upload the signed build
   through Xcode Organizer or Transporter and test through TestFlight. For
   registered-device distribution use the matching Ad Hoc provisioning and
   export method. The iPhone package extension is `.ipa`.
   [Flutter iOS release](https://docs.flutter.dev/deployment/ios)

## 5. Windows EXE

Use an x64 Windows PC, VM or runner with Visual Studio's **Desktop development
with C++** workload, the Windows SDK and Flutter on PATH. Run
`flutter doctor -v` on that host. From the extracted `Portfolio/` directory
in PowerShell, run the release script:

```powershell
.\scripts\build-windows.ps1 -PortfolioUrl 'https://portfolio.example.net'
```

Replace the example URL with the Portfolio server's HTTPS URL. The script
generates the Windows runner if missing, builds one release, checks the
executable and runtime files, and writes `Portfolio-Windows-x64.zip` under
`dist/windows-x64-*/`. Extract the whole ZIP on the test Windows machine before
running `family_portfolio.exe`. Keep the DLLs and `data` directory alongside
the EXE. Install the supported x64 Microsoft Visual C++ Redistributable on the
target if needed. This ZIP is a portable distribution. An installer EXE or
MSI would be a separately packaged artifact.

### Package the same build for Microsoft Store

1. In Partner Center, create or open the Portfolio listing. Copy its **Package
   Identity Name**, **Publisher**, and **Publisher Display Name** exactly. Choose
   an increasing four-part Store package version with final component zero.
2. On the Windows build host, run:

   ```powershell
   .\scripts\build-windows.ps1 `
     -PortfolioUrl 'https://portfolio.example.net' `
     -StoreIdentityName 'YOUR.PACKAGE.IDENTITY' `
     -StorePublisher 'CN=YOUR-PUBLISHER-ID' `
     -StorePublisherDisplayName 'Your publisher display name' `
     -StoreVersion '0.3.1.0'
   ```

   Replace the example identity and version with the values for your listing.
   The script produces the direct ZIP and `Portfolio-Store-x64.msix` from
   the same compiled release. MSIX mode adds the pinned `msix` packaging
   dependency to the local Flutter project. It packages the release without
   recompiling, so both outputs carry the same default API URL.
3. The MSIX is an unsigned submission artifact. Upload it through the listing's
   package submission workflow in Partner Center. Complete the Store
   listing, privacy disclosures and certification checks, and test through the
   Store before releasing. Review listing visibility before publishing a
   household-only app. The script creates local files and does not upload them.
4. Test direct and Store distributions using the same private network or VPN
   and the same Portfolio account. Verify sign-in, Notes, and records.

Microsoft also accepts eligible EXE/MSI installers for Win32 Store listings.
That route requires an installer that meets the Store's package rules. The
direct-download ZIP from this script is intended for manual extraction.
[Microsoft Store distribution options](https://learn.microsoft.com/en-us/windows/apps/distribute-through-store/how-to-distribute-your-win32-app-through-microsoft-store)
· [Flutter Windows distribution](https://docs.flutter.dev/deployment/windows)
· [MSIX packaging flags](https://pub.dev/packages/msix)

## 6. macOS APP

1. On macOS, install Xcode, generate the macOS runner, and check
   `flutter doctor -v`. Add this entitlement inside the `<dict>` in both
   `macos/Runner/DebugProfile.entitlements` and
   `macos/Runner/Release.entitlements` so the sandboxed client can reach the API:

   ```xml
   <key>com.apple.security.network.client</key>
   <true/>
   ```

2. Set the production identifier and signing team in the Runner target.
   Build and open the app:

   ```bash
   flutter build macos --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
   open build/macos/Build/Products/Release/*.app
   ```

3. For sharing outside the Mac App Store, sign with Developer ID, notarise and
   staple the distribution package through Apple's workflow. For Mac App Store
   distribution, archive and upload through Xcode with the correct team and
   store profile. [Flutter macOS release](https://docs.flutter.dev/deployment/macos)

## 7. Linux desktop

On Ubuntu, install the Flutter Linux desktop prerequisites. If your
distribution uses a different C++ development package, follow the
[Flutter Linux setup guide](https://docs.flutter.dev/platform-integration/linux/setup).

```bash
sudo apt-get update
sudo apt-get install clang cmake ninja-build pkg-config libgtk-3-dev libstdc++-12-dev
```

After generating the Linux runner and checking `flutter doctor -v`:

```bash
flutter build linux --release --dart-define=PORTFOLIO_URL=https://portfolio.example.net
find build/linux -type d -name bundle
```

Run the executable from the resulting release bundle and keep its sibling
libraries and assets together when copying it. Verify on the target Linux
architecture and distribution. [Flutter Linux release](https://docs.flutter.dev/deployment/linux)

## Release verification

- Check the package version, app identifier, target architecture, and signing
  on the device or OS that will receive it.
- Launch a clean installation, connect over trusted HTTPS, and sign in to the
  test VM. Create a portfolio record and a note, then check that the note
  reappears after relaunch and is private to its owner.
- Verify upgrade of a prior installation where applicable, using consistent
  identifiers and signing.
- Archive the source revision, Flutter version, platform SDK versions,
  exact build command, and output checksum. Keep private signing keys separate.

These instructions were reviewed against the v0.3 source. Platform packages
and signed binaries have not been built or tested in this workspace.

## v0.3 release candidate verification
The backend build includes Springdoc/POI; use Java 17 JDK, not just a JRE.
Run `mvn clean verify` in backend; Flutter `flutter pub get && flutter analyze` before packaging. Source contains native manual finance/profile screens and legacy features; browser opens advanced Excel, APIs, admin permissions and vault. App store credentials/signing and target native builds not executed in this workspace. See Testing.md. 
