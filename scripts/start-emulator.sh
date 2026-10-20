#!/usr/bin/env bash
# ==============================================================================
# Helper Script: Launch Android Emulator & Bridge Docker Ports (8081, 3000)
#
# Usage:
#   ./scripts/start-emulator.sh             # Launch with GUI
#   ./scripts/start-emulator.sh --headless  # Launch headless (no window)
# ==============================================================================
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

CURRENT_USER="${USER:-$(whoami)}"
GOINFRE_DIR="/goinfre/${CURRENT_USER}"

# Determine Android and Java paths
export ANDROID_HOME="${ANDROID_HOME:-$GOINFRE_DIR/Android/Sdk}"
if [[ ! -d "${ANDROID_HOME}" && -d "${GOINFRE_DIR}/platform-tools" ]]; then
  export ANDROID_HOME="${GOINFRE_DIR}"
fi

export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$GOINFRE_DIR/.android}"
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$ANDROID_USER_HOME/avd}"

if [[ -d "${GOINFRE_DIR}/jdk-17" ]]; then
  export JAVA_HOME="${GOINFRE_DIR}/jdk-17"
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

export PATH="${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${ANDROID_HOME}/emulator:${PATH}"

# Verify ADB is accessible
if ! command -v adb &>/dev/null; then
  echo -e "${RED}Error: 'adb' not found in PATH.${NC}"
  echo -e "Please run the setup script first: ${BOLD}./scripts/setup-android-env.sh${NC}"
  exit 1
fi

# Detect available AVD
AVD_NAME="MusicRoom_Pixel"
if command -v emulator &>/dev/null; then
  AVAILABLE_AVD=$(emulator -list-avds 2>/dev/null | head -n 1 || true)
  if [[ -n "${AVAILABLE_AVD}" ]]; then
    AVD_NAME="${AVAILABLE_AVD}"
  fi
fi

# Parse arguments
EXTRA_FLAGS=""
if [[ "${1:-}" == "--headless" || "${1:-}" == "-no-window" ]]; then
  EXTRA_FLAGS="-no-window -no-audio"
  echo -e "${YELLOW}Running emulator in headless mode (no window)...${NC}"
fi

# 1. Check if an emulator instance is already running
RUNNING_DEVICE=$(adb devices 2>/dev/null | grep -E "emulator-[0-9]+" | awk '{print $1}' | head -n 1 || true)

if [[ -z "${RUNNING_DEVICE}" ]]; then
  echo -e "${BLUE}Starting Android Emulator ('${AVD_NAME}')...${NC}"
  emulator -avd "${AVD_NAME}" -netdelay none -netspeed full ${EXTRA_FLAGS} > /dev/null 2>&1 &
  echo -e "Waiting for emulator to register with adb..."
  adb wait-for-device
else
  echo -e "${GREEN}✓ Emulator is already running (${RUNNING_DEVICE}).${NC}"
fi

# 2. Wait for Android OS to finish booting
echo -e "Waiting for Android OS to finish booting..."
while true; do
  BOOT_DONE=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
  if [[ "${BOOT_DONE}" == "1" ]]; then
    break
  fi
  sleep 2
done

echo -e "${GREEN}✓ Android OS is fully booted.${NC}"

# 3. Setup reverse port forwarding for Docker (Metro 8081 & Backend 3000)
echo -e "Setting up reverse port forwarding (8081 & 3000)..."
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000

echo -e "\n${GREEN}${BOLD}======================================================================${NC}"
echo -e "${GREEN}${BOLD}           Emulator & Ports Ready for Music Room!                     ${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
echo -e "• Metro Bundler:   http://localhost:8081  (bridged -> Host PC:8081)"
echo -e "• NestJS Backend:  http://localhost:3000  (bridged -> Host PC:3000)"
echo ""
echo -e "In ${BOLD}Expo Go${NC} on the emulator, open:"
echo -e "   ${CYAN}${BOLD}exp://localhost:8081${NC}"
echo ""
echo -e "In ${BOLD}Browser${NC} on the emulator, open:"
echo -e "   ${CYAN}${BOLD}http://localhost:8081${NC}"
echo ""
