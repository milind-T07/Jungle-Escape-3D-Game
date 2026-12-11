#include "MediaPipeUnityBridge.h"
#include <atomic>
#include <cstring>
#include <mutex>
#include <string>

namespace {
struct BridgeState {
  std::atomic<bool> initialized{false};
  std::atomic<bool> camera_running{false};
  std::string hand_model;
  std::string face_model;
  std::string pose_model;
  std::mutex mtx;
  bool has_hand = false;
  bool has_face = false;
  bool has_pose = false;
  float hand_xy[42]{};
  float face_xyz[264 * 3]{};
  float pose_xyz[33 * 3]{};
};

BridgeState& state() {
  static BridgeState s;
  return s;
}
}  // namespace

extern "C" {

int mp_init(const char* hand_model_path, const char* face_model_path, const char* pose_model_path) {
  auto& s = state();
  s.hand_model = hand_model_path ? hand_model_path : "";
  s.face_model = face_model_path ? face_model_path : "";
  s.pose_model = pose_model_path ? pose_model_path : "";
  // Wire MediaPipe C++ Graph / Tasks Vision Hand/GestureRecognizer, FaceLandmarker & PoseLandmarker here
  // when linking libmediapipe.a / libmediapipe.so / mediapipe.xcframework.
  s.initialized.store(true);
  return 0;
}

int mp_start_camera(int /*width*/, int /*height*/, int /*enable_hand*/, int /*enable_face*/, int /*enable_pose*/) {
  auto& s = state();
  if (!s.initialized.load()) return -1;
  s.camera_running.store(true);
  return 0;
}

void mp_stop_camera() {
  auto& s = state();
  s.camera_running.store(false);
  std::lock_guard<std::mutex> lock(s.mtx);
  s.has_hand = false;
  s.has_face = false;
  s.has_pose = false;
}

int mp_poll_hand_landmarks(float* out_xy_42) {
  auto& s = state();
  if (!s.camera_running.load() || !out_xy_42) return 0;
  std::lock_guard<std::mutex> lock(s.mtx);
  if (!s.has_hand) return 0;
  std::memcpy(out_xy_42, s.hand_xy, sizeof(s.hand_xy));
  return 1;
}

int mp_poll_face_landmarks(float* out_xyz_792) {
  auto& s = state();
  if (!s.camera_running.load() || !out_xyz_792) return 0;
  std::lock_guard<std::mutex> lock(s.mtx);
  if (!s.has_face) return 0;
  std::memcpy(out_xyz_792, s.face_xyz, sizeof(s.face_xyz));
  return 1;
}

int mp_poll_pose_landmarks(float* out_xyz_99) {
  auto& s = state();
  if (!s.camera_running.load() || !out_xyz_99) return 0;
  std::lock_guard<std::mutex> lock(s.mtx);
  if (!s.has_pose) return 0;
  std::memcpy(out_xyz_99, s.pose_xyz, sizeof(s.pose_xyz));
  return 1;
}

void mp_shutdown() {
  mp_stop_camera();
  state().initialized.store(false);
}

}  // extern "C"
