import * as THREE from 'three';
import { LANE_WIDTH, LaneIndex, PlayerAction } from '../game/GameState';
import { Player } from './Player';
import { AnimationPose, PlayerAnimation } from './PlayerAnimation';

export interface PlayerCollider {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  height: number;
  halfDepth: number;
  isSliding: boolean;
  isGrounded: boolean;
}

export class PlayerController {
  readonly player: Player;
  private readonly anim = new PlayerAnimation();

  private targetLane: LaneIndex = 0;
  private currentX = 0;
  private currentY = 0;
  private currentZ = 0;
  private velocityY = 0;

  private isJumping = false;
  private isDoubleJumping = false;
  private jumpsUsed = 0;
  private doubleJumpEnabled = true;

  private isSliding = false;
  private slideTimer = 0;
  private isStumbling = false;
  private isFallingIntoGap = false;
  private lastFootstepPhase = 0;

  private readonly jumpVelocity = 13.5;
  private readonly doubleJumpVelocity = 12.2;
  private readonly gravity = -34.5;
  private readonly slideDuration = 0.68;

  onFootstep?: () => void;
  onJump?: (isDouble: boolean) => void;
  onLand?: (pos: THREE.Vector3) => void;
  onSlide?: () => void;
  onLaneSwitch?: () => void;

  constructor(player: Player) {
    this.player = player;
    this.reset();
  }

  setDoubleJumpEnabled(enabled: boolean): void {
    this.doubleJumpEnabled = enabled;
  }

  reset(): void {
    this.targetLane = 0;
    this.currentX = 0;
    this.currentY = 0;
    this.currentZ = 0;
    this.velocityY = 0;
    this.isJumping = false;
    this.isDoubleJumping = false;
    this.jumpsUsed = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.isStumbling = false;
    this.isFallingIntoGap = false;
    this.lastFootstepPhase = 0;

    this.anim.reset();
    const root = this.player.getObject();
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    this.player.rig.bodyPivot.position.set(0, 0, 0);
    this.player.rig.bodyPivot.rotation.set(0, 0, 0);
  }

  reviveRecover(): void {
    this.isStumbling = false;
    this.isFallingIntoGap = false;
    this.isJumping = false;
    this.isDoubleJumping = false;
    this.jumpsUsed = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.currentY = 0;
    this.velocityY = 0;
    this.targetLane = 0;
    this.currentX = 0;
    this.player.rig.bodyPivot.position.set(0, 0, 0);
    this.player.rig.bodyPivot.rotation.set(0, 0, 0);
  }

  performAction(action: PlayerAction): boolean {
    if (this.isStumbling || this.isFallingIntoGap) return false;

    if (action === 'left') {
      if (this.targetLane > -1) {
        this.targetLane = (this.targetLane - 1) as LaneIndex;
        this.onLaneSwitch?.();
        return true;
      }
      return false;
    }

    if (action === 'right') {
      if (this.targetLane < 1) {
        this.targetLane = (this.targetLane + 1) as LaneIndex;
        this.onLaneSwitch?.();
        return true;
      }
      return false;
    }

    if (action === 'jump') {
      if (!this.isJumping && this.currentY <= 0.05) {
        this.isSliding = false;
        this.slideTimer = 0;
        this.isJumping = true;
        this.isDoubleJumping = false;
        this.jumpsUsed = 1;
        this.velocityY = this.jumpVelocity;
        this.onJump?.(false);
        return true;
      }
      if (this.doubleJumpEnabled && this.isJumping && this.jumpsUsed < 2) {
        this.isDoubleJumping = true;
        this.jumpsUsed = 2;
        this.velocityY = this.doubleJumpVelocity;
        this.anim.triggerDoubleJumpSpin();
        this.onJump?.(true);
        return true;
      }
      return false;
    }

    if (action === 'slide') {
      if (this.isJumping) {
        this.velocityY = Math.min(this.velocityY, -20);
        this.slideTimer = this.slideDuration * 0.75;
        return true;
      }
      if (!this.isSliding) {
        this.isSliding = true;
        this.slideTimer = this.slideDuration;
        this.onSlide?.();
        return true;
      }
      return false;
    }

    return false;
  }

  triggerStumble(): void {
    this.isStumbling = true;
    this.isSliding = false;
  }

  triggerGapFall(): void {
    this.isFallingIntoGap = true;
    this.isSliding = false;
    this.velocityY = Math.min(this.velocityY, -2);
  }

  update(
    dt: number,
    forwardSpeed: number,
    isPlaying: boolean,
    overGap: boolean,
    shieldActive: boolean,
    boostActive: boolean,
    isMenuPreview = false
  ): void {
    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.currentX;
    this.currentX = THREE.MathUtils.lerp(this.currentX, targetX, Math.min(1, dt * 15));
    const laneTilt = THREE.MathUtils.clamp((this.currentX - prevX) / Math.max(0.001, dt * 8), -1.5, 1.5);

    if (isPlaying && !this.isStumbling) {
      this.currentZ -= forwardSpeed * dt;
      const effectiveOverGap = overGap && !boostActive;

      if (this.isJumping || this.isFallingIntoGap || effectiveOverGap) {
        this.velocityY += this.gravity * dt;
        this.currentY += this.velocityY * dt;

        if (!this.isFallingIntoGap && !effectiveOverGap && this.currentY <= 0) {
          this.currentY = 0;
          this.velocityY = 0;
          if (this.isJumping) {
            this.anim.triggerLandingSquash();
            this.onLand?.(new THREE.Vector3(this.currentX, 0.08, this.currentZ));
          }
          this.isJumping = false;
          this.isDoubleJumping = false;
          this.jumpsUsed = 0;
          if (this.slideTimer > 0) {
            this.isSliding = true;
          }
        }
      }

      if (effectiveOverGap && this.currentY <= 0.04 && !this.isFallingIntoGap) {
        this.triggerGapFall();
      }

      if (this.isSliding) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0) {
          this.isSliding = false;
          this.slideTimer = 0;
        }
      }

      if (!this.isJumping && !this.isSliding && !this.isFallingIntoGap) {
        this.lastFootstepPhase += dt * (forwardSpeed * 0.31);
        if (this.lastFootstepPhase >= 1) {
          this.lastFootstepPhase -= 1;
          this.onFootstep?.();
        }
      }
    } else if (this.isFallingIntoGap) {
      this.velocityY += this.gravity * dt;
      this.currentY += this.velocityY * dt;
    }

    this.player.getObject().position.set(this.currentX, this.currentY, this.currentZ);

    let pose: AnimationPose = 'idle';
    if (this.isStumbling) pose = 'stumble';
    else if (!isPlaying) pose = 'idle';
    else if (this.isDoubleJumping) pose = 'double-jump';
    else if (this.isJumping || this.isFallingIntoGap) pose = 'jump';
    else if (this.isSliding) pose = 'slide';
    else pose = 'run';

    this.anim.update(
      this.player.rig,
      dt,
      pose,
      forwardSpeed,
      laneTilt,
      this.currentY,
      shieldActive,
      boostActive,
      isMenuPreview
    );
  }

  getPosition(): THREE.Vector3 {
    return new THREE.Vector3(this.currentX, this.currentY, this.currentZ);
  }

  getZ(): number {
    return this.currentZ;
  }

  getY(): number {
    return this.currentY;
  }

  getX(): number {
    return this.currentX;
  }

  getIsSliding(): boolean {
    return this.isSliding;
  }

  getIsFallingIntoGap(): boolean {
    return this.isFallingIntoGap;
  }

  getCollider(): PlayerCollider {
    return {
      x: this.currentX,
      y: this.currentY,
      z: this.currentZ,
      halfWidth: 0.34,
      height: this.isSliding ? 0.78 : 1.75,
      halfDepth: 0.34,
      isSliding: this.isSliding,
      isGrounded: !this.isJumping && this.currentY <= 0.05,
    };
  }
}
