import * as THREE from 'three';
import { LANE_WIDTH, LaneIndex } from '../game/GameState';
import { SharedAssets } from '../game/World';
import { ObjectPool } from '../utils/ObjectPool';

export type ObstacleKind =
  | 'rolling-boulder'
  | 'swinging-log'
  | 'falling-pillar'
  | 'fire-trap'
  | 'broken-bridge'
  | 'hanging-branch'
  | 'moving-wall'
  | 'spinning-trap'
  | 'collapsing-platform'
  | 'moving-sentinel'
  | 'river-crossing'
  | 'falling-tree'
  | 'multi-lane-wall';

export interface ObstacleInstance {
  kind: ObstacleKind;
  mesh: THREE.Group;
  lane: LaneIndex;
  z: number;
  baseX: number;
  minY: number;
  maxY: number;
  halfWidth: number;
  halfDepth: number;
  phase: number;
  animSpeed: number;
  triggered: boolean;
  passed: boolean;
  label: string;
}

// Helper function to create wood grain normal map for realistic surface detail
function createWoodGrainNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.createImageData(64, 64);
  const data = imageData.data;

  for (let i = 0; i < 64 * 64; i++) {
    const idx = i * 4;
    const y = idx / (4 * 64);
    const x = (idx % 64);
    const grain = Math.sin(x * 0.15 + y * 3) * 30;
    const nx = grain;
    const ny = Math.sin(x * 0.05) * 15;
    const nz = 200 + Math.abs(grain) * 0.5;
    data[idx] = 128 + nx;
    data[idx + 1] = 128 + ny;
    data[idx + 2] = nz;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export class ObstacleManager {
  private readonly scene: THREE.Scene;
  private readonly assets: SharedAssets;
  private readonly pools = new Map<ObstacleKind, ObjectPool<ObstacleInstance>>();
  private readonly active: ObstacleInstance[] = [];

  // Shared geometries
  private readonly boulderGeo = new THREE.DodecahedronGeometry(1.05, 1);
  private readonly swingFrameGeo = new THREE.BoxGeometry(8.6, 0.35, 0.45);
  private readonly swingPostGeo = new THREE.BoxGeometry(0.45, 6.2, 0.45);
  private readonly swingRopeGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5);
  private readonly swingLogGeo = new THREE.CylinderGeometry(0.48, 0.48, 2.2, 10);
  private readonly pillarGeo = new THREE.BoxGeometry(1.4, 4.6, 1.4);
  private readonly fireBaseGeo = new THREE.BoxGeometry(2.25, 0.3, 0.78);
  private readonly fireConeGeo = new THREE.ConeGeometry(0.25, 1.0, 7);
  private readonly branchLogGeo = new THREE.CylinderGeometry(0.34, 0.4, 8.2, 10);
  private readonly branchLeafGeo = new THREE.DodecahedronGeometry(0.85, 0);
  private readonly wallGeo = new THREE.BoxGeometry(2.3, 2.5, 0.85);
  private readonly multiWallGeo = new THREE.BoxGeometry(4.95, 2.4, 0.85);
  private readonly spinBaseGeo = new THREE.CylinderGeometry(0.35, 0.45, 2.0, 8);
  private readonly spinBladeGeo = new THREE.BoxGeometry(2.35, 0.25, 0.42);
  private readonly platformGeo = new THREE.BoxGeometry(2.4, 0.38, 2.4);
  private readonly sentinelGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.4, 12);
  private readonly waveGeo = new THREE.BoxGeometry(2.5, 0.95, 1.25);
  private readonly treeLogGeo = new THREE.CylinderGeometry(0.42, 0.54, 4.6, 8);

  private readonly trapRedMat = new THREE.MeshStandardMaterial({
    color: '#7a251c',
    roughness: 0.75,
    metalness: 0.2,
  });
  private readonly woodBarrierMat = new THREE.MeshStandardMaterial({
    color: '#6e4726',
    roughness: 0.9,
    normalMap: createWoodGrainNormalMap(),
    normalScale: new THREE.Vector2(0.3, 0.3),
  });
  private readonly crackedMat = new THREE.MeshStandardMaterial({
    color: '#8c4b27',
    emissive: '#591b06',
    emissiveIntensity: 0.4,
    roughness: 0.85,
  });

  constructor(scene: THREE.Scene, assets: SharedAssets) {
    this.scene = scene;
    this.assets = assets;

    const kinds: ObstacleKind[] = [
      'rolling-boulder',
      'swinging-log',
      'falling-pillar',
      'fire-trap',
      'broken-bridge',
      'hanging-branch',
      'moving-wall',
      'spinning-trap',
      'collapsing-platform',
      'moving-sentinel',
      'river-crossing',
      'falling-tree',
      'multi-lane-wall',
    ];

    for (const kind of kinds) {
      this.pools.set(
        kind,
        new ObjectPool<ObstacleInstance>(
          () => this.createObstacle(kind),
          (item) => {
            item.mesh.visible = false;
            item.mesh.rotation.set(0, 0, 0);
            item.mesh.position.y = 0;
            item.triggered = false;
            item.passed = false;
          },
          3
        )
      );
    }
  }

  private createObstacle(kind: ObstacleKind): ObstacleInstance {
    const group = new THREE.Group();
    group.visible = false;

    let minY = 0;
    let maxY = 1.6;
    let halfWidth = 0.95;
    let halfDepth = 0.55;
    let animSpeed = 2.4;
    let label = 'Ancient Hazard';

    if (kind === 'rolling-boulder') {
      const m = new THREE.Mesh(this.boulderGeo, this.assets.darkStoneMat);
      m.position.y = 1.0;
      m.castShadow = true;
      group.add(m);
      minY = 0;
      maxY = 1.95;
      halfWidth = 0.92;
      halfDepth = 0.92;
      animSpeed = 6.0;
      label = 'Crushed by a Rolling Boulder';
    } else if (kind === 'swinging-log') {
      const topBar = new THREE.Mesh(this.swingFrameGeo, this.woodBarrierMat);
      topBar.position.y = 5.8;
      group.add(topBar);
      for (const sx of [-4.2, 4.2]) {
        const post = new THREE.Mesh(this.swingPostGeo, this.woodBarrierMat);
        post.position.set(sx, 2.9, 0);
        group.add(post);
      }
      const pivot = new THREE.Group();
      pivot.position.y = 5.7;
      pivot.name = 'swingPivot';
      const rope = new THREE.Mesh(this.swingRopeGeo, this.assets.ropeMat);
      rope.position.y = -1.9;
      pivot.add(rope);
      const log = new THREE.Mesh(this.swingLogGeo, this.woodBarrierMat);
      log.rotation.x = Math.PI / 2;
      log.position.y = -4.25;
      log.castShadow = true;
      pivot.add(log);
      group.add(pivot);

      minY = 0.25;
      maxY = 2.2;
      halfWidth = 0.95;
      halfDepth = 0.95;
      animSpeed = 2.6;
      label = 'Struck by a Swinging Timber Log';
    } else if (kind === 'falling-pillar') {
      const pivot = new THREE.Group();
      pivot.name = 'fallPivot';
      const col = new THREE.Mesh(this.pillarGeo, this.assets.pillarMat);
      col.position.y = 2.3;
      col.castShadow = true;
      pivot.add(col);
      group.add(pivot);
      minY = 0;
      maxY = 4.2;
      halfWidth = 0.78;
      halfDepth = 0.78;
      label = 'Hit by a Falling Temple Pillar';
    } else if (kind === 'fire-trap') {
      const base = new THREE.Mesh(this.fireBaseGeo, this.trapRedMat);
      base.position.y = 0.15;
      group.add(base);
      for (const x of [-0.65, 0, 0.65]) {
        const flame = new THREE.Mesh(this.fireConeGeo, this.assets.flameMat);
        flame.position.set(x, 0.68, 0);
        group.add(flame);
      }
      minY = 0;
      maxY = 1.05;
      halfWidth = 1.02;
      halfDepth = 0.45;
      label = 'Scorched by a Temple Fire Trap';
    } else if (kind === 'broken-bridge') {
      const leftBroken = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 1.3), this.woodBarrierMat);
      leftBroken.position.set(-0.65, 0.14, 0);
      leftBroken.rotation.z = 0.25;
      group.add(leftBroken);

      const warnGlow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.25), this.assets.flameMat);
      warnGlow.position.set(0, 0.08, 0.65);
      group.add(warnGlow);

      minY = 0;
      maxY = 0.95;
      halfWidth = 1.05;
      halfDepth = 0.75;
      label = 'Fell Through a Broken Bridge';
    } else if (kind === 'hanging-branch') {
      const beam = new THREE.Mesh(this.branchLogGeo, this.woodBarrierMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.y = 1.65;
      beam.castShadow = true;
      group.add(beam);
      for (const x of [-2.4, 0, 2.4]) {
        const leaf = new THREE.Mesh(this.branchLeafGeo, this.assets.foliageMatA);
        leaf.position.set(x, 2.1, 0.1);
        leaf.scale.set(1.2, 0.65, 0.85);
        group.add(leaf);
      }
      minY = 1.15;
      maxY = 2.9;
      halfWidth = 3.9;
      halfDepth = 0.5;
      label = 'Clipped by a Low Hanging Branch';
    } else if (kind === 'moving-wall') {
      const wall = new THREE.Mesh(this.wallGeo, this.assets.stoneTrimMat);
      wall.position.y = 1.25;
      wall.castShadow = true;
      group.add(wall);
      minY = 0;
      maxY = 2.55;
      halfWidth = 1.08;
      halfDepth = 0.48;
      animSpeed = 2.2;
      label = 'Blocked by a Moving Temple Wall';
    } else if (kind === 'spinning-trap') {
      const post = new THREE.Mesh(this.spinBaseGeo, this.assets.darkStoneMat);
      post.position.y = 1.0;
      group.add(post);
      const blade = new THREE.Mesh(this.spinBladeGeo, this.trapRedMat);
      blade.position.y = 0.95;
      blade.name = 'spinner';
      group.add(blade);
      const blade2 = new THREE.Mesh(this.spinBladeGeo, this.assets.goldMat);
      blade2.position.y = 0.95;
      blade2.rotation.y = Math.PI / 2;
      blade2.name = 'spinner2';
      group.add(blade2);
      minY = 0;
      maxY = 1.65;
      halfWidth = 1.05;
      halfDepth = 0.9;
      animSpeed = 6.5;
      label = 'Sliced by a Spinning Stone Trap';
    } else if (kind === 'collapsing-platform') {
      const tile = new THREE.Mesh(this.platformGeo, this.crackedMat);
      tile.position.y = 0.18;
      group.add(tile);
      minY = 0;
      maxY = 0.85;
      halfWidth = 1.05;
      halfDepth = 1.05;
      label = 'Dropped on a Collapsing Platform';
    } else if (kind === 'moving-sentinel') {
      const roller = new THREE.Mesh(this.sentinelGeo, this.trapRedMat);
      roller.rotation.z = Math.PI / 2;
      roller.position.y = 0.76;
      roller.castShadow = true;
      group.add(roller);
      minY = 0;
      maxY = 1.5;
      halfWidth = 0.75;
      halfDepth = 0.65;
      animSpeed = 2.3;
      label = 'Hit by a Rolling Temple Sentinel';
    } else if (kind === 'river-crossing') {
      const surge = new THREE.Mesh(this.waveGeo, this.assets.waterMat);
      surge.position.y = 0.45;
      group.add(surge);
      minY = 0;
      maxY = 0.92;
      halfWidth = 1.1;
      halfDepth = 0.62;
      label = 'Swept by a Surging River Crossing';
    } else if (kind === 'falling-tree') {
      const pivot = new THREE.Group();
      pivot.name = 'treePivot';
      const trunk = new THREE.Mesh(this.treeLogGeo, this.woodBarrierMat);
      trunk.position.y = 2.3;
      trunk.castShadow = true;
      pivot.add(trunk);
      const foliage = new THREE.Mesh(this.branchLeafGeo, this.assets.foliageMatB);
      foliage.position.y = 4.2;
      pivot.add(foliage);
      group.add(pivot);
      minY = 0;
      maxY = 1.25;
      halfWidth = 1.15;
      halfDepth = 0.6;
      label = 'Tripped Over a Falling Jungle Tree';
    } else {
      // multi-lane-wall
      const wideWall = new THREE.Mesh(this.multiWallGeo, this.assets.pillarMat);
      wideWall.position.y = 1.2;
      wideWall.castShadow = true;
      group.add(wideWall);
      minY = 0;
      maxY = 2.45;
      halfWidth = 2.35;
      halfDepth = 0.48;
      label = 'Smashed into a Double Temple Wall';
    }

    this.scene.add(group);
    return {
      kind,
      mesh: group,
      lane: 0,
      z: 0,
      baseX: 0,
      minY,
      maxY,
      halfWidth,
      halfDepth,
      phase: 0,
      animSpeed,
      triggered: false,
      passed: false,
      label,
    };
  }

  spawn(kind: ObstacleKind, lane: LaneIndex, z: number): ObstacleInstance {
    const pool = this.pools.get(kind)!;
    const item = pool.acquire();
    item.lane = lane;
    item.z = z;
    item.triggered = false;
    item.passed = false;
    item.phase = Math.random() * Math.PI * 2;

    if (kind === 'hanging-branch' || kind === 'swinging-log' || kind === 'moving-wall' || kind === 'moving-sentinel') {
      item.baseX = 0;
    } else if (kind === 'multi-lane-wall') {
      item.baseX = lane === 1 ? LANE_WIDTH * 0.5 : -LANE_WIDTH * 0.5;
    } else {
      item.baseX = lane * LANE_WIDTH;
    }

    item.mesh.position.set(item.baseX, 0, z);
    item.mesh.visible = true;

    // Reset sub-pivots
    const fallPivot = item.mesh.getObjectByName('fallPivot');
    if (fallPivot) fallPivot.rotation.set(0, 0, 0);
    const treePivot = item.mesh.getObjectByName('treePivot');
    if (treePivot) treePivot.rotation.set(0, 0, 0);

    this.active.push(item);
    return item;
  }

  update(dt: number, playerZ: number, speed: number): number {
    let avoidedCount = 0;
    const time = performance.now() * 0.008;

    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const obs = this.active[i];

      if (!obs.passed && obs.z > playerZ + 1.1) {
        obs.passed = true;
        avoidedCount += 1;
      }

      if (obs.z > playerZ + 14) {
        this.active.splice(i, 1);
        this.pools.get(obs.kind)!.release(obs);
        continue;
      }

      const distToPlayer = playerZ - obs.z;

      if (obs.kind === 'rolling-boulder') {
        obs.z += dt * (speed * 0.24);
        obs.mesh.position.z = obs.z;
        obs.mesh.children[0].rotation.x += dt * 4.5;
      } else if (obs.kind === 'swinging-log') {
        obs.phase += dt * obs.animSpeed;
        const swingAngle = Math.sin(obs.phase) * 0.72;
        const pivot = obs.mesh.getObjectByName('swingPivot');
        if (pivot) pivot.rotation.z = swingAngle;
        obs.baseX = Math.sin(swingAngle) * 4.25;
      } else if (obs.kind === 'moving-wall' || obs.kind === 'moving-sentinel') {
        obs.phase += dt * obs.animSpeed;
        obs.baseX = Math.sin(obs.phase) * LANE_WIDTH;
        obs.mesh.position.x = obs.baseX;
        if (obs.kind === 'moving-sentinel') {
          obs.mesh.children[0].rotation.x -= dt * 4.5;
        }
      } else if (obs.kind === 'spinning-trap') {
        obs.phase += dt * obs.animSpeed;
        const s1 = obs.mesh.getObjectByName('spinner');
        const s2 = obs.mesh.getObjectByName('spinner2');
        if (s1) s1.rotation.y = obs.phase;
        if (s2) s2.rotation.y = obs.phase + Math.PI / 2;
      } else if (obs.kind === 'falling-pillar') {
        if (distToPlayer < 25) {
          obs.triggered = true;
        }
        if (obs.triggered) {
          const pivot = obs.mesh.getObjectByName('fallPivot');
          if (pivot && pivot.rotation.z < Math.PI / 2.2) {
            const dir = obs.lane >= 0 ? -1 : 1;
            pivot.rotation.z += dir * dt * 2.4;
          }
        }
      } else if (obs.kind === 'falling-tree') {
        if (distToPlayer < 26) obs.triggered = true;
        if (obs.triggered) {
          const pivot = obs.mesh.getObjectByName('treePivot');
          if (pivot && Math.abs(pivot.rotation.z) < Math.PI / 2.15) {
            const dir = obs.lane >= 0 ? 1 : -1;
            pivot.rotation.z += dir * dt * 2.6;
          }
        }
      } else if (obs.kind === 'collapsing-platform') {
        if (distToPlayer < 12) {
          obs.triggered = true;
          obs.mesh.position.x = obs.baseX + Math.sin(time * 8) * 0.08;
          obs.mesh.position.y -= dt * 2.1;
        }
      } else if (obs.kind === 'fire-trap') {
        for (let c = 1; c < obs.mesh.children.length; c += 1) {
          const flame = obs.mesh.children[c];
          const s = 0.82 + Math.sin(time * 2.2 + c * 1.4) * 0.28;
          flame.scale.set(1, s, 1);
        }
      }
    }

    return avoidedCount;
  }

  clearNearZ(playerZ: number, radius = 16): void {
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const obs = this.active[i];
      if (Math.abs(obs.z - playerZ) <= radius) {
        this.active.splice(i, 1);
        this.pools.get(obs.kind)!.release(obs);
      }
    }
  }

  getActive(): readonly ObstacleInstance[] {
    return this.active;
  }

  reset(): void {
    for (const obs of this.active) {
      this.pools.get(obs.kind)!.release(obs);
    }
    this.active.length = 0;
  }

  dispose(): void {
    for (const pool of this.pools.values()) {
      pool.dispose();
    }
    this.active.length = 0;
  }
}
