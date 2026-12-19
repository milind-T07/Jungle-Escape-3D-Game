import * as THREE from 'three';

/**
 * Creates a high-quality stone/rock texture with normal map
 */
export function createStoneTexture(
  baseColor: string,
  _roughness = 0.75,
  _metalness = 0.05
): { base: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Create base stone texture with random cracks
  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;

  const baseRgb = hexToRgb(baseColor);
  for (let i = 0; i < size; i += 4) {
    for (let j = 0; j < size; j += 4) {
      const idx = (i * size + j) * 4;
      const variance = Math.random() * 30;
      data[idx] = baseRgb.r + variance;
      data[idx + 1] = baseRgb.g + variance;
      data[idx + 2] = baseRgb.b + variance;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  const baseTex = new THREE.CanvasTexture(canvas);
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;
  baseTex.repeat.set(4, 4);
  baseTex.anisotropy = 16;
  baseTex.colorSpace = THREE.SRGBColorSpace;

  // Create normal map
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;

  for (let i = 0; i < 10000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 15;
    const strength = Math.random() * 0.5 + 0.2;
    normalCtx.beginPath();
    normalCtx.arc(x, y, radius, 0, Math.PI * 2);
    normalCtx.fillStyle = `rgba(${strength * 128 + 128}, 0, 0, 0.8)`;
    normalCtx.fill();
  }

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(4, 4);
  normalTex.anisotropy = 16;

  return { base: baseTex, normal: normalTex };
}

/**
 * Creates a weathered wood plank texture
 */
export function createWoodTexture(): {
  base: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base wood grain
  const grained = ctx.createImageData(size, size);
  const data = grained.data;

  for (let y = 0; y < size; y++) {
    const tone = 80 + (y / size) * 40 + Math.sin(y * 0.05) * 20;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const variation = (Math.sin(x * 0.03) + Math.cos(y * 0.02)) * 15;
      data[idx] = Math.min(255, tone + variation);
      data[idx + 1] = Math.min(255, tone - 10 + variation);
      data[idx + 2] = Math.min(255, tone - 20 + variation);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(grained, 0, 0);

  // Add knots and bark texture
  ctx.fillStyle = 'rgba(40, 20, 10, 0.4)';
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 25;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const baseTex = new THREE.CanvasTexture(canvas);
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;
  baseTex.repeat.set(3, 4);
  baseTex.anisotropy = 16;
  baseTex.colorSpace = THREE.SRGBColorSpace;

  // Normal map for wood grain
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;

  const imageData = normalCtx.createImageData(size, size);
  const normalData = imageData.data;

  for (let y = 0; y < size; y++) {
    const grainOffset = (Math.sin(y * 0.02) + Math.cos(y * 0.01)) * 0.5;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = (Math.sin(x * 0.03) + Math.cos(y * 0.02)) * 0.5 + grainOffset;
      const dy = (Math.sin(x * 0.01 + y * 0.03) * 0.3);
      const r = Math.floor(128 + dx * 127);
      const g = Math.floor(128 + dy * 127);
      const b = 128;
      normalData[idx] = r;
      normalData[idx + 1] = g;
      normalData[idx + 2] = b;
      normalData[idx + 3] = 255;
    }
  }
  normalCtx.putImageData(imageData, 0, 0);

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(3, 4);
  normalTex.anisotropy = 16;

  return { base: baseTex, normal: normalTex };
}

/**
 * Creates a mossy/decaying texture for jungle vegetation
 */
export function createMossTexture(
  baseColor: string,
  mossColor: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const mossRgb = hexToRgb(mossColor);

  // Draw base color
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Add moss patches
  for (let i = 0; i < 150; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 30 + 10;
    const opacity = Math.random() * 0.7 + 0.3;

    ctx.fillStyle = `rgba(${mossRgb.r}, ${mossRgb.g}, ${mossRgb.b}, ${opacity})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Add texture noise
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillRect(x, y, 1, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

/**
 * Creates a water texture with specular highlights
 */
export function createWaterTexture(): {
  base: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Water base with gentle waves
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#1a3a5f');
  gradient.addColorStop(0.5, '#2a5a8a');
  gradient.addColorStop(1, '#1a3a5f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Add wave patterns
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(0, size / 2 + i * 10);
    ctx.bezierCurveTo(
      size / 4,
      size / 2 + i * 10 - 5,
      3 * size / 4,
      size / 2 + i * 10 + 5,
      size,
      size / 2 + i * 10
    );
    ctx.stroke();
  }

  const baseTex = new THREE.CanvasTexture(canvas);
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;
  baseTex.repeat.set(4, 4);
  baseTex.anisotropy = 16;
  baseTex.colorSpace = THREE.SRGBColorSpace;

  // Normal map for water surface
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;

  const imageData = normalCtx.createImageData(size, size);
  const normalData = imageData.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const wave = Math.sin(x * 0.05 + y * 0.03) * 0.5 + Math.cos(x * 0.03) * 0.3;
      const dx = 128 + wave * 80;
      const dy = 128 + Math.sin(x * 0.02) * 80;
      normalData[idx] = dx;
      normalData[idx + 1] = dy;
      normalData[idx + 2] = 128;
      normalData[idx + 3] = 255;
    }
  }
  normalCtx.putImageData(imageData, 0, 0);

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(4, 4);
  normalTex.anisotropy = 16;

  return { base: baseTex, normal: normalTex };
}

/**
 * Creates a lava texture with flowing appearance
 */
export function createLavaTexture(): {
  base: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Lava base with orange-red gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#ff6b35');
  gradient.addColorStop(0.4, '#ff3838');
  gradient.addColorStop(0.7, '#ff6b35');
  gradient.addColorStop(1, '#ff9a56');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Add lava flow patterns
  ctx.strokeStyle = 'rgba(255, 255, 220, 0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const yPos = size / 4 + i * 60;
    ctx.beginPath();
    ctx.moveTo(0, yPos);
    ctx.quadraticCurveTo(
      size / 3,
      yPos - 10,
      2 * size / 3,
      yPos + 10
    );
    ctx.quadraticCurveTo(
      size,
      yPos - 5,
      size,
      yPos
    );
    ctx.stroke();
  }

  const baseTex = new THREE.CanvasTexture(canvas);
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;
  baseTex.repeat.set(2, 4);
  baseTex.anisotropy = 16;
  baseTex.colorSpace = THREE.SRGBColorSpace;

  // Emissive map for glowing lava
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const emissiveCtx = emissiveCanvas.getContext('2d')!;

  const gradient2 = emissiveCtx.createLinearGradient(0, 0, 0, size);
  gradient2.addColorStop(0, '#ff9a56');
  gradient2.addColorStop(0.5, '#ff6b35');
  gradient2.addColorStop(1, '#ff3838');
  emissiveCtx.fillStyle = gradient2;
  emissiveCtx.fillRect(0, 0, size, size);

  // Add hotspots
  for (let i = 0; i < 50; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 20 + 5;
    const gradient3 = emissiveCtx.createRadialGradient(x, y, 0, x, y, radius);
    gradient3.addColorStop(0, 'rgba(255, 200, 100, 0.8)');
    gradient3.addColorStop(1, 'rgba(255, 100, 50, 0)');
    emissiveCtx.fillStyle = gradient3;
    emissiveCtx.beginPath();
    emissiveCtx.arc(x, y, radius, 0, Math.PI * 2);
    emissiveCtx.fill();
  }

  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.wrapS = THREE.RepeatWrapping;
  emissiveTex.wrapT = THREE.RepeatWrapping;
  emissiveTex.repeat.set(2, 4);
  emissiveTex.anisotropy = 16;

  return { base: baseTex, emissive: emissiveTex };
}

/**
 * Creates foliage texture with wind animation capability
 */
export function createFoliageTexture(color: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Create leaf-like pattern
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.5, '#3a7a2f');
  gradient.addColorStop(1, '#1a3a1a');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(size / 2, size / 2, size / 2.5, size / 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Add venation
  ctx.strokeStyle = 'rgba(50, 120, 30, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2, size / 4);
  ctx.lineTo(size / 2, 3 * size / 4);
  ctx.stroke();

  ctx.fillStyle = new THREE.Color(color).offsetHSL(0, 0.3, 0.5).toString();
  for (let i = -1; i <= 1; i += 0.5) {
    ctx.beginPath();
    ctx.moveTo(size / 2 + i * 20, size / 4);
    ctx.lineTo(size / 2 + i * 30, size / 3);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

/**
 * Creates an emblem/texture for coins
 */
export function createCoinTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Gold circle base
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#fff9c4');
  gradient.addColorStop(0.7, '#ffd54f');
  gradient.addColorStop(1, '#ffc107');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  // Add decorative border
  ctx.strokeStyle = 'rgba(255, 255, 220, 0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Add temple engraving pattern
  ctx.fillStyle = 'rgba(139, 69, 19, 0.5)';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('๏', size / 2, size / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

/**
 * Creates an emblem/texture for gems
 */
export function createGemTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Emerald green gradient
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#00e5ff');
  gradient.addColorStop(0.5, '#00c4cc');
  gradient.addColorStop(1, '#009688');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  // Add highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.beginPath();
  ctx.arc(size / 3, size / 3, size / 4, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

/**
 * Creates a temple stone texture with hieroglyphics
 */
export function createTempleStoneTexture(): {
  base: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b7d6b';
  ctx.fillRect(0, 0, size, size);

  // Add weathered cracks
  ctx.strokeStyle = 'rgba(139, 69, 19, 0.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 200; i++) {
    const startX = Math.random() * size;
    const startY = Math.random() * size;
    const length = Math.random() * 30 + 5;
    const angle = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + Math.cos(angle) * length, startY + Math.sin(angle) * length);
    ctx.stroke();
  }

  // Add hieroglyphic patterns
  ctx.fillStyle = 'rgba(101, 67, 33, 0.6)';
  ctx.font = 'bold 14px sans-serif';
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI * 2);
    ctx.fillText('𓂀', 0, 0);
    ctx.restore();
  }

  const baseTex = new THREE.CanvasTexture(canvas);
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;
  baseTex.repeat.set(2, 3);
  baseTex.anisotropy = 16;
  baseTex.colorSpace = THREE.SRGBColorSpace;

  // Normal map for stone depth
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;

  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 40 + 5;
    const strength = (Math.random() - 0.5) * 0.4 + 0.2;
    normalCtx.beginPath();
    normalCtx.arc(x, y, radius, 0, Math.PI * 2);
    normalCtx.fillStyle = `rgba(${strength * 128 + 128}, 0, 0, 0.6)`;
    normalCtx.fill();
  }

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(2, 3);
  normalTex.anisotropy = 16;

  return { base: baseTex, normal: normalTex };
}

/**
 * Creates a trunk/wood core texture for trees
 */
export function createTreeTrunkTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;

  for (let y = 0; y < size; y++) {
    const rings = Math.sin(y * 0.05) * 0.5 + 0.5;
    const bark = 40 + rings * 30 + Math.sin(y * 0.02) * 15;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const variance = Math.sin(x * 0.03 + y * 0.02) * 20;
      data[idx] = Math.min(255, bark + variance);
      data[idx + 1] = Math.min(255, bark + variance - 10);
      data[idx + 2] = Math.min(255, bark + variance - 20);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.center.set(0.5, 0.5);
  tex.repeat.set(1, 2);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

// Helper function
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\\d]{2})([a-f\\d]{2})([a-f\\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 128, g: 128, b: 128 };
}

/**
 * Creates a procedural sky texture
 */
export function createSkyTexture(
  topColor: string,
  equatorColor: string,
  horizonColor: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;
  const topRgb = hexToRgb(topColor);
  const eqRgb = hexToRgb(equatorColor);
  const hrzRgb = hexToRgb(horizonColor);

  for (let y = 0; y < size; y++) {
    const t = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const latBlend = 1 - Math.abs(t * 2 - 1);
      const r = Math.round(topRgb.r * t + eqRgb.r * latBlend + hrzRgb.r * (1 - t));
      const g = Math.round(topRgb.g * t + eqRgb.g * latBlend + hrzRgb.g * (1 - t));
      const b = Math.round(topRgb.b * t + eqRgb.b * latBlend + hrzRgb.b * (1 - t));
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  // Add subtle clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  for (let i = 0; i < 100; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size / 2;
    const radius = Math.random() * 40 + 20;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;

  return tex;
}