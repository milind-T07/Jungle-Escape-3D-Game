import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { PlayerAction } from '../game/GameState';

export type DetectedGesture = 'NEUTRAL' | 'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE' | 'NO FINGER';

export type PermissionStatus = 'prompt' | 'granted' | 'denied' | 'unavailable' | 'active' | 'stopped';

export interface FingerRangeStats {
  leftSpan: number;
  rightSpan: number;
  upSpan: number;
  downSpan: number;
  learned: boolean;
}

export interface HandTrackingTelemetry {
  hasHand: boolean;
  indexClear: boolean;
  cameraActive: boolean;
  permissionStatus: PermissionStatus;
  confidence: number; // 0..1
  fingerX: number; // mirrored screen 0..1
  fingerY: number; // screen 0..1
  relX: number; // palm-compensated offset X
  relY: number; // palm-compensated offset Y
  neutralRelX: number;
  neutralRelY: number;
  rangeStats: FingerRangeStats;
  gesture: DetectedGesture;
  lowLightHint: boolean;
  error: string | null;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const INDEX_CONNECTIONS: Array<[number, number]> = [
  [5, 6], [6, 7], [7, 8],
];

interface TrailPoint {
  x: number;
  y: number;
}

export class HandGestureControls {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private activeVideoEl: HTMLVideoElement | null = null;
  private activeCanvasEl: HTMLCanvasElement | null = null;

  private running = false;
  private gameplayDispatchEnabled = false;
  private rafId = 0;
  private lastVideoTime = -1;
  private lastProcessTimestamp = 0;

  // Palm-compensated relative neutral position for index fingertip
  private neutralRelX = 0.0;
  private neutralRelY = -0.82;
  private smoothedRelX = 0.0;
  private smoothedRelY = -0.82;
  private prevRelX = 0.0;
  private prevRelY = -0.82;

  // Screen-space smoothed index fingertip & trail for visual feedback
  private smoothedTipX = 0.5;
  private smoothedTipY = 0.5;
  private smoothedPalmX = 0.5;
  private smoothedPalmY = 0.62;
  private smoothedPalmScale = 0.18;
  private readonly fingerTrail: TrailPoint[] = [];

  // Learned finger range around neutral (in palm-scale units)
  private rangeLeft = 0;
  private rangeRight = 0;
  private rangeUp = 0;
  private rangeDown = 0;
  private learningRange = false;

  private hasHand = false;
  private indexClear = false;
  private stableHandFrames = 0;
  private confidence = 0;
  private lostFrames = 0;
  private lowLightHint = false;

  // Sensitivity threshold in palm-scale units (0.14 = very sensitive, 0.50 = wide finger movement)
  private baseThreshold = 0.28;
  private cooldownMs = 480;
  private readonly hysteresisFactor = 0.54;

  private awaitingNeutral = false;
  private horizontalOnly = false;
  private lastTriggerTime = 0;
  private currentGesture: DetectedGesture = 'NO FINGER';
  private permissionStatus: PermissionStatus = 'prompt';
  private lastError: string | null = null;

  private onAction?: (action: PlayerAction) => void;
  private onTelemetry?: (telemetry: HandTrackingTelemetry) => void;

  setCallbacks(
    onAction: (action: PlayerAction) => void,
    onTelemetry: (telemetry: HandTrackingTelemetry) => void
  ): void {
    this.onAction = onAction;
    this.onTelemetry = onTelemetry;
  }

  setConfig(threshold: number, cooldownMs: number): void {
    // Support legacy small values gracefully by clamping into finger-relative palm-scale bounds
    const clamped = threshold < 0.12 ? 0.28 : threshold;
    this.baseThreshold = Math.max(0.14, Math.min(0.55, clamped));
    this.cooldownMs = Math.max(300, Math.min(850, cooldownMs));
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

  setHorizontalOnly(enabled: boolean): void {
    this.horizontalOnly = enabled;
  }

  processExternalFrame(
    video: HTMLVideoElement,
    now: number,
    overlayCtx: CanvasRenderingContext2D | null,
    w: number,
    h: number
  ): HandTrackingTelemetry | null {
    if (!this.landmarker || video.readyState < 2) return null;
    const result = this.landmarker.detectForVideo(video, now);
    const landmarks = result.landmarks?.[0];
    const score = result.handedness?.[0]?.[0]?.score ?? 0.85;

    if (landmarks && landmarks.length >= 21 && score >= 0.58) {
      const analysis = this.analyzeFingerLandmarks(landmarks);
      if (analysis.indexClear) {
        this.lostFrames = 0;
        this.stableHandFrames += 1;
        this.confidence = score;
        this.lowLightHint = score < 0.72;
        if (!this.hasHand || !this.indexClear) {
          this.smoothedRelX = analysis.relX;
          this.smoothedRelY = analysis.relY;
          this.prevRelX = analysis.relX;
          this.prevRelY = analysis.relY;
          this.smoothedTipX = analysis.tipX;
          this.smoothedTipY = analysis.tipY;
          this.smoothedPalmX = analysis.palmX;
          this.smoothedPalmY = analysis.palmY;
          this.smoothedPalmScale = analysis.palmScale;
          this.fingerTrail.length = 0;
        } else {
          const relAlpha = 0.44;
          this.prevRelX = this.smoothedRelX;
          this.prevRelY = this.smoothedRelY;
          this.smoothedRelX += (analysis.relX - this.smoothedRelX) * relAlpha;
          this.smoothedRelY += (analysis.relY - this.smoothedRelY) * relAlpha;
          this.smoothedTipX += (analysis.tipX - this.smoothedTipX) * 0.5;
          this.smoothedTipY += (analysis.tipY - this.smoothedTipY) * 0.5;
          this.smoothedPalmX += (analysis.palmX - this.smoothedPalmX) * 0.35;
          this.smoothedPalmY += (analysis.palmY - this.smoothedPalmY) * 0.35;
          this.smoothedPalmScale += (analysis.palmScale - this.smoothedPalmScale) * 0.25;
        }
        this.hasHand = true;
        this.indexClear = true;
        this.fingerTrail.push({ x: this.smoothedTipX, y: this.smoothedTipY });
        if (this.fingerTrail.length > 16) this.fingerTrail.shift();
        if (this.stableHandFrames >= 4) this.evaluateFingerGesture(now);
        else this.currentGesture = 'NEUTRAL';
        if (overlayCtx) this.drawLandmarksOverlay(overlayCtx, w, h, landmarks);
      } else {
        this.markUnclearState(landmarks);
        if (overlayCtx) this.drawLandmarksOverlay(overlayCtx, w, h, landmarks);
      }
    } else {
      this.markUnclearState(null);
    }
    return this.buildTelemetry();
  }

  private markUnclearState(landmarks: NormalizedLandmark[] | null): void {
    this.lostFrames += 1;
    this.stableHandFrames = 0;
    if (this.lostFrames > 4) {
      this.hasHand = Boolean(landmarks);
      this.indexClear = false;
      this.confidence = 0;
      this.currentGesture = 'NO FINGER';
      this.awaitingNeutral = false;
      this.fingerTrail.length = 0;
      this.lowLightHint = this.lostFrames > 30;
    }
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
      './mediapipe/hand_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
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
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelPath, delegate },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.58,
            minHandPresenceConfidence: 0.58,
            minTrackingConfidence: 0.58,
          });
          return;
        } catch {
          // try next delegate / model path
        }
      }
    }

    throw new Error('Failed to load MediaPipe Hand Landmarker model.');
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
      this.stableHandFrames = 0;
      this.fingerTrail.length = 0;
      if (!this.rafId) {
        this.loop();
      }
      this.emitTelemetry();
      return true;
    } catch (err) {
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') {
          this.permissionStatus = 'denied';
          this.lastError =
            'Camera permission denied. Allow webcam access in browser settings or switch to Keyboard/Mouse.';
        } else if (err.name === 'NotFoundError') {
          this.permissionStatus = 'unavailable';
          this.lastError = 'No webcam found on this device. You can still play with Keyboard or Mouse.';
        } else if (err.name === 'NotReadableError') {
          this.permissionStatus = 'unavailable';
          this.lastError = 'Webcam is currently in use by another app. Close it and click Start Camera.';
        } else {
          this.permissionStatus = 'unavailable';
          this.lastError = err.message;
        }
      } else {
        this.permissionStatus = 'unavailable';
        this.lastError = err instanceof Error ? err.message : 'Unable to start webcam finger tracking.';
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
    this.hasHand = false;
    this.indexClear = false;
    this.stableHandFrames = 0;
    this.confidence = 0;
    this.fingerTrail.length = 0;
    this.currentGesture = 'NO FINGER';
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
    if (this.hasHand && this.indexClear) {
      this.neutralRelX = this.smoothedRelX;
      this.neutralRelY = this.smoothedRelY;
      this.resetLearnedRange();
      this.awaitingNeutral = false;
      this.currentGesture = 'NEUTRAL';
      this.emitTelemetry();
      return true;
    }
    this.neutralRelX = 0;
    this.neutralRelY = -0.82;
    this.awaitingNeutral = false;
    this.emitTelemetry();
    return false;
  }

  private loop = (): void => {
    if (!this.running) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    // Run vision inference independently at ~30 Hz
    if (now - this.lastProcessTimestamp < 32) return;

    const video = this.activeVideoEl;
    if (!video || !this.landmarker || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;

    this.lastProcessTimestamp = now;
    this.lastVideoTime = video.currentTime;

    const result = this.landmarker.detectForVideo(video, now);
    const landmarks = result.landmarks?.[0];
    const score = result.handedness?.[0]?.[0]?.score ?? 0.85;

    if (landmarks && landmarks.length >= 21 && score >= 0.58) {
      const analysis = this.analyzeFingerLandmarks(landmarks);

      if (analysis.indexClear) {
        this.lostFrames = 0;
        this.stableHandFrames += 1;
        this.confidence = score;
        this.lowLightHint = score < 0.72;

        if (!this.hasHand || !this.indexClear) {
          this.smoothedRelX = analysis.relX;
          this.smoothedRelY = analysis.relY;
          this.prevRelX = analysis.relX;
          this.prevRelY = analysis.relY;
          this.smoothedTipX = analysis.tipX;
          this.smoothedTipY = analysis.tipY;
          this.smoothedPalmX = analysis.palmX;
          this.smoothedPalmY = analysis.palmY;
          this.smoothedPalmScale = analysis.palmScale;
          this.fingerTrail.length = 0;
        } else {
          // Exponential moving average smoothing to remove jitter while preserving crisp flicks
          const relAlpha = 0.44;
          this.prevRelX = this.smoothedRelX;
          this.prevRelY = this.smoothedRelY;
          this.smoothedRelX += (analysis.relX - this.smoothedRelX) * relAlpha;
          this.smoothedRelY += (analysis.relY - this.smoothedRelY) * relAlpha;

          const visAlpha = 0.5;
          this.smoothedTipX += (analysis.tipX - this.smoothedTipX) * visAlpha;
          this.smoothedTipY += (analysis.tipY - this.smoothedTipY) * visAlpha;
          this.smoothedPalmX += (analysis.palmX - this.smoothedPalmX) * 0.35;
          this.smoothedPalmY += (analysis.palmY - this.smoothedPalmY) * 0.35;
          this.smoothedPalmScale += (analysis.palmScale - this.smoothedPalmScale) * 0.25;
        }

        this.hasHand = true;
        this.indexClear = true;

        this.fingerTrail.push({ x: this.smoothedTipX, y: this.smoothedTipY });
        if (this.fingerTrail.length > 16) {
          this.fingerTrail.shift();
        }

        // Wait 4 stable frames after hand enters view before triggering actions
        if (this.stableHandFrames >= 4) {
          this.evaluateFingerGesture(now);
        } else {
          this.currentGesture = 'NEUTRAL';
        }
        this.drawPreview(video, landmarks);
      } else {
        this.handleUnclearOrLost(video, landmarks);
      }
    } else {
      this.handleUnclearOrLost(video, null);
    }

    this.emitTelemetry();
  };

  private handleUnclearOrLost(video: HTMLVideoElement, landmarks: NormalizedLandmark[] | null): void {
    this.lostFrames += 1;
    this.stableHandFrames = 0;
    if (this.lostFrames > 4) {
      this.hasHand = Boolean(landmarks);
      this.indexClear = false;
      this.confidence = 0;
      this.currentGesture = 'NO FINGER';
      this.awaitingNeutral = false;
      this.fingerTrail.length = 0;
      this.lowLightHint = this.lostFrames > 30;
    }
    this.drawPreview(video, landmarks);
  }

  private analyzeFingerLandmarks(landmarks: NormalizedLandmark[]): {
    indexClear: boolean;
    tipX: number;
    tipY: number;
    palmX: number;
    palmY: number;
    palmScale: number;
    relX: number;
    relY: number;
  } {
    // Reference palm center & wrist-to-middle-MCP palm scale to compensate for minor hand movement & camera distance
    const wrist = landmarks[0];
    const indexMcp = landmarks[5];
    const indexPip = landmarks[6];
    const indexDip = landmarks[7];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const ringMcp = landmarks[13];
    const pinkyMcp = landmarks[17];

    const palmRawX = (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + pinkyMcp.x) / 5;
    const palmRawY = (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + pinkyMcp.y) / 5;

    const palmScale = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y);
    const safeScale = Math.max(0.06, Math.min(0.45, palmScale));

    // Verify all 4 index landmarks form a valid finger chain (avoids triggers when finger is occluded)
    const seg1 = Math.hypot(indexPip.x - indexMcp.x, indexPip.y - indexMcp.y);
    const seg2 = Math.hypot(indexDip.x - indexPip.x, indexDip.y - indexPip.y);
    const seg3 = Math.hypot(indexTip.x - indexDip.x, indexTip.y - indexDip.y);
    const indexBoneSum = seg1 + seg2 + seg3;

    const inBounds =
      indexTip.x >= 0.01 &&
      indexTip.x <= 0.99 &&
      indexTip.y >= 0.01 &&
      indexTip.y <= 0.99;

    const indexClear = palmScale >= 0.055 && indexBoneSum >= safeScale * 0.42 && inBounds;

    // Mirror X so user's physical left matches screen left
    const tipX = 1 - indexTip.x;
    const tipY = indexTip.y;
    const palmX = 1 - palmRawX;
    const palmY = palmRawY;

    // Palm-compensated relative finger position! Moving the whole wrist/hand leaves relX/relY unchanged.
    const relX = (tipX - palmX) / safeScale;
    const relY = (tipY - palmY) / safeScale;

    return {
      indexClear,
      tipX,
      tipY,
      palmX,
      palmY,
      palmScale: safeScale,
      relX,
      relY,
    };
  }

  private getAdaptiveThresholds(): { threshX: number; threshY: number } {
    // Blend base sensitivity with learned range if user has calibrated all directions
    const hasLearned =
      this.rangeLeft > 0.14 &&
      this.rangeRight > 0.14 &&
      this.rangeUp > 0.12 &&
      this.rangeDown > 0.12;

    if (!hasLearned) {
      return {
        threshX: this.baseThreshold,
        threshY: this.baseThreshold * 0.85,
      };
    }

    const avgHoriz = (this.rangeLeft + this.rangeRight) * 0.5;
    const avgVert = (this.rangeUp + this.rangeDown) * 0.5;
    // Scale sensitivity (0.14..0.55) into a multiplier (0.38..0.72) of learned range
    const sensFactor = 0.35 + ((this.baseThreshold - 0.14) / 0.41) * 0.35;

    return {
      threshX: Math.max(0.14, Math.min(0.58, avgHoriz * sensFactor * 0.65 + this.baseThreshold * 0.35)),
      threshY: Math.max(0.12, Math.min(0.52, avgVert * sensFactor * 0.65 + this.baseThreshold * 0.3)),
    };
  }

  private evaluateFingerGesture(now: number): void {
    const dx = this.smoothedRelX - this.neutralRelX;
    const dy = this.smoothedRelY - this.neutralRelY;

    if (this.learningRange) {
      if (dx < 0) this.rangeLeft = Math.max(this.rangeLeft, Math.min(1.5, -dx));
      if (dx > 0) this.rangeRight = Math.max(this.rangeRight, Math.min(1.5, dx));
      if (dy < 0) this.rangeUp = Math.max(this.rangeUp, Math.min(1.5, -dy));
      if (dy > 0) this.rangeDown = Math.max(this.rangeDown, Math.min(1.5, dy));
    }

    const { threshX, threshY } = this.getAdaptiveThresholds();
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    const exitX = threshX * this.hysteresisFactor;
    const exitY = threshY * this.hysteresisFactor;

    // Require returning inside hysteresis neutral zone before triggering again
    if (this.awaitingNeutral) {
      if (absDx < exitX && absDy < exitY) {
        this.awaitingNeutral = false;
        this.currentGesture = 'NEUTRAL';
      }
      return;
    }

    // Small resting/micro finger movements stay safely inside neutral zone
    if (absDx < threshX && absDy < threshY) {
      this.currentGesture = 'NEUTRAL';
      return;
    }

    // Combine displacement direction with finger velocity vector for snappy, intentional flicks
    const velX = this.smoothedRelX - this.prevRelX;
    const velY = this.smoothedRelY - this.prevRelY;
    const scoreX = absDx / threshX + Math.abs(velX) * 0.35;
    const scoreY = absDy / threshY + Math.abs(velY) * 0.35;

    let detected: DetectedGesture = 'NEUTRAL';
    let action: PlayerAction | null = null;

    if (this.horizontalOnly) {
      if (dx < -threshX) {
        detected = 'LEFT';
        action = 'left';
      } else if (dx > threshX) {
        detected = 'RIGHT';
        action = 'right';
      }
    } else if (scoreX >= scoreY) {
      if (dx < -threshX) {
        detected = 'LEFT';
        action = 'left';
      } else if (dx > threshX) {
        detected = 'RIGHT';
        action = 'right';
      }
    } else {
      if (dy < -threshY) {
        detected = 'JUMP';
        action = 'jump';
      } else if (dy > threshY) {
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

    // Mirrored webcam feed
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();

    if (!landmarks) return;
    this.drawLandmarksOverlay(ctx, w, h, landmarks);
  }

  private drawLandmarksOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    landmarks: NormalizedLandmark[]
  ): void {

    // Subtle skeleton for context (relaxed fingers dimmed)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    for (const [a, b] of HAND_CONNECTIONS) {
      const la = landmarks[a];
      const lb = landmarks[b];
      ctx.beginPath();
      ctx.moveTo((1 - la.x) * w, la.y * h);
      ctx.lineTo((1 - lb.x) * w, lb.y * h);
      ctx.stroke();
    }

    // Highlight index finger bone chain
    ctx.strokeStyle = 'rgba(72, 240, 156, 0.9)';
    ctx.lineWidth = 2.5;
    for (const [a, b] of INDEX_CONNECTIONS) {
      const la = landmarks[a];
      const lb = landmarks[b];
      ctx.beginPath();
      ctx.moveTo((1 - la.x) * w, la.y * h);
      ctx.lineTo((1 - lb.x) * w, lb.y * h);
      ctx.stroke();
    }

    // Draw palm-compensated neutral finger target & threshold box around current palm
    const { threshX, threshY } = this.getAdaptiveThresholds();
    const neutralScreenX = (this.smoothedPalmX + this.neutralRelX * this.smoothedPalmScale) * w;
    const neutralScreenY = (this.smoothedPalmY + this.neutralRelY * this.smoothedPalmScale) * h;
    const boxHalfW = threshX * this.smoothedPalmScale * w;
    const boxHalfH = threshY * this.smoothedPalmScale * h;

    ctx.strokeStyle =
      this.currentGesture === 'NEUTRAL' ? 'rgba(62, 224, 148, 0.88)' : 'rgba(255, 215, 102, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(
      neutralScreenX - boxHalfW,
      neutralScreenY - boxHalfH,
      boxHalfW * 2,
      boxHalfH * 2
    );
    ctx.setLineDash([]);

    // Thin tracking line showing finger movement trail
    if (this.fingerTrail.length >= 2) {
      for (let i = 1; i < this.fingerTrail.length; i += 1) {
        const prev = this.fingerTrail[i - 1];
        const curr = this.fingerTrail[i];
        const alpha = i / this.fingerTrail.length;
        ctx.strokeStyle = `rgba(69, 230, 255, ${alpha * 0.92})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(prev.x * w, prev.y * h);
        ctx.lineTo(curr.x * w, curr.y * h);
        ctx.stroke();
      }
    }

    // Thin displacement vector line from neutral finger anchor to fingertip
    const tipPxX = this.smoothedTipX * w;
    const tipPxY = this.smoothedTipY * h;
    ctx.strokeStyle = 'rgba(255, 228, 132, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(neutralScreenX, neutralScreenY);
    ctx.lineTo(tipPxX, tipPxY);
    ctx.stroke();

    // Glowing index fingertip tracking dot
    if (this.indexClear) {
      const dotColor =
        this.currentGesture === 'NEUTRAL'
          ? '#3ee094'
          : this.currentGesture === 'NO FINGER'
            ? '#ff6b57'
            : '#45e6ff';

      const glow = ctx.createRadialGradient(tipPxX, tipPxY, 2, tipPxX, tipPxY, 18);
      glow.addColorStop(0, dotColor);
      glow.addColorStop(0.45, 'rgba(69, 230, 255, 0.45)');
      glow.addColorStop(1, 'rgba(69, 230, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tipPxX, tipPxY, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = dotColor;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tipPxX, tipPxY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private clearCanvas(): void {
    const canvas = this.activeCanvasEl;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }

  private buildTelemetry(): HandTrackingTelemetry {
    const learned =
      this.rangeLeft > 0.14 &&
      this.rangeRight > 0.14 &&
      this.rangeUp > 0.12 &&
      this.rangeDown > 0.12;

    return {
      hasHand: this.hasHand,
      indexClear: this.indexClear,
      cameraActive: this.isCameraActive(),
      permissionStatus: this.permissionStatus,
      confidence: this.confidence,
      fingerX: this.smoothedTipX,
      fingerY: this.smoothedTipY,
      relX: this.smoothedRelX,
      relY: this.smoothedRelY,
      neutralRelX: this.neutralRelX,
      neutralRelY: this.neutralRelY,
      rangeStats: {
        leftSpan: this.rangeLeft,
        rightSpan: this.rangeRight,
        upSpan: this.rangeUp,
        downSpan: this.rangeDown,
        learned,
      },
      gesture: this.currentGesture,
      lowLightHint: this.lowLightHint,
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
