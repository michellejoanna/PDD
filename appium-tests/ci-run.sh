#!/usr/bin/env bash
# Runs inside the Android emulator step in GitHub Actions: start Appium, run the test, stop Appium.
# Every command that talks to the emulator has a time limit, so a stuck emulator cannot hold the job open.
set -uo pipefail
cd "$(dirname "$0")"
MAX_MINUTES="${MAX_MINUTES:-100}"

npx appium --log appium.log --log-level warn &
APPIUM_PID=$!
cleanup() {
  kill "$APPIUM_PID" 2>/dev/null || true
  # The emulator action waits until every process the emulator started has exited, including the
  # netsimd Wi-Fi helper, which outlives "adb emu kill". Stop them all here, with a limit.
  timeout 20 adb emu kill >/dev/null 2>&1 || true
  sleep 5
  echo "[CLEANUP] emulator processes before kill:"; pgrep -af '/emulator/|netsimd|qemu-system|crashpad' || true
  pkill -9 -f '/emulator/' >/dev/null 2>&1 || true
  pkill -9 -f 'netsimd|qemu-system|crashpad_handler' >/dev/null 2>&1 || true
  sleep 2
  echo "[CLEANUP] emulator processes left:"; pgrep -af '/emulator/|netsimd|qemu-system|crashpad' || echo none
}
trap cleanup EXIT

for i in $(seq 60); do curl -sf http://127.0.0.1:4723/status >/dev/null && break; sleep 1; done
timeout 120 adb wait-for-device || { echo "[FAIL] emulator not reachable over adb"; exit 1; }
for setting in window_animation_scale transition_animation_scale animator_duration_scale; do
  timeout 30 adb shell settings put global "$setting" 0 || echo "[WARN] could not set $setting"
done

# The test stops itself at MAX_MINUTES; this is the backstop if it ever does not.
timeout --signal=TERM --kill-after=60 "$((MAX_MINUTES + 15))m" node run-appium.js
STATUS=$?
echo "[DONE] run-appium.js exited with $STATUS"
exit "$STATUS"
