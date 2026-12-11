import { FilesetResolver, GestureRecognizer, Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { CustomMLClassifier, CustomPoseMatch, FingerMetrics } from './CustomMLClassifier';
import { OneEuroFilter2D } from './OneEuroFilter';

export interface HandFrameAnalysis {
  handCount: number;
  handedness: 'Left' | 'Right' | 'Unknown';
  detectionConfidence: number;
  primaryLandmarks: NormalizedLandmark[] | null;
  primaryWorldLandmarks: Landmark[] | null;
  secondaryLandmarks: NormalizedLandmark[] | null;
  mpGestureName: string;
  mpGestureScore: number;
  secondHandMpGesture: string;
  secondHandMpScore: number;
  customMatch: CustomPoseMatch;
  fingerMetrics: FingerMetrics | null;
  smoothedTipX: number;
  smoothedTipY: number;
  smoothedPalmX: number;
  smoothedPalmY: number;
  palmScale: number;
  /** Filtered index finger position relative to index knuckle (5) normalized by palmScale. Cancels rigid wrist motion. */
  indexRelX: number;
  indexRelY: number;
  /** Filtered velocity of indexRel per frame interval (scaled per 33ms) */
  indexVelX: number;
  indexVelY: number;
  /** True when the primary hand + index finger are stably tracked without excessive whole-wrist jerk */
  indexClear: boolean;
  indexDirectionHint: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'NEUTRAL';
  pinchActive: boolean;
  trackingLossReason: string | null;
}

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export class HandTrackingManager {
  private recognizer: GestureRecognizer | null = null;
  readonly mlClassifier = new CustomMLClassifier();

  // Filter relative finger vector directly (eliminates tip-vs-palm filter lag!)
  private readonly relFingerFilter = new OneEuroFilter2D(2.1, 0.14, 1.0);
  private readonly displayTipFilter = new OneEuroFilter2D(2.2, 0.14, 1.0);
  private readonly displayPalmFilter = new OneEuroFilter2D(1.8, 0.08, 1.0);
  private readonly trail: Array<{ x: number; y: number }> = [];

  private trackedPalmX: number | null = null;
  private trackedPalmY: number | null = null;
  private trackedHandedness: 'Left' | 'Right' | 'Unknown' = 'Unknown';
  private prevRelX = 0;
  private prevRelY = -0.82;
  private prevPalmX = 0.5;
  private prevPalmY = 0.6;
  private lostFrames = 0;

  async ensureLoaded(): Promise<void> {
    if (this.recognizer) return;
    const wasmPaths = ['./mediapipe/wasm', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'];
    const modelPaths = [
      './mediapipe/gesture_recognizer.task',
      'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
    ];

    let vision = null;
    for (const wp of wasmPaths) {
      try {
        vision = await FilesetResolver.forVisionTasks(wp);
        break;
      } catch {
        // try next
      }
    }
    if (!vision) throw new Error('MediaPipe Vision WASM failed to initialize.');

    for (const mp of modelPaths) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          this.recognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: { modelAssetPath: mp, delegate },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
          return;
        } catch {
          // fallback
        }
      }
    }
    throw new Error('Failed to load MediaPipe GestureRecognizer model.');
  }

  private emptyResult(reason: string | null): HandFrameAnalysis {
    return {
      handCount: 0,
      handedness: 'Unknown',
      detectionConfidence: 0,
      primaryLandmarks: null,
      primaryWorldLandmarks: null,
      secondaryLandmarks: null,
      mpGestureName: 'None',
      mpGestureScore: 0,
      secondHandMpGesture: 'None',
      secondHandMpScore: 0,
      customMatch: { label: 'unknown', confidence: 0, reason: 'No hand' },
      fingerMetrics: null,
      smoothedTipX: 0.5,
      smoothedTipY: 0.5,
      smoothedPalmX: 0.5,
      smoothedPalmY: 0.6,
      palmScale: 0.18,
      indexRelX: 0,
      indexRelY: -0.82,
      indexVelX: 0,
      indexVelY: 0,
      indexClear: false,
      indexDirectionHint: 'NEUTRAL',
      pinchActive: false,
      trackingLossReason: reason,
    };
  }

  /**
   * Selects the consistent primary hand index when multiple hands appear in frame,
   * preventing frame-to-frame hand swapping between left and right hands.
   */
  private selectPrimaryHandIndex(
    landmarksList: NormalizedLandmark[][],
    handednessList?: Array<Array<{ categoryName: string; score: number }>>
  ): number {
    if (landmarksList.length <= 1) return 0;
    if (this.trackedPalmX === null || this.trackedPalmY === null) return 0;

    let bestIdx = 0;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let i = 0; i < landmarksList.length; i += 1) {
      const lm = landmarksList[i];
      const cx = 1 - (lm[0].x + lm[9].x) * 0.5;
      const cy = (lm[0].y + lm[9].y) * 0.5;
      const dist = Math.hypot(cx - this.trackedPalmX, cy - this.trackedPalmY);
      const rawHand = handednessList?.[i]?.[0]?.categoryName ?? 'Unknown';
      const mappedHand: 'Left' | 'Right' | 'Unknown' =
        rawHand === 'Left' ? 'Right' : rawHand === 'Right' ? 'Left' : 'Unknown';
      const handPenalty = this.trackedHandedness !== 'Unknown' && mappedHand !== this.trackedHandedness ? 0.25 : 0;
      const cost = dist + handPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  processFrame(video: HTMLVideoElement, nowMs: number): HandFrameAnalysis {
    if (!this.recognizer || video.readyState < 2) {
      return this.emptyResult('Model or video not ready');
    }

    const res = this.recognizer.recognizeForVideo(video, nowMs);
    return this.analyzeRecognitionResult(res, nowMs);
  }

  analyzeRecognitionResult(
    res: {
      landmarks?: NormalizedLandmark[][];
      worldLandmarks?: Landmark[][];
      gestures?: Array<Array<{ categoryName: string; score: number }>>;
      handednesses?: Array<Array<{ categoryName: string; score: number }>>;
    },
    nowMs: number
  ): HandFrameAnalysis {
    if (!res.landmarks || res.landmarks.length === 0) {
      this.lostFrames += 1;
      if (this.lostFrames >= 8) {
        this.trail.length = 0;
        this.trackedPalmX = null;
        this.trackedPalmY = null;
        this.trackedHandedness = 'Unknown';
        this.relFingerFilter.reset();
        this.displayTipFilter.reset();
        this.displayPalmFilter.reset();
      }
      return this.emptyResult(this.lostFrames >= 3 ? 'No hand visible in camera frame' : 'Brief tracking gap');
    }

    this.lostFrames = 0;
    const count = res.landmarks.length;
    const pIdx = this.selectPrimaryHandIndex(res.landmarks, res.handednesses);
    const sIdx = count > 1 ? (pIdx === 0 ? 1 : 0) : -1;

    const primary = res.landmarks[pIdx];
    const primaryWorld = res.worldLandmarks?.[pIdx] ?? null;
    const secondary = sIdx >= 0 ? res.landmarks[sIdx] : null;

    const g1 = res.gestures?.[pIdx]?.[0];
    const g2 = sIdx >= 0 ? res.gestures?.[sIdx]?.[0] : undefined;
    const hCat = res.handednesses?.[pIdx]?.[0];
    // MediaPipe reports image-space handedness; since preview & coords are mirrored (1 - x), Left<->Right maps cleanly to user hand
    const rawHandLabel = hCat?.categoryName ?? 'Unknown';
    const handedness: 'Left' | 'Right' | 'Unknown' =
      rawHandLabel === 'Left' ? 'Right' : rawHandLabel === 'Right' ? 'Left' : 'Unknown';
    const detectionConfidence = hCat?.score ?? g1?.score ?? 0.85;

    const wrist = primary[0];
    const mcp5 = primary[5];
    const pip6 = primary[6];
    const dip7 = primary[7];
    const tip8 = primary[8];
    const midMcp = primary[9];
    const ringMcp = primary[13];
    const pinkyMcp = primary[17];

    // Mirrored camera coordinates (0..1)
    const palmRawX = 1 - (wrist.x + mcp5.x + midMcp.x + ringMcp.x + pinkyMcp.x) / 5;
    const palmRawY = (wrist.y + mcp5.y + midMcp.y + ringMcp.y + pinkyMcp.y) / 5;
    const palmScale = Math.max(0.055, Math.min(0.45, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y)));

    this.trackedPalmX = palmRawX;
    this.trackedPalmY = palmRawY;
    this.trackedHandedness = handedness;

    // Reference origin is index knuckle (mcp5) blended lightly toward palm center (cancels left/right palm offset AND rigid wrist translation)
    const anchorX = (1 - mcp5.x) * 0.78 + palmRawX * 0.22;
    const anchorY = mcp5.y * 0.78 + palmRawY * 0.22;
    const rawRelX = ((1 - tip8.x) - anchorX) / palmScale;
    const rawRelY = (tip8.y - anchorY) / palmScale;

    const filteredRel = this.relFingerFilter.filter(rawRelX, rawRelY, nowMs);
    const tipSmoothed = this.displayTipFilter.filter(1 - tip8.x, tip8.y, nowMs);
    const palmSmoothed = this.displayPalmFilter.filter(palmRawX, palmRawY, nowMs);

    const indexVelX = filteredRel.x - this.prevRelX;
    const indexVelY = filteredRel.y - this.prevRelY;
    this.prevRelX = filteredRel.x;
    this.prevRelY = filteredRel.y;

    const palmShift = Math.hypot(palmRawX - this.prevPalmX, palmRawY - this.prevPalmY) / palmScale;
    this.prevPalmX = palmRawX;
    this.prevPalmY = palmRawY;

    // 3D world bone length when available so pointing down toward camera (SLIDE) never gets dropped as "NO FINGER"
    let boneOk = true;
    if (primaryWorld && primaryWorld.length >= 21) {
      const wScale = Math.max(0.035, Math.hypot(primaryWorld[9].x - primaryWorld[0].x, primaryWorld[9].y - primaryWorld[0].y, primaryWorld[9].z - primaryWorld[0].z));
      const wBone =
        Math.hypot(primaryWorld[6].x - primaryWorld[5].x, primaryWorld[6].y - primaryWorld[5].y, primaryWorld[6].z - primaryWorld[5].z) +
        Math.hypot(primaryWorld[7].x - primaryWorld[6].x, primaryWorld[7].y - primaryWorld[6].y, primaryWorld[7].z - primaryWorld[6].z) +
        Math.hypot(primaryWorld[8].x - primaryWorld[7].x, primaryWorld[8].y - primaryWorld[7].y, primaryWorld[8].z - primaryWorld[7].z);
      boneOk = wBone >= wScale * 0.24;
    } else {
      const boneSum2D =
        Math.hypot(pip6.x - mcp5.x, pip6.y - mcp5.y) +
        Math.hypot(dip7.x - pip6.x, dip7.y - pip6.y) +
        Math.hypot(tip8.x - dip7.x, tip8.y - dip7.y);
      boneOk = boneSum2D >= palmScale * 0.22;
    }

    const indexClear = detectionConfidence >= 0.45 && boneOk;
    let trackingLossReason: string | null = null;
    if (!indexClear) {
      trackingLossReason = detectionConfidence < 0.45 ? `Low hand confidence ${(detectionConfidence * 100).toFixed(0)}%` : 'Index finger occluded';
    } else if (palmShift > 0.32) {
      trackingLossReason = `High wrist shake (${palmShift.toFixed(2)})`;
    }

    if (indexClear) {
      this.trail.push({ x: tipSmoothed.x, y: tipSmoothed.y });
      if (this.trail.length > 16) this.trail.shift();
    }

    const metrics = this.mlClassifier.extractFingerMetrics(primary, primaryWorld);
    const customMatch = this.mlClassifier.classify(primary, primaryWorld);

    let indexDirectionHint: HandFrameAnalysis['indexDirectionHint'] = 'NEUTRAL';
    if (Math.abs(filteredRel.x) > Math.abs(filteredRel.y + 0.55) && Math.abs(filteredRel.x) > 0.28) {
      indexDirectionHint = filteredRel.x < 0 ? 'LEFT' : 'RIGHT';
    } else if (filteredRel.y < -0.95) {
      indexDirectionHint = 'UP';
    } else if (filteredRel.y > -0.25) {
      indexDirectionHint = 'DOWN';
    }

    return {
      handCount: count,
      handedness,
      detectionConfidence,
      primaryLandmarks: primary,
      primaryWorldLandmarks: primaryWorld,
      secondaryLandmarks: secondary,
      mpGestureName: g1?.categoryName ?? 'None',
      mpGestureScore: g1?.score ?? 0,
      secondHandMpGesture: g2?.categoryName ?? 'None',
      secondHandMpScore: g2?.score ?? 0,
      customMatch,
      fingerMetrics: metrics,
      smoothedTipX: tipSmoothed.x,
      smoothedTipY: tipSmoothed.y,
      smoothedPalmX: palmSmoothed.x,
      smoothedPalmY: palmSmoothed.y,
      palmScale,
      indexRelX: filteredRel.x,
      indexRelY: filteredRel.y,
      indexVelX,
      indexVelY,
      indexClear,
      indexDirectionHint,
      pinchActive: metrics.pinchStrength >= 0.65,
      trackingLossReason,
    };
  }

  drawOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, analysis: HandFrameAnalysis): void {
    for (const hand of [analysis.primaryLandmarks, analysis.secondaryLandmarks]) {
      if (!hand) continue;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.6;
      for (const [a, b] of HAND_CONNECTIONS) {
        const la = hand[a];
        const lb = hand[b];
        ctx.beginPath();
        ctx.moveTo((1 - la.x) * w, la.y * h);
        ctx.lineTo((1 - lb.x) * w, lb.y * h);
        ctx.stroke();
      }
      for (let i = 0; i < hand.length; i += 1) {
        const lm = hand[i];
        ctx.fillStyle = i === 8 ? '#45e6ff' : i === 4 ? '#ffd140' : '#ffffff';
        ctx.beginPath();
        ctx.arc((1 - lm.x) * w, lm.y * h, i === 8 || i === 4 ? 3.4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Palm center reticle (amber diamond)
    if (analysis.primaryLandmarks) {
      const px = analysis.smoothedPalmX * w;
      const py = analysis.smoothedPalmY * h;
      ctx.strokeStyle = 'rgba(255, 209, 64, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 9, py);
      ctx.lineTo(px + 9, py);
      ctx.moveTo(px, py - 9);
      ctx.lineTo(px, py + 9);
      ctx.stroke();
    }

    // Thin finger trail
    if (this.trail.length >= 2) {
      for (let i = 1; i < this.trail.length; i += 1) {
        const prev = this.trail[i - 1];
        const curr = this.trail[i];
        ctx.strokeStyle = `rgba(69, 230, 255, ${(i / this.trail.length) * 0.9})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(prev.x * w, prev.y * h);
        ctx.lineTo(curr.x * w, curr.y * h);
        ctx.stroke();
      }
    }

    // Glowing index fingertip tracking dot + relative vector from palm
    if (analysis.indexClear && analysis.primaryLandmarks) {
      const tx = analysis.smoothedTipX * w;
      const ty = analysis.smoothedTipY * h;
      const mcp = analysis.primaryLandmarks[5];
      ctx.strokeStyle = 'rgba(62, 224, 148, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo((1 - mcp.x) * w, mcp.y * h);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 16);
      glow.addColorStop(0, '#45e6ff');
      glow.addColorStop(1, 'rgba(69, 230, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tx, ty, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = analysis.pinchActive ? '#ffd140' : '#3ee094';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx, ty, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  dispose(): void {
    this.recognizer?.close();
    this.recognizer = null;
  }
}

