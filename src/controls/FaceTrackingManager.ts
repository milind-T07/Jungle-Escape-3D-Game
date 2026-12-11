import { FaceLandmarker, FilesetResolver, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { OneEuroFilter3D } from './OneEuroFilter';

export interface FaceFrameAnalysis {
  hasFace: boolean;
  landmarks: NormalizedLandmark[] | null;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  headScreenX: number;
  headScreenY: number;
  smileScore: number;
  browRaiseScore: number;
  blinkScore: number;
  doubleBlinkTriggered: boolean;
  doubleNodTriggered: boolean;
  smileTriggered: boolean;
  browRaiseTriggered: boolean;
}

export class FaceTrackingManager {
  private landmarker: FaceLandmarker | null = null;
  private readonly poseFilter = new OneEuroFilter3D(1.3, 0.04, 1.0);

  private blinkState = false;
  private blinkTimestamps: number[] = [];
  private nodPhase: 'idle' | 'down1' | 'up1' | 'down2' = 'idle';
  private nodWindowStart = 0;
  private lastExprFireMs = -9999;

  async ensureLoaded(): Promise<void> {
    if (this.landmarker) return;
    const wasmPaths = ['./mediapipe/wasm', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'];
    const modelPaths = [
      './mediapipe/face_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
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
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: mp, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.55,
            minFacePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: false,
          });
          return;
        } catch {
          // fallback
        }
      }
    }
    throw new Error('Failed to load MediaPipe FaceLandmarker model.');
  }

  processFrame(
    video: HTMLVideoElement,
    nowMs: number,
    neutralYaw: number,
    neutralPitch: number,
    neutralScreenX: number
  ): FaceFrameAnalysis {
    const empty: FaceFrameAnalysis = {
      hasFace: false,
      landmarks: null,
      yawDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      headScreenX: 0.5,
      headScreenY: 0.45,
      smileScore: 0,
      browRaiseScore: 0,
      blinkScore: 0,
      doubleBlinkTriggered: false,
      doubleNodTriggered: false,
      smileTriggered: false,
      browRaiseTriggered: false,
    };

    if (!this.landmarker || video.readyState < 2) return empty;
    const res = this.landmarker.detectForVideo(video, nowMs);
    const lms = res.faceLandmarks?.[0];
    if (!lms || lms.length < 264) return empty;

    const noseTip = lms[1];
    const subNose = lms[2];
    const forehead = lms[10];
    const leftOuter = lms[33];
    const noseBridge = lms[168];
    const rightOuter = lms[263];

    const leftMx = 1 - leftOuter.x;
    const rightMx = 1 - rightOuter.x;
    const noseMx = 1 - noseTip.x;
    const midMx = (leftMx + rightMx) * 0.5;
    const midZ = (leftOuter.z + rightOuter.z) * 0.5;

    const rawYaw =
      Math.atan2(noseMx - midMx, Math.max(0.02, midZ - noseTip.z)) * (180 / Math.PI) * 0.82 +
      (midMx - neutralScreenX) * 28 * 0.18;
    const rawPitch = Math.atan2(subNose.z - forehead.z, Math.max(0.03, subNose.y - forehead.y)) * (180 / Math.PI);
    const rawRoll =
      Math.atan2(leftOuter.y - rightOuter.y, Math.max(0.02, Math.abs(leftMx - rightMx))) * (180 / Math.PI);

    const smoothPose = this.poseFilter.filter(rawYaw, rawPitch, rawRoll, nowMs);

    // Blendshape facial gestures (Smile, Eyebrow Raise, Double Blink)
    let smileScore = 0;
    let browRaiseScore = 0;
    let blinkScore = 0;
    const cats = res.faceBlendshapes?.[0]?.categories;
    if (cats) {
      let smileL = 0;
      let smileR = 0;
      let blinkL = 0;
      let blinkR = 0;
      let browIn = 0;
      for (const c of cats) {
        if (c.categoryName === 'mouthSmileLeft') smileL = c.score;
        else if (c.categoryName === 'mouthSmileRight') smileR = c.score;
        else if (c.categoryName === 'eyeBlinkLeft') blinkL = c.score;
        else if (c.categoryName === 'eyeBlinkRight') blinkR = c.score;
        else if (c.categoryName === 'browInnerUp') browIn = c.score;
      }
      smileScore = (smileL + smileR) * 0.5;
      blinkScore = (blinkL + blinkR) * 0.5;
      browRaiseScore = browIn;
    }

    // Double blink temporal detector (two deliberate blinks within 700ms)
    let doubleBlinkTriggered = false;
    const isBlinkingNow = blinkScore > 0.52;
    if (isBlinkingNow && !this.blinkState) {
      this.blinkTimestamps.push(nowMs);
      this.blinkTimestamps = this.blinkTimestamps.filter((t) => nowMs - t <= 700);
      if (this.blinkTimestamps.length >= 2) {
        this.blinkTimestamps.length = 0;
        doubleBlinkTriggered = true;
      }
    }
    this.blinkState = isBlinkingNow;

    // Two head nods temporal state machine
    let doubleNodTriggered = false;
    const dPitch = smoothPose.y - neutralPitch;
    if (nowMs - this.nodWindowStart > 1200) {
      this.nodPhase = 'idle';
    }
    if (this.nodPhase === 'idle' && dPitch > 9) {
      this.nodPhase = 'down1';
      this.nodWindowStart = nowMs;
    } else if (this.nodPhase === 'down1' && dPitch < 3) {
      this.nodPhase = 'up1';
    } else if (this.nodPhase === 'up1' && dPitch > 9) {
      this.nodPhase = 'idle';
      doubleNodTriggered = true;
    }

    let smileTriggered = false;
    let browRaiseTriggered = false;
    if (nowMs - this.lastExprFireMs > 1200) {
      if (smileScore > 0.62) {
        smileTriggered = true;
        this.lastExprFireMs = nowMs;
      } else if (browRaiseScore > 0.62) {
        browRaiseTriggered = true;
        this.lastExprFireMs = nowMs;
      }
    }

    void neutralYaw;
    return {
      hasFace: true,
      landmarks: lms,
      yawDeg: smoothPose.x,
      pitchDeg: smoothPose.y,
      rollDeg: smoothPose.z,
      headScreenX: 1 - noseBridge.x,
      headScreenY: noseBridge.y,
      smileScore,
      browRaiseScore,
      blinkScore,
      doubleBlinkTriggered,
      doubleNodTriggered,
      smileTriggered,
      browRaiseTriggered,
    };
  }

  drawOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    analysis: FaceFrameAnalysis,
    neutralYaw: number,
    neutralPitch: number,
    neutralScreenX: number,
    gestureLabel: string
  ): void {
    const lms = analysis.landmarks;
    if (!lms) return;

    const forehead = lms[10];
    const chin = lms[152];
    const leftCheek = lms[234];
    const rightCheek = lms[454];
    const nose = lms[1];

    // Face contour ellipse & key landmarks
    const faceW = Math.abs((1 - leftCheek.x) - (1 - rightCheek.x)) * w;
    const faceH = Math.abs(chin.y - forehead.y) * h;
    ctx.strokeStyle = 'rgba(244, 196, 78, 0.5)';
    ctx.lineWidth = 1.4;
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

    // Neutral reticle + head direction arrow
    const nX = neutralScreenX * w;
    const nY = h * 0.45;
    ctx.strokeStyle = 'rgba(62, 224, 148, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(nX, nY, 15, 0, Math.PI * 2);
    ctx.stroke();

    const dirX = nX + (analysis.yawDeg - neutralYaw) * 2.2;
    const dirY = nY + (analysis.pitchDeg - neutralPitch) * 2.4;
    ctx.strokeStyle = gestureLabel === 'NEUTRAL' ? '#3ee094' : '#ffe484';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(nX, nY);
    ctx.lineTo(dirX, dirY);
    ctx.stroke();

    ctx.fillStyle = '#45e6ff';
    ctx.beginPath();
    ctx.arc((1 - nose.x) * w, nose.y * h, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
