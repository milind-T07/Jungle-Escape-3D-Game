using System;
using System.Collections.Generic;

namespace JungleEscape.Vision
{
    public readonly struct RecognizedPoseEvent
    {
        public readonly string PoseName;
        public readonly GameSemanticCommand Command;
        public readonly float Confidence;

        public RecognizedPoseEvent(string poseName, GameSemanticCommand command, float confidence)
        {
            PoseName = poseName;
            Command = command;
            Confidence = confidence;
        }
    }

    /// <summary>
    /// Temporal 3-frame debounced recognizer for discrete static hand poses and two-hand gestures.
    /// Prevents single-frame uncertainty from firing game actions.
    /// </summary>
    public sealed class HandPoseRecognizer
    {
        private string _candidatePose = "none";
        private int _streakFrames;
        private int _releaseFrames;
        private bool _lockedUntilNeutral;
        private double _lastTriggerMs = -10000;

        public string ActivePose { get; private set; } = "none";
        public float ActiveConfidence { get; private set; }

        public event Action<RecognizedPoseEvent> OnPoseCommand;

        public void Evaluate(IReadOnlyList<TrackedHandState> hands, GestureSettingsManager settings, float nowMs)
        {
            if (hands == null || hands.Count == 0)
            {
                _streakFrames = 0;
                _candidatePose = "none";
                _lockedUntilNeutral = false;
                ActivePose = "none";
                ActiveConfidence = 0f;
                return;
            }

            string detected = "none";
            float conf = 0f;

            // Check two-hand open palm gesture first when two hands are visible
            if (hands.Count >= 2 &&
                IsOpenPalm(hands[0]) && IsOpenPalm(hands[1]))
            {
                detected = "two_open_palms";
                conf = Math.Min(hands[0].NativeScore, hands[1].NativeScore);
                if (conf < 0.5f) conf = 0.85f;
            }
            else
            {
                var h = hands[0];
                float customThr = Math.Max(0.62f, settings.HandPoseMinConfidence);
                if (h.CustomPose == "pinch" && h.CustomConfidence >= customThr)
                {
                    detected = "pinch";
                    conf = h.CustomConfidence;
                }
                else if (!string.IsNullOrEmpty(h.NativeGesture) && h.NativeGesture != "None" && h.NativeScore >= settings.HandPoseMinConfidence)
                {
                    detected = NormalizeNativeName(h.NativeGesture);
                    conf = h.NativeScore;
                }
                else if (h.CustomConfidence >= customThr && h.CustomPose != "none")
                {
                    detected = h.CustomPose;
                    conf = h.CustomConfidence;
                }
            }

            ActivePose = detected;
            ActiveConfidence = conf;

            if (detected == "none")
            {
                _streakFrames = 0;
                _releaseFrames = 0;
                _candidatePose = "none";
                _lockedUntilNeutral = false;
                return;
            }

            if (_lockedUntilNeutral)
            {
                if (detected != _candidatePose)
                {
                    _releaseFrames++;
                    if (_releaseFrames >= 2)
                    {
                        _lockedUntilNeutral = false;
                        _releaseFrames = 0;
                        _candidatePose = detected;
                        _streakFrames = 1;
                    }
                }
                else
                {
                    _releaseFrames = 0;
                }
                return;
            }

            if (detected == _candidatePose)
                _streakFrames++;
            else
            {
                _candidatePose = detected;
                _streakFrames = 1;
            }

            if (_streakFrames >= 3 && (nowMs - _lastTriggerMs) >= settings.CooldownMs)
            {
                if (settings.HandPoseMap.TryGetValue(detected, out var cmd) && cmd != GameSemanticCommand.None)
                {
                    _lastTriggerMs = nowMs;
                    _lockedUntilNeutral = true;
                    OnPoseCommand?.Invoke(new RecognizedPoseEvent(detected, cmd, conf));
                }
            }
        }

        private static bool IsOpenPalm(TrackedHandState h)
            => NormalizeNativeName(h.NativeGesture) == "open_palm" || h.CustomPose == "open_palm";

        private static string NormalizeNativeName(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "none";
            return raw.ToLowerInvariant() switch
            {
                "open_palm" => "open_palm",
                "closed_fist" => "closed_fist",
                "thumb_up" => "thumbs_up",
                "thumb_down" => "thumbs_down",
                "victory" => "victory",
                "pointing_up" => "pointing",
                _ => raw.ToLowerInvariant()
            };
        }
    }
}
