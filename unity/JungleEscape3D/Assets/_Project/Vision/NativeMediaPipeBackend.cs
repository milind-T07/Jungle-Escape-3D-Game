using System;
using System.Runtime.InteropServices;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Native C++ plugin backend for Windows (.dll), macOS (.bundle), Android (.so), and iOS (.xcframework).
    /// Supports simultaneous Hand/Gesture, Face, and Pose landmarker polling.
    /// </summary>
    public sealed class NativeMediaPipeBackend : IMediaPipeBackend
    {
#if UNITY_IOS && !UNITY_EDITOR
        private const string PluginName = "__Internal";
#else
        private const string PluginName = "mediapipe_unity";
#endif

        [DllImport(PluginName)] private static extern int mp_init(string handModelPath, string faceModelPath, string poseModelPath);
        [DllImport(PluginName)] private static extern int mp_start_camera(int width, int height, int enableHand, int enableFace, int enablePose);
        [DllImport(PluginName)] private static extern void mp_stop_camera();
        [DllImport(PluginName)] private static extern int mp_poll_hand_landmarks(float[] outXY42);
        [DllImport(PluginName)] private static extern int mp_poll_face_landmarks(float[] outXYZ792);
        [DllImport(PluginName)] private static extern int mp_poll_pose_landmarks(float[] outXYZ99);
        [DllImport(PluginName)] private static extern void mp_shutdown();

        private readonly float[] _handBuffer = new float[42];
        private readonly float[] _faceBuffer = new float[264 * 3];
        private readonly float[] _poseBuffer = new float[33 * 3];
        private readonly (float x, float y)[] _handPts = new (float, float)[21];
        private readonly (float x, float y, float z)[] _facePts = new (float, float, float)[264];
        private readonly (float x, float y, float z)[] _posePts = new (float, float, float)[33];

        public bool IsRunning { get; private set; }

        public NativeMediaPipeBackend(string handTaskPath, string faceTaskPath, string poseTaskPath = "")
        {
            mp_init(handTaskPath, faceTaskPath, poseTaskPath);
        }

        public void StartCamera(bool enableHand, bool enableFace, bool enablePose = false)
        {
            IsRunning = mp_start_camera(640, 480, enableHand ? 1 : 0, enableFace ? 1 : 0, enablePose ? 1 : 0) == 0;
        }

        public void StopCamera()
        {
            mp_stop_camera();
            IsRunning = false;
        }

        public void PollLatestLandmarks(
            FingerGestureRecognizer fingerRecognizer,
            HeadGestureRecognizer headRecognizer,
            BodyTrackingManager bodyTracker,
            GestureSettingsManager settings,
            float timeMs)
        {
            if (!IsRunning) return;

            if (fingerRecognizer != null && mp_poll_hand_landmarks(_handBuffer) == 1)
            {
                for (int i = 0; i < 21; i++)
                    _handPts[i] = (_handBuffer[i * 2], _handBuffer[i * 2 + 1]);
                fingerRecognizer.FeedLandmarks(_handPts, timeMs);
            }

            if (headRecognizer != null && mp_poll_face_landmarks(_faceBuffer) == 1)
            {
                for (int i = 0; i < 264; i++)
                    _facePts[i] = (_faceBuffer[i * 3], _faceBuffer[i * 3 + 1], _faceBuffer[i * 3 + 2]);
                headRecognizer.FeedLandmarks(_facePts, timeMs);
            }

            if (bodyTracker != null && settings != null && mp_poll_pose_landmarks(_poseBuffer) == 1)
            {
                for (int i = 0; i < 33; i++)
                    _posePts[i] = (_poseBuffer[i * 3], _poseBuffer[i * 3 + 1], _poseBuffer[i * 3 + 2]);
                bodyTracker.FeedPoseLandmarks(_posePts, settings, timeMs);
            }
        }

        public void Dispose()
        {
            StopCamera();
            mp_shutdown();
        }
    }
}
