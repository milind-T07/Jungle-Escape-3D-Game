using System;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Wraps MediaPipe FaceLandmarker head orientation (One Euro filtered yaw/pitch/roll)
    /// and facial expression / micro-gesture detectors (smile, brow raise, double blink, double nod).
    /// </summary>
    public sealed class FaceTrackingManager
    {
        private readonly OneEuroFilter3D _poseFilter = new OneEuroFilter3D(1.2f, 0.06f);

        private int _blinkCount;
        private float _lastBlinkMs = -10000f;
        private bool _eyesClosed;

        private int _nodCount;
        private float _lastNodMs = -10000f;
        private bool _nodDownActive;

        private float _lastExprMs = -10000f;

        public float Yaw { get; private set; }
        public float Pitch { get; private set; }
        public float Roll { get; private set; }
        public bool HasFace { get; private set; }
        public float Confidence { get; private set; }

        public event Action<GameSemanticCommand, string> OnFaceCommand;

        public void FeedLandmarks(
            (float x, float y, float z)[] landmarks,
            float timeMs,
            HeadGestureRecognizer headRecognizer = null,
            float smileScore = 0f,
            float browInnerUpScore = 0f,
            float eyeBlinkScore = 0f)
        {
            if (landmarks == null || landmarks.Length < 264)
            {
                HasFace = false;
                Confidence = 0f;
                return;
            }

            HasFace = true;
            Confidence = 0.88f;

            // Compute raw yaw/pitch/roll from nose/cheeks/forehead/chin similarly to HeadGestureRecognizer
            var nose = landmarks[1];
            var leftCheek = landmarks[234];
            var rightCheek = landmarks[454];
            float cheekMidX = (leftCheek.x + rightCheek.x) * 0.5f;
            float cheekWidth = Math.Max(0.05f, Math.Abs(rightCheek.x - leftCheek.x));
            float rawYaw = ((nose.x - cheekMidX) / (cheekWidth * 0.5f)) * 42f;

            var forehead = landmarks[10];
            var chin = landmarks[152];
            float faceMidY = (forehead.y + chin.y) * 0.5f;
            float faceHeight = Math.Max(0.05f, Math.Abs(chin.y - forehead.y));
            float rawPitch = ((nose.y - faceMidY) / (faceHeight * 0.5f)) * 45f;

            float dy = landmarks[263].y - landmarks[33].y;
            float dx = landmarks[263].x - landmarks[33].x;
            float rawRoll = (float)(Math.Atan2(dy, dx) * (180.0 / Math.PI));

            var filtered = _poseFilter.Filter(rawYaw, rawPitch, rawRoll, timeMs * 0.001f);
            Yaw = filtered.x;
            Pitch = filtered.y;
            Roll = filtered.z;

            headRecognizer?.FeedPose(Yaw, Pitch, Roll, timeMs);

            EvaluateBlendshapes(smileScore, browInnerUpScore, eyeBlinkScore, Pitch, timeMs);
        }

        private void EvaluateBlendshapes(float smile, float browUp, float blink, float pitch, float nowMs)
        {
            if ((nowMs - _lastExprMs) >= 1200f)
            {
                if (smile >= 0.62f)
                {
                    _lastExprMs = nowMs;
                    OnFaceCommand?.Invoke(GameSemanticCommand.Bonus, "SMILE_BONUS");
                }
                else if (browUp >= 0.58f)
                {
                    _lastExprMs = nowMs;
                    OnFaceCommand?.Invoke(GameSemanticCommand.PowerUp, "BROW_RAISE");
                }
            }

            // Double blink -> Pause confirmation
            if (blink >= 0.55f && !_eyesClosed)
            {
                _eyesClosed = true;
                if (nowMs - _lastBlinkMs <= 650f)
                {
                    _blinkCount++;
                    if (_blinkCount >= 2)
                    {
                        _blinkCount = 0;
                        OnFaceCommand?.Invoke(GameSemanticCommand.Pause, "DOUBLE_BLINK");
                    }
                }
                else
                {
                    _blinkCount = 1;
                }
                _lastBlinkMs = nowMs;
            }
            else if (blink < 0.30f)
            {
                _eyesClosed = false;
            }

            // Two rapid head nods -> Speed boost
            if (pitch >= 14f && !_nodDownActive)
            {
                _nodDownActive = true;
                if (nowMs - _lastNodMs <= 750f)
                {
                    _nodCount++;
                    if (_nodCount >= 2)
                    {
                        _nodCount = 0;
                        OnFaceCommand?.Invoke(GameSemanticCommand.Boost, "DOUBLE_NOD");
                    }
                }
                else
                {
                    _nodCount = 1;
                }
                _lastNodMs = nowMs;
            }
            else if (pitch < 6f)
            {
                _nodDownActive = false;
            }
        }

        public void ResetFilters()
        {
            _poseFilter.Reset();
            HasFace = false;
            Confidence = 0f;
            _blinkCount = 0;
            _nodCount = 0;
        }
    }
}
