#!/usr/bin/env bash
# Builds the invite-only LogM8 iOS app (with the Apple Watch app) and uploads it to App Store Connect for TestFlight.
#
#   pnpm --filter @logm8/mobile build:ios               # archive, sign, upload to TestFlight
#   pnpm --filter @logm8/mobile build:ios --no-upload   # archive and export a signed .ipa only
#
# Needs (all git-ignored):
#   - apps/mobile/.env.local with the pilot Supabase settings (same as the Android APK).
#   - Signing: either Xcode signed in to the Apple Developer account for team ios.appleTeamId
#     (Xcode > Settings > Accounts), or an App Store Connect API key in .logm8-pilot/app-store-connect.env:
#       ASC_KEY_ID=...  ASC_ISSUER_ID=...  ASC_KEY_PATH=/absolute/path/AuthKey_XXXX.p8
#   - An app record in App Store Connect for bundle ID ios.bundleIdentifier (upload fails without one).
# Each upload needs a new ios.buildNumber in app.json (kept equal to android.versionCode).
set -euo pipefail

UPLOAD=1
for arg in "$@"; do
  case "$arg" in
    --no-upload) UPLOAD=0 ;;
    *) echo "Unknown option: $arg (only --no-upload)" >&2; exit 2 ;;
  esac
done

MOBILE="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$MOBILE/../.." && pwd)"
cd "$MOBILE"

ENV_FILE="$MOBILE/.env.local"
grep -q '^EXPO_PUBLIC_LOGM8_PILOT=true$' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_LOGM8_PILOT=true (invite-only sign-in)." >&2; exit 1; }
grep -q '^EXPO_PUBLIC_SUPABASE_URL=https://' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_SUPABASE_URL." >&2; exit 1; }
grep -q '^EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_' "$ENV_FILE" || { echo "$ENV_FILE must set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY." >&2; exit 1; }

app() { node -p "const e = require('./app.json').expo; String($1 ?? '')"; }
VERSION="$(app e.version)"
BUILD="$(app e.ios.buildNumber)"
TEAM="$(app e.ios.appleTeamId)"
BUNDLE_ID="$(app e.ios.bundleIdentifier)"
[[ -n "$BUILD" ]] || { echo "app.json must set expo.ios.buildNumber." >&2; exit 1; }
[[ -n "$TEAM" ]] || { echo "app.json must set expo.ios.appleTeamId." >&2; exit 1; }
[[ "$BUILD" == "$(app e.android.versionCode)" ]] || { echo "expo.ios.buildNumber ($BUILD) must equal expo.android.versionCode." >&2; exit 1; }

# Optional App Store Connect API key (otherwise the Xcode account is used).
AUTH=()
ASC_ENV="$ROOT/.logm8-pilot/app-store-connect.env"
if [[ -f "$ASC_ENV" ]]; then
  # shellcheck source=/dev/null
  source "$ASC_ENV"
  [[ -f "${ASC_KEY_PATH:-}" && -n "${ASC_KEY_ID:-}" && -n "${ASC_ISSUER_ID:-}" ]] \
    || { echo "$ASC_ENV must set ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH (an existing .p8 file)." >&2; exit 1; }
  AUTH=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi

CI=1 npx expo prebuild --platform ios --clean

WORKSPACE="ios/LogM8.xcworkspace"
[[ -d "$WORKSPACE" ]] || { echo "Prebuild did not create $WORKSPACE." >&2; exit 1; }

# The archive is built unsigned and signed once, for App Store distribution, at export. That needs no registered
# iPhone (a development-signed archive does). An unsigned archive does not carry entitlements, so refuse if any
# target gains some (e.g. push or app groups): signing would then have to move back into the archive step.
while IFS= read -r ent; do
  if ! /usr/libexec/PlistBuddy -c Print "$ent" | tr -d '[:space:]' | grep -qx 'Dict{}'; then
    echo "$ent is not empty: unsigned archiving would drop these entitlements. Update scripts/build-ios-testflight.sh." >&2
    exit 1
  fi
done < <(find ios -name '*.entitlements' -not -path 'ios/Pods/*' -not -path 'ios/build/*')

OUT="$ROOT/dist/ios"
ARCHIVE="$OUT/LogM8-$VERSION-$BUILD.xcarchive"
EXPORT="$OUT/LogM8-$VERSION-$BUILD"
mkdir -p "$OUT"
rm -rf "$ARCHIVE" "$EXPORT"

xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme LogM8 \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  DEVELOPMENT_TEAM="$TEAM" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  archive

# The archive must carry the app.json version and build number, and embed the watch app.
plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$2"; }
APP="$ARCHIVE/Products/Applications/LogM8.app"
[[ "$(plist CFBundleShortVersionString "$APP/Info.plist")" == "$VERSION" ]] || { echo "Archive version does not match app.json ($VERSION)." >&2; exit 1; }
[[ "$(plist CFBundleVersion "$APP/Info.plist")" == "$BUILD" ]] || { echo "Archive build number does not match app.json ($BUILD)." >&2; exit 1; }
[[ "$(plist CFBundleIdentifier "$APP/Info.plist")" == "$BUNDLE_ID" ]] || { echo "Archive bundle ID is not $BUNDLE_ID." >&2; exit 1; }
compgen -G "$APP/Watch/*.app" > /dev/null || { echo "The Apple Watch app is not embedded in the archive." >&2; exit 1; }
# App Store Connect rejects an upload whose app or watch app has no icon (CFBundleIconName), so check before export.
for bundle in "$APP" "$APP"/Watch/*.app; do
  { /usr/libexec/PlistBuddy -c "Print :CFBundleIcons:CFBundlePrimaryIcon:CFBundleIconName" "$bundle/Info.plist" \
      || /usr/libexec/PlistBuddy -c "Print :CFBundleIconName" "$bundle/Info.plist"; } > /dev/null 2>&1 \
    || { echo "$(basename "$bundle") has no app icon (CFBundleIconName). Check expo.icon / the watch target's icon." >&2; exit 1; }
done

DESTINATION=export
[[ "$UPLOAD" == 1 ]] && DESTINATION=upload
OPTIONS="$OUT/ExportOptions-$BUILD.plist"
cat > "$OPTIONS" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DESTINATION</string>
  <key>teamID</key><string>$TEAM</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST

xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$OPTIONS" \
  -exportPath "$EXPORT" \
  -allowProvisioningUpdates ${AUTH[@]+"${AUTH[@]}"}

if [[ "$UPLOAD" == 1 ]]; then
  echo "Uploaded LogM8 $VERSION ($BUILD) to App Store Connect. It appears in TestFlight once Apple has processed it."
else
  IPA="$(ls "$EXPORT"/*.ipa)"
  CHECK="$(mktemp -d)"
  unzip -q "$IPA" -d "$CHECK"
  codesign --verify --deep --strict "$CHECK/Payload/LogM8.app" || { echo "Exported app does not verify." >&2; exit 1; }
  # Read codesign's output into a variable first: piping it into `grep -q` fails under pipefail (SIGPIPE).
  for bundle in "$CHECK/Payload/LogM8.app" "$CHECK"/Payload/LogM8.app/Watch/*.app; do
    SIG="$(codesign -dvv "$bundle" 2>&1)"
    [[ "$SIG" == *"Authority=Apple Distribution"* ]] || { echo "$(basename "$bundle") is not signed for distribution." >&2; exit 1; }
  done
  rm -rf "$CHECK"
  echo "Signed IPA: $IPA"
fi
