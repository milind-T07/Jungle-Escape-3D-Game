using System;

namespace JungleEscape.Vision
{
    public interface IMediaPipeBackend : IDisposable
    {
        bool IsRunning { get; }
        void StartCamera(bool enableHand, bool enableFace, bool enablePose = false);
        void StopCamera();
        void PollLatestLandmarks(
            FingerGestureRecognizer fingerRecognizer,
            HeadGestureRecognizer headRecognizer,
            BodyTrackingManager bodyTracker,
            GestureSettingsManager settings,
            float timeMs
        );
    }
}
