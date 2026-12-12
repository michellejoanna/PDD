#!/usr/bin/env bash
# Runs inside the Android emulator step in GitHub Actions: start Appium, run the test, stop Appium.
set -euo pipefail
cd "$(dirname "$0")"
npx appium --log appium.log --log-level warn &
APPIUM_PID=$!
trap 'kill $APPIUM_PID 2>/dev/null || true' EXIT
for i in $(seq 60); do curl -sf http://127.0.0.1:4723/status >/dev/null && break; sleep 1; done
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
node run-appium.js
