using System;
using JungleEscape.Core;

namespace JungleEscape.Vision
{
    public enum HeadGestureState { NoFace, Neutral, Left, Right, Jump, Slide }

    /// <summary>
    /// Pure C# port of the 4-direction Head Orientation (Yaw, Pitch, Roll) recognizer.
    /// Strict 1.2x orthogonal axis dominance eliminates cross-axis misfires.
    /// </summary>
    public sealed class HeadGestureRecognizer
    {
        private float _neutralYaw, _neutralPitch, _neutralRoll;
        private float _smoothedYaw, _smoothedPitch, _smoothedRoll;
        private float _thresholdDeg = 13f;
        private int _cooldownMs = 500;
        private const float HysteresisFactor = 0.55f;

        private bool _hasFace;
        private bool _verticalOnly;
        private bool _awaitingNeutral;
        private float _lastTriggerTimeMs = -9999f;

        public HeadGestureState CurrentGesture { get; private set; } = HeadGestureState.NoFace;
        public event Action<PlayerAction> OnAction;

        public void SetConfig(float thresholdDeg, int cooldownMs)
        {
            _thresholdDeg = Math.Clamp(thresholdDeg, 6f, 26f);
            _cooldownMs = Math.Clamp(cooldownMs, 300, 900);
        }

        public void SetVerticalOnly(bool verticalOnly) => _verticalOnly = verticalOnly;

        public bool RecalibrateNeutral()
        {
            if (!_hasFace)
            {
                _neutralYaw = _neutralPitch = _neutralRoll = 0f;
                return false;
            }
            _neutralYaw = _smoothedYaw;
            _neutralPitch = _smoothedPitch;
            _neutralRoll = _smoothedRoll;
            _awaitingNeutral = false;
            CurrentGesture = HeadGestureState.Neutral;
            return true;
        }

        public void FeedLandmarks(ReadOnlySpan<(float x, float y, float z)> landmarks, float timeMs)
        {
            if (landmarks.Length < 264)
            {
                _hasFace = false;
                CurrentGesture = HeadGestureState.NoFace;
                return;
            }

            var noseTip = landmarks[1];
            var subNose = landmarks[2];
            var forehead = landmarks[10];
            var leftOuter = landmarks[33];
            var rightOuter = landmarks[263];

            float leftMx = 1f - leftOuter.x;
            float rightMx = 1f - rightOuter.x;
            float noseMx = 1f - noseTip.x;
            float midMx = (leftMx + rightMx) * 0.5f;
            float midZ = (leftOuter.z + rightOuter.z) * 0.5f;

            const float rad2deg = 180f / (float)Math.PI;
            float yaw = (float)Math.Atan2(noseMx - midMx, Math.Max(0.02f, midZ - noseTip.z)) * rad2deg;
            float pitch = (float)Math.Atan2(subNose.z - forehead.z, Math.Max(0.03f, subNose.y - forehead.y)) * rad2deg;
            float roll = (float)Math.Atan2(leftOuter.y - rightOuter.y, Math.Max(0.02f, Math.Abs(leftMx - rightMx))) * rad2deg;

            FeedPose(yaw, pitch, roll, timeMs);
        }

        public void FeedPose(float yawDeg, float pitchDeg, float rollDeg, float timeMs)
        {
            if (!_hasFace)
            {
                _smoothedYaw = yawDeg;
                _smoothedPitch = pitchDeg;
                _smoothedRoll = rollDeg;
                _hasFace = true;
            }
            else
            {
                _smoothedYaw += (yawDeg - _smoothedYaw) * 0.35f;
                _smoothedPitch += (pitchDeg - _smoothedPitch) * 0.35f;
                _smoothedRoll += (rollDeg - _smoothedRoll) * 0.35f;
            }

            Evaluate(timeMs);
        }

        private void Evaluate(float nowMs)
        {
            float dYaw = _smoothedYaw - _neutralYaw;
            float dPitch = _smoothedPitch - _neutralPitch;
            float dRoll = _smoothedRoll - _neutralRoll;

            if (Math.Abs(dRoll) > 24f)
            {
                CurrentGesture = HeadGestureState.Neutral;
                return;
            }

            float threshYaw = _thresholdDeg;
            float threshPitch = Math.Max(5.5f, _thresholdDeg * 0.78f);

            if (_awaitingNeutral)
            {
                bool horizOk = _verticalOnly || Math.Abs(dYaw) < threshYaw * HysteresisFactor;
                bool vertOk = Math.Abs(dPitch) < threshPitch * HysteresisFactor;
                if (horizOk && vertOk)
                {
                    _awaitingNeutral = false;
                    CurrentGesture = HeadGestureState.Neutral;
                }
                return;
            }

            float exX = _verticalOnly ? 0f : Math.Abs(dYaw) / threshYaw;
            float exY = Math.Abs(dPitch) / threshPitch;

            if (exX < 1f && exY < 1f)
            {
                CurrentGesture = HeadGestureState.Neutral;
                return;
            }

            PlayerAction? action = null;
            if (!_verticalOnly && exX >= 1f && exX > exY * 1.2f)
            {
                if (dYaw < -threshYaw) { CurrentGesture = HeadGestureState.Left; action = PlayerAction.Left; }
                else if (dYaw > threshYaw) { CurrentGesture = HeadGestureState.Right; action = PlayerAction.Right; }
            }
            else if (exY >= 1f && (_verticalOnly || exY > exX * 1.2f))
            {
                if (dPitch < -threshPitch) { CurrentGesture = HeadGestureState.Jump; action = PlayerAction.Jump; }
                else if (dPitch > threshPitch) { CurrentGesture = HeadGestureState.Slide; action = PlayerAction.Slide; }
            }

            if (action.HasValue && nowMs - _lastTriggerTimeMs >= _cooldownMs)
            {
                _lastTriggerTimeMs = nowMs;
                _awaitingNeutral = true;
                OnAction?.Invoke(action.Value);
            }
        }
    }
}
