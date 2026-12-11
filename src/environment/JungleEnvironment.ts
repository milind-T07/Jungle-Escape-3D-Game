import * as THREE from 'three';
import { BiomeType, CHUNK_LENGTH, LANE_WIDTH, LaneIndex, TRACK_WIDTH } from '../game/GameState';
import { SharedAssets } from '../game/World';

export interface BiomeDefinition {
  id: BiomeType;
  name: string;
  cost: number;
  description: string;
  accentHex: string;
}

export const BIOME_CATALOG: BiomeDefinition[] = [
  {
    id: 'ancient-jungle',
    name: 'Ancient Jungle',
    cost: 0,
    description: 'Dense tropical canopy, towering palms, hanging vines, and mossy relics.',
    accentHex: '#3ee094',
  },
  {
    id: 'temple-ruins',
    name: 'Temple Ruins',
    cost: 0,
    description: 'Stepped stone sanctuaries, weathered statues, and torch-lit archways.',
    accentHex: '#f4c44e',
  },
  {
    id: 'river-bridges',
    name: 'River Bridges',
    cost: 0,
    description: 'Suspended wooden rope bridges spanning rushing rivers and twin waterfalls.',
    accentHex: '#59e5ff',
  },
  {
    id: 'mountain-cliffs',
    name: 'Mountain Cliffs',
    cost: 200,
    description: 'High-altitude canyon causeways with sheer drops and broken cliff gaps.',
    accentHex: '#a8d5ff',
  },
  {
    id: 'underground-temple',
    name: 'Underground Temple',
    cost: 350,
    description: 'Vaulted subterranean stone tunnels lit by glowing cyan crystal veins.',
    accentHex: '#46f5e6',
  },
  {
    id: 'dangerous-forest',
    name: 'Dangerous Forest',
    cost: 450,
    description: 'Twisted twilight woods shrouded in mist and low hanging branches.',
    accentHex: '#9dff70',
  },
  {
    id: 'ancient-fire-temple',
    name: 'Ancient Fire Temple',
    cost: 650,
    description: 'Obsidian temple bridges suspended above rivers of molten lava.',
    accentHex: '#ff7a33',
  },
  {
    id: 'mysterious-night-jungle',
    name: 'Mysterious Night Jungle',
    cost: 800,
    description: 'Moonlit ruins glowing with bioluminescent crystals and night fireflies.',
    accentHex: '#7da8ff',
  },
];

export interface LevelChunk {
  group: THREE.Group;
  biome: BiomeType;
  startZ: number;
  endZ: number;
  hasFullGap: boolean;
  gapMinZ: number;
  gapMaxZ: number;
  missingLaneGap: LaneIndex | null;
  torches: THREE.Mesh[];
}

export class JungleEnvironment {
  private readonly scene: THREE.Scene;
  private readonly assets: SharedAssets;
  private readonly chunks: LevelChunk[] = [];
  private readonly pool = new Map<string, LevelChunk[]>();

  // Shared geometries
  private readonly stoneDeckGeo = new THREE.BoxGeometry(TRACK_WIDTH, 1.0, CHUNK_LENGTH);
  private readonly kerbGeo = new THREE.BoxGeometry(0.55, 1.35, CHUNK_LENGTH);
  private readonly laneLineGeo = new THREE.BoxGeometry(0.12, 0.04, CHUNK_LENGTH);
  private readonly bridgePlankGeo = new THREE.BoxGeometry(TRACK_WIDTH - 0.4, 0.36, 1.75);
  private readonly lanePlankGeo = new THREE.BoxGeometry(LANE_WIDTH - 0.15, 0.36, 4.4);
  private readonly bridgeRailGeo = new THREE.CylinderGeometry(0.08, 0.08, CHUNK_LENGTH, 6);
  private readonly ropePostGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.5, 6);
  private readonly riverGeo = new THREE.PlaneGeometry(54, CHUNK_LENGTH + 2);
  private readonly valleyFloorGeo = new THREE.PlaneGeometry(76, CHUNK_LENGTH + 2);
  private readonly pillarShaftGeo = new THREE.BoxGeometry(1.15, 6.4, 1.15);
  private readonly pillarCapGeo = new THREE.BoxGeometry(1.65, 0.55, 1.65);
  private readonly archBeamGeo = new THREE.BoxGeometry(TRACK_WIDTH + 3.4, 1.15, 1.5);
  private readonly tunnelCeilingGeo = new THREE.BoxGeometry(TRACK_WIDTH + 4.4, 1.0, CHUNK_LENGTH);
  private readonly tunnelWallGeo = new THREE.BoxGeometry(1.6, 8.0, CHUNK_LENGTH);
  private readonly cliffGeo = new THREE.BoxGeometry(11, 18, CHUNK_LENGTH);
  private readonly waterfallGeo = new THREE.PlaneGeometry(5.6, 15);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 6.8, 7);
  private readonly leafGeo = new THREE.ConeGeometry(2.4, 1.45, 6);
  private readonly vineGeo = new THREE.CylinderGeometry(0.04, 0.04, 4.2, 5);
  private readonly bushGeo = new THREE.DodecahedronGeometry(1.2, 0);
  private readonly rockGeo = new THREE.DodecahedronGeometry(1.6, 0);
  private readonly crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
  private readonly statueBaseGeo = new THREE.BoxGeometry(1.5, 1.2, 1.5);
  private readonly statueBodyGeo = new THREE.BoxGeometry(1.0, 2.2, 0.9);
  private readonly statueHeadGeo = new THREE.DodecahedronGeometry(0.6, 0);
  private readonly torchHandleGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.9, 6);
  private readonly flameGeo = new THREE.ConeGeometry(0.22, 0.55, 6);

  private readonly biomeOrder: BiomeType[] = [
    'ancient-jungle',
    'temple-ruins',
    'river-bridges',
    'mountain-cliffs',
    'underground-temple',
    'dangerous-forest',
    'ancient-fire-temple',
    'mysterious-night-jungle',
  ];

  private forcedBiome: BiomeType | 'auto' = 'auto';
  private activeBiome: BiomeType = 'ancient-jungle';
  private nextStartZ = 14;
  private chunkCounter = 0;

  constructor(scene: THREE.Scene, assets: SharedAssets) {
    this.scene = scene;
    this.assets = assets;
  }

  setForcedBiome(biome: BiomeType | 'auto'): void {
    this.forcedBiome = biome;
  }

  getActiveBiome(): BiomeType {
    return this.activeBiome;
  }

  reset(): void {
    for (const chunk of this.chunks) {
      chunk.group.visible = false;
      const key = `${chunk.biome}:${chunk.hasFullGap ? 'gap' : 'solid'}`;
      if (!this.pool.has(key)) this.pool.set(key, []);
      this.pool.get(key)!.push(chunk);
    }
    this.chunks.length = 0;
    this.nextStartZ = 14;
    this.chunkCounter = 0;
    this.activeBiome = this.forcedBiome === 'auto' ? 'ancient-jungle' : this.forcedBiome;

    for (let i = 0; i < 7; i += 1) {
      const biome = this.pickBiomeForChunkIndex(i);
      const allowGap = i >= 3 && (biome === 'river-bridges' || biome === 'mountain-cliffs');
      this.spawnChunk(biome, allowGap && Math.random() < 0.35);
    }
  }

  private pickBiomeForChunkIndex(idx: number): BiomeType {
    if (this.forcedBiome !== 'auto') return this.forcedBiome;
    // Rotate through all 8 biomes every ~6 chunks (~156 meters per biome!)
    const biomeIdx = Math.floor(idx / 6) % this.biomeOrder.length;
    return this.biomeOrder[biomeIdx];
  }

  private spawnChunk(biome: BiomeType, withGap: boolean): LevelChunk {
    const key = `${biome}:${withGap ? 'gap' : 'solid'}`;
    const bucket = this.pool.get(key);
    const chunk = bucket?.pop() ?? this.createChunk(biome, withGap);

    chunk.startZ = this.nextStartZ;
    chunk.endZ = this.nextStartZ - CHUNK_LENGTH;
    chunk.group.position.set(0, 0, this.nextStartZ - CHUNK_LENGTH * 0.5);
    chunk.group.visible = true;

    if (withGap) {
      chunk.hasFullGap = true;
      const centerZ = chunk.group.position.z;
      chunk.gapMaxZ = centerZ + 2.15;
      chunk.gapMinZ = centerZ - 2.15;
    } else {
      chunk.hasFullGap = false;
      chunk.gapMinZ = 0;
      chunk.gapMaxZ = 0;
    }

    this.chunks.push(chunk);
    this.nextStartZ -= CHUNK_LENGTH;
    this.chunkCounter += 1;
    return chunk;
  }

  update(dt: number, playerZ: number): LevelChunk[] {
    const spawned: LevelChunk[] = [];

    while (this.chunks.length > 0 && this.chunks[0].endZ > playerZ + 24) {
      const old = this.chunks.shift()!;
      old.group.visible = false;
      const key = `${old.biome}:${old.hasFullGap ? 'gap' : 'solid'}`;
      if (!this.pool.has(key)) this.pool.set(key, []);
      this.pool.get(key)!.push(old);
    }

    // Track biome currently under player
    for (const chunk of this.chunks) {
      if (playerZ <= chunk.startZ && playerZ >= chunk.endZ) {
        this.activeBiome = chunk.biome;
        break;
      }
    }

    while (this.nextStartZ > playerZ - 165) {
      const biome = this.pickBiomeForChunkIndex(this.chunkCounter);
      const prevHadGap = this.chunks[this.chunks.length - 1]?.hasFullGap ?? false;
      const canHaveGap =
        !prevHadGap &&
        this.chunkCounter >= 4 &&
        (biome === 'river-bridges' || biome === 'mountain-cliffs' || biome === 'ancient-fire-temple');
      const withGap = canHaveGap && Math.random() < 0.28;
      spawned.push(this.spawnChunk(biome, withGap));
    }

    // Animate torches
    const now = performance.now() * 0.012;
    for (const chunk of this.chunks) {
      for (let i = 0; i < chunk.torches.length; i += 1) {
        const flame = chunk.torches[i];
        const flicker = 0.85 + Math.sin(now + i * 2.1) * 0.24;
        flame.scale.set(flicker, 0.85 + Math.cos(now * 1.3 + i) * 0.26, flicker);
      }
    }

    void dt;
    return spawned;
  }

  isOverGap(x: number, z: number): boolean {
    void x;
    for (const chunk of this.chunks) {
      if (chunk.hasFullGap && z >= chunk.gapMinZ && z <= chunk.gapMaxZ) {
        return true;
      }
    }
    return false;
  }

  private createChunk(biome: BiomeType, withGap: boolean): LevelChunk {
    const group = new THREE.Group();
    const torches: THREE.Mesh[] = [];

    const isLava = biome === 'ancient-fire-temple';
    const isWater = biome === 'river-bridges' || biome === 'mountain-cliffs';

    const baseFloor = new THREE.Mesh(
      isLava || isWater ? this.riverGeo : this.valleyFloorGeo,
      isLava ? this.assets.lavaMat : isWater ? this.assets.waterMat : this.assets.mossMat
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.y = isLava || isWater ? -3.6 : -2.3;
    baseFloor.receiveShadow = true;
    group.add(baseFloor);

    // Road deck
    if (biome === 'river-bridges') {
      this.buildWoodenBridge(group, withGap);
    } else if (withGap) {
      this.buildStonePathWithGap(group, isLava);
    } else {
      this.buildStonePath(group, isLava);
    }

    // Biome-specific architecture & scenery
    if (biome === 'ancient-jungle' || biome === 'dangerous-forest' || biome === 'mysterious-night-jungle') {
      this.buildJungleCanopy(group, biome === 'mysterious-night-jungle');
    }

    if (biome === 'temple-ruins' || biome === 'ancient-fire-temple') {
      this.buildTempleArchitecture(group, torches, biome === 'ancient-fire-temple');
    }

    if (biome === 'river-bridges' || biome === 'mountain-cliffs') {
      this.buildCanyonCliffs(group, biome === 'river-bridges');
    }

    if (biome === 'underground-temple') {
      this.buildUndergroundTunnel(group, torches);
    }

    this.scene.add(group);
    return {
      group,
      biome,
      startZ: 0,
      endZ: 0,
      hasFullGap: withGap,
      gapMinZ: 0,
      gapMaxZ: 0,
      missingLaneGap: null,
      torches,
    };
  }

  private buildStonePath(group: THREE.Group, obsidian: boolean): void {
    const deck = new THREE.Mesh(
      this.stoneDeckGeo,
      obsidian ? this.assets.obsidianRoadMat : this.assets.stoneRoadMat
    );
    deck.position.y = -0.5;
    deck.receiveShadow = true;
    group.add(deck);

    this.addPathBorders(group, obsidian);
  }

  private buildStonePathWithGap(group: THREE.Group, obsidian: boolean): void {
    const mat = obsidian ? this.assets.obsidianRoadMat : this.assets.stoneRoadMat;
    const halfLen = (CHUNK_LENGTH - 4.4) * 0.5;
    const halfGeo = new THREE.BoxGeometry(TRACK_WIDTH, 1.0, halfLen);

    const front = new THREE.Mesh(halfGeo, mat);
    front.position.set(0, -0.5, -(2.2 + halfLen * 0.5));
    front.receiveShadow = true;
    group.add(front);

    const back = new THREE.Mesh(halfGeo, mat);
    back.position.set(0, -0.5, 2.2 + halfLen * 0.5);
    back.receiveShadow = true;
    group.add(back);

    // Warning glowing runes at gap edge
    for (const zEdge of [-2.3, 2.3]) {
      const warn = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH, 0.08, 0.25), this.assets.flameMat);
      warn.position.set(0, 0.03, zEdge);
      group.add(warn);
    }
  }

  private addPathBorders(group: THREE.Group, obsidian: boolean): void {
    const mat = obsidian ? this.assets.darkStoneMat : this.assets.stoneTrimMat;
    for (const side of [-1, 1]) {
      const kerb = new THREE.Mesh(this.kerbGeo, mat);
      kerb.position.set(side * (TRACK_WIDTH * 0.5 + 0.25), -0.3, 0);
      kerb.receiveShadow = true;
      kerb.castShadow = true;
      group.add(kerb);
    }
    for (const laneOffset of [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5]) {
      const line = new THREE.Mesh(this.laneLineGeo, this.assets.darkStoneMat);
      line.position.set(laneOffset, 0.01, 0);
      line.receiveShadow = true;
      group.add(line);
    }
  }

  private buildWoodenBridge(group: THREE.Group, withGap: boolean): void {
    const plankCount = 13;
    const step = CHUNK_LENGTH / plankCount;
    for (let i = 0; i < plankCount; i += 1) {
      const localZ = -CHUNK_LENGTH * 0.5 + step * (i + 0.5);
      if (withGap && Math.abs(localZ) < 2.2) continue;
      const plank = new THREE.Mesh(this.bridgePlankGeo, this.assets.woodPlankMat);
      plank.position.set(0, -0.18, localZ);
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
    }

    for (const side of [-1, 1]) {
      const x = side * (TRACK_WIDTH * 0.5 - 0.15);
      const rail = new THREE.Mesh(this.bridgeRailGeo, this.assets.ropeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(x, 0.95, 0);
      group.add(rail);

      for (let z = -9; z <= 9; z += 6) {
        const post = new THREE.Mesh(this.ropePostGeo, this.assets.trunkMat);
        post.position.set(x, 0.45, z);
        post.castShadow = true;
        group.add(post);
      }
    }
    void this.lanePlankGeo;
  }

  private buildTempleArchitecture(group: THREE.Group, torches: THREE.Mesh[], fireTheme: boolean): void {
    const zs = [-7, 5];
    for (const z of zs) {
      for (const side of [-1, 1]) {
        const x = side * (TRACK_WIDTH * 0.5 + 1.2);
        const pillar = new THREE.Mesh(
          this.pillarShaftGeo,
          fireTheme ? this.assets.darkStoneMat : this.assets.pillarMat
        );
        pillar.position.set(x, 2.9, z);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        group.add(pillar);

        const cap = new THREE.Mesh(this.pillarCapGeo, this.assets.darkStoneMat);
        cap.position.set(x, 6.2, z);
        group.add(cap);

        const torchStem = new THREE.Mesh(this.torchHandleGeo, this.assets.trunkMat);
        torchStem.position.set(x - side * 0.72, 2.4, z);
        torchStem.rotation.z = side * 0.45;
        group.add(torchStem);

        const flame = new THREE.Mesh(this.flameGeo, this.assets.flameMat);
        flame.position.set(x - side * 0.9, 2.9, z);
        group.add(flame);
        torches.push(flame);
      }

      if (z === -7) {
        const beam = new THREE.Mesh(this.archBeamGeo, this.assets.stoneTrimMat);
        beam.position.set(0, 6.7, z);
        beam.castShadow = true;
        group.add(beam);
      }
    }

    // Ancient stone guardian statue on the side
    const statueSide = Math.random() < 0.5 ? -1 : 1;
    const sx = statueSide * (TRACK_WIDTH * 0.5 + 3.4);
    const sBase = new THREE.Mesh(this.statueBaseGeo, this.assets.darkStoneMat);
    sBase.position.set(sx, 0.6, 0);
    group.add(sBase);

    const sBody = new THREE.Mesh(this.statueBodyGeo, this.assets.pillarMat);
    sBody.position.set(sx, 2.2, 0);
    sBody.castShadow = true;
    group.add(sBody);

    const sHead = new THREE.Mesh(
      this.statueHeadGeo,
      fireTheme ? this.assets.flameMat : this.assets.crystalMat
    );
    sHead.position.set(sx, 3.6, 0);
    group.add(sHead);
  }

  private buildCanyonCliffs(group: THREE.Group, withWaterfalls: boolean): void {
    for (const side of [-1, 1]) {
      const cliff = new THREE.Mesh(this.cliffGeo, this.assets.darkStoneMat);
      cliff.position.set(side * 15.5, 4.8, 0);
      cliff.receiveShadow = true;
      group.add(cliff);

      if (withWaterfalls) {
        const waterfall = new THREE.Mesh(this.waterfallGeo, this.assets.waterfallMat);
        waterfall.position.set(side * 9.8, 3.8, 0);
        waterfall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        group.add(waterfall);
      }
    }
  }

  private buildUndergroundTunnel(group: THREE.Group, torches: THREE.Mesh[]): void {
    const ceiling = new THREE.Mesh(this.tunnelCeilingGeo, this.assets.darkStoneMat);
    ceiling.position.set(0, 7.6, 0);
    group.add(ceiling);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(this.tunnelWallGeo, this.assets.darkStoneMat);
      wall.position.set(side * (TRACK_WIDTH * 0.5 + 1.8), 3.6, 0);
      wall.receiveShadow = true;
      group.add(wall);

      // Glowing crystal clusters
      for (const z of [-7, 4]) {
        const crystal = new THREE.Mesh(this.crystalGeo, this.assets.crystalMat);
        crystal.position.set(side * (TRACK_WIDTH * 0.5 + 0.9), 2.4, z);
        crystal.rotation.z = side * 0.5;
        group.add(crystal);

        const flame = new THREE.Mesh(this.flameGeo, this.assets.flameMat);
        flame.position.set(side * (TRACK_WIDTH * 0.5 + 0.8), 3.6, z - 3);
        group.add(flame);
        torches.push(flame);
      }
    }
  }

  private buildJungleCanopy(group: THREE.Group, glowingNight: boolean): void {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const z = -9 + i * 9;
        const x = side * (6.6 + (i % 2) * 2.2);

        const trunk = new THREE.Mesh(this.trunkGeo, this.assets.trunkMat);
        trunk.position.set(x, 2.3, z);
        trunk.rotation.z = -side * 0.1;
        trunk.castShadow = true;
        group.add(trunk);

        const crownA = new THREE.Mesh(this.leafGeo, this.assets.foliageMatA);
        crownA.position.set(x - side * 0.35, 5.7, z);
        crownA.castShadow = true;
        group.add(crownA);

        const crownB = new THREE.Mesh(this.leafGeo, this.assets.foliageMatB);
        crownB.position.set(x - side * 0.35, 6.5, z);
        crownB.scale.set(0.75, 0.8, 0.75);
        group.add(crownB);

        const vine = new THREE.Mesh(this.vineGeo, this.assets.foliageMatB);
        vine.position.set(side * 4.8, 4.4, z + 1.5);
        group.add(vine);

        const bush = new THREE.Mesh(this.bushGeo, i % 2 === 0 ? this.assets.foliageMatB : this.assets.mossMat);
        bush.position.set(side * 5.8, -0.35, z + 2.5);
        bush.scale.set(1.2, 0.75, 1.2);
        group.add(bush);
      }

      if (glowingNight) {
        const glowCrystal = new THREE.Mesh(this.crystalGeo, this.assets.crystalMat);
        glowCrystal.position.set(side * 5.2, 0.9, 0);
        group.add(glowCrystal);
      } else {
        const rock = new THREE.Mesh(this.rockGeo, this.assets.darkStoneMat);
        rock.position.set(side * 6.9, -0.7, 3.5);
        rock.scale.set(1.25, 0.75, 1.4);
        group.add(rock);
      }
    }
  }
}
