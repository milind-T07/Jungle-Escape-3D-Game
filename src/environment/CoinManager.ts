import * as THREE from 'three';
import { LANE_WIDTH, LaneIndex } from '../game/GameState';
import { SharedAssets } from '../game/World';
import { ObjectPool } from '../utils/ObjectPool';

export type CollectibleKind = 'coin' | 'gem' | 'artifact';

export interface CollectibleInstance {
  kind: CollectibleKind;
  mesh: THREE.Group;
  x: number;
  baseY: number;
  z: number;
  phase: number;
  collected: boolean;
}

export interface PickupBatchResult {
  coinValue: number;
  scoreBonus: number;
  coins: number;
  gems: number;
  artifacts: number;
  positions: Array<{ kind: CollectibleKind; pos: THREE.Vector3 }>;
}

export class CoinManager {
  private readonly scene: THREE.Scene;
  private readonly assets: SharedAssets;
  private readonly coinPool: ObjectPool<CollectibleInstance>;
  private readonly gemPool: ObjectPool<CollectibleInstance>;
  private readonly artifactPool: ObjectPool<CollectibleInstance>;
  private readonly active: CollectibleInstance[] = [];

  private readonly coinGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16);
  private readonly rimGeo = new THREE.TorusGeometry(0.38, 0.05, 8, 16);
  private readonly glowGeo = new THREE.RingGeometry(0.42, 0.6, 16);
  private readonly gemGeo = new THREE.OctahedronGeometry(0.42, 0);
  private readonly artifactGeo = new THREE.TorusKnotGeometry(0.28, 0.09, 32, 8);

  private readonly glowMat = new THREE.MeshBasicMaterial({
    color: '#ffe570',
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
  });
  private readonly gemGlowMat = new THREE.MeshBasicMaterial({
    color: '#47ffb0',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  private readonly artifactMat = new THREE.MeshStandardMaterial({
    color: '#ff96f5',
    emissive: '#94218a',
    emissiveIntensity: 0.8,
    roughness: 0.2,
    metalness: 0.85,
  });

  constructor(scene: THREE.Scene, assets: SharedAssets) {
    this.scene = scene;
    this.assets = assets;

    this.coinPool = new ObjectPool<CollectibleInstance>(
      () => this.createItem('coin'),
      (c) => {
        c.mesh.visible = false;
        c.collected = false;
      },
      55
    );
    this.gemPool = new ObjectPool<CollectibleInstance>(
      () => this.createItem('gem'),
      (c) => {
        c.mesh.visible = false;
        c.collected = false;
      },
      8
    );
    this.artifactPool = new ObjectPool<CollectibleInstance>(
      () => this.createItem('artifact'),
      (c) => {
        c.mesh.visible = false;
        c.collected = false;
      },
      4
    );
  }

  private createItem(kind: CollectibleKind): CollectibleInstance {
    const group = new THREE.Group();
    group.visible = false;

    if (kind === 'coin') {
      const disc = new THREE.Mesh(this.coinGeo, this.assets.goldMat);
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = true;
      group.add(disc);
      group.add(new THREE.Mesh(this.rimGeo, this.assets.goldMat));
      group.add(new THREE.Mesh(this.glowGeo, this.glowMat));
    } else if (kind === 'gem') {
      const gem = new THREE.Mesh(this.gemGeo, this.assets.gemMat);
      gem.castShadow = true;
      group.add(gem);
      group.add(new THREE.Mesh(this.glowGeo, this.gemGlowMat));
    } else {
      const idol = new THREE.Mesh(this.artifactGeo, this.artifactMat);
      idol.castShadow = true;
      group.add(idol);
      group.add(new THREE.Mesh(this.glowGeo, this.glowMat));
    }

    this.scene.add(group);
    return {
      kind,
      mesh: group,
      x: 0,
      baseY: 1.0,
      z: 0,
      phase: 0,
      collected: false,
    };
  }

  private acquireByKind(kind: CollectibleKind): CollectibleInstance {
    if (kind === 'gem') return this.gemPool.acquire();
    if (kind === 'artifact') return this.artifactPool.acquire();
    return this.coinPool.acquire();
  }

  private releaseByKind(item: CollectibleInstance): void {
    if (item.kind === 'gem') this.gemPool.release(item);
    else if (item.kind === 'artifact') this.artifactPool.release(item);
    else this.coinPool.release(item);
  }

  spawnCoin(x: number, y: number, z: number): void {
    const c = this.acquireByKind('coin');
    c.x = x;
    c.baseY = y;
    c.z = z;
    c.phase = Math.abs(z) * 0.25;
    c.collected = false;
    c.mesh.position.set(x, y, z);
    c.mesh.visible = true;
    this.active.push(c);
  }

  spawnGem(lane: LaneIndex, z: number, y = 1.2): void {
    const g = this.acquireByKind('gem');
    g.x = lane * LANE_WIDTH;
    g.baseY = y;
    g.z = z;
    g.phase = Math.abs(z) * 0.3;
    g.collected = false;
    g.mesh.position.set(g.x, y, z);
    g.mesh.visible = true;
    this.active.push(g);
  }

  spawnArtifact(lane: LaneIndex, z: number, y = 1.35): void {
    const a = this.acquireByKind('artifact');
    a.x = lane * LANE_WIDTH;
    a.baseY = y;
    a.z = z;
    a.phase = Math.abs(z) * 0.3;
    a.collected = false;
    a.mesh.position.set(a.x, y, z);
    a.mesh.visible = true;
    this.active.push(a);
  }

  spawnLine(lane: LaneIndex, startZ: number, count: number, spacing = 2.1, y = 0.95): void {
    const x = lane * LANE_WIDTH;
    for (let i = 0; i < count; i += 1) {
      this.spawnCoin(x, y, startZ - i * spacing);
    }
  }

  spawnJumpArc(lane: LaneIndex, centerZ: number, peakY = 2.55, count = 5): void {
    const x = lane * LANE_WIDTH;
    const span = 5.4;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const z = centerZ + span * 0.5 - t * span;
      const arc = Math.sin(t * Math.PI);
      const y = 0.95 + arc * (peakY - 0.95);
      if (i === Math.floor(count / 2) && Math.random() < 0.25) {
        this.spawnGem(lane, z, y);
      } else {
        this.spawnCoin(x, y, z);
      }
    }
  }

  spawnCurveTrail(fromLane: LaneIndex, toLane: LaneIndex, startZ: number, count = 6, spacing = 2.1): void {
    const startX = fromLane * LANE_WIDTH;
    const endX = toLane * LANE_WIDTH;
    for (let i = 0; i < count; i += 1) {
      const t = i / Math.max(1, count - 1);
      const smoothT = t * t * (3 - 2 * t);
      const x = THREE.MathUtils.lerp(startX, endX, smoothT);
      this.spawnCoin(x, 0.95, startZ - i * spacing);
    }
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number, magnetActive: boolean): void {
    const t = performance.now() * 0.004;

    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const item = this.active[i];
      if (item.collected || item.z > playerZ + 12) {
        this.active.splice(i, 1);
        this.releaseByKind(item);
        continue;
      }

      item.mesh.rotation.y += dt * (item.kind === 'coin' ? 3.4 : 2.6);

      // Magnet pulls collectibles within 13m toward the adventurer
      if (magnetActive) {
        const dx = playerX - item.x;
        const dy = playerY + 1.0 - item.mesh.position.y;
        const dz = playerZ - item.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 169) {
          const pull = Math.min(1, dt * 11);
          item.x = THREE.MathUtils.lerp(item.x, playerX, pull);
          item.z = THREE.MathUtils.lerp(item.z, playerZ, pull);
          item.baseY = THREE.MathUtils.lerp(item.baseY, playerY + 1.0, pull);
          item.mesh.position.set(item.x, item.baseY, item.z);
          continue;
        }
      }

      item.mesh.position.y = item.baseY + Math.sin(t + item.phase) * 0.14;
    }
  }

  checkCollection(playerX: number, playerY: number, playerZ: number, playerHeight: number): PickupBatchResult {
    const result: PickupBatchResult = {
      coinValue: 0,
      scoreBonus: 0,
      coins: 0,
      gems: 0,
      artifacts: 0,
      positions: [],
    };
    const playerCenterY = playerY + playerHeight * 0.5;

    for (const item of this.active) {
      if (item.collected) continue;
      const dx = Math.abs(item.x - playerX);
      const dz = Math.abs(item.z - playerZ);
      const dy = Math.abs(item.mesh.position.y - playerCenterY);

      if (dx < 1.05 && dz < 1.05 && dy < 1.25) {
        item.collected = true;
        item.mesh.visible = false;
        result.positions.push({ kind: item.kind, pos: item.mesh.position.clone() });

        if (item.kind === 'gem') {
          result.coinValue += 5;
          result.scoreBonus += 100;
          result.gems += 1;
        } else if (item.kind === 'artifact') {
          result.coinValue += 15;
          result.scoreBonus += 300;
          result.artifacts += 1;
        } else {
          result.coinValue += 1;
          result.scoreBonus += 25;
          result.coins += 1;
        }
      }
    }

    return result;
  }

  reset(): void {
    for (const c of this.active) {
      this.releaseByKind(c);
    }
    this.active.length = 0;
  }

  dispose(): void {
    this.coinPool.dispose();
    this.gemPool.dispose();
    this.artifactPool.dispose();
    this.active.length = 0;
  }
}
