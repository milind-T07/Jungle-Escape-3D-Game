import { CoinManager } from '../environment/CoinManager';
import { LevelChunk } from '../environment/JungleEnvironment';
import { ObstacleKind, ObstacleManager } from '../environment/ObstacleManager';
import { PowerUpManager } from '../environment/PowerUpManager';
import { DifficultyState } from './DifficultyManager';
import { GameMode, LaneIndex } from './GameState';

const LANES: LaneIndex[] = [-1, 0, 1];

export class LevelGenerator {
  private readonly obstacles: ObstacleManager;
  private readonly coins: CoinManager;
  private readonly powerUps: PowerUpManager;
  private generatedChunks = 0;
  private lastPatternTag = '';

  constructor(obstacles: ObstacleManager, coins: CoinManager, powerUps: PowerUpManager) {
    this.obstacles = obstacles;
    this.coins = coins;
    this.powerUps = powerUps;
  }

  reset(): void {
    this.generatedChunks = 0;
    this.lastPatternTag = '';
  }

  populateChunk(
    chunk: LevelChunk,
    diff: DifficultyState,
    mode: GameMode,
    activeEvent: 'none' | 'monster-chase' | 'narrow-bridge' | 'treasure-vault' | 'bonus-coins' | 'temple-storm'
  ): void {
    this.generatedChunks += 1;
    const centerZ = chunk.startZ - 13;

    // Safe introductory runway with welcoming coins
    if (this.generatedChunks <= 2) {
      this.coins.spawnLine(0, chunk.startZ - 4, 5, 2.3, 0.95);
      return;
    }

    // Treasure vault & bonus coin sections
    if (activeEvent === 'treasure-vault' || activeEvent === 'bonus-coins') {
      for (const lane of LANES) {
        this.coins.spawnLine(lane, chunk.startZ - 4, 5, 2.2, 0.95);
      }
      this.coins.spawnArtifact(0, chunk.startZ - 16, 1.4);
      this.coins.spawnGem(-1, chunk.startZ - 19, 1.2);
      this.coins.spawnGem(1, chunk.startZ - 19, 1.2);
      return;
    }

    // Narrow bridge challenge: center lane focus with side hazards & reward coins
    if (activeEvent === 'narrow-bridge') {
      this.obstacles.spawn('broken-bridge', -1, chunk.startZ - 7);
      this.obstacles.spawn('broken-bridge', 1, chunk.startZ - 7);
      this.coins.spawnLine(0, chunk.startZ - 4, 6, 2.2, 0.95);
      this.obstacles.spawn('fire-trap', 0, chunk.startZ - 18);
      this.coins.spawnJumpArc(0, chunk.startZ - 18, 2.55, 3);
      return;
    }

    // Full-width chasm chunk: spawn guiding jump coin arc
    if (chunk.hasFullGap) {
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      this.coins.spawnJumpArc(lane, centerZ, 2.75, 5);
      return;
    }

    this.spawnWave(chunk.startZ - 6.8, diff, mode);

    if (Math.random() < diff.obstacleFrequency) {
      this.spawnWave(chunk.startZ - 19.5, diff, mode);
    }

    const powerChance = mode === 'coin-rush' ? 0.34 : 0.16;
    if (this.generatedChunks > 3 && Math.random() < powerChance) {
      const pLane = LANES[Math.floor(Math.random() * LANES.length)];
      this.powerUps.spawnRandom(pLane, chunk.startZ - 13.0);
    }
  }

  private spawnWave(z: number, diff: DifficultyState, mode: GameMode): void {
    // Coin Rush focuses on rich coin formations & rare gems/artifacts
    if (mode === 'coin-rush' && Math.random() < 0.45) {
      const l1 = LANES[Math.floor(Math.random() * LANES.length)];
      const l2 = LANES[Math.floor(Math.random() * LANES.length)];
      this.coins.spawnCurveTrail(l1, l2, z + 3, 6, 2.0);
      if (Math.random() < 0.4) {
        this.coins.spawnGem(l2, z - 8);
      }
      return;
    }

    const tier = diff.tier;
    const candidates: string[] = ['lane-block', 'hanging-branch'];

    if (tier >= 2) candidates.push('multi-lane');
    if (tier >= 3) candidates.push('moving-obstacle', 'rolling-boulder');
    if (tier >= 4) candidates.push('swinging-log', 'spinning-trap');
    if (tier >= 5) candidates.push('collapsing-platform', 'falling-hazard');

    // Prevent identical pattern back-to-back
    const filtered = candidates.filter((c) => c !== this.lastPatternTag || candidates.length === 1);
    const chosen = filtered[Math.floor(Math.random() * filtered.length)];
    this.lastPatternTag = chosen;

    if (chosen === 'hanging-branch') {
      this.obstacles.spawn('hanging-branch', 0, z);
      const safeLane = LANES[Math.floor(Math.random() * LANES.length)];
      if (mode !== 'survival') {
        this.coins.spawnLine(safeLane, z + 3, 4, 2.0, 0.55);
      }
      return;
    }

    if (chosen === 'swinging-log') {
      this.obstacles.spawn('swinging-log', 0, z);
      if (mode !== 'survival') {
        this.coins.spawnLine(0, z + 4, 3, 2.2, 0.95);
      }
      return;
    }

    if (chosen === 'moving-obstacle') {
      const kind: ObstacleKind = Math.random() < 0.5 ? 'moving-sentinel' : 'moving-wall';
      this.obstacles.spawn(kind, 0, z);
      if (mode !== 'survival') {
        this.coins.spawnJumpArc(0, z, 2.55, 3);
      }
      return;
    }

    if (chosen === 'rolling-boulder') {
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      this.obstacles.spawn('rolling-boulder', lane, z);
      const escapeLane = LANES.find((l) => l !== lane) ?? 0;
      if (mode !== 'survival') {
        this.coins.spawnLine(escapeLane, z + 2.5, 4, 2.0, 0.95);
      }
      return;
    }

    if (chosen === 'spinning-trap') {
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      this.obstacles.spawn('spinning-trap', lane, z);
      const escapeLane = LANES.find((l) => l !== lane) ?? 0;
      if (mode !== 'survival') {
        this.coins.spawnGem(escapeLane, z);
      }
      return;
    }

    if (chosen === 'collapsing-platform') {
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      this.obstacles.spawn('collapsing-platform', lane, z);
      if (mode !== 'survival') {
        this.coins.spawnJumpArc(lane, z, 2.55, 3);
      }
      return;
    }

    if (chosen === 'falling-hazard') {
      const kind: ObstacleKind = Math.random() < 0.5 ? 'falling-pillar' : 'falling-tree';
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      this.obstacles.spawn(kind, lane, z);
      const escapeLane = LANES.find((l) => l !== lane) ?? 0;
      if (mode !== 'survival') {
        this.coins.spawnLine(escapeLane, z + 3, 3, 2.0, 0.95);
      }
      return;
    }

    if (chosen === 'multi-lane') {
      const side: LaneIndex = Math.random() < 0.5 ? -1 : 1;
      // multi-lane-wall blocks 2 lanes and leaves the opposite outer lane wide open!
      this.obstacles.spawn('multi-lane-wall', side, z);
      const openLane: LaneIndex = side === -1 ? 1 : -1;
      if (mode !== 'survival') {
        this.coins.spawnLine(openLane, z + 3, 4, 2.1, 0.95);
        if (Math.random() < 0.25) {
          this.coins.spawnArtifact(openLane, z - 5);
        }
      }
      return;
    }

    // Default lane-block: 1 or 2 lanes blocked with low/tall hazards, always leaving >= 1 clear lane
    const shuffled = [...LANES].sort(() => Math.random() - 0.5);
    const safeLane = shuffled[0];
    const blockTwo = Math.random() < diff.patternComplexity * 0.72;
    const blockLanes = blockTwo ? [shuffled[1], shuffled[2]] : [shuffled[1]];

    const singlePool: ObstacleKind[] =
      tier >= 3
        ? ['fire-trap', 'broken-bridge', 'river-crossing', 'spinning-trap']
        : ['fire-trap', 'broken-bridge', 'river-crossing'];

    for (const lane of blockLanes) {
      const kind = singlePool[Math.floor(Math.random() * singlePool.length)];
      this.obstacles.spawn(kind, lane, z);
    }

    if (mode !== 'survival') {
      if (Math.random() < 0.65) {
        this.coins.spawnCurveTrail(safeLane, shuffled[Math.floor(Math.random() * 3)], z + 3, 5, 2.0);
      } else {
        this.coins.spawnJumpArc(blockLanes[0], z, 2.55, 5);
      }
    }
  }
}
