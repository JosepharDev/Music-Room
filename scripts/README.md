# Android Host & Emulator Environment Automation for 42 School

Automated scripts for setting up the Android SDK, ADB, Emulator, and Docker port bridges on fresh 42 Linux workstations without filling the `$HOME` quota (using `/goinfre/$USER`).

---

## 🚀 Setup on a Fresh 42 Machine

When you switch to a new 42 workstation with no Android SDK or ADB installed:

1. Clone or open the project in your user folder or goinfre:
   ```bash
   cd /goinfre/$USER/Music-Room
   ```

2. Run the automated setup script:
   ```bash
   ./scripts/setup-android-env.sh
   ```

3. Reload your shell configuration:
   ```bash
   source ~/.zshrc    # (or source ~/.bashrc)
   ```

---

## 📱 What `setup-android-env.sh` Does

1. **Protects `$HOME` Storage Quota**:
   - 42 user accounts have a strict 4.7 GB limit.
   - Symlinks `~/.android` -> `/goinfre/$USER/.android` so large AVD images (~4–8 GB) never fill your home storage.
   - Symlinks `~/.gradle` -> `/goinfre/$USER/.gradle` to prevent build caching from exhausting quota.
2. **Checks / Installs Java (User Space)**:
   - Detects if system OpenJDK 17+ is present.
   - If missing, automatically downloads portable OpenJDK 17 directly into `/goinfre/$USER/jdk-17` (requires **no root / sudo**).
3. **Downloads Android SDK & Commandline Tools**:
   - Downloads official Google commandlinetools into `/goinfre/$USER/Android/Sdk`.
4. **Installs SDK Packages**:
   - `platform-tools` (provides `adb`)
   - `emulator` (Android emulator engine)
   - `platforms;android-34`
   - `build-tools;34.0.0`
   - `system-images;android-34;google_apis;x86_64` (or `arm64-v8a`)
5. **Creates and Tunes an AVD**:
   - Generates the virtual device `MusicRoom_Pixel` configured with optimal RAM (2048 MB) and storage (6 GB).
6. **Configures Shell Profiles**:
   - Adds `ANDROID_HOME`, `ANDROID_USER_HOME`, `ANDROID_AVD_HOME`, and `PATH` exports to `~/.zshrc` and `~/.bashrc`.
   - Adds convenient aliases:
     - `start-emu`: Starts the Android emulator in the background.
     - `emu-reverse`: Bridges ports 8081 (Metro) and 3000 (Backend) to the emulator.

---

## ⚡ Daily Development Workflow

Once installed, to start developing:

### Option A: Use the all-in-one start script
```bash
./scripts/start-emulator.sh
```
*(Or `./scripts/start-emulator.sh --headless` to run without a GUI window)*

This script will:
- Start the emulator if it isn't running.
- Wait until Android OS is fully booted (`sys.boot_completed == 1`).
- Run `adb reverse` for port 8081 (Metro Bundler) and port 3000 (NestJS Backend).
- Print ready-to-use URLs for Expo Go (`exp://localhost:8081`).

### Option B: Using shell aliases
```bash
start-emu
emu-reverse
```
