import * as THREE from 'three';

export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly lookTarget = new THREE.Vector3();
  private nearMissPulse = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.2, 260);
    this.reset();
  }

  reset(): void {
    this.nearMissPulse = 0;
    this.camera.position.set(0, 4.1, 7.6);
    this.lookTarget.set(0, 1.5, -8);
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
    boostActive: boolean
  ): void {
    if (this.nearMissPulse > 0) {
      this.nearMissPulse = Math.max(0, this.nearMissPulse - dt * 3.5);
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
    this.camera.position.z = desiredZ;

    const targetLookX = playerX * 0.48;
    const targetLookY = Math.max(0.8, 1.45 + Math.max(0, playerY) * 0.35 + slideDip * 0.6);
    const targetLookZ = playerZ - 9.8;

    this.lookTarget.x = THREE.MathUtils.lerp(this.lookTarget.x, targetLookX, smooth);
    this.lookTarget.y = THREE.MathUtils.lerp(this.lookTarget.y, targetLookY, smooth);
    this.lookTarget.z = targetLookZ;

    this.camera.lookAt(this.lookTarget);
  }
}
