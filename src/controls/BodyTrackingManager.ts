import { FilesetResolver, NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision';
import { GameSemanticCommand } from './GestureSettingsManager';
import { OneEuroFilter2D } from './OneEuroFilter';

export interface BodyFrameAnalysis {
  hasBody: boolean;
  landmarks: NormalizedLandmark[] | null;
  leanOffset: number;
  leftArmRaised: boolean;
  rightArmRaised: boolean;
  bothArmsRaised: boolean;
  shoulderTilt: number;
  depthOffset: number;
  detectedLabel: string;
  confidence: number;
}

const UPPER_BODY_CONNECTIONS: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
];

export class BodyTrackingManager {
  private landmarker: PoseLandmarker | null = null;
  private readonly centerFilter = new OneEuroFilter2D(1.1, 0.03, 1.0);

  private neutralCenterX = 0.5;
  private neutralShoulderSpan = 0.28;
  private neutralShoulderY = 0.55;
  private awaitingNeutral = false;
  private lastFireTimeMs = -9999;

  private threshold = 0.16;
  private cooldownMs = 550;

  setConfig(threshold: number, cooldownMs: number): void {
    this.threshold = Math.max(0.08, Math.min(0.32, threshold));
    this.cooldownMs = Math.max(350, Math.min(900, cooldownMs));
  }

  async ensureLoaded(): Promise<void> {
    if (this.landmarker) return;
    const wasmPaths = ['./mediapipe/wasm', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'];
    const modelPaths = [
      './mediapipe/pose_landmarker_lite.task',
      'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    ];

    let vision = null;
    for (const wp of wasmPaths) {
      try {
        vision = await FilesetResolver.forVisionTasks(wp);
        break;
      } catch {
        // next
      }
    }
    if (!vision) throw new Error('MediaPipe Vision WASM failed to initialize.');

    for (const mp of modelPaths) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          this.landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: mp, delegate },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.55,
            minPosePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
          return;
        } catch {
          // fallback
        }
      }
    }
    throw new Error('Failed to load MediaPipe PoseLandmarker model.');
  }

  recalibrateNeutral(analysis: BodyFrameAnalysis | null): boolean {
    if (!analysis || !analysis.hasBody || !analysis.landmarks) {
      this.neutralCenterX = 0.5;
      this.neutralShoulderSpan = 0.28;
      this.neutralShoulderY = 0.55;
      return false;
    }
    const lms = analysis.landmarks;
    const ls = lms[11];
    const rs = lms[12];
    this.neutralCenterX = 1 - (ls.x + rs.x) * 0.5;
    this.neutralShoulderSpan = Math.max(0.12, Math.abs(ls.x - rs.x));
    this.neutralShoulderY = (ls.y + rs.y) * 0.5;
    this.awaitingNeutral = false;
    return true;
  }

  processFrame(
    video: HTMLVideoElement,
    nowMs: number,
    bodyMap: Record<string, GameSemanticCommand | 'none'>,
    dispatchEnabled: boolean
  ): { analysis: BodyFrameAnalysis; triggeredCommand: GameSemanticCommand | null } {
    const empty: BodyFrameAnalysis = {
      hasBody: false,
      landmarks: null,
      leanOffset: 0,
      leftArmRaised: false,
      rightArmRaised: false,
      bothArmsRaised: false,
      shoulderTilt: 0,
      depthOffset: 0,
      detectedLabel: 'NO BODY',
      confidence: 0,
    };

    if (!this.landmarker || video.readyState < 2) return { analysis: empty, triggeredCommand: null };
    const res = this.landmarker.detectForVideo(video, nowMs);
    const lms = res.landmarks?.[0];
    if (!lms || lms.length < 25) return { analysis: empty, triggeredCommand: null };

    const ls = lms[11]; // user's left shoulder
    const rs = lms[12]; // user's right shoulder
    const lw = lms[15];
    const rw = lms[16];

    const center = this.centerFilter.filter(1 - (ls.x + rs.x) * 0.5, (ls.y + rs.y) * 0.5, nowMs);
    const shoulderSpan = Math.max(0.1, Math.abs(ls.x - rs.x));

    const leanOffset = (center.x - this.neutralCenterX) / this.neutralShoulderSpan;
    const depthOffset = (shoulderSpan - this.neutralShoulderSpan) / this.neutralShoulderSpan;
    const shoulderTilt = ls.y - rs.y;

    const leftArmRaised = lw.y < ls.y - 0.08;
    const rightArmRaised = rw.y < rs.y - 0.08;
    const bothArmsRaised = leftArmRaised && rightArmRaised;

    let poseKey = 'neutral';
    let label = 'NEUTRAL';
    if (bothArmsRaised) {
      poseKey = 'raise_both_arms';
      label = 'BOTH ARMS UP';
    } else if (leftArmRaised) {
      poseKey = 'raise_left_arm';
      label = 'LEFT ARM UP';
    } else if (rightArmRaised) {
      poseKey = 'raise_right_arm';
      label = 'RIGHT ARM UP';
    } else if (leanOffset < -this.threshold) {
      poseKey = 'lean_left';
      label = 'LEAN LEFT';
    } else if (leanOffset > this.threshold) {
      poseKey = 'lean_right';
      label = 'LEAN RIGHT';
    } else if (depthOffset > this.threshold * 1.1) {
      poseKey = 'lean_forward';
      label = 'LEAN FORWARD';
    } else if (depthOffset < -this.threshold * 1.1) {
      poseKey = 'lean_backward';
      label = 'LEAN BACK';
    } else if (center.y > this.neutralShoulderY + 0.09) {
      poseKey = 'lean_backward';
      label = 'CROUCH';
    }

    let triggeredCommand: GameSemanticCommand | null = null;
    if (this.awaitingNeutral) {
      if (poseKey === 'neutral') {
        this.awaitingNeutral = false;
      }
    } else if (poseKey !== 'neutral' && nowMs - this.lastFireTimeMs >= this.cooldownMs) {
      const cmd = bodyMap[poseKey] ?? 'none';
      if (cmd !== 'none') {
        this.lastFireTimeMs = nowMs;
        this.awaitingNeutral = true;
        if (dispatchEnabled) triggeredCommand = cmd;
      }
    }

    return {
      analysis: {
        hasBody: true,
        landmarks: lms,
        leanOffset,
        leftArmRaised,
        rightArmRaised,
        bothArmsRaised,
        shoulderTilt,
        depthOffset,
        detectedLabel: label,
        confidence: Math.min(1, ((ls.visibility ?? 0.8) + (rs.visibility ?? 0.8)) * 0.5),
      },
      triggeredCommand,
    };
  }

  drawOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, analysis: BodyFrameAnalysis): void {
    const lms = analysis.landmarks;
    if (!lms) return;

    ctx.strokeStyle = 'rgba(62, 224, 148, 0.78)';
    ctx.lineWidth = 2.2;
    for (const [a, b] of UPPER_BODY_CONNECTIONS) {
      const la = lms[a];
      const lb = lms[b];
      ctx.beginPath();
      ctx.moveTo((1 - la.x) * w, la.y * h);
      ctx.lineTo((1 - lb.x) * w, lb.y * h);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffe484';
    for (const idx of [11, 12, 13, 14, 15, 16, 23, 24]) {
      const lm = lms[idx];
      ctx.beginPath();
      ctx.arc((1 - lm.x) * w, lm.y * h, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
