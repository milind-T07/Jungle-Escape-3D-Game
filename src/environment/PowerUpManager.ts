import * as THREE from 'three';
import { ActivePowerUpState, LANE_WIDTH, LaneIndex, PowerUpType } from '../game/GameState';
import { ObjectPool } from '../utils/ObjectPool';
import { PowerUpUpgradeLevels } from '../utils/Storage';

export interface PowerUpPickup {
  type: PowerUpType;
  mesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
}

const POWERUP_META: Record<PowerUpType, { color: string; label: string }> = {
  magnet: { color: '#ff5277', label: 'Coin Magnet' },
  shield: { color: '#3ee094', label: 'Shield' },
  boost: { color: '#45e6ff', label: 'Speed Boost' },
  multiplier: { color: '#c47dff', label: '2x Score' },
  'health-protection': { color: '#ffd140', label: 'Health Protection' },
};

export class PowerUpManager {
  private readonly scene: THREE.Scene;
  private readonly pools = new Map<PowerUpType, ObjectPool<PowerUpPickup>>();
  private readonly activePickups: PowerUpPickup[] = [];
  private readonly activeEffects = new Map<PowerUpType, ActivePowerUpState>();

  private upgradeLevels: PowerUpUpgradeLevels = {
    magnet: 1,
    shield: 1,
    boost: 1,
    multiplier: 1,
    'health-protection': 1,
  };

  private readonly coreGeo = new THREE.OctahedronGeometry(0.46, 0);
  private readonly ringGeo = new THREE.TorusGeometry(0.62, 0.06, 8, 20);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const types: PowerUpType[] = ['magnet', 'shield', 'boost', 'multiplier', 'health-protection'];

    for (const type of types) {
      this.pools.set(
        type,
        new ObjectPool<PowerUpPickup>(
          () => this.createPickup(type),
          (p) => {
            p.mesh.visible = false;
            p.collected = false;
          },
          2
        )
      );
    }
  }

  setUpgradeLevels(levels: PowerUpUpgradeLevels): void {
    this.upgradeLevels = { ...levels };
  }

  private createPickup(type: PowerUpType): PowerUpPickup {
    const group = new THREE.Group();
    group.visible = false;
    const color = POWERUP_META[type].color;

    const coreMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.5,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
    });

    group.add(new THREE.Mesh(this.coreGeo, coreMat));
    group.add(new THREE.Mesh(this.ringGeo, ringMat));

    this.scene.add(group);
    return { type, mesh: group, x: 0, z: 0, collected: false };
  }

  spawnRandom(lane: LaneIndex, z: number): void {
    const roll = Math.random();
    let type: PowerUpType = 'magnet';
    if (roll < 0.24) type = 'magnet';
    else if (roll < 0.48) type = 'shield';
    else if (roll < 0.68) type = 'boost';
    else if (roll < 0.86) type = 'multiplier';
    else type = 'health-protection';

    const pickup = this.pools.get(type)!.acquire();
    pickup.x = lane * LANE_WIDTH;
    pickup.z = z;
    pickup.collected = false;
    pickup.mesh.position.set(pickup.x, 1.3, z);
    pickup.mesh.visible = true;
    this.activePickups.push(pickup);
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number): PowerUpType[] {
    const collectedNow: PowerUpType[] = [];
    const bob = Math.sin(performance.now() * 0.005) * 0.16;

    for (let i = this.activePickups.length - 1; i >= 0; i -= 1) {
      const p = this.activePickups[i];
      if (p.collected || p.z > playerZ + 12) {
        this.activePickups.splice(i, 1);
        this.pools.get(p.type)!.release(p);
        continue;
      }

      p.mesh.position.y = 1.3 + bob;
      p.mesh.children[0].rotation.y += dt * 3;
      p.mesh.children[1].rotation.x += dt * 2.2;
      p.mesh.children[1].rotation.y -= dt * 2.6;

      const dx = Math.abs(p.x - playerX);
      const dz = Math.abs(p.z - playerZ);
      const dy = Math.abs(p.mesh.position.y - (playerY + 1.0));
      if (dx < 1.1 && dz < 1.1 && dy < 1.35) {
        p.collected = true;
        p.mesh.visible = false;
        this.activate(p.type);
        collectedNow.push(p.type);
      }
    }

    for (const [type, state] of this.activeEffects.entries()) {
      // Health protection stays active until consumed by a fatal hit!
      if (type === 'health-protection') continue;
      state.remaining -= dt;
      if (state.remaining <= 0) {
        this.activeEffects.delete(type);
      }
    }

    return collectedNow;
  }

  activate(type: PowerUpType): void {
    const baseDurations: Record<PowerUpType, number> = {
      magnet: 9.0,
      shield: 12.0,
      boost: 4.5,
      multiplier: 10.5,
      'health-protection': 999,
    };
    const level = this.upgradeLevels[type] ?? 1;
    const duration = type === 'health-protection' ? 999 : baseDurations[type] + (level - 1) * 1.8;
    this.activeEffects.set(type, { type, remaining: duration, duration });
  }

  consumeProtection(): 'shield' | 'health-protection' | null {
    if (this.activeEffects.has('shield')) {
      this.activeEffects.delete('shield');
      return 'shield';
    }
    if (this.activeEffects.has('health-protection')) {
      this.activeEffects.delete('health-protection');
      return 'health-protection';
    }
    return null;
  }

  isActive(type: PowerUpType): boolean {
    return this.activeEffects.has(type);
  }

  getActiveList(): ActivePowerUpState[] {
    return Array.from(this.activeEffects.values());
  }

  reset(): void {
    for (const p of this.activePickups) {
      this.pools.get(p.type)!.release(p);
    }
    this.activePickups.length = 0;
    this.activeEffects.clear();
  }

  dispose(): void {
    for (const pool of this.pools.values()) {
      pool.dispose();
    }
    this.activePickups.length = 0;
    this.activeEffects.clear();
  }
}
