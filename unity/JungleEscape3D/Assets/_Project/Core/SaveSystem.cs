using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace JungleEscape.Core
{
    [Serializable]
    public sealed class GameSettingsData
    {
        public float musicVolume = 0.55f;
        public float sfxVolume = 0.82f;
        public bool muted = false;
        public GraphicsQuality graphicsQuality = GraphicsQuality.High;
        public ControlMode preferredControl = ControlMode.Keyboard;
        public float fingerThreshold = 0.28f;
        public int fingerCooldownMs = 480;
        public HeadSensitivityPreset headPreset = HeadSensitivityPreset.Medium;
        public float headThresholdDeg = 13f;
        public int headCooldownMs = 500;
        public bool doubleJumpEnabled = true;
        public CharacterId selectedCharacter = CharacterId.DefaultAdventurer;
        public GameMode selectedGameMode = GameMode.Classic;
    }

    [Serializable]
    public sealed class PowerUpLevelsData
    {
        public int magnet = 1;
        public int shield = 1;
        public int boost = 1;
        public int multiplier = 1;
        public int healthProtection = 1;

        public int GetLevel(PowerUpType type) => type switch
        {
            PowerUpType.Magnet => magnet,
            PowerUpType.Shield => shield,
            PowerUpType.Boost => boost,
            PowerUpType.Multiplier => multiplier,
            PowerUpType.HealthProtection => healthProtection,
            _ => 1
        };

        public void Increment(PowerUpType type)
        {
            switch (type)
            {
                case PowerUpType.Magnet: if (magnet < 5) magnet++; break;
                case PowerUpType.Shield: if (shield < 5) shield++; break;
                case PowerUpType.Boost: if (boost < 5) boost++; break;
                case PowerUpType.Multiplier: if (multiplier < 5) multiplier++; break;
                case PowerUpType.HealthProtection: if (healthProtection < 5) healthProtection++; break;
            }
        }
    }

    [Serializable]
    public sealed class SaveData
    {
        public int bestScore = 0;
        public int longestDistance = 0;
        public int totalCoins = 0;
        public int totalGamesPlayed = 0;
        public float totalSurvivalTime = 0f;
        public float highestSpeed = 0f;
        public int totalObstaclesAvoided = 0;
        public List<CharacterId> unlockedCharacters = new List<CharacterId> { CharacterId.DefaultAdventurer };
        public List<string> unlockedAchievements = new List<string>();
        public List<string> completedDailyDates = new List<string>();
        public PowerUpLevelsData powerUpLevels = new PowerUpLevelsData();
        public GameSettingsData settings = new GameSettingsData();
    }

    public sealed class SaveSystem
    {
        private readonly string _filePath;
        public SaveData Data { get; private set; }

        public SaveSystem(string customPath = null)
        {
            _filePath = string.IsNullOrEmpty(customPath)
                ? Path.Combine(Application.persistentDataPath, "jungle_escape_save_v3.json")
                : customPath;
            Data = Load();
        }

        private SaveData Load()
        {
            try
            {
                if (!File.Exists(_filePath)) return new SaveData();
                string json = File.ReadAllText(_filePath);
                SaveData loaded = JsonUtility.FromJson<SaveData>(json);
                if (loaded == null) return new SaveData();
                if (loaded.unlockedCharacters == null || loaded.unlockedCharacters.Count == 0)
                    loaded.unlockedCharacters = new List<CharacterId> { CharacterId.DefaultAdventurer };
                return loaded;
            }
            catch
            {
                return new SaveData();
            }
        }

        public void Save()
        {
            try
            {
                string dir = Path.GetDirectoryName(_filePath);
                if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(_filePath, JsonUtility.ToJson(Data, true));
            }
            catch
            {
                // Ignore storage write errors gracefully
            }
        }

        public bool UnlockCharacter(CharacterId id, int cost)
        {
            if (Data.unlockedCharacters.Contains(id)) return true;
            if (Data.totalCoins < cost) return false;
            Data.totalCoins -= cost;
            Data.unlockedCharacters.Add(id);
            Data.settings.selectedCharacter = id;
            Save();
            return true;
        }

        public bool UpgradePowerUp(PowerUpType type, int cost)
        {
            if (Data.powerUpLevels.GetLevel(type) >= 5 || Data.totalCoins < cost) return false;
            Data.totalCoins -= cost;
            Data.powerUpLevels.Increment(type);
            Save();
            return true;
        }

        public bool RecordRun(RunStats stats, float peakSpeed)
        {
            bool isNewRecord = stats.Score > Data.bestScore;
            if (isNewRecord) Data.bestScore = stats.Score;
            if (stats.Distance > Data.longestDistance) Data.longestDistance = stats.Distance;
            if (peakSpeed > Data.highestSpeed) Data.highestSpeed = peakSpeed;

            Data.totalCoins += stats.Coins;
            Data.totalGamesPlayed += 1;
            Data.totalSurvivalTime += stats.ElapsedTime;
            Data.totalObstaclesAvoided += stats.ObstaclesAvoided;
            Save();
            return isNewRecord;
        }

        public void ResetRecords()
        {
            var preservedSettings = Data.settings;
            var preservedChars = Data.unlockedCharacters;
            var preservedLevels = Data.powerUpLevels;
            Data = new SaveData
            {
                settings = preservedSettings,
                unlockedCharacters = preservedChars,
                powerUpLevels = preservedLevels
            };
            Save();
        }
    }
}
