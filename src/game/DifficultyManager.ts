import * as THREE from 'three';
import { DailyChallengeInfo, GameMode } from './GameState';

export interface DifficultyState {
  tier: number; // 1..7
  name: string;
  targetSpeed: number;
  currentSpeed: number;
  obstacleFrequency: number; // 0..1
  patternComplexity: number; // 0..1
}

export class DifficultyManager {
  readonly minSpeed = 14.5;
  readonly maxSpeed = 42.0;

  private currentSpeed = 14.5;
  private mode: GameMode = 'classic';

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.currentSpeed = mode === 'extreme' ? 22.5 : this.minSpeed;
  }

  reset(mode: GameMode): void {
    this.setMode(mode);
  }

  evaluate(distanceMeters: number, dt: number, boostActive: boolean): DifficultyState {
    // Extreme mode shifts effective distance curve forward so high-tier hazards & speed appear immediately
    const effectiveDist = this.mode === 'extreme' ? distanceMeters + 3200 : distanceMeters;

    let tier = 1;
    let name = 'Beginner';
    let targetSpeed = 14.5;
    let obstacleFrequency = 0.35;
    let patternComplexity = 0.15;

    if (effectiveDist < 500) {
      const t = effectiveDist / 500;
      tier = 1;
      name = 'Beginner';
      targetSpeed = THREE.MathUtils.lerp(14.5, 16.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.35, 0.48, t);
      patternComplexity = THREE.MathUtils.lerp(0.1, 0.25, t);
    } else if (effectiveDist < 1500) {
      const t = (effectiveDist - 500) / 1000;
      tier = 2;
      name = 'Explorer';
      targetSpeed = THREE.MathUtils.lerp(16.5, 19.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.48, 0.6, t);
      patternComplexity = THREE.MathUtils.lerp(0.25, 0.42, t);
    } else if (effectiveDist < 3000) {
      const t = (effectiveDist - 1500) / 1500;
      tier = 3;
      name = 'Adventurer';
      targetSpeed = THREE.MathUtils.lerp(19.5, 23.2, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.6, 0.72, t);
      patternComplexity = THREE.MathUtils.lerp(0.42, 0.58, t);
    } else if (effectiveDist < 5000) {
      const t = (effectiveDist - 3000) / 2000;
      tier = 4;
      name = 'Temple Master';
      targetSpeed = THREE.MathUtils.lerp(23.2, 27.0, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.72, 0.82, t);
      patternComplexity = THREE.MathUtils.lerp(0.58, 0.74, t);
    } else if (effectiveDist < 8000) {
      const t = (effectiveDist - 5000) / 3000;
      tier = 5;
      name = 'Relic Hunter';
      targetSpeed = THREE.MathUtils.lerp(27.0, 31.2, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.82, 0.9, t);
      patternComplexity = THREE.MathUtils.lerp(0.74, 0.86, t);
    } else if (effectiveDist < 10000) {
      const t = (effectiveDist - 8000) / 2000;
      tier = 6;
      name = 'Extreme';
      targetSpeed = THREE.MathUtils.lerp(31.2, 35.0, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.9, 0.96, t);
      patternComplexity = THREE.MathUtils.lerp(0.86, 0.95, t);
    } else {
      const extra = (effectiveDist - 10000) / 5000;
      tier = 7;
      name = 'Endless Extreme';
      targetSpeed = Math.min(this.maxSpeed, 35.0 + extra * 3.5);
      obstacleFrequency = 0.98;
      patternComplexity = 1.0;
    }

    if (this.mode === 'coin-rush') {
      targetSpeed = Math.min(targetSpeed, 26.0);
      obstacleFrequency *= 0.72;
    } else if (this.mode === 'survival') {
      obstacleFrequency = Math.min(1.0, obstacleFrequency * 1.12);
    }

    const boostedTarget = boostActive ? Math.min(this.maxSpeed + 6, targetSpeed * 1.38) : targetSpeed;
    // Smooth speed interpolation — never abrupt
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, boostedTarget, Math.min(1, dt * 2.2));

    return {
      tier,
      name,
      targetSpeed,
      currentSpeed: this.currentSpeed,
      obstacleFrequency,
      patternComplexity,
    };
  }

  getSpeedMultiplier(): number {
    return this.currentSpeed / this.minSpeed;
  }

  static getTodayChallenge(completedDates: readonly string[]): DailyChallengeInfo {
    const now = new Date();
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();

    const targetCoins = 25 + (seed % 4) * 15;
    const targetDistance = 450 + ((seed >> 2) % 4) * 200;
    const rewardCoins = 120 + (seed % 3) * 40;

    return {
      dateKey,
      title: `Reach ${targetDistance}m & Gather ${targetCoins} Coins`,
      targetCoins,
      targetDistance,
      rewardCoins,
      completed: completedDates.includes(dateKey),
    };
  }
}
