import * as THREE from 'three';

/**
 * Creates a procedurally-generated stone texture with realistic variations
 */
export function createProceduralStoneTexture(
  baseColor: THREE.Color,
  variance: number = 0.15
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const noise = (Math.random() - 0.5) * 255 * variance;

    data[idx] = Math.min(255, Math.max(0, baseColor.r + noise));
    data[idx + 1] = Math.min(255, Math.max(0, baseColor.g + noise));
    data[idx + 2] = Math.min(255, Math.max(0, baseColor.b + noise));
    data[idx + 3] = 255;
  }

  // Add subtle mossy patches
  for (let i = 0; i < 50; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 20 + 5;
    const mossColor = new THREE.Color(0.2, 0.5, 0.3);
    ctx.fillStyle = `rgba(${mossColor.r * 255}, ${mossColor.g * 255}, ${mossColor.b * 255}, 0.3)`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
}

/**
 * Creates a realistic water material with reflections
 */
export function createWaterMaterial(): THREE.MeshPhysicalMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const waterTex = new THREE.CanvasTexture(canvas);
  const ctx = canvas.getContext('2d')!;

  const gradient = ctx.createLinearGradient(0, 0, 512, 512);
  gradient.addColorStop(0, '#1a3a5f');
  gradient.addColorStop(0.5, '#2a5a8a');
  gradient.addColorStop(1, '#1a3a5f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);

  // Add wave patterns
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 256 / 2 + i * 10);
    ctx.bezierCurveTo(
      128,
      256 / 2 + i * 10 - 5,
      384,
      256 / 2 + i * 10 + 5,
      512,
      256 / 2 + i * 10
    );
    ctx.stroke();
  }

  waterTex.wrapS = THREE.RepeatWrapping;
  waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(4, 4);
  waterTex.anisotropy = 16;
  waterTex.colorSpace = THREE.SRGBColorSpace;

  return new THREE.MeshPhysicalMaterial({
    map: waterTex,
    roughness: 0.05,
    metalness: 0.9,
    transparent: true,
    opacity: 0.75,
    envMapIntensity: 1.0,
  });
}

/**
 * Creates a realistic lava material with emissive properties
 */
export function createLavaMaterial(): THREE.MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const lavaTex = new THREE.CanvasTexture(canvas);
  const ctx = canvas.getContext('2d')!;

  const gradient = ctx.createLinearGradient(0, 0, 512, 512);
  gradient.addColorStop(0, '#ff6b35');
  gradient.addColorStop(0.4, '#ff3838');
  gradient.addColorStop(0.7, '#ff6b35');
  gradient.addColorStop(1, '#ff9a56');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);

  // Add flowing lava patterns
  ctx.strokeStyle = 'rgba(255, 255, 220, 0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const yPos = 256 / 2 + i * 60;
    ctx.beginPath();
    ctx.moveTo(0, yPos);
    ctx.quadraticCurveTo(128, yPos - 10, 256, yPos - 5);
    ctx.quadraticCurveTo(384, yPos + 10, 512, yPos - 5);
    ctx.stroke();
  }

  lavaTex.wrapS = THREE.RepeatWrapping;
  lavaTex.wrapT = THREE.RepeatWrapping;
  lavaTex.repeat.set(2, 4);

  return new THREE.MeshBasicMaterial({
    map: lavaTex,
    color: '#ff4500',
  });
}

/**
 * Creates a skybox panorama texture
 */
export function createSkyboxTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size * 4;
  canvas.height = size * 3;
  const ctx = canvas.getContext('2d')!;

  // Create smooth gradient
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

/**
 * Creates realistic gold material
 */
export function createGoldMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffd140',
    emissive: '#a66500',
    emissiveIntensity: 0.5,
    roughness: 0.22,
    metalness: 0.85,
  });
}

/**
 * Creates realistic gem material with transmission
 */
export function createGemMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#34f59e',
    emissive: '#0e8554',
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.5,
  });
}

/**
 * Creates realistic crystal material
 */
export function createCrystalMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#46f5e6',
    emissive: '#14b5b0',
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.4,
  });
}

/**
 * Creates realistic foliage material
 */
export function createFoliageMaterial(color: string = '#2e8a49'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.8,
    metalness: 0.1,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
}

/**
 * Creates realistic wood material
 */
export function createWoodMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#8b5a2b',
    roughness: 0.85,
    metalness: 0.05,
  });
}

/**
 * Creates realistic stone material
 */
export function createStoneMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#6b7064',
    roughness: 0.75,
    metalness: 0.08,
  });
}