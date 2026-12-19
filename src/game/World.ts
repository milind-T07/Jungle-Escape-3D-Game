import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ParticleSystem } from '../environment/ParticleSystem';
import { BiomeType, GraphicsQuality } from './GameState';

// Type helper for shadow map size access
interface ShadowMapWithSize extends THREE.WebGLRenderTarget {
  size: THREE.Vector2;
}

export interface SharedAssets {
  stoneRoadMat: THREE.MeshStandardMaterial;
  stoneTrimMat: THREE.MeshStandardMaterial;
  woodPlankMat: THREE.MeshStandardMaterial;
  ropeMat: THREE.MeshStandardMaterial;
  pillarMat: THREE.MeshStandardMaterial;
  darkStoneMat: THREE.MeshStandardMaterial;
  mossMat: THREE.MeshStandardMaterial;
  trunkMat: THREE.MeshStandardMaterial;
  foliageMatA: THREE.MeshStandardMaterial;
  foliageMatB: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshPhysicalMaterial;
  waterfallMat: THREE.MeshBasicMaterial;
  lavaMat: THREE.MeshBasicMaterial;
  crystalMat: THREE.MeshPhysicalMaterial;
  obsidianRoadMat: THREE.MeshStandardMaterial;
  flameMat: THREE.MeshBasicMaterial;
  emberGlowMat: THREE.MeshBasicMaterial;
  goldMat: THREE.MeshPhysicalMaterial;
  gemMat: THREE.MeshPhysicalMaterial;
  waterTexture: THREE.CanvasTexture;
  waterfallTexture: THREE.CanvasTexture;
  lavaTexture: THREE.CanvasTexture;
  skyboxTexture: THREE.CanvasTexture;
  stoneNormalMap: THREE.CanvasTexture;
  mossNormalMap: THREE.CanvasTexture;
  woodNormalMap: THREE.CanvasTexture;
}

interface BiomeAtmosphere {
  fogColor: string;
  fogDensity: number;
  skyTop: string;
  hemiSky: string;
  hemiGround: string;
  sunColor: string;
  sunIntensity: number;
  particleColor: string;
  rain: boolean;
  ambientIntensity: number;
}

const BIOME_ATMOSPHERES: Record<BiomeType, BiomeAtmosphere> = {
  'ancient-jungle': {
    fogColor: '#16342b',
    fogDensity: 0.0105,
    skyTop: '#174036',
    hemiSky: '#98e2c6',
    hemiGround: '#243820',
    sunColor: '#ffe0a6',
    sunIntensity: 1.9,
    particleColor: '#ffe885',
    rain: false,
    ambientIntensity: 0.45,
  },
  'temple-ruins': {
    fogColor: '#242e29',
    fogDensity: 0.011,
    skyTop: '#2b3c35',
    hemiSky: '#c7d9bf',
    hemiGround: '#2b2d22',
    sunColor: '#ffd494',
    sunIntensity: 1.75,
    particleColor: '#ffcb6b',
    rain: false,
    ambientIntensity: 0.42,
  },
  'river-bridges': {
    fogColor: '#173a3b',
    fogDensity: 0.0102,
    skyTop: '#1b5052',
    hemiSky: '#a4e8ef',
    hemiGround: '#1a3833',
    sunColor: '#fff0c4',
    sunIntensity: 2.0,
    particleColor: '#b0f5ff',
    rain: true,
    ambientIntensity: 0.48,
  },
  'mountain-cliffs': {
    fogColor: '#263642',
    fogDensity: 0.0095,
    skyTop: '#2b4459',
    hemiSky: '#bedcf2',
    hemiGround: '#2e302a',
    sunColor: '#ffe2b8',
    sunIntensity: 2.1,
    particleColor: '#e8f4ff',
    rain: false,
    ambientIntensity: 0.52,
  },
  'underground-temple': {
    fogColor: '#0c161d',
    fogDensity: 0.0155,
    skyTop: '#080e14',
    hemiSky: '#46a8c7',
    hemiGround: '#161b22',
    sunColor: '#6ddcff',
    sunIntensity: 1.2,
    particleColor: '#4ff6ff',
    rain: false,
    ambientIntensity: 0.55,
  },
  'dangerous-forest': {
    fogColor: '#152218',
    fogDensity: 0.0145,
    skyTop: '#122117',
    hemiSky: '#6ea877',
    hemiGround: '#141e12',
    sunColor: '#c2e396',
    sunIntensity: 1.35,
    particleColor: '#9dff70',
    rain: true,
    ambientIntensity: 0.38,
  },
  'ancient-fire-temple': {
    fogColor: '#2b130c',
    fogDensity: 0.0125,
    skyTop: '#2b1108',
    hemiSky: '#ff9654',
    hemiGround: '#2e1109',
    sunColor: '#ff8a47',
    sunIntensity: 1.75,
    particleColor: '#ff842b',
    rain: false,
    ambientIntensity: 0.65,
  },
  'mysterious-night-jungle': {
    fogColor: '#0c1528',
    fogDensity: 0.013,
    skyTop: '#081024',
    hemiSky: '#7ea2ff',
    hemiGround: '#101d2e',
    sunColor: '#a8c7ff',
    sunIntensity: 1.4,
    particleColor: '#66f7d2',
    rain: false,
    ambientIntensity: 0.35,
  },
};

function createProceduralStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5a6056';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const w = 256 / cols;
  const h = 256 / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const shade = 78 + ((r * 11 + c * 17) % 28);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade - 5})`;
      ctx.fillRect(c * w + 3, r * h + 3, w - 6, h - 6);

      // Inner carved bevel highlight
      ctx.strokeStyle = 'rgba(220, 230, 210, 0.15)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * w + 5, r * h + 5, w - 10, h - 10);

      ctx.strokeStyle = 'rgba(20, 26, 20, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(c * w + 1.5, r * h + 1.5, w - 3, h - 3);
    }
  }

  for (let i = 0; i < 1200; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(64, 114, 56, 0.42)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralStoneNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.createImageData(256, 256);
  const data = imageData.data;

  for (let i = 0; i < 256 * 256; i++) {
    const idx = i * 4;
    // Create subtle normal variation for stone
    const nx = (Math.sin(i * 0.0013) + Math.random() * 0.3 - 0.15) * 255;
    const ny = (Math.cos(i * 0.0017) + Math.random() * 0.3 - 0.15) * 255;
    const nz = 255;
    data[idx] = Math.min(255, Math.max(0, 128 + nx));
    data[idx + 1] = Math.min(255, Math.max(0, 128 + ny));
    data[idx + 2] = nz;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function createProceduralMossNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.createImageData(256, 256);
  const data = imageData.data;

  for (let i = 0; i < 256 * 256; i++) {
    const idx = i * 4;
    // Mossy surface normals - more varied
    const nx = (Math.random() - 0.5) * 80;
    const ny = (Math.random() - 0.5) * 80;
    const nz = 200 + Math.random() * 55;
    data[idx] = Math.min(255, Math.max(0, 128 + nx));
    data[idx + 1] = Math.min(255, Math.max(0, 128 + ny));
    data[idx + 2] = nz;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createProceduralWoodNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.createImageData(256, 256);
  const data = imageData.data;

  for (let i = 0; i < 256 * 256; i++) {
    const idx = i * 4;
    // Wood grain normals
    const y = idx / (4 * 256);
    const x = (idx % 256);
    const grain = Math.sin(x * 0.05 + y * 3) * 40;
    const nx = grain;
    const ny = Math.sin(x * 0.02) * 20;
    const nz = 180 + Math.abs(grain) * 0.3;
    data[idx] = 128 + nx;
    data[idx + 1] = 128 + ny;
    data[idx + 2] = nz;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createObsidianTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#292222';
  ctx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const w = 256 / 3;
      const h = 256 / 4;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#362b29' : '#2d2322';
      ctx.fillRect(c * w + 3, r * h + 3, w - 6, h - 6);
      ctx.strokeStyle = 'rgba(255, 115, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * w + 2, r * h + 2, w - 4, h - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6c492c';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i += 1) {
    const tone = 82 + ((i * 19) % 26);
    ctx.fillStyle = `rgb(${tone + 28}, ${tone}, ${Math.floor(tone * 0.54)})`;
    ctx.fillRect(0, i * ph + 2, 256, ph - 4);
    ctx.fillStyle = 'rgba(24, 14, 7, 0.85)';
    ctx.fillRect(0, (i + 1) * ph - 2, 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLiquidTexture(c1: string, c2: string, rippleColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.5, c2);
  grad.addColorStop(1, c1);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = rippleColor;
  ctx.lineWidth = 3;
  for (let i = 0; i < 28; i += 1) {
    const y = (i * 23) % 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 12, 192, y + 12, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterMaterial(
  waterTexture: THREE.CanvasTexture
): THREE.MeshPhysicalMaterial {
  // Create a more realistic water material with transmission for transparency
  return new THREE.MeshPhysicalMaterial({
    map: waterTexture,
    color: '#2aaec2',
    roughness: 0.06,
    metalness: 0.45,
    transparent: true,
    opacity: 0.82,
    transmission: 0.85,
    ior: 1.33,
    thickness: 0.5,
    envMapIntensity: 0.9,
    emissive: '#98dbff',
    emissiveIntensity: 0.15,
  });
}

function createLavaMaterial(lavaTexture: THREE.CanvasTexture): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    map: lavaTexture,
    color: '#ff5722',
  });
  return material;
}

function createFlameMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: '#ff9c2a' });
}

function createEmberGlowMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.85 });
}

function createCrystalMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#46f5e6',
    emissive: '#14b5b0',
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.4,
    transmission: 0.9,
    ior: 1.52,
  });
}

function createGoldMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffd140',
    emissive: '#a66500',
    emissiveIntensity: 0.5,
    roughness: 0.22,
    metalness: 0.85,
    transmission: 0.2,
  });
}

function createGemMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#34f59e',
    emissive: '#0e8554',
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.5,
    transmission: 0.75,
    ior: 1.7,
  });
}

function createSkyboxTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size * 4;
  canvas.height = size * 3;
  const ctx = canvas.getContext('2d')!;

  // Create sky gradient texture
  for (let y = 0; y < canvas.height; y++) {
    const t = y / canvas.height;
    const color = new THREE.Color(0x0f2726).lerp(new THREE.Color(0x1a332a), t);
    ctx.fillStyle = color.getStyle();
    ctx.fillRect(0, y, canvas.width, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 16;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
}

export class World {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly assets: SharedAssets;
  readonly particles: ParticleSystem;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly skyDome: THREE.Mesh;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private renderPass: RenderPass | null = null;

  private quality: GraphicsQuality = 'high';
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private targetBiome: BiomeType = 'ancient-jungle';

  private readonly targetFogColor = new THREE.Color('#16342b');
  private readonly targetHemiSky = new THREE.Color('#98e2c6');
  private readonly targetHemiGround = new THREE.Color('#243820');
  private readonly targetSunColor = new THREE.Color('#ffe0a6');

  constructor(container: HTMLElement, quality: GraphicsQuality) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#16342b');
    this.scene.fog = new THREE.FogExp2('#16342b', 0.0105);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);

    // Enhanced tone mapping for photorealistic look
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Create textures
    const stoneTex = createProceduralStoneTexture();
    const obsidianTex = createObsidianTexture();
    const woodTex = createWoodTexture();
    const waterTexture = createLiquidTexture('#0f5c6e', '#178399', 'rgba(185, 246, 255, 0.36)');
    const waterfallTexture = waterTexture.clone();
    waterfallTexture.needsUpdate = true;
    waterfallTexture.repeat.set(1, 3);
    const lavaTexture = createLiquidTexture('#991f07', '#f05212', 'rgba(255, 224, 92, 0.45)');
    const skyboxTex = createSkyboxTexture();

    // Create normal maps for enhanced detail
    const stoneNormalMap = createProceduralStoneNormalMap();
    const mossNormalMap = createProceduralMossNormalMap();
    const woodNormalMap = createProceduralWoodNormalMap();

    this.assets = {
      stoneRoadMat: new THREE.MeshStandardMaterial({
        map: stoneTex,
        normalMap: stoneNormalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.86,
        metalness: 0.06,
      }),
      obsidianRoadMat: new THREE.MeshStandardMaterial({
        map: obsidianTex,
        roughness: 0.72,
        metalness: 0.18,
        envMapIntensity: 0.6,
      }),
      stoneTrimMat: new THREE.MeshStandardMaterial({
        color: '#475046',
        roughness: 0.85,
        metalness: 0.08,
      }),
      woodPlankMat: new THREE.MeshStandardMaterial({
        map: woodTex,
        normalMap: woodNormalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.82,
        metalness: 0.04,
      }),
      ropeMat: new THREE.MeshStandardMaterial({ color: '#8f6b43', roughness: 0.9 }),
      pillarMat: new THREE.MeshStandardMaterial({
        color: '#6b7064',
        roughness: 0.84,
        metalness: 0.07,
      }),
      darkStoneMat: new THREE.MeshStandardMaterial({
        color: '#383e38',
        roughness: 0.9,
        metalness: 0.06,
      }),
      mossMat: new THREE.MeshStandardMaterial({
        color: '#336a37',
        normalMap: mossNormalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.92,
      }),
      trunkMat: new THREE.MeshStandardMaterial({ color: '#523824', roughness: 0.92 }),
      foliageMatA: new THREE.MeshStandardMaterial({
        color: '#1f6e3c',
        roughness: 0.78,
        side: THREE.DoubleSide,
      }),
      foliageMatB: new THREE.MeshStandardMaterial({
        color: '#2e8a49',
        roughness: 0.76,
        side: THREE.DoubleSide,
      }),
      waterMat: createWaterMaterial(waterTexture),
      waterfallMat: new THREE.MeshBasicMaterial({
        map: waterfallTexture,
        color: '#9cf2ff',
        transparent: true,
        opacity: 0.8,
      }),
      lavaMat: createLavaMaterial(lavaTexture),
      crystalMat: createCrystalMaterial(),
      flameMat: createFlameMaterial(),
      emberGlowMat: createEmberGlowMaterial(),
      goldMat: createGoldMaterial(),
      gemMat: createGemMaterial(),
      waterTexture,
      waterfallTexture,
      lavaTexture,
      skyboxTexture: skyboxTex,
      stoneNormalMap,
      mossNormalMap,
      woodNormalMap,
    };

    // Gradient sky dome
    const skyGeo = new THREE.SphereGeometry(240, 32, 16);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 32;
    skyCanvas.height = 128;
    const sCtx = skyCanvas.getContext('2d')!;
    const skyGrad = sCtx.createLinearGradient(0, 0, 0, 128);
    skyGrad.addColorStop(0, '#0f2726');
    skyGrad.addColorStop(0.42, '#1d4a41');
    skyGrad.addColorStop(0.68, '#4e7e5b');
    skyGrad.addColorStop(0.85, '#c99352');
    skyGrad.addColorStop(1, '#1a332a');
    sCtx.fillStyle = skyGrad;
    sCtx.fillRect(0, 0, 32, 128);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyDome);

    // Lighting
    this.ambientLight = new THREE.AmbientLight('#b2d8c5', 0.48);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#98e2c6', '#243820', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffe0a6', 1.9);
    this.sunLight.position.set(16, 28, 12);
    this.sunLight.castShadow = true;
    const shadowSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;
    (this.sunLight.shadow.map as ShadowMapWithSize).size.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.particles = new ParticleSystem(this.scene, quality);
    this.setGraphicsQuality(quality);
  }

  private setupPostProcessing(camera: THREE.Camera): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, camera);
    this.bloomPass = new UnrealBloomPass(size, 0.36, 0.45, 0.78);
    const outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);
  }

  setBiome(biome: BiomeType): void {
    if (this.targetBiome === biome) return;
    this.targetBiome = biome;
    const atmo = BIOME_ATMOSPHERES[biome];
    this.targetFogColor.set(atmo.fogColor);
    this.targetHemiSky.set(atmo.hemiSky);
    this.targetHemiGround.set(atmo.hemiGround);
    this.targetSunColor.set(atmo.sunColor);
    this.particles.setAmbientColor(atmo.particleColor);
    this.particles.setRainEnabled(atmo.rain);
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const dpr =
      quality === 'high'
        ? Math.min(window.devicePixelRatio, 1.8)
        : quality === 'medium'
          ? Math.min(window.devicePixelRatio, 1.35)
          : 1;
    this.renderer.setPixelRatio(dpr);

    if (quality === 'low') {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (quality === 'medium') {
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      (this.sunLight.shadow.map as ShadowMapWithSize).size.set(1024, 1024);
    } else {
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      (this.sunLight.shadow.map as ShadowMapWithSize).size.set(2048, 2048);
    }

    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }

    this.particles.setQuality(quality);
  }

  getGraphicsQuality(): GraphicsQuality {
    return this.quality;
  }

  triggerScreenShake(intensity = 0.5, duration = 0.42): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  update(
    dt: number,
    playerZ: number,
    speed: number,
    boostActive: boolean,
    camera: THREE.PerspectiveCamera
  ): void {
    this.skyDome.position.set(0, 0, playerZ);
    this.sunLight.position.set(16, 28, playerZ + 12);
    this.sunLight.target.position.set(0, 0, playerZ - 16);
    this.sunLight.target.updateMatrixWorld();

    // Smoothly interpolate fog & lighting toward active biome atmosphere
    const atmo = BIOME_ATMOSPHERES[this.targetBiome];
    const blend = Math.min(1, dt * 1.4);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(this.targetFogColor, blend);
    fog.density = THREE.MathUtils.lerp(fog.density, atmo.fogDensity, blend);
    (this.scene.background as THREE.Color).lerp(this.targetFogColor, blend);
    this.hemiLight.color.lerp(this.targetHemiSky, blend);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, blend);
    this.sunLight.color.lerp(this.targetSunColor, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, atmo.sunIntensity, blend);

    // Scroll liquid textures
    this.assets.waterTexture.offset.y -= dt * 0.52;
    this.assets.waterfallTexture.offset.y -= dt * 1.55;
    this.assets.lavaTexture.offset.y -= dt * 0.35;

    this.particles.update(dt, playerZ, speed, boostActive);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer * 2.4;
      camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * decay;
      camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * decay;
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }
  }

  render(camera: THREE.Camera): void {
    if (this.quality === 'high') {
      if (!this.composer) {
        this.setupPostProcessing(camera);
      } else if (this.renderPass) {
        this.renderPass.camera = camera;
      }
      this.composer?.render();
    } else {
      this.renderer.render(this.scene, camera);
    }
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
  }

  dispose(): void {
    this.particles.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}