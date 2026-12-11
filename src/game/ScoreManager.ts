import { DifficultyManager, DifficultyState } from './DifficultyManager';
import { BiomeType, DailyChallengeInfo, GameMode, RunStats } from './GameState';

export class ScoreManager {
  private readonly difficulty = new DifficultyManager();

  private score = 0;
  private distance = 0;
  private coins = 0;
  private gems = 0;
  private artifacts = 0;
  private elapsedTime = 0;
  private obstaclesAvoided = 0;
  private peakSpeed = 14.5;
  private mode: GameMode = 'classic';
  private lastDiffState: DifficultyState = {
    tier: 1,
    name: 'Beginner',
    targetSpeed: 14.5,
    currentSpeed: 14.5,
    obstacleFrequency: 0.35,
    patternComplexity: 0.15,
  };
  private dailyCompletedThisRun = false;

  reset(mode: GameMode): void {
    this.mode = mode;
    this.score = 0;
    this.distance = 0;
    this.coins = 0;
    this.gems = 0;
    this.artifacts = 0;
    this.elapsedTime = 0;
    this.obstaclesAvoided = 0;
    this.dailyCompletedThisRun = false;
    this.difficulty.reset(mode);
    this.lastDiffState = this.difficulty.evaluate(0, 0.016, false);
    this.peakSpeed = this.lastDiffState.currentSpeed;
  }

  update(dt: number, boostActive: boolean, scoreMultiplierActive: boolean): DifficultyState {
    this.elapsedTime += dt;
    this.lastDiffState = this.difficulty.evaluate(this.distance, dt, boostActive);
    const speed = this.lastDiffState.currentSpeed;
    if (speed > this.peakSpeed) this.peakSpeed = speed;

    const deltaDist = speed * dt;
    this.distance += deltaDist;

    const mult = scoreMultiplierActive ? 2 : 1;
    this.score += deltaDist * 2.4 * mult;
    return this.lastDiffState;
  }

  addPickup(coinValue: number, scoreBonus: number, kind: 'coin' | 'gem' | 'artifact', doubleCoins: boolean, doubleScore: boolean): void {
    const cMult = doubleCoins ? 2 : 1;
    const sMult = doubleScore ? 2 : 1;
    this.coins += coinValue * cMult;
    this.score += scoreBonus * sMult;
    if (kind === 'gem') this.gems += 1;
    if (kind === 'artifact') this.artifacts += 1;
  }

  addAvoidedObstacles(count: number, doubleScore: boolean): void {
    if (count <= 0) return;
    this.obstaclesAvoided += count;
    this.score += count * 15 * (doubleScore ? 2 : 1);
  }

  addNearMissBonus(doubleScore: boolean): void {
    this.score += 50 * (doubleScore ? 2 : 1);
  }

  checkDailyProgress(challenge: DailyChallengeInfo): { newlyCompleted: boolean; text: string } {
    if (this.mode !== 'daily-challenge') {
      return { newlyCompleted: false, text: '' };
    }
    const dPct = Math.min(100, Math.floor((this.distance / challenge.targetDistance) * 100));
    const cPct = Math.min(100, Math.floor((this.coins / challenge.targetCoins) * 100));
    const done = this.distance >= challenge.targetDistance && this.coins >= challenge.targetCoins;
    let newlyCompleted = false;
    if (done && !this.dailyCompletedThisRun && !challenge.completed) {
      this.dailyCompletedThisRun = true;
      newlyCompleted = true;
    }
    return {
      newlyCompleted,
      text: done || challenge.completed
        ? 'DAILY COMPLETE ✓'
        : `DAILY: ${Math.floor(this.distance)}/${challenge.targetDistance}m (${dPct}%) • ${this.coins}/${challenge.targetCoins}c (${cPct}%)`,
    };
  }

  getSpeed(): number {
    return this.lastDiffState.currentSpeed;
  }

  getPeakSpeed(): number {
    return this.peakSpeed;
  }

  getDistance(): number {
    return this.distance;
  }

  getDifficultyState(): DifficultyState {
    return this.lastDiffState;
  }

  getSnapshot(
    biome: BiomeType,
    failureReason = '',
    isNewRecord = false,
    canRevive = false,
    dailyText = '',
    activeEventLabel = ''
  ): RunStats {
    return {
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coins: this.coins,
      gems: this.gems,
      artifacts: this.artifacts,
      elapsedTime: this.elapsedTime,
      speedMetersPerSec: Number(this.lastDiffState.currentSpeed.toFixed(1)),
      speedMultiplier: this.difficulty.getSpeedMultiplier(),
      difficultyName: this.lastDiffState.name,
      difficultyTier: this.lastDiffState.tier,
      obstaclesAvoided: this.obstaclesAvoided,
      currentBiome: biome,
      failureReason,
      isNewRecord,
      canRevive,
      gameMode: this.mode,
      dailyProgressText: dailyText,
      dailyCompletedNow: this.dailyCompletedThisRun,
      activeEventLabel,
    };
  }
}
