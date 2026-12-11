namespace JungleEscape.Core
{
    public enum GamePhase
    {
        Loading,
        Menu,
        Calibration,
        Rewards,
        Settings,
        Ready,
        Playing,
        Paused,
        GameOver
    }

    public enum ControlMode
    {
        Keyboard,
        MouseTouch,
        Finger,
        HandPose,
        Head,
        Body,
        Combined
    }

    public enum GraphicsQuality
    {
        Low,
        Medium,
        High
    }

    public enum HeadSensitivityPreset
    {
        Low,
        Medium,
        High,
        Custom
    }

    public enum PlayerAction
    {
        Left,
        Right,
        Jump,
        Slide
    }

    public enum GameMode
    {
        Classic,
        Extreme,
        CoinRush,
        Survival,
        DailyChallenge
    }

    public enum BiomeType
    {
        AncientJungle,
        TempleRuins,
        RiverBridges,
        MountainCliffs,
        UndergroundTemple,
        DangerousForest,
        AncientFireTemple,
        MysteriousNightJungle
    }

    public enum CharacterId
    {
        DefaultAdventurer,
        JungleExplorer,
        AncientWarrior,
        TempleGuardian,
        FuturisticExplorer
    }

    public enum PowerUpType
    {
        Magnet,
        Shield,
        Boost,
        Multiplier,
        HealthProtection
    }

    public enum SpecialEventType
    {
        None,
        MonsterChase,
        NarrowBridge,
        TreasureVault,
        BonusCoins,
        TempleStorm
    }

    public static class GameConstants
    {
        public const float LaneWidth = 2.7f;
        public const float TrackWidth = 8.6f;
        public const float ChunkLength = 26.0f;
    }

    public struct RunStats
    {
        public int Score;
        public int Distance;
        public int Coins;
        public int Gems;
        public int Artifacts;
        public float ElapsedTime;
        public float SpeedMetersPerSec;
        public float SpeedMultiplier;
        public string DifficultyName;
        public int DifficultyTier;
        public int ObstaclesAvoided;
        public BiomeType CurrentBiome;
        public string FailureReason;
        public bool IsNewRecord;
        public GameMode Mode;
        public string DailyProgressText;
        public string ActiveEventLabel;
    }
}
