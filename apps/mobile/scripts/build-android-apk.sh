#!/usr/bin/env bash
# Builds the signed, invite-only LogM8 release APK for sideloading.
# Needs (all git-ignored): apps/mobile/.env.local with the pilot Supabase settings, and
# .logm8-pilot/android-signing.env + .logm8-pilot/logm8-upload.keystore at the repo root.
set -euo pipefail

MOBILE="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$MOBILE/../.." && pwd)"
SIGNING_ENV="$ROOT/.logm8-pilot/android-signing.env"

export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

[[ -f "$SIGNING_ENV" ]] || { echo "Missing $SIGNING_ENV (release signing key)." >&2; exit 1; }
# shellcheck source=/dev/null
source "$SIGNING_ENV"
[[ -f "$ORG_GRADLE_PROJECT_LOGM8_UPLOAD_STORE_FILE" ]] || { echo "Missing upload keystore." >&2; exit 1; }

ENV_FILE="$MOBILE/.env.local"
grep -q '^EXPO_PUBLIC_LOGM8_PILOT=true$' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_LOGM8_PILOT=true (invite-only sign-in)." >&2; exit 1; }
grep -q '^EXPO_PUBLIC_SUPABASE_URL=https://' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_SUPABASE_URL." >&2; exit 1; }
grep -q '^EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY." >&2; exit 1; }

cd "$MOBILE"
CI=1 npx expo prebuild --platform android --clean --no-install
grep -q '@logm8/release-signing' android/app/build.gradle || { echo "Release signing plugin did not apply." >&2; exit 1; }

(cd android && ./gradlew --no-daemon assembleRelease)

APK="android/app/build/outputs/apk/release/app-release.apk"
BUILD_TOOLS="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
"$BUILD_TOOLS/apksigner" verify --print-certs "$APK" | grep -q 'CN=LogM8' \
  || { echo "APK is not signed with the LogM8 upload key." >&2; exit 1; }

VERSION="$(node -p "require('./app.json').expo.version")"
CODE="$(node -p "require('./app.json').expo.android.versionCode")"
mkdir -p "$ROOT/dist"
OUT="$ROOT/dist/LogM8-$VERSION-$CODE.apk"
cp "$APK" "$OUT"
echo "Signed APK: $OUT"
