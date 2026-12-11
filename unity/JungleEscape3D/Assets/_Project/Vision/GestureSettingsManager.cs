using System;
using System.Collections.Generic;

namespace JungleEscape.Vision
{
    public enum GameSemanticCommand
    {
        None,
        Left,
        Right,
        Jump,
        Slide,
        Pause,
        Confirm,
        PowerUp,
        Shield,
        Boost,
        Bonus,
        Special,
        Select,
        ToggleGesture
    }

    public enum GestureSensitivityPreset
    {
        Low,
        Medium,
        High
    }

    /// <summary>
    /// Stores tunable multi-modal gesture thresholds, cooldowns, and configurable semantic mappings.
    /// </summary>
    public sealed class GestureSettingsManager
    {
        public float FingerThreshold = 0.28f;
        public float HeadYawThreshold = 13f;
        public float HeadPitchThreshold = 10f;
        public float BodyLeanThreshold = 0.085f;
        public float BodyArmRaiseThreshold = 0.06f;
        public float HandPoseMinConfidence = 0.62f;
        public float CooldownMs = 460f;
        public float CustomSensitivity = 0.55f;

        public readonly Dictionary<string, GameSemanticCommand> HandPoseMap = new Dictionary<string, GameSemanticCommand>
        {
            { "open_palm", GameSemanticCommand.Pause },
            { "closed_fist", GameSemanticCommand.Confirm },
            { "thumbs_up", GameSemanticCommand.PowerUp },
            { "thumbs_down", GameSemanticCommand.Slide },
            { "victory", GameSemanticCommand.Shield },
            { "pointing", GameSemanticCommand.Special },
            { "pinch", GameSemanticCommand.Select },
            { "two_open_palms", GameSemanticCommand.ToggleGesture },
            { "custom_1", GameSemanticCommand.Boost }
        };

        public void ApplySensitivityPreset(GestureSensitivityPreset preset)
        {
            switch (preset)
            {
                case GestureSensitivityPreset.Low:
                    FingerThreshold = 0.36f;
                    HeadYawThreshold = 17f;
                    HeadPitchThreshold = 13f;
                    BodyLeanThreshold = 0.11f;
                    CustomSensitivity = 0.30f;
                    break;
                case GestureSensitivityPreset.High:
                    FingerThreshold = 0.21f;
                    HeadYawThreshold = 9.5f;
                    HeadPitchThreshold = 7.5f;
                    BodyLeanThreshold = 0.06f;
                    CustomSensitivity = 0.85f;
                    break;
                default:
                    FingerThreshold = 0.28f;
                    HeadYawThreshold = 13f;
                    HeadPitchThreshold = 10f;
                    BodyLeanThreshold = 0.085f;
                    CustomSensitivity = 0.55f;
                    break;
            }
        }
    }
}
