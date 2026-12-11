import { ControlMode, HeadSensitivityPreset, PlayerAction } from '../game/GameState';
import { BodyFrameAnalysis, BodyTrackingManager } from './BodyTrackingManager';
import { CameraManager } from './CameraManager';
import { FingerMetrics } from './CustomMLClassifier';
import { FaceFrameAnalysis, FaceTrackingManager } from './FaceTrackingManager';
import { GameSemanticCommand, GestureSettingsManager } from './GestureSettingsManager';
import { HandPoseRecognizer, RecognizedHandPose } from './HandPoseRecognizer';
import { HandFrameAnalysis, HandTrackingManager } from './HandTrackingManager';
import { PermissionStatus } from './HandGestureControls';

export interface GestureDebugEntry {
  timeStr: string;
  source: string;
  gesture: string;
  confidence: number;
  triggered: boolean;
  reason: string;
}

export interface MultiModalTelemetry {
  mode: ControlMode;
  cameraActive: boolean;
  permissionStatus: PermissionStatus;
  hasHand: boolean;
  handedness: 'Left' | 'Right' | 'Unknown';
  indexClear: boolean;
  hasFace: boolean;
  hasBody: boolean;
  confidence: number;
  recognizedGesture: string;
  trackingStatus: string;
  thresholdSummary: string;
  debugReason: string;
  fingerMetrics: FingerMetrics | null;
  fingerRelX: number;
  fingerRelY: number;
  headDeltaYaw: number;
  headDeltaPitch: number;
  bodyLean: number;
  rangeSummary: string;
  debugLog: GestureDebugEntry[];
  error: string | null;
}

export class GestureFusionManager {
  readonly camera = new CameraManager();
  readonly handTracker = new HandTrackingManager();
  readonly handPose = new HandPoseRecognizer();
  readonly faceTracker = new FaceTrackingManager();
  readonly bodyTracker = new BodyTrackingManager();
  readonly settings = new GestureSettingsManager();

  private activeMode: ControlMode = 'keyboard';
  private videoEl: HTMLVideoElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;

  private running = false;
  private dispatchEnabled = false;
  private inActiveRun = false;
  private gesturePausedToggle = false;
  private rafId = 0;
  private lastVideoTime = -1;
  private lastInferenceMs = 0;

  // Finger neutral & anti-false-detection state machine
  private neutralFingerX = 0;
  private neutralFingerY = -0.82;
  private hasAutoNeutralFinger = false;
  private fingerNeutralSamplesX = 0;
  private fingerNeutralSamplesY = 0;
  private fingerNeutralCount = 0;
  private awaitingFingerNeutral = false;
  private fingerCandidate: PlayerAction | null = null;
  private fingerHoldFrames = 0;
  private fingerLostFrames = 0;
  private lastFingerFireMs = -9999;
  private fRangeL = 0;
  private fRangeR = 0;
  private fRangeU = 0;
  private fRangeD = 0;

  // Head neutral & state (PRESERVED working implementation)
  private neutralYaw = 0;
  private neutralPitch = 0;
  private neutralRoll = 0;
  private neutralHeadScreenX = 0.5;
  private awaitingHeadNeutral = false;
  private lastHeadFireMs = -9999;
  private hRangeL = 0;
  private hRangeR = 0;
  private hRangeU = 0;
  private hRangeD = 0;

  private learningRange = false;
  private lastHandAnalysis: HandFrameAnalysis | null = null;
  private lastFaceAnalysis: FaceFrameAnalysis | null = null;
  private lastBodyAnalysis: BodyFrameAnalysis | null = null;
  private lastPoseResult: { currentPose: RecognizedHandPose; triggeredCommand: GameSemanticCommand | null } | null = null;

  private lastMovementDispatchMs = -9999;
  private lastCommandFired: GameSemanticCommand | null = null;
  private readonly debugLog: GestureDebugEntry[] = [];
  private lastReasonLogged = '';

  private onCommand?: (cmd: GameSemanticCommand, confidence: number, source: string) => void;
  private onTelemetry?: (t: MultiModalTelemetry) => void;

  setCallbacks(
    onCommand: (cmd: GameSemanticCommand, confidence: number, source: string) => void,
    onTelemetry: (t: MultiModalTelemetry) => void
  ): void {
    this.onCommand = onCommand;
    this.onTelemetry = onTelemetry;
  }

  setMode(mode: ControlMode): void {
    this.activeMode = mode;
  }

  setDispatchEnabled(enabled: boolean): void {
    this.dispatchEnabled = enabled;
    if (enabled) {
      this.awaitingFingerNeutral = false;
      this.awaitingHeadNeutral = false;
    }
  }

  setInActiveRun(inRun: boolean): void {
    this.inActiveRun = inRun;
  }

  resetGesturePauseToggle(): void {
    this.gesturePausedToggle = false;
  }

  setLearningRange(enabled: boolean): void {
    this.learningRange = enabled;
  }

  // Preserved working head sensitivity setter
  setHeadSensitivity(preset: HeadSensitivityPreset, deg: number, cooldownMs: number): void {
    this.settings.headPreset = preset;
    this.settings.headThresholdDeg = deg;
    this.settings.headCooldownMs = cooldownMs;
  }

  setFingerConfig(threshold: number, cooldownMs: number): void {
    this.settings.fingerThreshold = Math.max(0.14, Math.min(0.55, threshold));
    this.settings.fingerCooldownMs = Math.max(300, Math.min(900, cooldownMs));
  }

  setHandPoseConfidence(minConfidence: number): void {
    this.settings.handPoseMinConfidence = Math.max(0.45, Math.min(0.92, minConfidence));
  }

  attachRenderTarget(videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): void {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.camera.attachVideoElement(videoEl);
  }

  isVisionMode(mode: ControlMode): boolean {
    return (
      mode === 'gesture' ||
      mode === 'hand-pose' ||
      mode === 'head' ||
      mode === 'body' ||
      mode === 'combined'
    );
  }

  async startCamera(mode: ControlMode, videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): Promise<boolean> {
    this.activeMode = mode;
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;

    try {
      const loaders: Promise<void>[] = [];
      if (mode === 'gesture' || mode === 'hand-pose' || mode === 'combined') {
        loaders.push(this.handTracker.ensureLoaded());
      }
      if (mode === 'head' || mode === 'combined') {
        loaders.push(this.faceTracker.ensureLoaded());
      }
      if (mode === 'body') {
        loaders.push(this.bodyTracker.ensureLoaded());
      }
      await Promise.all(loaders);

      const camOk = await this.camera.start(videoEl);
      if (!camOk) {
        this.emitTelemetry('CAMERA ERROR', 0, this.camera.getLastError() ?? 'Camera unavailable');
        return false;
      }

      this.running = true;
      this.lastVideoTime = -1;
      if (!this.rafId) this.loop();
      return true;
    } catch (err) {
      this.running = false;
      const msg = err instanceof Error ? err.message : 'MODEL LOAD ERROR';
      this.emitTelemetry(msg, 0, msg);
      return false;
    }
  }

  stopCamera(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.camera.stop();
    if (this.canvasEl) {
      this.canvasEl.getContext('2d')?.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
    this.emitTelemetry('STOPPED', 0, 'Camera stopped');
  }

  recalibrateNeutral(): boolean {
    let ok = false;
    if (this.lastHandAnalysis && this.lastHandAnalysis.indexClear) {
      this.neutralFingerX = this.lastHandAnalysis.indexRelX;
      this.neutralFingerY = this.lastHandAnalysis.indexRelY;
      this.hasAutoNeutralFinger = true;
      this.fRangeL = this.fRangeR = this.fRangeU = this.fRangeD = 0;
      this.awaitingFingerNeutral = false;
      this.fingerCandidate = null;
      this.fingerHoldFrames = 0;
      ok = true;
    } else {
      // Allow re-auto-sampling when hand re-enters frame
      this.hasAutoNeutralFinger = false;
      this.fingerNeutralSamplesX = 0;
      this.fingerNeutralSamplesY = 0;
      this.fingerNeutralCount = 0;
    }

    if (this.lastFaceAnalysis && this.lastFaceAnalysis.hasFace) {
      this.neutralYaw = this.lastFaceAnalysis.yawDeg;
      this.neutralPitch = this.lastFaceAnalysis.pitchDeg;
      this.neutralRoll = this.lastFaceAnalysis.rollDeg;
      this.neutralHeadScreenX = this.lastFaceAnalysis.headScreenX;
      this.hRangeL = this.hRangeR = this.hRangeU = this.hRangeD = 0;
      this.awaitingHeadNeutral = false;
      ok = true;
    }
    if (this.lastBodyAnalysis && this.lastBodyAnalysis.hasBody) {
      if (this.bodyTracker.recalibrateNeutral(this.lastBodyAnalysis)) ok = true;
    }
    this.pushDebug('System', 'CALIBRATE', ok ? 1 : 0, ok, ok ? 'Neutral pose captured' : 'Neutral auto-sample armed');
    return ok;
  }

  registerCustomHandPose(name: string): boolean {
    if (!this.lastHandAnalysis?.primaryLandmarks) return false;
    this.handTracker.mlClassifier.registerCustomPose(
      name,
      this.lastHandAnalysis.primaryLandmarks,
      this.lastHandAnalysis.primaryWorldLandmarks
    );
    this.pushDebug('MLClassifier', `SAVE:${name}`, 1, true, 'Recorded 10-D hand feature template');
    return true;
  }

  clearDebugLog(): void {
    this.debugLog.length = 0;
    this.lastReasonLogged = '';
  }

  private pushDebug(source: string, gesture: string, confidence: number, triggered: boolean, reason: string): void {
    const key = `${source}|${gesture}|${triggered}|${reason}`;
    if (!triggered && key === this.lastReasonLogged) return;
    this.lastReasonLogged = key;

    const d = new Date();
    const timeStr = `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(
      Math.floor(d.getMilliseconds() / 10)
    ).padStart(2, '0')}`;
    this.debugLog.unshift({ timeStr, source, gesture, confidence, triggered, reason });
    if (this.debugLog.length > 24) this.debugLog.pop();
  }

  private loop = (): void => {
    if (!this.running) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const minInterval = 1000 / this.settings.inferenceRateHz;
    if (now - this.lastInferenceMs < minInterval) return;

    const video = this.videoEl;
    if (!video || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;

    this.lastInferenceMs = now;
    this.lastVideoTime = video.currentTime;

    const mode = this.activeMode;
    const useHand = mode === 'gesture' || mode === 'hand-pose' || mode === 'combined';
    const useFace = mode === 'head' || mode === 'combined';
    const useBody = mode === 'body';

    this.lastHandAnalysis = useHand ? this.handTracker.processFrame(video, now) : null;
    this.lastFaceAnalysis = useFace
      ? this.faceTracker.processFrame(video, now, this.neutralYaw, this.neutralPitch, this.neutralHeadScreenX)
      : null;

    let bodyCmd: GameSemanticCommand | null = null;
    if (useBody) {
      this.bodyTracker.setConfig(this.settings.bodyThreshold, this.settings.bodyCooldownMs);
      const bRes = this.bodyTracker.processFrame(
        video,
        now,
        this.settings.mappings.bodyPoseMap,
        this.dispatchEnabled
      );
      this.lastBodyAnalysis = bRes.analysis;
      bodyCmd = bRes.triggeredCommand;
    } else {
      this.lastBodyAnalysis = null;
    }

    this.processEvaluations(now, bodyCmd, (label, conf, reason) => {
      this.drawCompositeCanvas(video, label);
      this.emitTelemetry(label, conf, reason);
    });
  };

  /**
   * Shared evaluation step for both live webcam frames and deterministic 20x landmark test suites.
   */
  evaluateSyntheticHandFrame(hand: HandFrameAnalysis, nowMs: number, mode: ControlMode): {
    label: string;
    confidence: number;
    reason: string;
    dispatched: Array<{ cmd: GameSemanticCommand; conf: number; src: string }>;
  } {
    this.activeMode = mode;
    this.lastHandAnalysis = hand;
    this.lastFaceAnalysis = null;
    this.lastBodyAnalysis = null;
    const dispatched: Array<{ cmd: GameSemanticCommand; conf: number; src: string }> = [];
    const prevCb = this.onCommand;
    this.onCommand = (cmd, conf, src) => {
      dispatched.push({ cmd, conf, src });
      prevCb?.(cmd, conf, src);
    };
    let out = { label: 'NEUTRAL', confidence: 0, reason: '' };
    this.processEvaluations(nowMs, null, (label, confidence, reason) => {
      out = { label, confidence, reason };
    });
    this.onCommand = prevCb;
    return { ...out, dispatched };
  }

  private processEvaluations(
    now: number,
    bodyCmd: GameSemanticCommand | null,
    onDone: (label: string, confidence: number, reason: string) => void
  ): void {
    const mode = this.activeMode;
    let recognizedLabel = 'NEUTRAL';
    let confidence = 0;
    let debugReason = 'Idle';

    let fingerRes: { label: string; action: PlayerAction | null; confidence: number; reason: string } | null = null;
    if (this.lastHandAnalysis && (mode === 'gesture' || mode === 'combined')) {
      fingerRes = this.evaluateFinger(this.lastHandAnalysis, now, mode === 'combined');
      confidence = Math.max(confidence, fingerRes.confidence);
      debugReason = fingerRes.reason;
      if (fingerRes.action) {
        this.pushDebug('Finger', fingerRes.label, fingerRes.confidence, true, fingerRes.reason);
      } else if (fingerRes.label !== 'NEUTRAL' && fingerRes.label !== 'NO FINGER') {
        this.pushDebug('Finger', fingerRes.label, fingerRes.confidence, false, fingerRes.reason);
      }
    }

    let poseResult: { currentPose: RecognizedHandPose; triggeredCommand: GameSemanticCommand | null } | null = null;
    if (this.lastHandAnalysis && (mode === 'hand-pose' || mode === 'combined')) {
      // In Combined mode during gameplay, suppress transient Open_Palm/Closed_Fist so finger/hand motion never auto-pauses
      const effectivePoseMap =
        mode === 'combined'
          ? {
              ...this.settings.mappings.handPoseMap,
              Pointing_Up: 'none' as const,
              Open_Palm: 'none' as const,
              Closed_Fist: 'none' as const,
            }
          : this.settings.mappings.handPoseMap;
      poseResult = this.handPose.evaluate(
        this.lastHandAnalysis,
        effectivePoseMap,
        now,
        this.settings.handPoseMinConfidence,
        this.inActiveRun ? 3 : 0
      );
      this.lastPoseResult = poseResult;
      confidence = Math.max(confidence, poseResult.currentPose.confidence);
      if (mode === 'hand-pose' || poseResult.currentPose.poseKey !== 'None') {
        debugReason = poseResult.currentPose.reason;
      }
      if (poseResult.triggeredCommand) {
        this.pushDebug(
          'HandPose',
          poseResult.currentPose.label,
          poseResult.currentPose.confidence,
          true,
          poseResult.currentPose.reason
        );
      } else if (poseResult.currentPose.poseKey !== 'None') {
        this.pushDebug(
          'HandPose',
          poseResult.currentPose.label,
          poseResult.currentPose.confidence,
          false,
          poseResult.currentPose.reason
        );
      }
    } else {
      this.lastPoseResult = null;
    }

    // Preserved working Head evaluation
    let headCmd: PlayerAction | null = null;
    let headLabel = 'NEUTRAL';
    if (this.lastFaceAnalysis && this.lastFaceAnalysis.hasFace && (mode === 'head' || mode === 'combined')) {
      const h = this.evaluateHead(this.lastFaceAnalysis, now, mode === 'combined');
      headCmd = h.action;
      headLabel = h.label;
      confidence = Math.max(confidence, 0.9);
      if (headCmd) {
        debugReason = `Head ΔYaw=${(this.lastFaceAnalysis.yawDeg - this.neutralYaw).toFixed(1)}° ΔPitch=${(
          this.lastFaceAnalysis.pitchDeg - this.neutralPitch
        ).toFixed(1)}°`;
        this.pushDebug('Head', headLabel, 0.9, true, debugReason);
      }
    }

    // Priority arbitration & conflict prevention
    const pendingCommands: Array<{ cmd: GameSemanticCommand; prio: number; conf: number; src: string }> = [];

    if (poseResult?.triggeredCommand) {
      if (poseResult.triggeredCommand === 'toggle-gesture') {
        if (this.dispatchEnabled) {
          this.gesturePausedToggle = !this.gesturePausedToggle;
          pendingCommands.push({ cmd: 'toggle-gesture', prio: 100, conf: poseResult.currentPose.confidence, src: 'HandPose' });
        }
      } else {
        const prio = poseResult.triggeredCommand === 'pause' ? 95 : 85;
        pendingCommands.push({ cmd: poseResult.triggeredCommand, prio, conf: poseResult.currentPose.confidence, src: 'HandPose' });
      }
    }

    if (!this.gesturePausedToggle) {
      if (fingerRes?.action) {
        pendingCommands.push({ cmd: fingerRes.action, prio: 80, conf: fingerRes.confidence, src: 'Finger' });
      }
      if (headCmd) pendingCommands.push({ cmd: headCmd, prio: 80, conf: 0.9, src: 'Head' });
      if (bodyCmd) pendingCommands.push({ cmd: bodyCmd, prio: 75, conf: this.lastBodyAnalysis?.confidence ?? 0.8, src: 'Body' });

      if (this.lastFaceAnalysis?.hasFace && this.settings.allowOptionalFaceExtras) {
        if (this.lastFaceAnalysis.doubleBlinkTriggered) {
          const c = this.settings.mappings.faceExprMap.double_blink;
          if (c && c !== 'none') pendingCommands.push({ cmd: c, prio: 90, conf: 0.85, src: 'DoubleBlink' });
        } else if (this.lastFaceAnalysis.doubleNodTriggered) {
          const c = this.settings.mappings.faceExprMap.double_nod;
          if (c && c !== 'none') pendingCommands.push({ cmd: c, prio: 60, conf: 0.85, src: 'DoubleNod' });
        } else if (this.lastFaceAnalysis.smileTriggered) {
          const c = this.settings.mappings.faceExprMap.smile;
          if (c && c !== 'none') pendingCommands.push({ cmd: c, prio: 40, conf: this.lastFaceAnalysis.smileScore, src: 'Smile' });
        } else if (this.lastFaceAnalysis.browRaiseTriggered) {
          const c = this.settings.mappings.faceExprMap.eyebrow_raise;
          if (c && c !== 'none') pendingCommands.push({ cmd: c, prio: 40, conf: this.lastFaceAnalysis.browRaiseScore, src: 'BrowRaise' });
        }
      }
    }

    pendingCommands.sort((a, b) => b.prio - a.prio);
    for (const item of pendingCommands) {
      if (!this.isDuplicateConflict(item.cmd, now)) {
        this.lastCommandFired = item.cmd;
        this.lastMovementDispatchMs = now;
        if (this.dispatchEnabled || item.cmd === 'toggle-gesture') {
          this.onCommand?.(item.cmd, item.conf, item.src);
        }
      }
    }

    if (mode === 'gesture') recognizedLabel = fingerRes?.label ?? 'NO FINGER';
    else if (mode === 'hand-pose') recognizedLabel = poseResult?.currentPose.label ?? 'NO HAND';
    else if (mode === 'head') recognizedLabel = headLabel;
    else if (mode === 'body') recognizedLabel = this.lastBodyAnalysis?.detectedLabel ?? 'NO BODY';
    else if (mode === 'combined') {
      const parts: string[] = [];
      if (fingerRes && fingerRes.label !== 'NEUTRAL' && fingerRes.label !== 'NO FINGER') parts.push(fingerRes.label);
      if (headLabel !== 'NEUTRAL' && headLabel !== 'NO FACE') parts.push(headLabel);
      if (poseResult && poseResult.currentPose.poseKey !== 'None' && parts.length === 0) {
        parts.push(poseResult.currentPose.label);
      }
      recognizedLabel = parts.length > 0 ? parts.join(' + ') : 'NEUTRAL';
    }

    onDone(recognizedLabel, confidence, debugReason);
  }

  private isDuplicateConflict(cmd: GameSemanticCommand, nowMs: number): boolean {
    return nowMs - this.lastMovementDispatchMs < 130 && cmd === this.lastCommandFired;
  }

  private evaluateFinger(
    a: HandFrameAnalysis,
    nowMs: number,
    horizontalOnly: boolean
  ): { label: string; action: PlayerAction | null; confidence: number; reason: string } {
    if (!a.indexClear || a.handCount === 0) {
      this.fingerLostFrames += 1;
      this.fingerCandidate = null;
      this.fingerHoldFrames = 0;
      if (this.fingerLostFrames >= 4) {
        this.awaitingFingerNeutral = false;
      }
      return {
        label: 'NO FINGER',
        action: null,
        confidence: 0,
        reason: a.trackingLossReason ?? 'Index finger not detected',
      };
    }

    this.fingerLostFrames = 0;

    // Auto-capture initial resting hand neutral over first 6 calm frames so uncalibrated start still works accurately
    if (!this.hasAutoNeutralFinger) {
      const calm = Math.hypot(a.indexVelX, a.indexVelY) < 0.085;
      if (calm) {
        this.fingerNeutralSamplesX += a.indexRelX;
        this.fingerNeutralSamplesY += a.indexRelY;
        this.fingerNeutralCount += 1;
        if (this.fingerNeutralCount >= 6) {
          this.neutralFingerX = this.fingerNeutralSamplesX / this.fingerNeutralCount;
          this.neutralFingerY = this.fingerNeutralSamplesY / this.fingerNeutralCount;
          this.hasAutoNeutralFinger = true;
          this.pushDebug(
            'Finger',
            'AUTO-NEUTRAL',
            a.detectionConfidence,
            true,
            `Auto neutral=(${this.neutralFingerX.toFixed(2)}, ${this.neutralFingerY.toFixed(2)})`
          );
        } else {
          return {
            label: 'NEUTRAL',
            action: null,
            confidence: a.detectionConfidence * 0.7,
            reason: `Auto-calibrating neutral (${this.fingerNeutralCount}/6)`,
          };
        }
      }
    }

    const dx = a.indexRelX - this.neutralFingerX;
    const dy = a.indexRelY - this.neutralFingerY;

    if (this.learningRange) {
      if (dx < 0) this.fRangeL = Math.max(this.fRangeL, Math.min(1.4, -dx));
      if (dx > 0) this.fRangeR = Math.max(this.fRangeR, Math.min(1.4, dx));
      if (dy < 0) this.fRangeU = Math.max(this.fRangeU, Math.min(1.4, -dy));
      if (dy > 0) this.fRangeD = Math.max(this.fRangeD, Math.min(1.4, dy));
    }

    // Apply adaptive learned range if user exercised full 4-way range during calibration
    let tx = this.settings.fingerThreshold;
    let ty = this.settings.fingerThreshold * 0.85;
    if (this.fRangeL > 0.16 && this.fRangeR > 0.16 && this.fRangeU > 0.14 && this.fRangeD > 0.14) {
      const scale = Math.max(0.38, Math.min(0.7, this.settings.fingerThreshold * 1.9));
      tx = Math.max(0.15, Math.min(0.55, (this.fRangeL + this.fRangeR) * 0.5 * scale * 0.65 + tx * 0.35));
      ty = Math.max(0.14, Math.min(0.48, (this.fRangeU + this.fRangeD) * 0.5 * scale * 0.65 + ty * 0.35));
    }

    const hysteresis = 0.52;
    if (this.awaitingFingerNeutral) {
      const returnedX = Math.abs(dx) < tx * hysteresis;
      const returnedY = horizontalOnly || Math.abs(dy) < ty * hysteresis;
      if (returnedX && returnedY) {
        this.awaitingFingerNeutral = false;
        this.fingerCandidate = null;
        this.fingerHoldFrames = 0;
        return {
          label: 'NEUTRAL',
          action: null,
          confidence: a.detectionConfidence,
          reason: `Returned to neutral zone (dx=${dx.toFixed(2)}, dy=${dy.toFixed(2)})`,
        };
      }
      return {
        label: 'NEUTRAL',
        action: null,
        confidence: a.detectionConfidence,
        reason: `Locked until neutral (dx=${dx.toFixed(2)}, dy=${dy.toFixed(2)})`,
      };
    }

    // Score position excursion + trajectory flick momentum
    const scoreX = Math.abs(dx) / tx + (Math.sign(a.indexVelX) === Math.sign(dx) ? Math.min(0.28, Math.abs(a.indexVelX)) : 0);
    const scoreY = horizontalOnly
      ? 0
      : Math.abs(dy) / ty + (Math.sign(a.indexVelY) === Math.sign(dy) ? Math.min(0.28, Math.abs(a.indexVelY)) : 0);

    let candidate: PlayerAction | null = null;
    let label = 'NEUTRAL';
    let axisConf = a.detectionConfidence;

    if (scoreX >= 1 && (horizontalOnly || scoreX >= scoreY)) {
      candidate = dx < 0 ? 'left' : 'right';
      label = dx < 0 ? 'LEFT' : 'RIGHT';
      axisConf = Math.min(0.99, a.detectionConfidence * Math.min(1, 0.72 + (scoreX - 1) * 0.28));
    } else if (!horizontalOnly && scoreY >= 1) {
      candidate = dy < 0 ? 'jump' : 'slide';
      label = dy < 0 ? 'JUMP' : 'SLIDE';
      axisConf = Math.min(0.99, a.detectionConfidence * Math.min(1, 0.72 + (scoreY - 1) * 0.28));
    }

    if (!candidate) {
      this.fingerCandidate = null;
      this.fingerHoldFrames = 0;
      return {
        label: 'NEUTRAL',
        action: null,
        confidence: a.detectionConfidence,
        reason: `In neutral zone dx=${dx.toFixed(2)}/${tx.toFixed(2)} dy=${dy.toFixed(2)}/${ty.toFixed(2)}`,
      };
    }

    if (candidate === this.fingerCandidate) {
      this.fingerHoldFrames += 1;
    } else {
      this.fingerCandidate = candidate;
      this.fingerHoldFrames = 1;
    }

    if (this.fingerHoldFrames < this.settings.fingerMinHoldFrames) {
      return {
        label,
        action: null,
        confidence: axisConf,
        reason: `Debouncing ${label} (${this.fingerHoldFrames}/${this.settings.fingerMinHoldFrames}) dx=${dx.toFixed(2)} dy=${dy.toFixed(2)}`,
      };
    }

    if (nowMs - this.lastFingerFireMs < this.settings.fingerCooldownMs) {
      const rem = Math.round(this.settings.fingerCooldownMs - (nowMs - this.lastFingerFireMs));
      return {
        label,
        action: null,
        confidence: axisConf,
        reason: `Cooldown ${rem}ms left for ${label}`,
      };
    }

    this.lastFingerFireMs = nowMs;
    this.awaitingFingerNeutral = true;
    return {
      label,
      action: candidate,
      confidence: axisConf,
      reason: `${label} dx=${dx.toFixed(2)} (thr=${tx.toFixed(2)}) dy=${dy.toFixed(2)} (thr=${ty.toFixed(2)})`,
    };
  }

  // PRESERVED WORKING HEAD GESTURE SYSTEM (DO NOT BREAK)
  private evaluateHead(
    f: FaceFrameAnalysis,
    nowMs: number,
    verticalOnly: boolean
  ): { label: string; action: PlayerAction | null } {
    const dYaw = f.yawDeg - this.neutralYaw;
    const dPitch = f.pitchDeg - this.neutralPitch;
    const dRoll = f.rollDeg - this.neutralRoll;

    if (this.learningRange) {
      if (dYaw < 0) this.hRangeL = Math.max(this.hRangeL, Math.min(35, -dYaw));
      if (dYaw > 0) this.hRangeR = Math.max(this.hRangeR, Math.min(35, dYaw));
      if (dPitch < 0) this.hRangeU = Math.max(this.hRangeU, Math.min(30, -dPitch));
      if (dPitch > 0) this.hRangeD = Math.max(this.hRangeD, Math.min(30, dPitch));
    }

    if (Math.abs(dRoll) > 24) return { label: 'NEUTRAL', action: null };

    const tx = this.settings.headThresholdDeg;
    const ty = Math.max(5.5, tx * 0.78);

    if (this.awaitingHeadNeutral) {
      if ((verticalOnly || Math.abs(dYaw) < tx * 0.55) && Math.abs(dPitch) < ty * 0.55) {
        this.awaitingHeadNeutral = false;
      }
      return { label: 'NEUTRAL', action: null };
    }

    const exX = verticalOnly ? 0 : Math.abs(dYaw) / tx;
    const exY = Math.abs(dPitch) / ty;
    let label = 'NEUTRAL';
    let action: PlayerAction | null = null;

    if (!verticalOnly && exX >= 1 && exX > exY * 1.2) {
      if (dYaw < -tx) {
        label = 'LEFT';
        action = 'left';
      } else if (dYaw > tx) {
        label = 'RIGHT';
        action = 'right';
      }
    } else if (exY >= 1 && (verticalOnly || exY > exX * 1.2)) {
      if (dPitch < -ty) {
        label = 'JUMP';
        action = 'jump';
      } else if (dPitch > ty) {
        label = 'SLIDE';
        action = 'slide';
      }
    }

    if (action && nowMs - this.lastHeadFireMs >= this.settings.headCooldownMs) {
      this.lastHeadFireMs = nowMs;
      this.awaitingHeadNeutral = true;
      return { label, action };
    }
    return { label, action: null };
  }

  private drawCompositeCanvas(video: HTMLVideoElement, gestureLabel: string): void {
    const canvas = this.canvasEl;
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

    if (this.lastBodyAnalysis?.hasBody) {
      this.bodyTracker.drawOverlay(ctx, w, h, this.lastBodyAnalysis);
    }
    if (this.lastFaceAnalysis?.hasFace) {
      this.faceTracker.drawOverlay(
        ctx,
        w,
        h,
        this.lastFaceAnalysis,
        this.neutralYaw,
        this.neutralPitch,
        this.neutralHeadScreenX,
        gestureLabel
      );
    }
    if (this.lastHandAnalysis && this.lastHandAnalysis.handCount > 0) {
      this.handTracker.drawOverlay(ctx, w, h, this.lastHandAnalysis);
    }
  }

  private emitTelemetry(recognizedGesture: string, confidence: number, debugReason: string): void {
    const hasHand = Boolean(this.lastHandAnalysis && this.lastHandAnalysis.handCount > 0);
    const indexClear = Boolean(this.lastHandAnalysis?.indexClear);
    const hasFace = Boolean(this.lastFaceAnalysis?.hasFace);
    const hasBody = Boolean(this.lastBodyAnalysis?.hasBody);

    const status = !this.camera.isActive()
      ? 'CAMERA OFF'
      : this.gesturePausedToggle
        ? 'GESTURES PAUSED'
        : this.activeMode === 'combined'
          ? hasHand && hasFace
            ? 'HAND + FACE OK'
            : hasFace
              ? 'FACE OK'
              : hasHand
                ? 'HAND OK'
                : 'SEARCHING'
          : hasHand || hasFace || hasBody
            ? 'TRACKING OK'
            : 'SEARCHING';

    const rangeSummary =
      this.activeMode === 'head'
        ? `L:${this.hRangeL.toFixed(0)}° R:${this.hRangeR.toFixed(0)}° U:${this.hRangeU.toFixed(0)}° D:${this.hRangeD.toFixed(0)}°`
        : `L:${this.fRangeL.toFixed(2)} R:${this.fRangeR.toFixed(2)} U:${this.fRangeU.toFixed(2)} D:${this.fRangeD.toFixed(2)}`;

    const thresholdSummary =
      this.activeMode === 'head'
        ? `${this.settings.headThresholdDeg}° • CD ${this.settings.headCooldownMs}ms`
        : this.activeMode === 'hand-pose'
          ? `Conf ${(this.settings.handPoseMinConfidence * 100).toFixed(0)}% • CD ${this.settings.handPoseCooldownMs}ms`
          : `Thr ${this.settings.fingerThreshold.toFixed(2)} • CD ${this.settings.fingerCooldownMs}ms`;

    this.onTelemetry?.({
      mode: this.activeMode,
      cameraActive: this.camera.isActive(),
      permissionStatus: this.camera.getPermissionStatus(),
      hasHand,
      handedness: this.lastHandAnalysis?.handedness ?? 'Unknown',
      indexClear,
      hasFace,
      hasBody,
      confidence,
      recognizedGesture,
      trackingStatus: status,
      thresholdSummary,
      debugReason: this.lastPoseResult?.currentPose.reason || debugReason,
      fingerMetrics: this.lastHandAnalysis?.fingerMetrics ?? null,
      fingerRelX: this.lastHandAnalysis?.indexRelX ?? 0,
      fingerRelY: this.lastHandAnalysis?.indexRelY ?? 0,
      headDeltaYaw: (this.lastFaceAnalysis?.yawDeg ?? 0) - this.neutralYaw,
      headDeltaPitch: (this.lastFaceAnalysis?.pitchDeg ?? 0) - this.neutralPitch,
      bodyLean: this.lastBodyAnalysis?.leanOffset ?? 0,
      rangeSummary,
      debugLog: [...this.debugLog],
      error: this.camera.getLastError(),
    });
  }

  dispose(): void {
    this.stopCamera();
    this.handTracker.dispose();
    this.faceTracker.dispose();
    this.bodyTracker.dispose();
  }
}
