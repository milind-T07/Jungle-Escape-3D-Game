export type GamePhase =
  | 'loading'
  | 'menu'
  | 'control-select'
  | 'calibration'
  | 'gesture-test'
  | 'characters'
  | 'rewards'
  | 'howto'
  | 'settings'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'gameover';

export type ControlMode =
  | 'keyboard'
  | 'mouse'
  | 'gesture'
  | 'hand-pose'
  | 'head'
  | 'body'
  | 'combined';

export type HeadSensitivityPreset = 'low' | 'medium' | 'high' | 'custom';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type PlayerAction = 'left' | 'right' | 'jump' | 'slide';

export type LaneIndex = -1 | 0 | 1;

export type GameMode = 'classic' | 'extreme' | 'coin-rush' | 'survival' | 'daily-challenge';

export type BiomeType =
  | 'ancient-jungle'
  | 'temple-ruins'
  | 'river-bridges'
  | 'mountain-cliffs'
  | 'underground-temple'
  | 'dangerous-forest'
  | 'ancient-fire-temple'
  | 'mysterious-night-jungle';

export type CharacterId =
  | 'default-adventurer'
  | 'jungle-explorer'
  | 'ancient-warrior'
  | 'temple-guardian'
  | 'futuristic-explorer';

export type PowerUpType =
  | 'magnet'
  | 'shield'
  | 'boost'
  | 'multiplier'
  | 'health-protection';

export type SpecialEventType =
  | 'none'
  | 'monster-chase'
  | 'narrow-bridge'
  | 'treasure-vault'
  | 'bonus-coins'
  | 'temple-storm';

export interface ActivePowerUpState {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface DailyChallengeInfo {
  dateKey: string;
  title: string;
  targetCoins: number;
  targetDistance: number;
  rewardCoins: number;
  completed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  rewardCoins: number;
}

export const LANE_WIDTH = 2.7;
export const TRACK_WIDTH = 8.6;
export const CHUNK_LENGTH = 26;

export interface RunStats {
  score: number;
  distance: number;
  coins: number;
  gems: number;
  artifacts: number;
  elapsedTime: number;
  speedMetersPerSec: number;
  speedMultiplier: number;
  difficultyName: string;
  difficultyTier: number;
  obstaclesAvoided: number;
  currentBiome: BiomeType;
  failureReason: string;
  isNewRecord: boolean;
  canRevive: boolean;
  gameMode: GameMode;
  dailyProgressText: string;
  dailyCompletedNow: boolean;
  activeEventLabel: string;
}
