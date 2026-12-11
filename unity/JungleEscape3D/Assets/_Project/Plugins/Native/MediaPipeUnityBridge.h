#pragma once

#ifdef _WIN32
  #define MP_EXPORT __declspec(dllexport)
#else
  #define MP_EXPORT __attribute__((visibility("default")))
#endif

extern "C" {
  MP_EXPORT int mp_init(const char* hand_model_path, const char* face_model_path, const char* pose_model_path);
  MP_EXPORT int mp_start_camera(int width, int height, int enable_hand, int enable_face, int enable_pose);
  MP_EXPORT void mp_stop_camera();
  MP_EXPORT int mp_poll_hand_landmarks(float* out_xy_42);
  MP_EXPORT int mp_poll_face_landmarks(float* out_xyz_792);
  MP_EXPORT int mp_poll_pose_landmarks(float* out_xyz_99);
  MP_EXPORT void mp_shutdown();
}
