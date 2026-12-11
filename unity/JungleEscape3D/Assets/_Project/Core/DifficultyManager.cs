using System;
using System.Collections.Generic;

namespace JungleEscape.Core
{
    public struct DifficultyState
    {
        public int Tier;
        public string Name;
        public float TargetSpeed;
        public float CurrentSpeed;
        public float ObstacleFrequency;
        public float PatternComplexity;
    }

    public struct DailyChallengeInfo
    {
        public string DateKey;
        public string Title;
        public int TargetCoins;
        public int TargetDistance;
        public int RewardCoins;
        public bool Completed;
    }

    public sealed class DifficultyManager
    {
        public const float MinSpeed = 14.0f;
        public const float MaxSpeed = 37.5f;

        private float _currentSpeed = MinSpeed;
        private GameMode _mode = GameMode.Classic;

        public void Reset(GameMode mode)
        {
            _mode = mode;
            _currentSpeed = mode == GameMode.Extreme ? 23.0f : MinSpeed;
        }

        public DifficultyState Evaluate(float distanceMeters, float dt, bool boostActive)
        {
            float effectiveDist = _mode == GameMode.Extreme ? distanceMeters + 2100f : distanceMeters;

            int tier;
            string name;
            float targetSpeed;
            float obstacleFrequency;
            float patternComplexity;

            if (effectiveDist < 500f)
            {
                float t = Math.Clamp(effectiveDist / 500f, 0f, 1f);
                tier = 1;
                name = "Easy";
                targetSpeed = Lerp(14.0f, 16.5f, t);
                obstacleFrequency = Lerp(0.34f, 0.46f, t);
                patternComplexity = Lerp(0.12f, 0.24f, t);
            }
            else if (effectiveDist < 1000f)
            {
                float t = (effectiveDist - 500f) / 500f;
                tier = 2;
                name = "Slightly Faster";
                targetSpeed = Lerp(16.5f, 19.5f, t);
                obstacleFrequency = Lerp(0.46f, 0.58f, t);
                patternComplexity = Lerp(0.24f, 0.38f, t);
            }
            else if (effectiveDist < 2000f)
            {
                float t = (effectiveDist - 1000f) / 1000f;
                tier = 3;
                name = "Medium";
                targetSpeed = Lerp(19.5f, 23.5f, t);
                obstacleFrequency = Lerp(0.58f, 0.72f, t);
                patternComplexity = Lerp(0.38f, 0.56f, t);
            }
            else if (effectiveDist < 3000f)
            {
                float t = (effectiveDist - 2000f) / 1000f;
                tier = 4;
                name = "Hard";
                targetSpeed = Lerp(23.5f, 27.5f, t);
                obstacleFrequency = Lerp(0.72f, 0.84f, t);
                patternComplexity = Lerp(0.56f, 0.74f, t);
            }
            else if (effectiveDist < 5000f)
            {
                float t = (effectiveDist - 3000f) / 2000f;
                tier = 5;
                name = "Very Hard";
                targetSpeed = Lerp(27.5f, 32.5f, t);
                obstacleFrequency = Lerp(0.84f, 0.93f, t);
                patternComplexity = Lerp(0.74f, 0.88f, t);
            }
            else
            {
                float extra = (effectiveDist - 5000f) / 3000f;
                tier = 6;
                name = "Extreme";
                targetSpeed = Math.Min(MaxSpeed, 32.5f + extra * 3.5f);
                obstacleFrequency = 0.97f;
                patternComplexity = 0.96f;
            }

            if (_mode == GameMode.CoinRush)
            {
                targetSpeed = Math.Min(targetSpeed, 25.0f);
                obstacleFrequency *= 0.7f;
            }
            else if (_mode == GameMode.Survival)
            {
                obstacleFrequency = Math.Min(1.0f, obstacleFrequency * 1.12f);
            }

            float boostedTarget = boostActive ? Math.Min(MaxSpeed + 6.5f, targetSpeed * 1.36f) : targetSpeed;
            _currentSpeed = Lerp(_currentSpeed, boostedTarget, Math.Min(1f, dt * 2.2f));

            return new DifficultyState
            {
                Tier = tier,
                Name = name,
                TargetSpeed = targetSpeed,
                CurrentSpeed = _currentSpeed,
                ObstacleFrequency = obstacleFrequency,
                PatternComplexity = patternComplexity
            };
        }

        public float GetSpeedMultiplier() => _currentSpeed / MinSpeed;

        public static DailyChallengeInfo GetTodayChallenge(IReadOnlyCollection<string> completedDates)
        {
            DateTime now = DateTime.Now;
            string dateKey = $"{now.Year:D4}-{now.Month:D2}-{now.Day:D2}";
            int seed = now.Year * 10000 + now.Month * 100 + now.Day;

            int targetCoins = 25 + (seed % 4) * 15;
            int targetDistance = 450 + ((seed >> 2) % 4) * 200;
            int rewardCoins = 120 + (seed % 3) * 40;

            bool completed = false;
            foreach (string d in completedDates)
            {
                if (d == dateKey)
                {
                    completed = true;
                    break;
                }
            }

            return new DailyChallengeInfo
            {
                DateKey = dateKey,
                Title = $"Reach {targetDistance}m & Collect {targetCoins} Coins",
                TargetCoins = targetCoins,
                TargetDistance = targetDistance,
                RewardCoins = rewardCoins,
                Completed = completed
            };
        }

        private static float Lerp(float a, float b, float t) => a + (b - a) * Math.Clamp(t, 0f, 1f);
    }
}
