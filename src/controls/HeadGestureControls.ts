import { FaceLandmarker, FilesetResolver, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { HeadSensitivityPreset, PlayerAction } from '../game/GameState';
import { PermissionStatus } from './HandGestureControls';

export type HeadDetectedGesture = 'NEUTRAL' | 'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE' | 'NO FACE';

export interface HeadRangeStats {
  leftDeg: number;
  rightDeg: number;
  upDeg: number;
  downDeg: number;
  learned: boolean;
}

export interface HeadTrackingTelemetry {
  hasFace: boolean;
  cameraActive: boolean;
  permissionStatus: PermissionStatus;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  deltaYaw: number;
  deltaPitch: number;
  neutralYaw: number;
  neutralPitch: number;
  rangeStats: HeadRangeStats;
  gesture: HeadDetectedGesture;
  error: string | null;
}

export const HEAD_SENSITIVITY_PRESETS: Record<Exclude<HeadSensitivityPreset, 'custom'>, number> = {
  high: 9,
  medium: 13,
  low: 18,
};

export class HeadGestureControls {
  private landmarker: FaceLandmarker | null = null;
  private stream: MediaStream | null = null;
  private activeVideoEl: HTMLVideoElement | null = null;
  private activeCanvasEl: HTMLCanvasElement | null = null;

  private running = false;
  private gameplayDispatchEnabled = false;
  private verticalOnly = false;
  private rafId = 0;
  private lastVideoTime = -1;
  private lastProcessTimestamp = 0;

  private neutralYaw = 0;
  private neutralPitch = 0;
  private neutralRoll = 0;
  private neutralHeadScreenX = 0.5;

  private smoothedYaw = 0;
  private smoothedPitch = 0;
  private smoothedRoll = 0;
  private smoothedHeadScreenX = 0.5;
  private smoothedHeadScreenY = 0.45;

  private rangeLeft = 0;
  private rangeRight = 0;
  private rangeUp = 0;
  private rangeDown = 0;
  private learningRange = false;

  private hasFace = false;
  private stableFrames = 0;
  private lostFrames = 0;

  private thresholdDeg = 13;
  private cooldownMs = 500;
  private readonly hysteresisFactor = 0.55;

  private awaitingNeutral = false;
  private lastTriggerTime = 0;
  private currentGesture: HeadDetectedGesture = 'NO FACE';
  private permissionStatus: PermissionStatus = 'prompt';
  private lastError: string | null = null;

  private onAction?: (action: PlayerAction) => void;
  private onTelemetry?: (telemetry: HeadTrackingTelemetry) => void;

  setCallbacks(
    onAction: (action: PlayerAction) => void,
    onTelemetry: (telemetry: HeadTrackingTelemetry) => void
  ): void {
    this.onAction = onAction;
    this.onTelemetry = onTelemetry;
  }

  setConfig(thresholdDeg: number, cooldownMs: number): void {
    this.thresholdDeg = Math.max(6, Math.min(26, thresholdDeg));
    this.cooldownMs = Math.max(300, Math.min(900, cooldownMs));
  }

  setVerticalOnly(enabled: boolean): void {
    this.verticalOnly = enabled;
  }

  setLearningRange(enabled: boolean): void {
    this.learningRange = enabled;
  }

  resetLearnedRange(): void {
    this.rangeLeft = 0;
    this.rangeRight = 0;
    this.rangeUp = 0;
    this.rangeDown = 0;
  }

  setGameplayDispatchEnabled(enabled: boolean): void {
    this.gameplayDispatchEnabled = enabled;
    if (enabled) this.awaitingNeutral = false;
  }

  attachRenderTarget(videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): void {
    this.activeVideoEl = videoEl;
    this.activeCanvasEl = canvasEl;
    if (this.stream && this.activeVideoEl.srcObject !== this.stream) {
      this.activeVideoEl.srcObject = this.stream;
      void this.activeVideoEl.play().catch(() => {});
    }
  }

  async ensureModelLoaded(): Promise<void> {
    if (this.landmarker) return;

    const wasmPaths = [
      './mediapipe/wasm',
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm',
    ];
    const modelPaths = [
      './mediapipe/face_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    ];

    let vision = null;
    for (const wasmPath of wasmPaths) {
      try {
        vision = await FilesetResolver.forVisionTasks(wasmPath);
        break;
      } catch {
        // try next source
      }
    }
    if (!vision) {
      throw new Error('MediaPipe Vision WASM failed to initialize.');
    }

    for (const modelPath of modelPaths) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelPath, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.55,
            minFacePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
            outputFaceBlendshapes: false,
            outputFacialTransformationMatrixes: false,
          });
          return;
        } catch {
          // try next delegate / model path
        }
      }
    }

    throw new Error('Failed to load MediaPipe Face Landmarker model.');
  }

  async startCamera(videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): Promise<boolean> {
    this.lastError = null;
    this.attachRenderTarget(videoEl, canvasEl);

    try {
      await this.ensureModelLoaded();

      if (!navigator.mediaDevices?.getUserMedia) {
        this.permissionStatus = 'unavailable';
        throw new Error('Webcam API (getUserMedia) is unavailable in this browser.');
      }

      if (!this.stream) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        });
      }

      this.activeVideoEl = videoEl;
      this.activeCanvasEl = canvasEl;
      videoEl.srcObject = this.stream;
      await videoEl.play();

      this.running = true;
      this.permissionStatus = 'active';
      this.lastVideoTime = -1;
      this.stableFrames = 0;
      if (!this.rafId) {
        this.loop();
      }
      this.emitTelemetry();
      return true;
    } catch (err) {
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') {
          this.permissionStatus = 'denied';
          this.lastError = 'Camera permission denied. Allow webcam access or switch to Keyboard Mode.';
        } else if (err.name === 'NotFoundError') {
          this.permissionStatus = 'unavailable';
          this.lastError = 'No webcam found on this device. You can still play with Keyboard Mode.';
        } else {
          this.permissionStatus = 'unavailable';
          this.lastError = err.message;
        }
      } else {
        this.permissionStatus = 'unavailable';
        this.lastError = err instanceof Error ? err.message : 'Unable to start head tracking.';
      }
      this.running = false;
      this.emitTelemetry();
      return false;
    }
  }

  stopCamera(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.activeVideoEl) {
      this.activeVideoEl.srcObject = null;
    }
    this.hasFace = false;
    this.stableFrames = 0;
    this.currentGesture = 'NO FACE';
    if (this.permissionStatus === 'active') {
      this.permissionStatus = 'stopped';
    }
    this.clearCanvas();
    this.emitTelemetry();
  }

  isCameraActive(): boolean {
    return this.running && this.stream !== null;
  }

  recalibrateNeutral(): boolean {
    if (this.hasFace) {
      this.neutralYaw = this.smoothedYaw;
      this.neutralPitch = this.smoothedPitch;
      this.neutralRoll = this.smoothedRoll;
      this.neutralHeadScreenX = this.smoothedHeadScreenX;
      this.resetLearnedRange();
      this.awaitingNeutral = false;
      this.currentGesture = 'NEUTRAL';
      this.emitTelemetry();
      return true;
    }
    this.neutralYaw = 0;
    this.neutralPitch = 0;
    this.neutralRoll = 0;
    this.neutralHeadScreenX = 0.5;
    this.awaitingNeutral = false;
    this.emitTelemetry();
    return false;
  }

  processExternalFrame(
    video: HTMLVideoElement,
    now: number,
    overlayCtx: CanvasRenderingContext2D | null,
    w: number,
    h: number
  ): HeadTrackingTelemetry | null {
    if (!this.landmarker || video.readyState < 2) return null;
    const result = this.landmarker.detectForVideo(video, now);
    const landmarks = result.faceLandmarks?.[0];
    this.handleLandmarksResult(landmarks, now);
    if (overlayCtx && landmarks) {
      this.drawHeadOverlay(overlayCtx, w, h, landmarks);
    }
    return this.buildTelemetry();
  }

  private loop = (): void => {
    if (!this.running) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    if (now - this.lastProcessTimestamp < 32) return;

    const video = this.activeVideoEl;
    if (!video || !this.landmarker || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;

    this.lastProcessTimestamp = now;
    this.lastVideoTime = video.currentTime;

    const result = this.landmarker.detectForVideo(video, now);
    const landmarks = result.faceLandmarks?.[0];
    this.handleLandmarksResult(landmarks, now);
    this.drawPreview(video, landmarks ?? null);
    this.emitTelemetry();
  };

  private handleLandmarksResult(landmarks: NormalizedLandmark[] | undefined, now: number): void {
    if (landmarks && landmarks.length >= 264) {
      this.lostFrames = 0;
      this.stableFrames += 1;

      const pose = this.estimateHeadPose(landmarks);
      if (!this.hasFace) {
        this.smoothedYaw = pose.yawDeg;
        this.smoothedPitch = pose.pitchDeg;
        this.smoothedRoll = pose.rollDeg;
        this.smoothedHeadScreenX = pose.screenX;
        this.smoothedHeadScreenY = pose.screenY;
      } else {
        const alpha = 0.35;
        this.smoothedYaw += (pose.yawDeg - this.smoothedYaw) * alpha;
        this.smoothedPitch += (pose.pitchDeg - this.smoothedPitch) * alpha;
        this.smoothedRoll += (pose.rollDeg - this.smoothedRoll) * alpha;
        this.smoothedHeadScreenX += (pose.screenX - this.smoothedHeadScreenX) * 0.35;
        this.smoothedHeadScreenY += (pose.screenY - this.smoothedHeadScreenY) * 0.35;
      }

      this.hasFace = true;
      if (this.stableFrames >= 4) {
        this.evaluateHeadGesture(now);
      } else {
        this.currentGesture = 'NEUTRAL';
      }
    } else {
      this.lostFrames += 1;
      this.stableFrames = 0;
      if (this.lostFrames > 5) {
        this.hasFace = false;
        this.currentGesture = 'NO FACE';
        this.awaitingNeutral = false;
      }
    }
  }

  private estimateHeadPose(landmarks: NormalizedLandmark[]): {
    yawDeg: number;
    pitchDeg: number;
    rollDeg: number;
    screenX: number;
    screenY: number;
  } {
    // Rigid cranial bone landmarks (immune to eye gaze or smiling)
    const noseTip = landmarks[1];
    const subNose = landmarks[2];
    const forehead = landmarks[10];
    const leftOuter = landmarks[33];
    const noseBridge = landmarks[168];
    const rightOuter = landmarks[263];

    const leftMx = 1 - leftOuter.x;
    const rightMx = 1 - rightOuter.x;
    const noseMx = 1 - noseTip.x;

    const midMx = (leftMx + rightMx) * 0.5;
    const midZ = (leftOuter.z + rightOuter.z) * 0.5;

    // Yaw: negative = left in mirrored view, positive = right
    const rawYaw = Math.atan2(noseMx - midMx, Math.max(0.02, midZ - noseTip.z)) * (180 / Math.PI);
    // Slight translation assist relative to neutral position
    const lateralShiftDeg = (midMx - this.neutralHeadScreenX) * 28;
    const yawDeg = rawYaw * 0.82 + lateralShiftDeg * 0.18;

    // Pitch: forehead (10) -> sub-nose (2); negative = head tilted UP, positive = head tilted DOWN
    const dy = Math.max(0.03, subNose.y - forehead.y);
    const dz = subNose.z - forehead.z;
    const pitchDeg = Math.atan2(dz, dy) * (180 / Math.PI);

    // Roll: ear/eye line tilt
    const rollDeg =
      Math.atan2(leftOuter.y - rightOuter.y, Math.max(0.02, Math.abs(leftMx - rightMx))) *
      (180 / Math.PI);

    return {
      yawDeg,
      pitchDeg,
      rollDeg,
      screenX: 1 - noseBridge.x,
      screenY: noseBridge.y,
    };
  }

  private getAdaptiveThresholds(): { threshYaw: number; threshPitch: number } {
    const learned =
      this.rangeLeft >= 8 &&
      this.rangeRight >= 8 &&
      this.rangeUp >= 6 &&
      this.rangeDown >= 6;

    if (!learned) {
      return {
        threshYaw: this.thresholdDeg,
        threshPitch: Math.max(5.5, this.thresholdDeg * 0.78),
      };
    }

    const avgYaw = (this.rangeLeft + this.rangeRight) * 0.5;
    const avgPitch = (this.rangeUp + this.rangeDown) * 0.5;
    const factor = 0.42 + ((this.thresholdDeg - 6) / 20) * 0.28;

    return {
      threshYaw: Math.max(6, Math.min(26, avgYaw * factor * 0.55 + this.thresholdDeg * 0.45)),
      threshPitch: Math.max(5.5, Math.min(22, avgPitch * factor * 0.55 + this.thresholdDeg * 0.78 * 0.45)),
    };
  }

  private evaluateHeadGesture(now: number): void {
    const dYaw = this.smoothedYaw - this.neutralYaw;
    const dPitch = this.smoothedPitch - this.neutralPitch;
    const dRoll = this.smoothedRoll - this.neutralRoll;

    if (this.learningRange) {
      if (dYaw < 0) this.rangeLeft = Math.max(this.rangeLeft, Math.min(35, -dYaw));
      if (dYaw > 0) this.rangeRight = Math.max(this.rangeRight, Math.min(35, dYaw));
      if (dPitch < 0) this.rangeUp = Math.max(this.rangeUp, Math.min(30, -dPitch));
      if (dPitch > 0) this.rangeDown = Math.max(this.rangeDown, Math.min(30, dPitch));
    }

    // Ignore excessive head tilt roll to prevent false triggers when casually tilting head sideways
    if (Math.abs(dRoll) > 24) {
      this.currentGesture = 'NEUTRAL';
      return;
    }

    const { threshYaw, threshPitch } = this.getAdaptiveThresholds();
    const absYaw = Math.abs(dYaw);
    const absPitch = Math.abs(dPitch);

    const exitYaw = threshYaw * this.hysteresisFactor;
    const exitPitch = threshPitch * this.hysteresisFactor;

    if (this.awaitingNeutral) {
      const horizBack = this.verticalOnly || absYaw < exitYaw;
      const vertBack = absPitch < exitPitch;
      if (horizBack && vertBack) {
        this.awaitingNeutral = false;
        this.currentGesture = 'NEUTRAL';
      }
      return;
    }

    const exX = this.verticalOnly ? 0 : absYaw / threshYaw;
    const exY = absPitch / threshPitch;

    if (exX < 1 && exY < 1) {
      this.currentGesture = 'NEUTRAL';
      return;
    }

    let detected: HeadDetectedGesture = 'NEUTRAL';
    let action: PlayerAction | null = null;

    // Strict axis dominance check (1.2x) guarantees left/right never misfires jump/slide and vice versa
    if (!this.verticalOnly && exX >= 1 && exX > exY * 1.2) {
      if (dYaw < -threshYaw) {
        detected = 'LEFT';
        action = 'left';
      } else if (dYaw > threshYaw) {
        detected = 'RIGHT';
        action = 'right';
      }
    } else if (exY >= 1 && (this.verticalOnly || exY > exX * 1.2)) {
      if (dPitch < -threshPitch) {
        detected = 'JUMP';
        action = 'jump';
      } else if (dPitch > threshPitch) {
        detected = 'SLIDE';
        action = 'slide';
      }
    }

    this.currentGesture = detected;

    if (action && now - this.lastTriggerTime >= this.cooldownMs) {
      this.lastTriggerTime = now;
      this.awaitingNeutral = true;
      if (this.gameplayDispatchEnabled) {
        this.onAction?.(action);
      }
    }
  }

  private drawPreview(video: HTMLVideoElement, landmarks: NormalizedLandmark[] | null): void {
    const canvas = this.activeCanvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    if (!landmarks) return;
    this.drawHeadOverlay(ctx, w, h, landmarks);
  }

  private drawHeadOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    landmarks: NormalizedLandmark[]
  ): void {
    const nose = landmarks[1];
    const forehead = landmarks[10];
    const leftCheek = landmarks[234];
    const rightCheek = landmarks[454];
    const chin = landmarks[152];

    const cx = (1 - nose.x) * w;
    const cy = nose.y * h;

    // Subtle face bounding ellipse
    const faceW = Math.abs((1 - leftCheek.x) - (1 - rightCheek.x)) * w;
    const faceH = Math.abs(chin.y - forehead.y) * h;
    ctx.strokeStyle = 'rgba(244, 196, 78, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(
      ((1 - leftCheek.x) + (1 - rightCheek.x)) * 0.5 * w,
      (forehead.y + chin.y) * 0.5 * h,
      Math.max(18, faceW * 0.55),
      Math.max(24, faceH * 0.55),
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    // Neutral target reticle
    const nX = this.neutralHeadScreenX * w;
    const nY = h * 0.46;
    ctx.strokeStyle = 'rgba(62, 224, 148, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(nX, nY, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Head direction indicator vector from neutral orientation
    const dYaw = this.smoothedYaw - this.neutralYaw;
    const dPitch = this.smoothedPitch - this.neutralPitch;
    const dirX = nX + (this.verticalOnly ? 0 : dYaw * 2.2);
    const dirY = nY + dPitch * 2.4;

    ctx.strokeStyle = this.currentGesture === 'NEUTRAL' ? '#3ee094' : '#ffe484';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(nX, nY);
    ctx.lineTo(dirX, dirY);
    ctx.stroke();

    // Glowing nose tracking point
    ctx.fillStyle = this.currentGesture === 'NEUTRAL' ? '#3ee094' : '#ff9933';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#45e6ff';
    ctx.beginPath();
    ctx.arc(dirX, dirY, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private clearCanvas(): void {
    const canvas = this.activeCanvasEl;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }

  private buildTelemetry(): HeadTrackingTelemetry {
    const learned =
      this.rangeLeft >= 8 &&
      this.rangeRight >= 8 &&
      this.rangeUp >= 6 &&
      this.rangeDown >= 6;

    return {
      hasFace: this.hasFace,
      cameraActive: this.isCameraActive(),
      permissionStatus: this.permissionStatus,
      yawDeg: this.smoothedYaw,
      pitchDeg: this.smoothedPitch,
      rollDeg: this.smoothedRoll,
      deltaYaw: this.smoothedYaw - this.neutralYaw,
      deltaPitch: this.smoothedPitch - this.neutralPitch,
      neutralYaw: this.neutralYaw,
      neutralPitch: this.neutralPitch,
      rangeStats: {
        leftDeg: this.rangeLeft,
        rightDeg: this.rangeRight,
        upDeg: this.rangeUp,
        downDeg: this.rangeDown,
        learned,
      },
      gesture: this.currentGesture,
      error: this.lastError,
    };
  }

  private emitTelemetry(): void {
    this.onTelemetry?.(this.buildTelemetry());
  }

  dispose(): void {
    this.stopCamera();
    this.landmarker?.close();
    this.landmarker = null;
  }
}
