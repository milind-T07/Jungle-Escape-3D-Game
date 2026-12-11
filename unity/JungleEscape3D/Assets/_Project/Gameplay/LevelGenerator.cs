using System.Collections.Generic;
using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Gameplay
{
    public sealed class LevelGenerator
    {
        private static readonly int[] Lanes = { -1, 0, 1 };
        private int _generatedChunks;
        private string _lastPattern = string.Empty;

        public void Reset()
        {
            _generatedChunks = 0;
            _lastPattern = string.Empty;
        }

        public struct SpawnPlanItem
        {
            public string Kind; // "rock", "fire-trap", "broken-bridge", "falling-tree", "moving-barrier", "rotating", "low-ceiling", "coin", "gem", "powerup"
            public int Lane;
            public float LocalZ;
            public float Height;
        }

        public List<SpawnPlanItem> PlanChunk(float chunkStartZ, DifficultyState diff, GameMode mode, SpecialEventType activeEvent)
        {
            _generatedChunks++;
            var plan = new List<SpawnPlanItem>();

            if (_generatedChunks <= 2)
            {
                SpawnCoinLine(plan, 0, chunkStartZ + 4f, 5, 2.3f, 0.95f);
                return plan;
            }

            if (activeEvent == SpecialEventType.TreasureVault || activeEvent == SpecialEventType.BonusCoins)
            {
                foreach (int lane in Lanes)
                    SpawnCoinLine(plan, lane, chunkStartZ + 4f, 5, 2.2f, 0.95f);
                return plan;
            }

            if (activeEvent == SpecialEventType.NarrowBridge)
            {
                plan.Add(new SpawnPlanItem { Kind = "broken-bridge", Lane = -1, LocalZ = chunkStartZ + 7f });
                plan.Add(new SpawnPlanItem { Kind = "broken-bridge", Lane = 1, LocalZ = chunkStartZ + 7f });
                SpawnCoinLine(plan, 0, chunkStartZ + 4f, 6, 2.2f, 0.95f);
                return plan;
            }

            PlanWave(plan, chunkStartZ + 6.8f, diff, mode);
            if (Random.value < diff.ObstacleFrequency)
                PlanWave(plan, chunkStartZ + 19.5f, diff, mode);

            float powerChance = mode == GameMode.CoinRush ? 0.34f : 0.16f;
            if (_generatedChunks > 3 && Random.value < powerChance)
                plan.Add(new SpawnPlanItem { Kind = "powerup", Lane = Lanes[Random.Range(0, 3)], LocalZ = chunkStartZ + 13f, Height = 1.25f });

            return plan;
        }

        private void PlanWave(List<SpawnPlanItem> plan, float z, DifficultyState diff, GameMode mode)
        {
            var candidates = new List<string> { "lane-block", "low-ceiling" };
            if (diff.Tier >= 2) candidates.Add("moving-barrier");
            if (diff.Tier >= 3) candidates.Add("rotating");
            if (diff.Tier >= 4) candidates.Add("falling-tree");

            candidates.RemoveAll(c => c == _lastPattern && candidates.Count > 1);
            string chosen = candidates[Random.Range(0, candidates.Count)];
            _lastPattern = chosen;

            if (chosen == "low-ceiling")
            {
                plan.Add(new SpawnPlanItem { Kind = "low-ceiling", Lane = 0, LocalZ = z });
                if (mode != GameMode.Survival) SpawnCoinLine(plan, 0, z - 2f, 3, 2f, 0.55f);
                return;
            }

            if (chosen == "moving-barrier" || chosen == "rotating" || chosen == "falling-tree")
            {
                int lane = Lanes[Random.Range(0, 3)];
                plan.Add(new SpawnPlanItem { Kind = chosen, Lane = lane, LocalZ = z });
                return;
            }

            // Guarantee >= 1 clear lane
            int safeLane = Lanes[Random.Range(0, 3)];
            string[] singles = { "rock", "fire-trap", "broken-bridge" };
            foreach (int l in Lanes)
            {
                if (l == safeLane) continue;
                if (l == 0 || Random.value < diff.PatternComplexity * 0.72f)
                    plan.Add(new SpawnPlanItem { Kind = singles[Random.Range(0, singles.Length)], Lane = l, LocalZ = z });
            }

            if (mode != GameMode.Survival)
                SpawnCoinLine(plan, safeLane, z - 2f, 4, 2.1f, 0.95f);
        }

        private static void SpawnCoinLine(List<SpawnPlanItem> plan, int lane, float startZ, int count, float spacing, float y)
        {
            for (int i = 0; i < count; i++)
                plan.Add(new SpawnPlanItem { Kind = "coin", Lane = lane, LocalZ = startZ + i * spacing, Height = y });
        }
    }
}
