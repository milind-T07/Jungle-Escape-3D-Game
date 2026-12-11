import {
  AchievementDef,
  BiomeType,
  CharacterId,
  ControlMode,
  GameMode,
  GraphicsQuality,
  HeadSensitivityPreset,
  PowerUpType,
} from '../game/GameState';

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  { id: 'dist_500', title: 'Jungle Runner (500m)', rewardCoins: 50 },
  { id: 'dist_2000', title: 'Temple Pathfinder (2,000m)', rewardCoins: 150 },
  { id: 'coins_50', title: 'Treasure Seeker (50 Coins Run)', rewardCoins: 75 },
  { id: 'avoid_25', title: 'Reflex Master (25 Obstacles Run)', rewardCoins: 80 },
  { id: 'speed_28', title: 'Blazing Sprint (28 m/s)', rewardCoins: 100 },
];

export interface GameSettings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  preferredControl: ControlMode;
  gestureThreshold: number;
  gestureCooldownMs: number;
  headSensitivityPreset: HeadSensitivityPreset;
  headThresholdDeg: number;
  headCooldownMs: number;
  doubleJumpEnabled: boolean;
  selectedCharacter: CharacterId;
  selectedEnvironment: BiomeType | 'auto';
  selectedGameMode: GameMode;
}

export interface LeaderboardEntry {
  score: number;
  distance: number;
  coins: number;
  mode: GameMode;
  character: CharacterId;
  date: string;
}

export interface PowerUpUpgradeLevels {
  magnet: number;
  shield: number;
  boost: number;
  multiplier: number;
  'health-protection': number;
}

export interface SaveData {
  bestScore: number;
  longestDistance: number;
  totalCoins: number;
  totalGamesPlayed: number;
  totalSurvivalTime: number;
  highestSpeed: number;
  totalObstaclesAvoided: number;
  reviveTokens: number;
  unlockedCharacters: CharacterId[];
  unlockedEnvironments: BiomeType[];
  unlockedAchievements: string[];
  powerUpLevels: PowerUpUpgradeLevels;
  leaderboard: LeaderboardEntry[];
  completedDailyDates: string[];
  gestureCalibratedOnce: boolean;
  settings: GameSettings;
}

const STORAGE_KEY = 'jungle_escape_3d_realistic_v3';

const DEFAULT_SAVE: SaveData = {
  bestScore: 0,
  longestDistance: 0,
  totalCoins: 0,
  totalGamesPlayed: 0,
  totalSurvivalTime: 0,
  highestSpeed: 0,
  totalObstaclesAvoided: 0,
  reviveTokens: 1,
  unlockedCharacters: ['default-adventurer'],
  unlockedEnvironments: ['ancient-jungle', 'temple-ruins', 'river-bridges'],
  unlockedAchievements: [],
  powerUpLevels: {
    magnet: 1,
    shield: 1,
    boost: 1,
    multiplier: 1,
    'health-protection': 1,
  },
  leaderboard: [],
  completedDailyDates: [],
  gestureCalibratedOnce: false,
  settings: {
    musicVolume: 0.55,
    sfxVolume: 0.82,
    muted: false,
    graphicsQuality: 'high',
    preferredControl: 'keyboard',
    gestureThreshold: 0.28,
    gestureCooldownMs: 480,
    headSensitivityPreset: 'medium',
    headThresholdDeg: 13,
    headCooldownMs: 500,
    doubleJumpEnabled: true,
    selectedCharacter: 'default-adventurer',
    selectedEnvironment: 'auto',
    selectedGameMode: 'classic',
  },
};

export class StorageManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const quality = (parsed.settings?.graphicsQuality as string) === 'ultra' ? 'high' : parsed.settings?.graphicsQuality;
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        unlockedCharacters:
          Array.isArray(parsed.unlockedCharacters) && parsed.unlockedCharacters.length > 0
            ? parsed.unlockedCharacters
            : [...DEFAULT_SAVE.unlockedCharacters],
        unlockedEnvironments:
          Array.isArray(parsed.unlockedEnvironments) && parsed.unlockedEnvironments.length > 0
            ? parsed.unlockedEnvironments
            : [...DEFAULT_SAVE.unlockedEnvironments],
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
        powerUpLevels: {
          ...DEFAULT_SAVE.powerUpLevels,
          ...(parsed.powerUpLevels ?? {}),
        },
        leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard.slice(0, 10) : [],
        completedDailyDates: Array.isArray(parsed.completedDailyDates) ? parsed.completedDailyDates : [],
        settings: {
          ...DEFAULT_SAVE.settings,
          ...(parsed.settings ?? {}),
          graphicsQuality: (quality as GraphicsQuality) ?? 'high',
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  getData(): SaveData {
    return this.data;
  }

  getSettings(): GameSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<GameSettings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  markGestureCalibrated(): void {
    this.data.gestureCalibratedOnce = true;
    this.save();
  }

  unlockAchievement(id: string): AchievementDef | null {
    if (this.data.unlockedAchievements.includes(id)) return null;
    const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
    if (!def) return null;
    this.data.unlockedAchievements.push(id);
    this.data.totalCoins += def.rewardCoins;
    this.save();
    return def;
  }

  spendCoins(amount: number): boolean {
    if (this.data.totalCoins < amount) return false;
    this.data.totalCoins -= amount;
    this.save();
    return true;
  }

  unlockCharacter(id: CharacterId, cost: number): boolean {
    if (this.data.unlockedCharacters.includes(id)) return true;
    if (!this.spendCoins(cost)) return false;
    this.data.unlockedCharacters.push(id);
    this.data.settings.selectedCharacter = id;
    this.save();
    return true;
  }

  unlockEnvironment(biome: BiomeType, cost: number): boolean {
    if (this.data.unlockedEnvironments.includes(biome)) return true;
    if (!this.spendCoins(cost)) return false;
    this.data.unlockedEnvironments.push(biome);
    this.data.settings.selectedEnvironment = biome;
    this.save();
    return true;
  }

  upgradePowerUp(type: PowerUpType, cost: number): boolean {
    const curr = this.data.powerUpLevels[type];
    if (curr >= 5) return false;
    if (!this.spendCoins(cost)) return false;
    this.data.powerUpLevels[type] = curr + 1;
    this.save();
    return true;
  }

  consumeReviveToken(): boolean {
    if (this.data.reviveTokens <= 0) return false;
    this.data.reviveTokens -= 1;
    this.save();
    return true;
  }

  completeDailyChallenge(dateKey: string, rewardCoins: number): boolean {
    if (this.data.completedDailyDates.includes(dateKey)) return false;
    this.data.completedDailyDates.push(dateKey);
    this.data.totalCoins += rewardCoins;
    this.save();
    return true;
  }

  recordRun(params: {
    score: number;
    distance: number;
    coins: number;
    elapsedTime: number;
    peakSpeed: number;
    obstaclesAvoided: number;
    mode: GameMode;
    character: CharacterId;
  }): boolean {
    const roundedScore = Math.floor(params.score);
    const roundedDist = Math.floor(params.distance);
    const isNewRecord = roundedScore > this.data.bestScore;

    if (isNewRecord) this.data.bestScore = roundedScore;
    if (roundedDist > this.data.longestDistance) this.data.longestDistance = roundedDist;
    if (params.peakSpeed > this.data.highestSpeed) this.data.highestSpeed = Number(params.peakSpeed.toFixed(1));

    this.data.totalCoins += params.coins;
    this.data.totalGamesPlayed += 1;
    this.data.totalSurvivalTime += params.elapsedTime;
    this.data.totalObstaclesAvoided += params.obstaclesAvoided;

    this.data.leaderboard.push({
      score: roundedScore,
      distance: roundedDist,
      coins: params.coins,
      mode: params.mode,
      character: params.character,
      date: new Date().toLocaleDateString(),
    });
    this.data.leaderboard.sort((a, b) => b.score - a.score);
    this.data.leaderboard = this.data.leaderboard.slice(0, 10);

    this.save();
    return isNewRecord;
  }

  resetStats(): void {
    const preserved = {
      settings: { ...this.data.settings },
      unlockedCharacters: [...this.data.unlockedCharacters],
      unlockedEnvironments: [...this.data.unlockedEnvironments],
      powerUpLevels: { ...this.data.powerUpLevels },
    };
    this.data = {
      ...structuredClone(DEFAULT_SAVE),
      ...preserved,
    };
    this.save();
  }
}
