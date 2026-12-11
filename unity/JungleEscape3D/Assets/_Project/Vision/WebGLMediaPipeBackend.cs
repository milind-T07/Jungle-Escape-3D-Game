using System.Runtime.InteropServices;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Unity WebGL browser backend bridging via MediaPipeBridge.jslib to @mediapipe/tasks-vision
    /// (Hand/GestureRecognizer, FaceLandmarker, and PoseLandmarker).
    /// </summary>
    public sealed class WebGLMediaPipeBackend : IMediaPipeBackend
    {
        [DllImport("__Internal")] private static extern void WebMP_StartCamera(int enableHand, int enableFace, int enablePose);
        [DllImport("__Internal")] private static extern void WebMP_StopCamera();

        public bool IsRunning { get; private set; }

        public void StartCamera(bool enableHand, bool enableFace, bool enablePose = false)
        {
            IsRunning = true;
#if UNITY_WEBGL && !UNITY_EDITOR
            WebMP_StartCamera(enableHand ? 1 : 0, enableFace ? 1 : 0, enablePose ? 1 : 0);
#endif
        }

        public void StopCamera()
        {
            IsRunning = false;
#if UNITY_WEBGL && !UNITY_EDITOR
            WebMP_StopCamera();
#endif
        }

        public void PollLatestLandmarks(
            FingerGestureRecognizer fingerRecognizer,
            HeadGestureRecognizer headRecognizer,
            BodyTrackingManager bodyTracker,
            GestureSettingsManager settings,
            float timeMs)
        {
            // Landmarks pushed asynchronously via JS -> SendMessage / shared buffer callback
        }

        public void Dispose() => StopCamera();
    }
}
