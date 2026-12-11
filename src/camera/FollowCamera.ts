import * as THREE from 'three';

export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly lookTarget = new THREE.Vector3();
  private nearMissPulse = 0;
  private previewBlend = 1; // 1 = front character preview on menu, 0 = runner behind camera

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 260);
    this.reset(true);
  }

  reset(menuPreview = false): void {
    this.nearMissPulse = 0;
    this.previewBlend = menuPreview ? 1 : 0;
    if (menuPreview) {
      this.camera.position.set(1.55, 1.55, -2.55);
      this.lookTarget.set(0.35, 1.18, 0.0);
    } else {
      this.camera.position.set(0, 4.0, 7.4);
      this.lookTarget.set(0, 1.45, -9.8);
    }
    this.camera.lookAt(this.lookTarget);
  }

  triggerNearMiss(): void {
    this.nearMissPulse = 1.0;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    isSliding: boolean,
    speedMultiplier: number,
    boostActive: boolean,
    isMenuPreview = false,
    isGameOver = false
  ): void {
    if (this.nearMissPulse > 0) {
      this.nearMissPulse = Math.max(0, this.nearMissPulse - dt * 3.5);
    }

    const targetPreview = isMenuPreview ? 1 : 0;
    this.previewBlend = THREE.MathUtils.lerp(this.previewBlend, targetPreview, Math.min(1, dt * 4.5));

    if (this.previewBlend > 0.02 && isMenuPreview) {
      // Heroic front/3-quarter character showcase framing the runner on the temple path
      const camTarget = new THREE.Vector3(1.55, 1.52, -2.6);
      const lookDest = new THREE.Vector3(0.45, 1.15, 0.0);
      this.camera.position.lerp(camTarget, Math.min(1, dt * 5));
      this.lookTarget.lerp(lookDest, Math.min(1, dt * 5));
      this.camera.lookAt(this.lookTarget);
      return;
    }

    if (isGameOver) {
      // Cinematic slow pull-back & orbit tilt on Game Over
      const desiredX = playerX + 1.8;
      const desiredY = Math.max(2.6, 3.8 + playerY * 0.3);
      const desiredZ = playerZ + 9.2;
      const smooth = Math.min(1, dt * 3.5);
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredX, smooth);
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredY, smooth);
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredZ, smooth);
      this.lookTarget.lerp(new THREE.Vector3(playerX, 0.85, playerZ), smooth);
      this.camera.lookAt(this.lookTarget);
      return;
    }

    const boostFov = boostActive ? 9 : 0;
    const targetFov = THREE.MathUtils.clamp(
      58 + (speedMultiplier - 1) * 7.5 + boostFov + this.nearMissPulse * 3.5,
      58,
      78
    );
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
    }

    const slideDip = isSliding ? -0.45 : 0;
    const desiredX = playerX * 0.62;
    const desiredY = Math.max(2.1, 4.0 + Math.max(0, playerY) * 0.42 + slideDip);
    const desiredZ = playerZ + 7.4 - this.nearMissPulse * 0.45;

    const smooth = Math.min(1, dt * 10);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredX, smooth);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredY, smooth);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredZ, Math.min(1, dt * 14));

    const targetLookX = playerX * 0.48;
    const targetLookY = Math.max(0.8, 1.45 + Math.max(0, playerY) * 0.35 + slideDip * 0.6);
    const targetLookZ = playerZ - 9.8;

    this.lookTarget.x = THREE.MathUtils.lerp(this.lookTarget.x, targetLookX, smooth);
    this.lookTarget.y = THREE.MathUtils.lerp(this.lookTarget.y, targetLookY, smooth);
    this.lookTarget.z = THREE.MathUtils.lerp(this.lookTarget.z, targetLookZ, Math.min(1, dt * 14));

    this.camera.lookAt(this.lookTarget);
  }
}
