#!/usr/bin/env bash
# Build a sideloadable APK. Keep the signing key outside the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
keys="${LINKBOARD_KEYS:-$HOME/.local/share/linkboard}"
tools="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.0"
test -f "$keys/android.p12" && test -f "$keys/android.pass" || {
  echo "Missing Android signing key or password file in $keys" >&2
  exit 1
}
npm run android:sync
(cd android && ./gradlew :app:assembleRelease --max-workers=2)
apk=android/app/build/outputs/apk/release/Linkboard.apk
"$tools/apksigner" sign --ks "$keys/android.p12" --ks-pass "file:$keys/android.pass" \
  --out "$apk" "${apk%/*}/app-release-unsigned.apk"
"$tools/apksigner" verify --verbose "$apk"
echo "$apk"
