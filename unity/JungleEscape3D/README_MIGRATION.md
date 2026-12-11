# JUNGLE ESCAPE 3D — Unity 6 Cross-Platform Project

This folder contains the modular **Unity 6 + URP + C# + C++ Native Plugin + WebGL `.jslib` + UI Toolkit** migration codebase alongside the existing playable Vite/Three.js web game in the repository root.

---

## Current Verification Status (Verified Honestly)

- **Compiled Locally:** `Assets/_Project/Plugins/macOS/mediapipe_unity.bundle` compiled with Apple `clang++` (`arm64` Mach-O bundle, 0 warnings/errors).
- **Not Yet Built / Tested (Blocked on Missing Local Tools):**
  - **Unity 6 Editor**, **Blender 4.x**, **Android SDK (`adb`)**, and a **Windows** build host are not currently installed on this macOS machine.
  - Because Unity Editor is not present, **C# compilation inside Unity**, **Unity Test Framework (`RunnerTests.cs`)**, **Blender `.fbx` human models**, and **target builds (`WebGL`, `Windows`, `macOS`, `Android`, `iOS`)** have **NOT** been executed or verified yet.

---

## Setup & Per-Platform Build Checklist

1. **Install Required Tools:**
   - Install **Unity Hub** + **Unity 6 LTS** with build modules: **WebGL**, **macOS (IL2CPP)**, **Windows (IL2CPP/Mono)**, **Android (SDK/NDK/OpenJDK)**, and **iOS**.
   - Install **Blender 4.x** to sculpt & export the rigged Humanoid characters (`.fbx`), outfits, Monster Beast, and modular 26m temple/jungle kit into `Assets/_Project/Art/`.
   - Link Google's MediaPipe Tasks C++ binaries (`libmediapipe`) inside `Assets/_Project/Plugins/Native/MediaPipeUnityBridge.cpp` (or import `homuler/MediaPipeUnityPlugin` and adapt `NativeMediaPipeBackend.cs`).

2. **Create URP Profiles & Scenes inside Unity 6:**
   - Open `unity/JungleEscape3D` in Unity 6.
   - Create three URP Pipeline Assets (`URP_Low_Mobile`, `URP_Medium_Web`, `URP_High_Desktop`) and map them in **Project Settings → Quality**.
   - Run **Window → General → Test Runner → EditMode → Run All** to execute `JungleEscape.Tests.RunnerTests`.

3. **Build & Test Each Platform Separately:**
   - **macOS (`arm64`):** Build `.app`, verify `NSCameraUsageDescription`, test Keyboard, Head, Finger, and Combined modes with FaceTime camera.
   - **Web Browser (`WebGL`):** Build WebGL, serve over HTTPS/`localhost`, verify `MediaPipeBridge.jslib` bridges `@mediapipe/tasks-vision` landmarks cleanly.
   - **Windows (`x86_64`):** Build `.exe` with `mediapipe_unity.dll`, test D3D11/12 shadows, webcam, and 60 FPS.
   - **Android (`arm64-v8a`):** Build `.apk` with `CAMERA` permission, test via `adb` on device for touch swipes, front-camera tracking, and thermal stability.
   - **iOS (`arm64`):** Export Xcode project, build via `xcodebuild`, test on physical iPhone/iPad for Metal performance and Safe Area layout.
