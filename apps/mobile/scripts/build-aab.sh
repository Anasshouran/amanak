#!/usr/bin/env bash
# Build a signed Play Store AAB (.aab) on this machine, without an EAS account.
#
# This is build-apk.sh's production sibling: same prebuild + local keystore,
# but `bundleRelease` instead of `assembleRelease`. EAS `production` uses the
# same Gradle task (buildType "app-bundle" in eas.json).
#
#   EXPO_PUBLIC_API_URL=https://api.example.com ./scripts/build-aab.sh
#   # -> dist/amanak-<version>-<versionCode>.aab
#
# Store-safety guards: the API URL must be a stable https host (no quick
# tunnels, localhost, or emulator loopback), and the runtime Server override
# must be OFF. The finished bundle is checked for the baked host and for the
# absence of both tunnel hostnames and the override UI.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

: "${EXPO_PUBLIC_API_URL:?set EXPO_PUBLIC_API_URL to the stable https URL the Play build should call}"
case "$EXPO_PUBLIC_API_URL" in
  https://*) ;;
  *) echo "EXPO_PUBLIC_API_URL must start with https:// (got $EXPO_PUBLIC_API_URL)" >&2; exit 1 ;;
esac
for forbidden in trycloudflare localhost 127.0.0.1 10.0.2.2; do
  case "$EXPO_PUBLIC_API_URL" in
    *"$forbidden"*)
      echo "Refusing to build a store AAB against $forbidden: $EXPO_PUBLIC_API_URL" >&2
      exit 1
      ;;
  esac
done
export EXPO_PUBLIC_API_URL

if [ "${ALLOW_API_OVERRIDE:-0}" = "1" ]; then
  echo "Refusing to build a store AAB with ALLOW_API_OVERRIDE=1 (see README)." >&2
  exit 1
fi
unset EXPO_PUBLIC_ALLOW_API_OVERRIDE

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

SIGNING_PROPS="${AMANAK_SIGNING_PROPS:-$HOME/.amanak-credentials/signing.properties}"
if [ ! -f "$SIGNING_PROPS" ]; then
  cat >&2 <<EOF
missing signing properties: $SIGNING_PROPS

Create a keystore and a properties file next to it:

  keytool -genkeypair -v -storetype PKCS12 \\
    -keystore amanak-release.keystore -alias amanak \\
    -keyalg RSA -keysize 4096 -validity 10000

  cat > signing.properties <<'PROPS'
  storeFile=/absolute/path/amanak-release.keystore
  storePassword=...
  keyAlias=amanak
  keyPassword=...
  PROPS

Keep both files out of the repository and back them up: Android only accepts
updates signed by the same key, so losing it means publishing a new app.
EOF
  exit 1
fi

prop() { sed -n "s/^$1=//p" "$SIGNING_PROPS" | tail -1; }
STORE_FILE="$(prop storeFile)"
STORE_PASSWORD="$(prop storePassword)"
KEY_ALIAS="$(prop keyAlias)"
KEY_PASSWORD="$(prop keyPassword)"
[ -f "$STORE_FILE" ] || { echo "keystore not found: $STORE_FILE" >&2; exit 1; }

command -v java >/dev/null || { echo "java not found (install JDK 17)" >&2; exit 1; }
command -v jarsigner >/dev/null || { echo "jarsigner not found (install JDK 17)" >&2; exit 1; }
[ -d "$ANDROID_HOME/platforms/android-35" ] || { echo "missing $ANDROID_HOME/platforms/android-35 (run sdkmanager)" >&2; exit 1; }

if [ "${SKIP_CLEAN:-0}" = "1" ] && [ -d android ]; then
  echo "==> prebuild (incremental, android/ kept — SKIP_CLEAN=1)"
  EXPO_NO_DOTENV=1 npx --no-install expo prebuild --platform android --no-install
  rm -rf android/app/build/generated/assets/createBundleReleaseJsAndAssets
else
  echo "==> prebuild (regenerates android/ from app.json)"
  rm -rf android
  EXPO_NO_DOTENV=1 npx --no-install expo prebuild --clean --platform android --no-install
fi

echo "==> point the release build type at the real keystore"
python3 - "$STORE_FILE" <<'PY'
import pathlib, sys

gradle = pathlib.Path("android/app/build.gradle")
src = gradle.read_text()

debug_config = """        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
"""
release_config = """
        // Read from the environment by scripts/build-aab.sh. Unlike -P flags,
        // environment variables do not show up in `ps`.
        release {
            storeFile file(System.getenv("AMANAK_RELEASE_STORE_FILE"))
            storePassword System.getenv("AMANAK_RELEASE_STORE_PASSWORD")
            keyAlias System.getenv("AMANAK_RELEASE_KEY_ALIAS")
            keyPassword System.getenv("AMANAK_RELEASE_KEY_PASSWORD")
        }
"""
if "AMANAK_RELEASE_STORE_FILE" not in src:
    if debug_config not in src:
        sys.exit("unexpected signingConfigs block in android/app/build.gradle")
    src = src.replace(debug_config, debug_config + release_config, 1)

old_release = """        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug"""
new_release = """        release {
            signingConfig signingConfigs.release"""
if old_release in src:
    src = src.replace(old_release, new_release, 1)
elif new_release.strip() not in src:
    sys.exit("unexpected release buildType in android/app/build.gradle")
gradle.write_text(src)
print("build.gradle patched")
PY

echo "==> bundleRelease (first run downloads Gradle + Maven deps)"
export AMANAK_RELEASE_STORE_FILE="$STORE_FILE"
export AMANAK_RELEASE_STORE_PASSWORD="$STORE_PASSWORD"
export AMANAK_RELEASE_KEY_ALIAS="$KEY_ALIAS"
export AMANAK_RELEASE_KEY_PASSWORD="$KEY_PASSWORD"

cd android
./gradlew bundleRelease --no-daemon -q \
  -Dorg.gradle.internal.http.socketTimeout=300000 \
  -Dorg.gradle.internal.http.connectionTimeout=120000 \
  -Dorg.gradle.internal.repository.max.retries=10 \
  -Dorg.gradle.internal.repository.initial.backoff=1000
cd "$APP_DIR"

VERSION="$(node -p "require('./app.json').expo.version")"
CODE="$(node -p "require('./app.json').expo.android.versionCode")"
OUT="dist/amanak-${VERSION}-${CODE}.aab"
mkdir -p dist
cp android/app/build/outputs/bundle/release/app-release.aab "$OUT"

echo "==> verifying $OUT"

# AABs are signed JARs (v1/JAR signature), not APK Signature Scheme v2/v3.
jarsigner -verify "$OUT" | sed -n '1,6p'

echo "  package: $(unzip -p "$OUT" base/manifest/AndroidManifest.xml | strings | grep -m1 '^com\.amanak\.app$' || echo 'NOT FOUND')"

BUNDLE="base/assets/index.android.bundle"
API_HOST="${EXPO_PUBLIC_API_URL#https://}"
HOST_HITS="$(unzip -p "$OUT" "$BUNDLE" | grep -acF "$API_HOST" || true)"
if [ "${HOST_HITS:-0}" -gt 0 ]; then
  echo "  bundle API host: $API_HOST ($HOST_HITS hits)"
else
  echo "  WARNING: $API_HOST not found in the JS bundle — check EXPO_PUBLIC_API_URL" >&2
  exit 1
fi

# Store builds must never ship a quick-tunnel host or the editable Server UI.
for forbidden in trycloudflare.com "Hide server settings" "Reset to built-in"; do
  # grep -c reads the whole stream; `grep -q` would SIGPIPE unzip and, with
  # pipefail, hide the match.
  HITS="$(unzip -p "$OUT" "$BUNDLE" | grep -acF "$forbidden" || true)"
  if [ "${HITS:-0}" -gt 0 ]; then
    echo "  WARNING: store build contains forbidden string: $forbidden" >&2
    exit 1
  fi
done
echo "  no tunnel hosts, no runtime Server override in bundle"

ls -lh "$OUT"
