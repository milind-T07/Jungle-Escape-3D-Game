import * as THREE from 'three';
import { GraphicsQuality } from '../game/GameState';
import { ObjectPool } from '../utils/ObjectPool';

export type BurstKind = 'coin' | 'gem' | 'dust' | 'fire' | 'impact' | 'powerup';

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scaleStart: number;
}

export class ParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly burstPool: ObjectPool<BurstParticle>;
  private readonly activeBursts: BurstParticle[] = [];

  private readonly ambientPoints: THREE.Points;
  private readonly ambientPositions: Float32Array;
  private readonly ambientCount = 180;

  private readonly leafGroup: THREE.Group;
  private readonly leaves: THREE.Mesh[] = [];
  private readonly leafCount = 34;

  private readonly speedLineGroup: THREE.Group;
  private readonly speedLines: THREE.Mesh[] = [];

  private readonly rainPoints: THREE.Points;
  private readonly rainPositions: Float32Array;
  private readonly rainCount = 260;

  private readonly burstGeo = new THREE.OctahedronGeometry(0.11, 0);
  private readonly coinMat = new THREE.MeshBasicMaterial({ color: '#ffe570' });
  private readonly gemMat = new THREE.MeshBasicMaterial({ color: '#47ffb0' });
  private readonly dustMat = new THREE.MeshBasicMaterial({ color: '#cbb992', transparent: true, opacity: 0.72 });
  private readonly fireMat = new THREE.MeshBasicMaterial({ color: '#ff8a24' });
  private readonly impactMat = new THREE.MeshBasicMaterial({ color: '#ff5238' });
  private readonly powerupMat = new THREE.MeshBasicMaterial({ color: '#6be8ff' });

  private quality: GraphicsQuality = 'high';
  private rainEnabled = false;

  constructor(scene: THREE.Scene, quality: GraphicsQuality) {
    this.scene = scene;

    this.burstPool = new ObjectPool<BurstParticle>(
      () => {
        const mesh = new THREE.Mesh(this.burstGeo, this.coinMat);
        mesh.visible = false;
        this.scene.add(mesh);
        return {
          mesh,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          maxLife: 0.5,
          gravity: -12,
          scaleStart: 1,
        };
      },
      (p) => {
        p.mesh.visible = false;
      },
      70
    );

    // Floating fireflies / glowing dust motes
    this.ambientPositions = new Float32Array(this.ambientCount * 3);
    for (let i = 0; i < this.ambientCount; i += 1) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 28;
      this.ambientPositions[i * 3 + 1] = 0.5 + Math.random() * 7.5;
      this.ambientPositions[i * 3 + 2] = -Math.random() * 75;
    }
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    const ambMat = new THREE.PointsMaterial({
      color: '#ffe885',
      size: 0.16,
      transparent: true,
      opacity: 0.82,
    });
    this.ambientPoints = new THREE.Points(ambGeo, ambMat);
    this.scene.add(this.ambientPoints);

    // Falling jungle leaves
    this.leafGroup = new THREE.Group();
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.12);
    const leafMat = new THREE.MeshBasicMaterial({
      color: '#52a846',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < this.leafCount; i += 1) {
      const m = new THREE.Mesh(leafGeo, leafMat);
      m.position.set((Math.random() - 0.5) * 20, 3 + Math.random() * 8, -Math.random() * 55);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.leafGroup.add(m);
      this.leaves.push(m);
    }
    this.scene.add(this.leafGroup);

    // High-speed radial wind / speed lines
    this.speedLineGroup = new THREE.Group();
    const lineGeo = new THREE.BoxGeometry(0.03, 0.03, 2.8);
    const lineMat = new THREE.MeshBasicMaterial({
      color: '#e6fff5',
      transparent: true,
      opacity: 0.32,
    });
    for (let i = 0; i < 20; i += 1) {
      const line = new THREE.Mesh(lineGeo, lineMat);
      const angle = (i / 20) * Math.PI * 2;
      const radius = 3.2 + (i % 3) * 0.9;
      line.position.set(Math.cos(angle) * radius, 2.5 + Math.sin(angle) * radius * 0.65, -i * 1.1);
      this.speedLineGroup.add(line);
      this.speedLines.push(line);
    }
    this.speedLineGroup.visible = false;
    this.scene.add(this.speedLineGroup);

    // Atmospheric rain streaks (for storm/night/river biomes)
    this.rainPositions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i += 1) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.rainPositions[i * 3 + 1] = Math.random() * 14;
      this.rainPositions[i * 3 + 2] = -Math.random() * 55;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: '#a7e2f5',
      size: 0.12,
      transparent: true,
      opacity: 0.42,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    this.setQuality(quality);
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const enableRich = quality !== 'low';
    this.ambientPoints.visible = enableRich;
    this.leafGroup.visible = quality === 'high' || quality === 'ultra';
  }

  setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled && this.quality !== 'low';
    this.rainPoints.visible = this.rainEnabled;
  }

  setAmbientColor(hex: string): void {
    (this.ambientPoints.material as THREE.PointsMaterial).color.set(hex);
  }

  emitBurst(kind: BurstKind, origin: THREE.Vector3, count = 8): void {
    const actualCount = this.quality === 'low' ? Math.min(3, count) : count;
    const mat =
      kind === 'coin'
        ? this.coinMat
        : kind === 'gem'
          ? this.gemMat
          : kind === 'dust'
            ? this.dustMat
            : kind === 'fire'
              ? this.fireMat
              : kind === 'powerup'
                ? this.powerupMat
                : this.impactMat;

    for (let i = 0; i < actualCount; i += 1) {
      const p = this.burstPool.acquire();
      p.mesh.material = mat;
      p.mesh.position.copy(origin);
      p.vx = (Math.random() - 0.5) * (kind === 'dust' ? 2.4 : 5.2);
      p.vy = (kind === 'dust' ? 1.2 : 2.8) + Math.random() * 3.8;
      p.vz = (Math.random() - 0.5) * 4.5;
      p.maxLife = kind === 'dust' ? 0.35 : 0.55;
      p.life = p.maxLife;
      p.gravity = kind === 'fire' ? 2.5 : -14;
      p.scaleStart = kind === 'powerup' ? 1.4 : 1.0;
      p.mesh.scale.setScalar(p.scaleStart);
      p.mesh.visible = true;
      this.activeBursts.push(p);
    }
  }

  update(dt: number, playerZ: number, speed: number, boostActive: boolean): void {
    // Update burst particles
    for (let i = this.activeBursts.length - 1; i >= 0; i -= 1) {
      const p = this.activeBursts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.activeBursts.splice(i, 1);
        this.burstPool.release(p);
        continue;
      }
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, p.scaleStart * ratio));
    }

    // Floating dust / fireflies
    if (this.ambientPoints.visible) {
      const now = performance.now() * 0.002;
      for (let i = 0; i < this.ambientCount; i += 1) {
        const idx = i * 3;
        this.ambientPositions[idx + 1] += Math.sin(now + i) * dt * 0.38;
        if (this.ambientPositions[idx + 2] > playerZ + 10) {
          this.ambientPositions[idx + 2] = playerZ - 65 - Math.random() * 20;
          this.ambientPositions[idx] = (Math.random() - 0.5) * 28;
        }
      }
      this.ambientPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Falling jungle leaves
    if (this.leafGroup.visible) {
      for (let i = 0; i < this.leaves.length; i += 1) {
        const leaf = this.leaves[i];
        leaf.position.y -= dt * 1.45;
        leaf.position.x += Math.sin(performance.now() * 0.0025 + i) * dt * 0.9;
        leaf.rotation.z += dt * 2.2;
        if (leaf.position.y < 0.1 || leaf.position.z > playerZ + 8) {
          leaf.position.set(
            (Math.random() - 0.5) * 20,
            6 + Math.random() * 6,
            playerZ - 12 - Math.random() * 48
          );
        }
      }
    }

    // Speed lines appear at high velocity or Spirit Boost
    const showSpeedLines = this.quality !== 'low' && (boostActive || speed > 23);
    this.speedLineGroup.visible = showSpeedLines;
    if (showSpeedLines) {
      this.speedLineGroup.position.z = playerZ - 4;
      const stretch = boostActive ? 2.4 : Math.min(2.0, (speed - 20) * 0.12 + 0.8);
      for (let i = 0; i < this.speedLines.length; i += 1) {
        const line = this.speedLines[i];
        line.position.z += dt * speed * 1.6;
        line.scale.z = stretch;
        if (line.position.z > 8) {
          line.position.z = -24 - Math.random() * 8;
        }
      }
    }

    // Rain streaks
    if (this.rainEnabled) {
      for (let i = 0; i < this.rainCount; i += 1) {
        const idx = i * 3;
        this.rainPositions[idx + 1] -= dt * 24;
        if (this.rainPositions[idx + 1] < 0 || this.rainPositions[idx + 2] > playerZ + 10) {
          this.rainPositions[idx] = (Math.random() - 0.5) * 26;
          this.rainPositions[idx + 1] = 11 + Math.random() * 5;
          this.rainPositions[idx + 2] = playerZ - Math.random() * 55;
        }
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  reset(): void {
    for (const p of this.activeBursts) {
      this.burstPool.release(p);
    }
    this.activeBursts.length = 0;
  }

  dispose(): void {
    this.burstPool.dispose();
    this.activeBursts.length = 0;
  }
}
