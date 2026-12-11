import * as THREE from 'three';
import { DailyChallengeInfo, GameMode } from './GameState';

export interface DifficultyState {
  tier: number; // 1..6
  name: string;
  targetSpeed: number;
  currentSpeed: number;
  obstacleFrequency: number; // 0..1
  patternComplexity: number; // 0..1
}

export class DifficultyManager {
  readonly minSpeed = 14.0;
  readonly maxSpeed = 37.5;

  private currentSpeed = 14.0;
  private mode: GameMode = 'classic';

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.currentSpeed = mode === 'extreme' ? 23.0 : this.minSpeed;
  }

  reset(mode: GameMode): void {
    this.setMode(mode);
  }

  evaluate(distanceMeters: number, dt: number, boostActive: boolean): DifficultyState {
    const effectiveDist = this.mode === 'extreme' ? distanceMeters + 2100 : distanceMeters;

    let tier = 1;
    let name = 'Easy';
    let targetSpeed = 14.0;
    let obstacleFrequency = 0.34;
    let patternComplexity = 0.14;

    if (effectiveDist < 500) {
      const t = effectiveDist / 500;
      tier = 1;
      name = 'Easy';
      targetSpeed = THREE.MathUtils.lerp(14.0, 16.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.34, 0.46, t);
      patternComplexity = THREE.MathUtils.lerp(0.12, 0.24, t);
    } else if (effectiveDist < 1000) {
      const t = (effectiveDist - 500) / 500;
      tier = 2;
      name = 'Slightly Faster';
      targetSpeed = THREE.MathUtils.lerp(16.5, 19.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.46, 0.58, t);
      patternComplexity = THREE.MathUtils.lerp(0.24, 0.38, t);
    } else if (effectiveDist < 2000) {
      const t = (effectiveDist - 1000) / 1000;
      tier = 3;
      name = 'Medium';
      targetSpeed = THREE.MathUtils.lerp(19.5, 23.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.58, 0.72, t);
      patternComplexity = THREE.MathUtils.lerp(0.38, 0.56, t);
    } else if (effectiveDist < 3000) {
      const t = (effectiveDist - 2000) / 1000;
      tier = 4;
      name = 'Hard';
      targetSpeed = THREE.MathUtils.lerp(23.5, 27.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.72, 0.84, t);
      patternComplexity = THREE.MathUtils.lerp(0.56, 0.74, t);
    } else if (effectiveDist < 5000) {
      const t = (effectiveDist - 3000) / 2000;
      tier = 5;
      name = 'Very Hard';
      targetSpeed = THREE.MathUtils.lerp(27.5, 32.5, t);
      obstacleFrequency = THREE.MathUtils.lerp(0.84, 0.93, t);
      patternComplexity = THREE.MathUtils.lerp(0.74, 0.88, t);
    } else {
      const extra = (effectiveDist - 5000) / 3000;
      tier = 6;
      name = 'Extreme';
      targetSpeed = Math.min(this.maxSpeed, 32.5 + extra * 3.5);
      obstacleFrequency = 0.97;
      patternComplexity = 0.96;
    }

    if (this.mode === 'coin-rush') {
      targetSpeed = Math.min(targetSpeed, 25.0);
      obstacleFrequency *= 0.7;
    } else if (this.mode === 'survival') {
      obstacleFrequency = Math.min(1.0, obstacleFrequency * 1.12);
    }

    const boostedTarget = boostActive ? Math.min(this.maxSpeed + 6.5, targetSpeed * 1.36) : targetSpeed;
    // Smooth continuous speed interpolation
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
      title: `Reach ${targetDistance}m & Collect ${targetCoins} Coins`,
      targetCoins,
      targetDistance,
      rewardCoins,
      completed: completedDates.includes(dateKey),
    };
  }
}
