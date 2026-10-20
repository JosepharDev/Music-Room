#!/usr/bin/env bash
# ==============================================================================
# 42 School - Host Android SDK, ADB & Emulator Environment Setup Script
#
# Assumptions:
# - Running as a standard 42 user (NO root / sudo access required).
# - Host has home storage ($HOME quota ~4.7 GB).
# - Host has /goinfre/$USER available with large disk space.
# - Host does NOT have Android SDK, ADB, or emulator installed.
# - Automatically handles Java (uses system Java 17+ or downloads portable OpenJDK 17).
# - Automatically symlinks ~/.android and ~/.gradle to /goinfre to protect home quota.
# ==============================================================================
set -euo pipefail

# Terminal colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${BLUE}${BOLD}======================================================================${NC}"
echo -e "${BLUE}${BOLD}      42 School Android SDK, ADB & Emulator Automated Setup           ${NC}"
echo -e "${BLUE}${BOLD}======================================================================${NC}"

CURRENT_USER="${USER:-$(whoami)}"

# 1. Determine Goinfre Root
if [[ -d "/goinfre" ]]; then
  GOINFRE_DIR="/goinfre/${CURRENT_USER}"
else
  GOINFRE_DIR="${HOME}/goinfre"
  echo -e "${YELLOW}Notice: /goinfre not found. Using ${GOINFRE_DIR}${NC}"
fi

mkdir -p "${GOINFRE_DIR}"

# Check disk space in goinfre
AVAILABLE_GB=$(df -BG "${GOINFRE_DIR}" | awk 'NR==2 {gsub("G","",$4); print $4}')
echo -e "${CYAN}Target User:${NC}              ${CURRENT_USER}"
echo -e "${CYAN}Goinfre Directory:${NC}        ${GOINFRE_DIR}"
echo -e "${CYAN}Available Storage:${NC}        ${AVAILABLE_GB} GB"

if (( AVAILABLE_GB < 7 )); then
  echo -e "${RED}${BOLD}WARNING: Only ${AVAILABLE_GB}GB free in ${GOINFRE_DIR}.${NC}"
  echo -e "An Android SDK + emulator system image requires ~6-8GB free."
  echo -e "Please delete unnecessary files from ${GOINFRE_DIR} if setup fails."
fi

# Detect architecture (x86_64 vs aarch64)
ARCH=$(uname -m)
if [[ "${ARCH}" == "aarch64" || "${ARCH}" == "arm64" ]]; then
  SYS_ARCH="arm64-v8a"
else
  SYS_ARCH="x86_64"
fi

# Determine Android Paths
if [[ -f "${GOINFRE_DIR}/platform-tools/adb" && -f "${GOINFRE_DIR}/emulator/emulator" ]]; then
  ANDROID_HOME="${GOINFRE_DIR}"
else
  ANDROID_HOME="${GOINFRE_DIR}/Android/Sdk"
fi

ANDROID_USER_HOME="${GOINFRE_DIR}/.android"
ANDROID_AVD_HOME="${ANDROID_USER_HOME}/avd"
GRADLE_USER_HOME="${GOINFRE_DIR}/.gradle"
PORTABLE_JDK_DIR="${GOINFRE_DIR}/jdk-17"

CMDLINE_TOOLS_URL="https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
AVD_NAME="MusicRoom_Pixel"
API_LEVEL="34"
SYSTEM_IMAGE="system-images;android-${API_LEVEL};google_apis;${SYS_ARCH}"
PLATFORM_PKG="platforms;android-${API_LEVEL}"
BUILD_TOOLS_PKG="build-tools;${API_LEVEL}.0.0"

echo -e "${CYAN}Android SDK Root:${NC}         ${ANDROID_HOME}"
echo -e "${CYAN}Android AVD Home:${NC}         ${ANDROID_AVD_HOME}"
echo -e "${CYAN}Architecture / ABI:${NC}       ${SYS_ARCH}"
echo ""

# Helper to extract zip files (unzip or python fallback)
unzip_file() {
  local zip_path="$1"
  local dest_path="$2"
  if command -v unzip &>/dev/null; then
    unzip -q "${zip_path}" -d "${dest_path}"
  elif command -v python3 &>/dev/null; then
    python3 -m zipfile -e "${zip_path}" "${dest_path}"
  else
    echo -e "${RED}Error: Neither 'unzip' nor 'python3' is available to extract zip archives.${NC}" >&2
    exit 1
  fi
}

# ------------------------------------------------------------------------------
# STEP 1: Quota Protection (~/.android and ~/.gradle symlinks)
# ------------------------------------------------------------------------------
echo -e "${YELLOW}[1/6] Protecting Home Storage Quota (~/.android & ~/.gradle symlinks)...${NC}"
mkdir -p "${ANDROID_AVD_HOME}"
mkdir -p "${GRADLE_USER_HOME}"

# Protect ~/.android
if [[ -L "${HOME}/.android" ]]; then
  TARGET=$(readlink -f "${HOME}/.android" || true)
  if [[ "${TARGET}" == "${ANDROID_USER_HOME}" ]]; then
    echo -e "${GREEN}✓ ~/.android is already symlinked to ${ANDROID_USER_HOME}${NC}"
  else
    rm -f "${HOME}/.android"
    ln -s "${ANDROID_USER_HOME}" "${HOME}/.android"
    echo -e "${GREEN}✓ Updated ~/.android symlink -> ${ANDROID_USER_HOME}${NC}"
  fi
elif [[ -d "${HOME}/.android" ]]; then
  echo -e "${YELLOW}Moving existing ~/.android to goinfre...${NC}"
  cp -r "${HOME}/.android/"* "${ANDROID_USER_HOME}/" 2>/dev/null || true
  rm -rf "${HOME}/.android"
  ln -s "${ANDROID_USER_HOME}" "${HOME}/.android"
  echo -e "${GREEN}✓ Moved ~/.android to goinfre and created symlink.${NC}"
else
  ln -s "${ANDROID_USER_HOME}" "${HOME}/.android"
  echo -e "${GREEN}✓ Created symlink: ~/.android -> ${ANDROID_USER_HOME}${NC}"
fi

# Protect ~/.gradle
if [[ -L "${HOME}/.gradle" ]]; then
  echo -e "${GREEN}✓ ~/.gradle is already symlinked.${NC}"
elif [[ -d "${HOME}/.gradle" ]]; then
  echo -e "${YELLOW}Moving existing ~/.gradle to goinfre...${NC}"
  cp -r "${HOME}/.gradle/"* "${GRADLE_USER_HOME}/" 2>/dev/null || true
  rm -rf "${HOME}/.gradle"
  ln -s "${GRADLE_USER_HOME}" "${HOME}/.gradle"
  echo -e "${GREEN}✓ Moved ~/.gradle to goinfre and created symlink.${NC}"
else
  ln -s "${GRADLE_USER_HOME}" "${HOME}/.gradle"
  echo -e "${GREEN}✓ Created symlink: ~/.gradle -> ${GRADLE_USER_HOME}${NC}"
fi

# ------------------------------------------------------------------------------
# STEP 2: Java Runtime Check & Portable OpenJDK Fallback
# ------------------------------------------------------------------------------
echo -e "\n${YELLOW}[2/6] Verifying Java Runtime (JDK 17+)...${NC}"
HAS_VALID_JAVA=false

if command -v java &>/dev/null; then
  JAVA_VER=$(java -version 2>&1 | awk -F '"' '/version/ {print $2}' | cut -d'.' -f1 || true)
  if [[ -n "${JAVA_VER}" && "${JAVA_VER}" -ge 17 ]]; then
    HAS_VALID_JAVA=true
    echo -e "${GREEN}✓ System Java found: OpenJDK ${JAVA_VER} ($(command -v java))${NC}"
  fi
fi

if [[ "${HAS_VALID_JAVA}" == false ]]; then
  if [[ -x "${PORTABLE_JDK_DIR}/bin/java" ]]; then
    echo -e "${GREEN}✓ Portable OpenJDK 17 found in ${PORTABLE_JDK_DIR}${NC}"
    export JAVA_HOME="${PORTABLE_JDK_DIR}"
    export PATH="${PORTABLE_JDK_DIR}/bin:${PATH}"
    HAS_VALID_JAVA=true
  else
    echo -e "${YELLOW}System Java >= 17 not found. Downloading portable OpenJDK 17 to goinfre...${NC}"
    mkdir -p "${GOINFRE_DIR}/java_temp"
    JDK_TAR="${GOINFRE_DIR}/java_temp/openjdk17.tar.gz"
    
    JDK_API_URL="https://api.adoptium.net/v3/binary/latest/17/ga/linux/${ARCH}/jdk/hotspot/normal/eclipse"
    curl -L --progress-bar -o "${JDK_TAR}" "${JDK_API_URL}"
    
    echo -e "Extracting OpenJDK 17..."
    tar -xzf "${JDK_TAR}" -C "${GOINFRE_DIR}/java_temp"
    EXTRACTED_JDK_DIR=$(find "${GOINFRE_DIR}/java_temp" -maxdepth 1 -type d -name "jdk-17*" | head -n 1)
    
    rm -rf "${PORTABLE_JDK_DIR}"
    mv "${EXTRACTED_JDK_DIR}" "${PORTABLE_JDK_DIR}"
    rm -rf "${GOINFRE_DIR}/java_temp"
    
    export JAVA_HOME="${PORTABLE_JDK_DIR}"
    export PATH="${PORTABLE_JDK_DIR}/bin:${PATH}"
    echo -e "${GREEN}✓ Portable OpenJDK 17 installed in ${PORTABLE_JDK_DIR}${NC}"
  fi
fi

# ------------------------------------------------------------------------------
# STEP 3: Setup Android Commandline Tools
# ------------------------------------------------------------------------------
echo -e "\n${YELLOW}[3/6] Checking Android Commandline Tools...${NC}"

EXISTING_ADB=""
EXISTING_EMU=""
if [[ -x "${ANDROID_HOME}/platform-tools/adb" && -x "${ANDROID_HOME}/emulator/emulator" ]]; then
  EXISTING_ADB="${ANDROID_HOME}/platform-tools/adb"
  EXISTING_EMU="${ANDROID_HOME}/emulator/emulator"
elif [[ -x "${GOINFRE_DIR}/platform-tools/adb" && -x "${GOINFRE_DIR}/emulator/emulator" ]]; then
  ANDROID_HOME="${GOINFRE_DIR}"
  EXISTING_ADB="${ANDROID_HOME}/platform-tools/adb"
  EXISTING_EMU="${ANDROID_HOME}/emulator/emulator"
fi

SDKMANAGER=""
for candidate in "${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" "${ANDROID_HOME}/cmdline-tools/bin/sdkmanager"; do
  if [[ -f "${candidate}" ]]; then
    SDKMANAGER="${candidate}"
    break
  fi
done

if [[ -n "${EXISTING_ADB}" && -n "${EXISTING_EMU}" ]]; then
  echo -e "${GREEN}✓ Existing Android SDK detected (${ANDROID_HOME}). Skipping download.${NC}"
else
  if [[ -z "${SDKMANAGER}" ]]; then
    echo -e "Downloading Android commandline tools from Google..."
    TEMP_ZIP="${GOINFRE_DIR}/cmdline-tools.zip"
    TEMP_EXTRACT="${GOINFRE_DIR}/cmdline-tools-extract"

    curl -L --progress-bar -o "${TEMP_ZIP}" "${CMDLINE_TOOLS_URL}"

    echo -e "Extracting commandline tools..."
    rm -rf "${TEMP_EXTRACT}"
    mkdir -p "${TEMP_EXTRACT}"
    unzip_file "${TEMP_ZIP}" "${TEMP_EXTRACT}"

    mkdir -p "${ANDROID_HOME}/cmdline-tools"
    rm -rf "${ANDROID_HOME}/cmdline-tools/latest"
    mv "${TEMP_EXTRACT}/cmdline-tools" "${ANDROID_HOME}/cmdline-tools/latest"

    rm -f "${TEMP_ZIP}"
    rm -rf "${TEMP_EXTRACT}"
    SDKMANAGER="${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager"
    echo -e "${GREEN}✓ Commandline tools installed in ${ANDROID_HOME}/cmdline-tools/latest${NC}"
  else
    echo -e "${GREEN}✓ Commandline tools already present: ${SDKMANAGER}${NC}"
  fi
fi

# ------------------------------------------------------------------------------
# STEP 4: Install SDK Packages (adb, emulator, system-image)
# ------------------------------------------------------------------------------
echo -e "\n${YELLOW}[4/6] Installing Android Packages (adb, emulator, system image)...${NC}"

if [[ -n "${EXISTING_ADB}" && -n "${EXISTING_EMU}" ]]; then
  echo -e "${GREEN}✓ adb binary found:      ${EXISTING_ADB}${NC}"
  echo -e "${GREEN}✓ emulator binary found: ${EXISTING_EMU}${NC}"
else
  echo -e "Accepting SDK licenses..."
  yes | "${SDKMANAGER}" --sdk_root="${ANDROID_HOME}" --licenses >/dev/null 2>&1 || true

  echo -e "Installing: platform-tools, emulator, ${PLATFORM_PKG}, ${BUILD_TOOLS_PKG}, ${SYSTEM_IMAGE}"
  echo -e "(This downloads ~1.5 GB and may take 2-4 minutes depending on network speed)..."

  "${SDKMANAGER}" --sdk_root="${ANDROID_HOME}" \
    "platform-tools" \
    "emulator" \
    "${PLATFORM_PKG}" \
    "${BUILD_TOOLS_PKG}" \
    "${SYSTEM_IMAGE}"

  echo -e "${GREEN}✓ Android SDK packages installed successfully.${NC}"
fi

# ------------------------------------------------------------------------------
# STEP 5: Create or Verify Android Virtual Device (AVD)
# ------------------------------------------------------------------------------
echo -e "\n${YELLOW}[5/6] Setting up Android Virtual Device (AVD)...${NC}"

EXISTING_AVD=$(find "${ANDROID_AVD_HOME}" -maxdepth 1 -name "*.ini" 2>/dev/null | head -n 1 || true)
if [[ -n "${EXISTING_AVD}" ]]; then
  DETECTED_NAME=$(basename "${EXISTING_AVD}" .ini)
  echo -e "${GREEN}✓ Existing AVD found: '${DETECTED_NAME}'.${NC}"
  AVD_NAME="${DETECTED_NAME}"
  sed -i "s|path=${HOME}/\.android/avd/|path=${ANDROID_AVD_HOME}/|g" "${EXISTING_AVD}" || true
else
  AVDMANAGER=""
  for candidate in "${ANDROID_HOME}/cmdline-tools/latest/bin/avdmanager" "${ANDROID_HOME}/cmdline-tools/bin/avdmanager"; do
    if [[ -f "${candidate}" ]]; then
      AVDMANAGER="${candidate}"
      break
    fi
  done

  if [[ -n "${AVDMANAGER}" ]]; then
    echo -e "Creating AVD '${AVD_NAME}' using system image '${SYSTEM_IMAGE}'..."
    echo "no" | "${AVDMANAGER}" create avd \
      --name "${AVD_NAME}" \
      --package "${SYSTEM_IMAGE}" \
      --device "pixel" \
      --force

    # Ensure path points to goinfre
    AVD_INI="${ANDROID_AVD_HOME}/${AVD_NAME}.ini"
    if [[ -f "${AVD_INI}" ]]; then
      sed -i "s|path=${HOME}/\.android/avd/|path=${ANDROID_AVD_HOME}/|g" "${AVD_INI}"
    fi

    # Tune AVD configuration for smooth performance
    AVD_CONFIG="${ANDROID_AVD_HOME}/${AVD_NAME}.avd/config.ini"
    if [[ -f "${AVD_CONFIG}" ]]; then
      {
        echo "hw.ramSize=2048"
        echo "vm.heapSize=384"
        echo "disk.dataPartition.size=6G"
        echo "hw.keyboard=yes"
        echo "hw.gpu.enabled=yes"
        echo "hw.gpu.mode=auto"
      } >> "${AVD_CONFIG}"
    fi
    echo -e "${GREEN}✓ AVD '${AVD_NAME}' created successfully.${NC}"
  else
    echo -e "${RED}Warning: avdmanager not found. Could not create AVD.${NC}"
  fi
fi

# ------------------------------------------------------------------------------
# STEP 6: Configure Shell Profiles (~/.zshrc and ~/.bashrc)
# ------------------------------------------------------------------------------
echo -e "\n${YELLOW}[6/6] Configuring Shell Environment (~/.zshrc & ~/.bashrc)...${NC}"

JAVA_EXPORT=""
if [[ -d "${PORTABLE_JDK_DIR}" ]]; then
  JAVA_EXPORT="export JAVA_HOME=\"${PORTABLE_JDK_DIR}\"
export PATH=\"\$JAVA_HOME/bin:\$PATH\""
fi

ENV_SNIPPET="# >>> 42 Android SDK Setup >>>
export ANDROID_HOME=\"${ANDROID_HOME}\"
export ANDROID_USER_HOME=\"${ANDROID_USER_HOME}\"
export ANDROID_AVD_HOME=\"${ANDROID_AVD_HOME}\"
${JAVA_EXPORT}
export PATH=\"\$ANDROID_HOME/cmdline-tools/latest/bin:\$ANDROID_HOME/platform-tools:\$ANDROID_HOME/emulator:\$PATH\"

# Music Room Development Aliases
alias start-emu=\"\$ANDROID_HOME/emulator/emulator -avd ${AVD_NAME} &\"
alias emu-reverse=\"adb reverse tcp:8081 tcp:8081 && adb reverse tcp:3000 tcp:3000\"
# <<< 42 Android SDK Setup <<<"

for RC_FILE in "${HOME}/.zshrc" "${HOME}/.bashrc"; do
  if [[ -f "${RC_FILE}" ]]; then
    if grep -q "# >>> 42 Android SDK Setup >>>" "${RC_FILE}"; then
      sed -i '/# >>> 42 Android SDK Setup >>>/,/# <<< 42 Android SDK Setup <<</d' "${RC_FILE}"
    fi
    echo "" >> "${RC_FILE}"
    echo "${ENV_SNIPPET}" >> "${RC_FILE}"
    echo -e "${GREEN}✓ Updated ${RC_FILE}${NC}"
  fi
done

# Hardware acceleration check (KVM)
echo -e "\n${BLUE}${BOLD}--- Hardware Acceleration Check ---${NC}"
if [[ -e /dev/kvm && -r /dev/kvm && -w /dev/kvm ]]; then
  echo -e "${GREEN}✓ KVM hardware acceleration is available (/dev/kvm).${NC}"
else
  echo -e "${YELLOW}Notice: Direct /dev/kvm write access not detected. Emulator will use swiftshader/lavapipe.${NC}"
fi

echo -e "\n${GREEN}${BOLD}======================================================================${NC}"
echo -e "${GREEN}${BOLD}             Android SDK & Emulator Setup Complete!                   ${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
echo -e "To load the new environment into your current terminal:"
echo -e "  ${CYAN}${BOLD}source ~/.zshrc${NC}  (or source ~/.bashrc)"
echo ""
echo -e "To start the emulator and configure Docker port bridges:"
echo -e "  ${CYAN}${BOLD}./scripts/start-emulator.sh${NC}"
echo ""
