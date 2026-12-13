#!/usr/bin/env bash
# Runs in GitHub Actions after ci-emulator.sh start: start Appium, run the test, stop Appium.
# The emulator itself is stopped by "ci-emulator.sh stop" in its own step.
set -uo pipefail
cd "$(dirname "$0")"
MAX_MINUTES="${MAX_MINUTES:-100}"
# Same Android tools as ci-emulator.sh (adb is not on the default PATH of the runner).
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
export PATH="$SDK/platform-tools:$SDK/emulator:$PATH"
command -v adb >/dev/null || { echo "[FAIL] adb not found in $SDK/platform-tools"; exit 1; }

npx appium --log appium.log --log-level warn &
APPIUM_PID=$!
trap 'kill "$APPIUM_PID" 2>/dev/null || true' EXIT

for i in $(seq 60); do curl -sf http://127.0.0.1:4723/status >/dev/null && break; sleep 1; done
timeout 60 adb wait-for-device || { echo "[FAIL] emulator not reachable over adb"; exit 1; }

# The test stops itself at MAX_MINUTES; this is the backstop if it ever does not.
timeout --signal=TERM --kill-after=60 "$((MAX_MINUTES + 15))m" node run-appium.js
STATUS=$?
echo "[DONE] run-appium.js exited with $STATUS"
exit "$STATUS"
