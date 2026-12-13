#!/usr/bin/env bash
# Starts and stops the Android emulator for the Appium job in GitHub Actions, without a third-party action.
# The emulator's output goes to emulator.log, not to the step, so its helper processes
# (netsimd, crashpad_handler) can never hold a step open. Every wait has a time limit.
#   bash ci-emulator.sh start   install the image, create the AVD, boot, wait until ready
#   bash ci-emulator.sh stop    shut down, then force-kill the emulator and all its helpers
set -uo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
IMAGE="system-images;android-34;google_apis;x86_64"
export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
# avdmanager and the emulator must look in the same folder for the virtual device.
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_AVD_HOME="$HOME/.android/avd"

start() {
  set -e
  echo "[EMULATOR] installing $IMAGE"
  yes | sdkmanager --licenses >/dev/null 2>&1 || true
  timeout 600 sdkmanager --install "$IMAGE" emulator platform-tools >/dev/null
  mkdir -p "$ANDROID_AVD_HOME"
  echo no | avdmanager create avd --force -n ci -k "$IMAGE" --abi google_apis/x86_64 -d pixel_6
  set +e
  echo "[EMULATOR] devices the emulator can see: $(emulator -list-avds | tr '\n' ' ')"
  emulator -list-avds | grep -qx ci || { echo "[EMULATOR] AVD 'ci' was not created in $ANDROID_AVD_HOME"; ls -la "$ANDROID_AVD_HOME" "$HOME/.android" 2>&1; exit 1; }

  echo "[EMULATOR] booting"
  setsid nohup emulator -avd ci -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim \
    -no-snapshot -no-metrics -camera-back none -camera-front none -memory 4096 -accel on \
    >emulator.log 2>&1 </dev/null &
  echo $! >emulator.pid

  # Fail right away if the emulator exits, instead of waiting out the full limit.
  for _ in $(seq 36); do
    kill -0 "$(cat emulator.pid)" 2>/dev/null || { echo "[EMULATOR] exited during start"; tail -40 emulator.log; exit 1; }
    timeout 5 adb wait-for-device >/dev/null 2>&1 && break
  done
  timeout 5 adb wait-for-device || { echo "[EMULATOR] not visible to adb after 3 min"; tail -40 emulator.log; exit 1; }
  if ! timeout 600 bash -c 'until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 5; done'; then
    echo "[EMULATOR] did not finish booting within 10 min"; tail -40 emulator.log; exit 1
  fi

  for setting in window_animation_scale transition_animation_scale animator_duration_scale; do
    timeout 30 adb shell settings put global "$setting" 0 || true
  done
  # Let the home screen settle after boot, so it is less likely to show "isn't responding" during the test.
  sleep 30
  timeout 30 adb shell input keyevent KEYCODE_WAKEUP || true
  timeout 30 adb shell input keyevent KEYCODE_HOME || true
  echo "[EMULATOR] ready"
}

stop() {
  echo "[EMULATOR] stopping"
  timeout 15 adb emu kill >/dev/null 2>&1 || true
  if [ -f emulator.pid ]; then
    for _ in $(seq 10); do kill -0 "$(cat emulator.pid)" 2>/dev/null || break; sleep 1; done
  fi
  pkill -9 -f "$SDK/emulator/" >/dev/null 2>&1 || true
  pkill -9 -f 'netsimd|qemu-system|crashpad_handler' >/dev/null 2>&1 || true
  timeout 10 adb kill-server >/dev/null 2>&1 || true
  echo "[EMULATOR] processes left: $(pgrep -af 'netsimd|qemu-system|crashpad_handler' | wc -l)"
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  *) echo "usage: $0 start|stop"; exit 2 ;;
esac
