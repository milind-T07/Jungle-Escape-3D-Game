using System.Collections.Generic;

namespace JungleEscape.Core
{
    public readonly struct AchievementDefinition
    {
        public readonly string Id;
        public readonly string Title;
        public readonly int RewardCoins;

        public AchievementDefinition(string id, string title, int rewardCoins)
        {
            Id = id;
            Title = title;
            RewardCoins = rewardCoins;
        }
    }

    public sealed class AchievementService
    {
        public static readonly IReadOnlyList<AchievementDefinition> Catalog = new[]
        {
            new AchievementDefinition("dist_500", "Jungle Runner (500m)", 50),
            new AchievementDefinition("dist_2000", "Temple Pathfinder (2,000m)", 150),
            new AchievementDefinition("coins_50", "Treasure Seeker (50 Coins Run)", 75),
            new AchievementDefinition("avoid_25", "Reflex Master (25 Obstacles Run)", 80),
            new AchievementDefinition("speed_28", "Blazing Sprint (28 m/s)", 100)
        };

        private readonly SaveSystem _save;

        public AchievementService(SaveSystem save)
        {
            _save = save;
        }

        public List<AchievementDefinition> EvaluateRun(int distance, int coins, int avoided, float speed)
        {
            var newlyUnlocked = new List<AchievementDefinition>();

            TryUnlock(distance >= 500, "dist_500", newlyUnlocked);
            TryUnlock(distance >= 2000, "dist_2000", newlyUnlocked);
            TryUnlock(coins >= 50, "coins_50", newlyUnlocked);
            TryUnlock(avoided >= 25, "avoid_25", newlyUnlocked);
            TryUnlock(speed >= 28f, "speed_28", newlyUnlocked);

            if (newlyUnlocked.Count > 0) _save.Save();
            return newlyUnlocked;
        }

        private void TryUnlock(bool condition, string id, List<AchievementDefinition> list)
        {
            if (!condition || _save.Data.unlockedAchievements.Contains(id)) return;
            foreach (var def in Catalog)
            {
                if (def.Id == id)
                {
                    _save.Data.unlockedAchievements.Add(id);
                    _save.Data.totalCoins += def.RewardCoins;
                    list.Add(def);
                    break;
                }
            }
        }
    }
}
