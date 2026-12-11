using System;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Tracks 33 MediaPipe PoseLandmarker landmarks (filtered upper-body shoulders & wrists)
    /// to detect lean left/right and single/both raised arms.
    /// </summary>
    public sealed class BodyTrackingManager
    {
        private readonly OneEuroFilter2D _shoulderFilter = new OneEuroFilter2D(1.3f, 0.06f);
        private float _neutralMidX;
        private bool _hasNeutral;
        private float _lastTriggerMs = -10000f;
        private bool _requiresNeutral;

        public bool HasBody { get; private set; }
        public float Confidence { get; private set; }
        public float CurrentLeanX { get; private set; }

        public event Action<GameSemanticCommand, string> OnBodyCommand;

        public void CalibrateNeutral()
        {
            _hasNeutral = false;
            _requiresNeutral = false;
        }

        public void FeedPoseLandmarks((float x, float y, float z)[] landmarks, GestureSettingsManager settings, float nowMs)
        {
            if (landmarks == null || landmarks.Length < 17)
            {
                HasBody = false;
                Confidence = 0f;
                return;
            }

            HasBody = true;
            Confidence = 0.85f;

            var lShoulder = landmarks[11];
            var rShoulder = landmarks[12];
            var lWrist = landmarks[15];
            var rWrist = landmarks[16];

            float rawMidX = (lShoulder.x + rShoulder.x) * 0.5f;
            float rawMidY = (lShoulder.y + rShoulder.y) * 0.5f;
            var smooth = _shoulderFilter.Filter(rawMidX, rawMidY, nowMs * 0.001f);

            if (!_hasNeutral)
            {
                _neutralMidX = smooth.x;
                _hasNeutral = true;
            }

            CurrentLeanX = smooth.x - _neutralMidX;

            bool leftRaised = lWrist.y < (lShoulder.y - settings.BodyArmRaiseThreshold);
            bool rightRaised = rWrist.y < (rShoulder.y - settings.BodyArmRaiseThreshold);

            if ((nowMs - _lastTriggerMs) < settings.CooldownMs)
                return;

            if (leftRaised && rightRaised)
            {
                if (!_requiresNeutral)
                {
                    _lastTriggerMs = nowMs;
                    _requiresNeutral = true;
                    OnBodyCommand?.Invoke(GameSemanticCommand.Jump, "BOTH_ARMS_UP");
                }
                return;
            }

            if (Math.Abs(CurrentLeanX) <= settings.BodyLeanThreshold * 0.45f && !leftRaised && !rightRaised)
            {
                _requiresNeutral = false;
                return;
            }

            if (_requiresNeutral) return;

            if (CurrentLeanX <= -settings.BodyLeanThreshold)
            {
                _lastTriggerMs = nowMs;
                _requiresNeutral = true;
                OnBodyCommand?.Invoke(GameSemanticCommand.Left, "LEAN_LEFT");
            }
            else if (CurrentLeanX >= settings.BodyLeanThreshold)
            {
                _lastTriggerMs = nowMs;
                _requiresNeutral = true;
                OnBodyCommand?.Invoke(GameSemanticCommand.Right, "LEAN_RIGHT");
            }
            else if (leftRaised && !rightRaised)
            {
                _lastTriggerMs = nowMs;
                _requiresNeutral = true;
                OnBodyCommand?.Invoke(GameSemanticCommand.Shield, "LEFT_ARM_RAISED");
            }
            else if (rightRaised && !leftRaised)
            {
                _lastTriggerMs = nowMs;
                _requiresNeutral = true;
                OnBodyCommand?.Invoke(GameSemanticCommand.PowerUp, "RIGHT_ARM_RAISED");
            }
        }

        public void ResetFilters()
        {
            _shoulderFilter.Reset();
            _hasBodyReset();
        }

        private void _hasBodyReset()
        {
            HasBody = false;
            Confidence = 0f;
            _hasNeutral = false;
            _requiresNeutral = false;
        }
    }
}
