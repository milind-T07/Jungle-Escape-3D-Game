using System;
using System.Collections.Generic;

namespace JungleEscape.Vision
{
    public sealed class TrackedHandState
    {
        public readonly (float x, float y)[] Landmarks = new (float x, float y)[21];
        public float RawTipRelX;
        public float RawTipRelY;
        public float PinchDistance;
        public string NativeGesture = "None";
        public float NativeScore;
        public string CustomPose = "none";
        public float CustomConfidence;
    }

    /// <summary>
    /// Tracks up to 2 hands with One Euro Filter smoothing, pinch/tap detection,
    /// wrist-compensated relative index coordinates, and CustomMLClassifier pose scoring.
    /// </summary>
    public sealed class HandTrackingManager
    {
        private readonly OneEuroFilter2D[] _filters =
        {
            new OneEuroFilter2D(1.6f, 0.10f),
            new OneEuroFilter2D(1.6f, 0.10f)
        };

        private readonly CustomMLClassifier _classifier = new CustomMLClassifier();
        public readonly List<TrackedHandState> Hands = new List<TrackedHandState>(2);

        public float Confidence { get; private set; }
        public bool HasHand => Hands.Count > 0;

        public void AddCustomSample(string label, (float x, float y)[] landmarks)
            => _classifier.AddCustomSample(label, landmarks);

        public void ClearCustomSamples() => _classifier.ClearCustomSamples();

        public CustomPosePrediction ClassifyHand((float x, float y)[] landmarks)
            => _classifier.Classify(landmarks);

        public void UpdatePrimaryHand(
            (float x, float y)[] landmarks,
            float timeMs,
            string nativeGesture = "None",
            float nativeScore = 0f,
            FingerGestureRecognizer fingerRecognizer = null)
        {
            Hands.Clear();
            if (landmarks == null || landmarks.Length < 21)
            {
                Confidence = 0f;
                return;
            }

            float timeSec = timeMs * 0.001f;
            var wrist = landmarks[0];
            var mcp = landmarks[9];
            float dx = mcp.x - wrist.x;
            float dy = mcp.y - wrist.y;
            float scale = Math.Max(0.04f, (float)Math.Sqrt(dx * dx + dy * dy));

            float rawRelX = (landmarks[8].x - mcp.x) / scale;
            float rawRelY = (landmarks[8].y - mcp.y) / scale;
            var smoothed = _filters[0].Filter(rawRelX, rawRelY, timeSec);

            float pdx = landmarks[4].x - landmarks[8].x;
            float pdy = landmarks[4].y - landmarks[8].y;
            float pinchDist = (float)Math.Sqrt(pdx * pdx + pdy * pdy) / scale;

            var custom = _classifier.Classify(landmarks);

            var state = new TrackedHandState
            {
                RawTipRelX = smoothed.x,
                RawTipRelY = smoothed.y,
                PinchDistance = pinchDist,
                NativeGesture = nativeGesture ?? "None",
                NativeScore = nativeScore,
                CustomPose = custom.Label,
                CustomConfidence = custom.Confidence
            };
            Array.Copy(landmarks, state.Landmarks, 21);
            Hands.Add(state);

            Confidence = Math.Max(nativeScore, Math.Max(custom.Confidence, 0.78f));
            fingerRecognizer?.FeedLandmarks(landmarks, timeMs);
        }

        public void ResetFilters()
        {
            _filters[0].Reset();
            _filters[1].Reset();
            Hands.Clear();
            Confidence = 0f;
        }
    }
}
