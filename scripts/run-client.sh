#!/usr/bin/env bash
# Build or run the Portfolio Flutter client for web, iOS and Android.
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$ROOT/flutter"

ACTION="run"
TARGET=""
URL="${PORTFOLIO_URL:-}"
DEVICE=""
WEB_PORT="${FLUTTER_WEB_PORT:-8090}"

usage() {
  cat <<'EOF'
Usage:
  bash scripts/run-client.sh <web|ios|android> [options]
  bash scripts/run-client.sh build <web|ios|android|all> [options]
  bash scripts/run-client.sh test

Run or build the Portfolio Flutter client. The backend/web deployment is
started separately with: bash scripts/run.sh

Options:
  --url URL       HTTPS Portfolio server root, without /api.
                  Required for run/build (or set PORTFOLIO_URL).
  --device ID     Flutter device id for run (default: auto-select; for web,
                  defaults to Chrome).
  --port PORT     Web dev-server port for "run web" (default: 8090).
  -h, --help      Show this help.

Examples:
  bash scripts/run-client.sh web --url https://portfolio.example.net
  bash scripts/run-client.sh ios --url https://portfolio.example.net
  bash scripts/run-client.sh android --url https://portfolio.example.net
  bash scripts/run-client.sh build web --url https://portfolio.example.net
  bash scripts/run-client.sh build all --url https://portfolio.example.net
  bash scripts/run-client.sh test

Environment overrides:
  PORTFOLIO_URL       Same as --url
  FLUTTER_WEB_PORT    Same as --port (default 8090)

Build outputs:
  Web      flutter/build/web/
  Android  flutter/build/app/outputs/flutter-apk/app-release.apk
  iOS      flutter/build/ios/iphoneos/Runner.app (unsigned release build;
           physical-device and TestFlight builds require Apple code signing)
EOF
}

die() {
  echo "Error: $*" >&2
  exit 2
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    run|build|test)
      ACTION="$1"
      ;;
    web|ios|android|all)
      TARGET="$1"
      ;;
    --url)
      [ "$#" -ge 2 ] || die "--url requires a value."
      URL="$2"
      shift
      ;;
    --url=*)
      URL="${1#*=}"
      ;;
    --device)
      [ "$#" -ge 2 ] || die "--device requires a value."
      DEVICE="$2"
      shift
      ;;
    --device=*)
      DEVICE="${1#*=}"
      ;;
    --port)
      [ "$#" -ge 2 ] || die "--port requires a value."
      WEB_PORT="$2"
      shift
      ;;
    --port=*)
      WEB_PORT="${1#*=}"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

if [ "$ACTION" = "test" ]; then
  [ -z "$TARGET" ] || die "The test command does not take a platform."
else
  case "$ACTION" in
    run)
      case "$TARGET" in
        web|ios|android) ;;
        "") die "Choose a platform to run: web, ios or android." ;;
        all) die "Use 'build all' to build every platform; choose one platform to run." ;;
      esac
      ;;
    build)
      case "$TARGET" in
        web|ios|android|all) ;;
        "") die "Choose what to build: web, ios, android or all." ;;
      esac
      ;;
  esac

  [ -n "$URL" ] || die "Missing Portfolio server URL. Pass --url https://... or set PORTFOLIO_URL."
  URL="${URL%/}"
  case "$URL" in
    http://*) die "PORTFOLIO_URL must use https:// (for example https://portfolio.example.net)." ;;
    https://*) ;;
    *) die "PORTFOLIO_URL must start with https:// (for example https://portfolio.example.net)." ;;
  esac
  case "$URL" in
    */api|*/api/*) die "Use the server root URL without /api (for example https://portfolio.example.net)." ;;
  esac
  case "$URL" in
    *" "*) die "PORTFOLIO_URL must not contain spaces." ;;
  esac
fi

case "$WEB_PORT" in
  ''|*[!0-9]*) die "--port must be a number between 1 and 65535." ;;
esac
if [ "$WEB_PORT" -lt 1 ] || [ "$WEB_PORT" -gt 65535 ]; then
  die "--port must be a number between 1 and 65535."
fi

# Make common macOS/Linux toolchain locations available without extra setup.
if ! command -v flutter >/dev/null 2>&1 && [ -x /opt/homebrew/share/flutter/bin/flutter ]; then
  PATH="/opt/homebrew/share/flutter/bin:$PATH"
fi
if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Library/Android/sdk" ]; then
  export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
if [ -n "${ANDROID_HOME:-}" ]; then
  PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
fi
if [ -z "${JAVA_HOME:-}" ] && [ -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]; then
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
fi
if [ -n "${JAVA_HOME:-}" ]; then
  PATH="$JAVA_HOME/bin:$PATH"
fi
export PATH

command -v flutter >/dev/null 2>&1 || die "Flutter was not found. Install Flutter and ensure it is on PATH."
[ -d "$APP_DIR" ] || die "Flutter project not found at $APP_DIR."

is_macos() { [ "$(uname -s)" = "Darwin" ]; }

prepare() {
  echo "Preparing Flutter dependencies..."
  (cd "$APP_DIR" && flutter pub get)
}

print_sha256() {
  local file="$1"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file"
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file"
  fi
}

build_web() {
  echo "Building Flutter web..."
  (cd "$APP_DIR" && flutter build web --release --dart-define="PORTFOLIO_URL=$URL")
  local out="$APP_DIR/build/web/index.html"
  [ -f "$out" ] || die "Web build did not produce $out"
  echo "Web build: $APP_DIR/build/web"
}

build_android() {
  echo "Building Android release APK..."
  (cd "$APP_DIR" && flutter build apk --release --dart-define="PORTFOLIO_URL=$URL")
  local apk="$APP_DIR/build/app/outputs/flutter-apk/app-release.apk"
  [ -f "$apk" ] || die "Android build did not produce $apk"
  echo "Android APK: $apk"
  print_sha256 "$apk" || true
}

build_ios() {
  is_macos || die "iOS builds require macOS with Xcode."
  echo "Building unsigned iOS release app..."
  (cd "$APP_DIR" && flutter build ios --release --no-codesign --dart-define="PORTFOLIO_URL=$URL")
  local app="$APP_DIR/build/ios/iphoneos/Runner.app"
  [ -d "$app" ] || die "iOS build did not produce $app"
  echo "iOS app (unsigned): $app"
  echo "Physical-device and TestFlight builds require Apple code signing in Xcode."
}

find_device() {
  local platform="$1"
  (cd "$APP_DIR" && flutter devices 2>/dev/null) | awk -F ' • ' -v platform="$platform" 'index($3, platform) == 1 {print $2; exit}'
}

open_device_hub() {
  local udid="$1" dev_dir hub=""
  dev_dir="$(xcode-select -p 2>/dev/null || true)"
  if [ -n "$dev_dir" ] && [ -d "$dev_dir/../Applications/DeviceHub.app" ]; then
    hub="$dev_dir/../Applications/DeviceHub.app"
  elif [ -d "/Applications/Xcode.app/Contents/Applications/DeviceHub.app" ]; then
    hub="/Applications/Xcode.app/Contents/Applications/DeviceHub.app"
  fi
  if [ -n "$hub" ]; then
    open -a "$hub" "devices://device/open?id=$udid" >/dev/null 2>&1 || true
  elif [ -d "$dev_dir/Applications/Simulator.app" ]; then
    open -a "$dev_dir/Applications/Simulator.app" >/dev/null 2>&1 || true
  else
    open -a Simulator >/dev/null 2>&1 || true
  fi
}

boot_ios_simulator() {
  [ "$(uname -s)" = "Darwin" ] || return 0
  command -v xcrun >/dev/null 2>&1 || return 0
  local udid=""
  udid="$(xcrun simctl list devices booted 2>/dev/null | awk -F '[()]' '/iPhone/ {print $2; exit}')"
  if [ -z "$udid" ]; then
    udid="$(xcrun simctl list devices available 2>/dev/null | awk -F '[()]' '/iPhone/ && /Shutdown/ {print $2; exit}')"
    [ -n "$udid" ] || return 0
    echo "Booting iPhone simulator $udid..." >&2
    xcrun simctl boot "$udid" >/dev/null 2>&1 || true
  fi
  xcrun simctl bootstatus "$udid" -b >/dev/null 2>&1 || true
  open_device_hub "$udid"
  printf '%s' "$udid"
}

run_web() {
  local device="${DEVICE:-chrome}"
  echo "Starting Flutter web on http://127.0.0.1:$WEB_PORT (device: $device)..."
  if [ "$device" = "chrome" ]; then
    # The local dev origin (127.0.0.1) differs from the HTTPS backend origin.
    # Use a throwaway Chrome profile with relaxed web security for this dev run.
    (cd "$APP_DIR" && flutter run -d chrome \
      --web-hostname 127.0.0.1 --web-port "$WEB_PORT" \
      --web-browser-flag=--disable-web-security \
      --web-browser-flag="--user-data-dir=${TMPDIR:-/tmp}/portfolio-flutter-web-chrome" \
      --dart-define="PORTFOLIO_URL=$URL")
  else
    (cd "$APP_DIR" && flutter run -d "$device" --web-hostname 127.0.0.1 --web-port "$WEB_PORT" --dart-define="PORTFOLIO_URL=$URL")
  fi
}

run_ios() {
  is_macos || die "Running iOS requires macOS with Xcode."
  local device="$DEVICE"
  if [ -z "$device" ]; then
    device="$(find_device ios)"
  fi
  if [ -z "$device" ]; then
    device="$(boot_ios_simulator)"
  fi
  [ -n "$device" ] || die "No iOS simulator or device found. Open Xcode and install an iOS simulator runtime, or pass --device ID."
  if [[ "$device" =~ ^[0-9A-Fa-f-]{36}$ ]]; then
    open_device_hub "$device"
  fi
  echo "Starting Flutter app on iOS device: $device"
  (cd "$APP_DIR" && flutter run -d "$device" --dart-define="PORTFOLIO_URL=$URL")
}

run_android() {
  local device="$DEVICE"
  if [ -z "$device" ]; then
    device="$(find_device android)"
  fi
  if [ -z "$device" ]; then
    local avd=""
    avd="$(cd "$APP_DIR" && flutter emulators 2>/dev/null | awk -F ' • ' '$4 ~ /android/ {gsub(/^[ \t]+|[ \t]+$/, "", $1); print $1; exit}')"
    if [ -n "$avd" ]; then
      echo "Starting Android emulator $avd..."
      (cd "$APP_DIR" && flutter emulators --launch "$avd" >/dev/null 2>&1 || true)
      local i=0
      while [ "$i" -lt 60 ]; do
        device="$(find_device android)"
        [ -n "$device" ] && break
        i=$((i + 1))
        sleep 3
      done
    fi
  fi
  [ -n "$device" ] || die "No Android device or emulator found. Start an Android emulator in Android Studio, connect a device with USB debugging, or pass --device ID."
  echo "Starting Flutter app on Android device: $device"
  (cd "$APP_DIR" && flutter run -d "$device" --dart-define="PORTFOLIO_URL=$URL")
}

if [ "$ACTION" = "test" ]; then
  prepare
  (cd "$APP_DIR" && flutter analyze && flutter test)
  exit 0
fi

prepare

case "$ACTION" in
  build)
    case "$TARGET" in
      web) build_web ;;
      ios) build_ios ;;
      android) build_android ;;
      all)
        build_web
        build_android
        if is_macos; then
          build_ios
        else
          echo "Skipping iOS build: it requires macOS with Xcode."
        fi
        ;;
    esac
    ;;
  run)
    case "$TARGET" in
      web) run_web ;;
      ios) run_ios ;;
      android) run_android ;;
    esac
    ;;
esac
