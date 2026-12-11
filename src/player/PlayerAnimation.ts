import * as THREE from 'three';
import { PlayerRig } from './Player';

export type AnimationPose = 'idle' | 'run' | 'jump' | 'double-jump' | 'slide' | 'stumble';

export class PlayerAnimation {
  private runCycle = 0;
  private doubleJumpSpin = 0;
  private stumbleTime = 0;
  private landSquash = 0;

  reset(): void {
    this.runCycle = 0;
    this.doubleJumpSpin = 0;
    this.stumbleTime = 0;
    this.landSquash = 0;
  }

  triggerDoubleJumpSpin(): void {
    this.doubleJumpSpin = Math.PI * 2;
  }

  triggerLandingSquash(): void {
    this.landSquash = 1.0;
  }

  update(
    rig: PlayerRig,
    dt: number,
    pose: AnimationPose,
    speed: number,
    laneTilt: number,
    playerY: number,
    shieldActive: boolean,
    boostActive: boolean,
    isMenuPreview: boolean
  ): void {
    const shadowScale = Math.max(0.38, 1 - playerY * 0.16);
    rig.shadowBlob.position.y = Math.max(0.025 - playerY, -playerY + 0.025);
    rig.shadowBlob.scale.setScalar(shadowScale);
    (rig.shadowBlob.material as THREE.MeshBasicMaterial).opacity =
      playerY < -0.5 ? 0 : Math.max(0.1, 0.45 - playerY * 0.08);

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

    if (this.landSquash > 0) {
      this.landSquash = Math.max(0, this.landSquash - dt * 5.5);
    }

    const blend = Math.min(1, dt * 14);
    rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(rig.bodyPivot.rotation.z, -laneTilt * 0.28, blend);
    rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(
      rig.bodyPivot.rotation.y,
      isMenuPreview ? Math.sin(performance.now() * 0.0008) * 0.35 : -laneTilt * 0.2,
      blend
    );

    if (pose === 'idle') {
      const t = performance.now() * 0.0028;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, Math.sin(t) * 0.015, blend);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0.02, blend);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.04, blend);
      rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, Math.sin(t * 0.7) * 0.06, blend);
      rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, Math.sin(t * 0.6) * 0.1, blend);

      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.06, blend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.06, blend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0.1, blend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0.1, blend);
      rig.leftAnkle.rotation.x = THREE.MathUtils.lerp(rig.leftAnkle.rotation.x, 0, blend);
      rig.rightAnkle.rotation.x = THREE.MathUtils.lerp(rig.rightAnkle.rotation.x, 0, blend);

      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, 0.08, blend);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.08, blend);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, -0.1, blend);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0.1, blend);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.35, blend);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.35, blend);
      rig.scarf.rotation.x = 0.22 + Math.sin(t * 1.6) * 0.06;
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

    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, -laneTilt * 0.15, blend);
    rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, -0.08, blend);
    rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0.08, blend);

    if (pose === 'slide') {
      const sBlend = Math.min(1, dt * 18);
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, -0.52, sBlend);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, -0.96, sBlend);
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.22, sBlend);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.72, sBlend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0.08, sBlend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.35, sBlend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 1.3, sBlend);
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
      const flipAngle = pose === 'double-jump' ? 0.12 - this.doubleJumpSpin : 0.1;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, 0.04, jBlend);
      rig.bodyPivot.rotation.x = flipAngle;
      rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.16, jBlend);
      rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -0.82, jBlend);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 1.08, jBlend);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0.34, jBlend);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0.68, jBlend);
      rig.leftAnkle.rotation.x = THREE.MathUtils.lerp(rig.leftAnkle.rotation.x, -0.25, jBlend);
      rig.rightAnkle.rotation.x = THREE.MathUtils.lerp(rig.rightAnkle.rotation.x, -0.2, jBlend);
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -1.18, jBlend);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.68, jBlend);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.7, jBlend);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.8, jBlend);
      rig.scarf.rotation.x = 1.25;
      return;
    }

    // Natural athletic sprint cycle with landing knee-compression blend
    this.runCycle += dt * (speed * 0.58);
    const swing = Math.sin(this.runCycle);
    const bounce = Math.abs(Math.cos(this.runCycle)) * 0.095 - this.landSquash * 0.14;
    const rBlend = Math.min(1, dt * 18);

    rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, bounce, rBlend);
    rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(rig.bodyPivot.rotation.x, 0.15 + this.landSquash * 0.12, rBlend);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.12, rBlend);
    rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, swing * 0.11, rBlend);

    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, swing * 0.96, rBlend);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, -swing * 0.96, rBlend);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(
      rig.leftKnee.rotation.x,
      Math.max(0.06, -swing * 0.95 + 0.35 + this.landSquash * 0.35),
      rBlend
    );
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(
      rig.rightKnee.rotation.x,
      Math.max(0.06, swing * 0.95 + 0.35 + this.landSquash * 0.35),
      rBlend
    );
    rig.leftAnkle.rotation.x = THREE.MathUtils.lerp(rig.leftAnkle.rotation.x, swing * 0.25, rBlend);
    rig.rightAnkle.rotation.x = THREE.MathUtils.lerp(rig.rightAnkle.rotation.x, -swing * 0.25, rBlend);

    rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -swing * 0.88, rBlend);
    rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, swing * 0.88, rBlend);
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -1.05, rBlend);
    rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -1.05, rBlend);

    rig.scarf.rotation.x = 0.98 + Math.sin(this.runCycle * 2) * 0.16;
  }
}
