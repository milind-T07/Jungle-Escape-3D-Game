using System;
using JungleEscape.Core;

namespace JungleEscape.Vision
{
    public enum FingerGestureState { NoFinger, Neutral, Left, Right, Jump, Slide }

    /// <summary>
    /// Rebuilt knuckle-relative index finger recognizer with 2-frame debounce,
    /// wrist-drift elimination, OneEuroFilter smoothing, auto-neutral bootstrap, and neutral lock.
    /// </summary>
    public sealed class FingerGestureRecognizer
    {
        private readonly OneEuroFilter2D _relFilter = new OneEuroFilter2D(2.1f, 0.14f);
        private float _neutralRelX;
        private float _neutralRelY = -0.82f;
        private bool _hasAutoNeutral;
        private float _autoSumX, _autoSumY;
        private int _autoCount;

        private float _smoothedRelX;
        private float _smoothedRelY = -0.82f;
        private float _prevRelX;
        private float _prevRelY = -0.82f;

        private float _baseThreshold = 0.25f;
        private int _cooldownMs = 450;
        private const float HysteresisFactor = 0.52f;
        private const int MinHoldFrames = 2;

        private float _rangeLeft, _rangeRight, _rangeUp, _rangeDown;
        private bool _learningRange;
        private bool _hasFinger;
        private bool _awaitingNeutral;
        private bool _horizontalOnly;
        private PlayerAction? _candidate;
        private int _holdFrames;
        private int _lostFrames;
        private float _lastTriggerTimeMs = -9999f;

        public FingerGestureState CurrentGesture { get; private set; } = FingerGestureState.NoFinger;
        public string LastReason { get; private set; } = "Idle";
        public event Action<PlayerAction> OnAction;

        public void SetConfig(float threshold, int cooldownMs)
        {
            _baseThreshold = Math.Clamp(threshold, 0.14f, 0.55f);
            _cooldownMs = Math.Clamp(cooldownMs, 300, 900);
        }

        public void SetHorizontalOnly(bool horizontalOnly) => _horizontalOnly = horizontalOnly;
        public void SetLearningRange(bool enabled) => _learningRange = enabled;

        public bool RecalibrateNeutral()
        {
            if (!_hasFinger)
            {
                _hasAutoNeutral = false;
                _autoSumX = _autoSumY = 0f;
                _autoCount = 0;
                _neutralRelX = 0f;
                _neutralRelY = -0.82f;
                LastReason = "Neutral auto-sample armed";
                return false;
            }
            _neutralRelX = _smoothedRelX;
            _neutralRelY = _smoothedRelY;
            _hasAutoNeutral = true;
            _rangeLeft = _rangeRight = _rangeUp = _rangeDown = 0f;
            _awaitingNeutral = false;
            _candidate = null;
            _holdFrames = 0;
            CurrentGesture = FingerGestureState.Neutral;
            LastReason = "Neutral captured";
            return true;
        }

        public void FeedLandmarks(ReadOnlySpan<(float x, float y)> landmarks, float timeMs)
        {
            if (landmarks.Length < 21)
            {
                _lostFrames++;
                if (_lostFrames >= 4)
                {
                    _hasFinger = false;
                    _awaitingNeutral = false;
                    _relFilter.Reset();
                    CurrentGesture = FingerGestureState.NoFinger;
                    LastReason = "No hand landmarks";
                }
                return;
            }

            _lostFrames = 0;
            var wrist = landmarks[0];
            var mcp5 = landmarks[5];
            var pip = landmarks[6];
            var dip = landmarks[7];
            var tip = landmarks[8];
            var midMcp = landmarks[9];
            var ringMcp = landmarks[13];
            var pinkyMcp = landmarks[17];

            float palmX = 1f - ((wrist.x + mcp5.x + midMcp.x + ringMcp.x + pinkyMcp.x) / 5f);
            float palmY = (wrist.y + mcp5.y + midMcp.y + ringMcp.y + pinkyMcp.y) / 5f;
            float palmScale = Math.Clamp(Hypot(midMcp.x - wrist.x, midMcp.y - wrist.y), 0.055f, 0.45f);

            float boneSum = Hypot(pip.x - mcp5.x, pip.y - mcp5.y)
                          + Hypot(dip.x - pip.x, dip.y - pip.y)
                          + Hypot(tip.x - dip.x, tip.y - dip.y);

            if (boneSum < palmScale * 0.22f)
            {
                _hasFinger = false;
                _candidate = null;
                _holdFrames = 0;
                CurrentGesture = FingerGestureState.NoFinger;
                LastReason = "Index occluded";
                return;
            }

            float anchorX = (1f - mcp5.x) * 0.78f + palmX * 0.22f;
            float anchorY = mcp5.y * 0.78f + palmY * 0.22f;
            float relX = ((1f - tip.x) - anchorX) / palmScale;
            float relY = (tip.y - anchorY) / palmScale;

            var sm = _relFilter.Filter(relX, relY, timeMs * 0.001f);
            FeedRelativeOffset(sm.x, sm.y, timeMs, skipInternalSmooth: true);
        }

        public void FeedRelativeOffset(float relX, float relY, float timeMs, bool skipInternalSmooth = false)
        {
            if (!_hasFinger)
            {
                _smoothedRelX = _prevRelX = relX;
                _smoothedRelY = _prevRelY = relY;
                _hasFinger = true;
            }
            else if (skipInternalSmooth)
            {
                _prevRelX = _smoothedRelX;
                _prevRelY = _smoothedRelY;
                _smoothedRelX = relX;
                _smoothedRelY = relY;
            }
            else
            {
                _prevRelX = _smoothedRelX;
                _prevRelY = _smoothedRelY;
                _smoothedRelX += (relX - _smoothedRelX) * 0.48f;
                _smoothedRelY += (relY - _smoothedRelY) * 0.48f;
            }

            Evaluate(timeMs);
        }

        private void Evaluate(float nowMs)
        {
            if (!_hasAutoNeutral)
            {
                float speed = Hypot(_smoothedRelX - _prevRelX, _smoothedRelY - _prevRelY);
                if (speed < 0.085f)
                {
                    _autoSumX += _smoothedRelX;
                    _autoSumY += _smoothedRelY;
                    _autoCount++;
                    if (_autoCount >= 6)
                    {
                        _neutralRelX = _autoSumX / _autoCount;
                        _neutralRelY = _autoSumY / _autoCount;
                        _hasAutoNeutral = true;
                    }
                    else
                    {
                        CurrentGesture = FingerGestureState.Neutral;
                        LastReason = $"Auto-neutral ({_autoCount}/6)";
                        return;
                    }
                }
            }

            float dx = _smoothedRelX - _neutralRelX;
            float dy = _smoothedRelY - _neutralRelY;

            if (_learningRange)
            {
                if (dx < 0) _rangeLeft = Math.Max(_rangeLeft, Math.Min(1.5f, -dx));
                if (dx > 0) _rangeRight = Math.Max(_rangeRight, Math.Min(1.5f, dx));
                if (dy < 0) _rangeUp = Math.Max(_rangeUp, Math.Min(1.5f, -dy));
                if (dy > 0) _rangeDown = Math.Max(_rangeDown, Math.Min(1.5f, dy));
            }

            float threshX = _baseThreshold;
            float threshY = _baseThreshold * 0.85f;
            if (_rangeLeft > 0.16f && _rangeRight > 0.16f && _rangeUp > 0.14f && _rangeDown > 0.14f)
            {
                float factor = 0.38f + ((_baseThreshold - 0.14f) / 0.41f) * 0.32f;
                threshX = Math.Clamp((_rangeLeft + _rangeRight) * 0.5f * factor * 0.65f + _baseThreshold * 0.35f, 0.15f, 0.55f);
                threshY = Math.Clamp((_rangeUp + _rangeDown) * 0.5f * factor * 0.65f + _baseThreshold * 0.30f, 0.14f, 0.48f);
            }

            float absDx = Math.Abs(dx);
            float absDy = Math.Abs(dy);

            if (_awaitingNeutral)
            {
                if (absDx < threshX * HysteresisFactor && (_horizontalOnly || absDy < threshY * HysteresisFactor))
                {
                    _awaitingNeutral = false;
                    _candidate = null;
                    _holdFrames = 0;
                    CurrentGesture = FingerGestureState.Neutral;
                    LastReason = "Returned to neutral";
                }
                return;
            }

            float vx = _smoothedRelX - _prevRelX;
            float vy = _smoothedRelY - _prevRelY;
            float scoreX = absDx / threshX + (Math.Sign(vx) == Math.Sign(dx) ? Math.Min(0.28f, Math.Abs(vx)) : 0f);
            float scoreY = _horizontalOnly ? 0f : absDy / threshY + (Math.Sign(vy) == Math.Sign(dy) ? Math.Min(0.28f, Math.Abs(vy)) : 0f);

            PlayerAction? action = null;
            if (scoreX >= 1f && (_horizontalOnly || scoreX >= scoreY))
            {
                if (dx < 0) { CurrentGesture = FingerGestureState.Left; action = PlayerAction.Left; }
                else { CurrentGesture = FingerGestureState.Right; action = PlayerAction.Right; }
            }
            else if (!_horizontalOnly && scoreY >= 1f)
            {
                if (dy < 0) { CurrentGesture = FingerGestureState.Jump; action = PlayerAction.Jump; }
                else { CurrentGesture = FingerGestureState.Slide; action = PlayerAction.Slide; }
            }

            if (!action.HasValue)
            {
                _candidate = null;
                _holdFrames = 0;
                CurrentGesture = FingerGestureState.Neutral;
                LastReason = $"Neutral dx={dx:F2} dy={dy:F2}";
                return;
            }

            if (action == _candidate) _holdFrames++;
            else { _candidate = action; _holdFrames = 1; }

            if (_holdFrames >= MinHoldFrames && nowMs - _lastTriggerTimeMs >= _cooldownMs)
            {
                _lastTriggerTimeMs = nowMs;
                _awaitingNeutral = true;
                LastReason = $"{action.Value} fired dx={dx:F2} dy={dy:F2}";
                OnAction?.Invoke(action.Value);
            }
        }

        private static float Hypot(float x, float y) => (float)Math.Sqrt(x * x + y * y);
    }
}
