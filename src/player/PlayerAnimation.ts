import * as THREE from 'three';
import { PlayerRig } from './Player';

export type AnimationPose = 'idle' | 'run' | 'jump' | 'double-jump' | 'slide' | 'stumble';

export class PlayerAnimation {
  private runCycle = 0;
  private doubleJumpSpin = 0;
  private stumbleTime = 0;

  reset(): void {
    this.runCycle = 0;
    this.doubleJumpSpin = 0;
    this.stumbleTime = 0;
  }

  triggerDoubleJumpSpin(): void {
    this.doubleJumpSpin = Math.PI * 2;
  }

  update(
    rig: PlayerRig,
    dt: number,
    pose: AnimationPose,
    speed: number,
    laneTilt: number,
    playerY: number,
    shieldActive: boolean,
    boostActive: boolean
  ): void {
    const shadowScale = Math.max(0.4, 1 - playerY * 0.16);
    rig.shadowBlob.position.y = Math.max(0.03 - playerY, -playerY + 0.03);
    rig.shadowBlob.scale.setScalar(shadowScale);
    (rig.shadowBlob.material as THREE.MeshBasicMaterial).opacity =
      playerY < -0.5 ? 0 : Math.max(0.1, 0.44 - playerY * 0.08);

    rig.shieldBubble.visible = shieldActive;
    if (shieldActive) {
      rig.shieldBubble.rotation.y += dt * 1.8;
      rig.shieldBubble.rotation.x += dt * 0.8;
    }

    rig.boostAura.visible = boostActive;
    if (boostActive) {
      rig.boostAura.rotation.y += dt * 8;
      rig.boostAura.rotation.x += dt * 4;
    }

    // Smooth turning tilt & subtle yaw into lane switches
    const blend = Math.min(1, dt * 14);
    rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(rig.bodyPivot.rotation.z, -laneTilt * 0.28, blend);
    rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(rig.bodyPivot.rotation.y, -laneTilt * 0.18, blend);

    if (pose === 'idle') {
      const t = performance.now() * 0.003;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, Math.sin(t) * 0.03, blend);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0.06, blend);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.08, blend);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, 0, blend);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.1, blend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.1, blend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0.15, blend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0.15, blend);
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, 0.12, blend);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.12, blend);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, 0, blend);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0, blend);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.45, blend);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.45, blend);
      rig.scarf.rotation.x = 0.3 + Math.sin(t * 1.8) * 0.08;
      return;
    }

    if (pose === 'stumble') {
      this.stumbleTime += dt;
      rig.bodyPivot.position.y = Math.max(-0.55, -this.stumbleTime * 1.5);
      rig.bodyPivot.rotation.x = Math.min(1.25, this.stumbleTime * 4.8);
      rig.leftShoulder.rotation.x = -1.2;
      rig.rightShoulder.rotation.x = -1.0;
      rig.leftShoulder.rotation.z = -0.65;
      rig.rightShoulder.rotation.z = 0.65;
      return;
    }

    rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, 0, blend);
    rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0, blend);

    if (pose === 'slide') {
      const sBlend = Math.min(1, dt * 18);
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, -0.52, sBlend);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, -0.94, sBlend);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.25, sBlend);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.68, sBlend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0.1, sBlend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.35, sBlend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 1.25, sBlend);
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, 0.65, sBlend);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, 0.65, sBlend);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.4, sBlend);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.4, sBlend);
      rig.scarf.rotation.x = 1.05;
      return;
    }

    if (pose === 'jump' || pose === 'double-jump') {
      if (this.doubleJumpSpin > 0) {
        this.doubleJumpSpin = Math.max(0, this.doubleJumpSpin - dt * 16);
      }
      const jBlend = Math.min(1, dt * 14);
      const flipAngle = pose === 'double-jump' ? 0.15 - this.doubleJumpSpin : 0.12;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0.05, jBlend);
      rig.bodyPivot.rotation.x = flipAngle;
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.18, jBlend);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.82, jBlend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 1.05, jBlend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.36, jBlend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0.65, jBlend);
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -1.2, jBlend);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.7, jBlend);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.7, jBlend);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.8, jBlend);
      rig.scarf.rotation.x = 1.25;
      return;
    }

    // Blended sprint cycle
    this.runCycle += dt * (speed * 0.6);
    const swing = Math.sin(this.runCycle);
    const bounce = Math.abs(Math.cos(this.runCycle)) * 0.11;
    const rBlend = Math.min(1, dt * 18);

    rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, bounce, rBlend);
    rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0.16, rBlend);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.14, rBlend);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, swing * 0.1, rBlend);

    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, swing * 0.94, rBlend);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, -swing * 0.94, rBlend);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(
      rig.leftKnee.rotation.x,
      Math.max(0.08, -swing * 0.95 + 0.35),
      rBlend
    );
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(
      rig.rightKnee.rotation.x,
      Math.max(0.08, swing * 0.95 + 0.35),
      rBlend
    );

    rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -swing * 0.86, rBlend);
    rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, swing * 0.86, rBlend);
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.95, rBlend);
    rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.95, rBlend);

    rig.scarf.rotation.x = 0.98 + Math.sin(this.runCycle * 2) * 0.16;
  }
}
