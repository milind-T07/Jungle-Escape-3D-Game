using System;

namespace JungleEscape.Core
{
    public sealed class ScoreManager
    {
        private readonly DifficultyManager _difficulty = new DifficultyManager();

        private float _score;
        private float _distance;
        private int _coins;
        private int _gems;
        private int _artifacts;
        private float _elapsedTime;
        private int _obstaclesAvoided;
        private float _peakSpeed = DifficultyManager.MinSpeed;
        private GameMode _mode = GameMode.Classic;
        private DifficultyState _lastDiffState;
        private bool _dailyCompletedThisRun;

        public float Distance => _distance;
        public float CurrentSpeed => _lastDiffState.CurrentSpeed;
        public float PeakSpeed => _peakSpeed;
        public DifficultyState LastDifficulty => _lastDiffState;

        public void Reset(GameMode mode)
        {
            _mode = mode;
            _score = 0f;
            _distance = 0f;
            _coins = 0;
            _gems = 0;
            _artifacts = 0;
            _elapsedTime = 0f;
            _obstaclesAvoided = 0;
            _dailyCompletedThisRun = false;

            _difficulty.Reset(mode);
            _lastDiffState = _difficulty.Evaluate(0f, 0.016f, false);
            _peakSpeed = _lastDiffState.CurrentSpeed;
        }

        public DifficultyState UpdateRun(float dt, bool boostActive, bool scoreMultiplierActive)
        {
            _elapsedTime += dt;
            _lastDiffState = _difficulty.Evaluate(_distance, dt, boostActive);

            float speed = _lastDiffState.CurrentSpeed;
            if (speed > _peakSpeed) _peakSpeed = speed;

            float deltaDist = speed * dt;
            _distance += deltaDist;
            _score += deltaDist * 2.4f * (scoreMultiplierActive ? 2f : 1f);
            return _lastDiffState;
        }

        public void AddPickup(int coinValue, int scoreBonus, string kind, bool doubleScore)
        {
            _coins += coinValue;
            _score += scoreBonus * (doubleScore ? 2 : 1);
            if (kind == "gem") _gems += 1;
            else if (kind == "artifact") _artifacts += 1;
        }

        public void AddAvoidedObstacles(int count, bool doubleScore)
        {
            if (count <= 0) return;
            _obstaclesAvoided += count;
            _score += count * 15 * (doubleScore ? 2 : 1);
        }

        public void AddNearMissBonus(bool doubleScore)
        {
            _score += 50 * (doubleScore ? 2 : 1);
        }

        public bool CheckDailyProgress(DailyChallengeInfo challenge, out string text)
        {
            if (_mode != GameMode.DailyChallenge)
            {
                text = string.Empty;
                return false;
            }

            bool done = _distance >= challenge.TargetDistance && _coins >= challenge.TargetCoins;
            bool newlyCompleted = false;
            if (done && !_dailyCompletedThisRun && !challenge.Completed)
            {
                _dailyCompletedThisRun = true;
                newlyCompleted = true;
            }

            text = done || challenge.Completed
                ? "DAILY COMPLETE"
                : $"DAILY: {(int)_distance}/{challenge.TargetDistance}m • {_coins}/{challenge.TargetCoins}c";
            return newlyCompleted;
        }

        public RunStats GetSnapshot(BiomeType biome, string failureReason = "", bool isNewRecord = false, string dailyText = "", string activeEventLabel = "")
        {
            return new RunStats
            {
                Score = (int)Math.Floor(_score),
                Distance = (int)Math.Floor(_distance),
                Coins = _coins,
                Gems = _gems,
                Artifacts = _artifacts,
                ElapsedTime = _elapsedTime,
                SpeedMetersPerSec = (float)Math.Round(_lastDiffState.CurrentSpeed, 1),
                SpeedMultiplier = _difficulty.GetSpeedMultiplier(),
                DifficultyName = _lastDiffState.Name,
                DifficultyTier = _lastDiffState.Tier,
                ObstaclesAvoided = _obstaclesAvoided,
                CurrentBiome = biome,
                FailureReason = failureReason,
                IsNewRecord = isNewRecord,
                Mode = _mode,
                DailyProgressText = dailyText,
                ActiveEventLabel = activeEventLabel
            };
        }
    }
}
