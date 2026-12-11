import { Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision';

export interface CustomPoseMatch {
  label: string;
  confidence: number;
  reason: string;
}

export interface FingerMetrics {
  thumbExtended: number; // 0..1
  indexExtended: number;
  middleExtended: number;
  ringExtended: number;
  pinkyExtended: number;
  pinchStrength: number; // 0..1 (thumb tip 4 to index tip 8 proximity when middle/ring/pinky not clenched)
  pinchDistNorm: number;
  spreadRatio: number;
  indexBentAngle: number; // degrees: ~180 straight, <110 bent
}

type Vec3 = { x: number; y: number; z?: number };

/**
 * Geometric + Cosine-Similarity Hand Pose & Finger Extension Classifier.
 * Uses joint-angle straightness (3D worldLandmarks when available, fallback to 2D)
 * so extension/bending stays invariant to hand scale, camera distance, tilt, and left/right handedness.
 */
export class CustomMLClassifier {
  private readonly customPrototypes = new Map<string, number[]>();

  private dist(a: Vec3, b: Vec3, useZ = false): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = useZ ? (a.z ?? 0) - (b.z ?? 0) : 0;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  private jointStraightness(a: Vec3, b: Vec3, c: Vec3, useZ: boolean): { cos: number; deg: number } {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = useZ ? (b.z ?? 0) - (a.z ?? 0) : 0;

    const bcx = c.x - b.x;
    const bcy = c.y - b.y;
    const bcz = useZ ? (c.z ?? 0) - (b.z ?? 0) : 0;

    const magAB = Math.sqrt(abx * abx + aby * aby + abz * abz);
    const magBC = Math.sqrt(bcx * bcx + bcy * bcy + bcz * bcz);
    if (magAB < 1e-5 || magBC < 1e-5) return { cos: 0, deg: 90 };

    const cos = Math.max(-1, Math.min(1, (abx * bcx + aby * bcy + abz * bcz) / (magAB * magBC)));
    const deg = 180 - Math.acos(cos) * (180 / Math.PI);
    return { cos, deg };
  }

  extractFingerMetrics(landmarks: NormalizedLandmark[], worldLandmarks?: Landmark[] | null): FingerMetrics {
    const use3D = Boolean(worldLandmarks && worldLandmarks.length >= 21);
    const pts: Vec3[] = use3D && worldLandmarks ? worldLandmarks : landmarks;

    const wrist = pts[0];
    const midMcp = pts[9];
    const palmScale = Math.max(use3D ? 0.035 : 0.05, this.dist(wrist, midMcp, use3D));

    const fingerExt = (mcpIdx: number, pipIdx: number, dipIdx: number, tipIdx: number): { ext: number; deg: number } => {
      const pip = this.jointStraightness(pts[mcpIdx], pts[pipIdx], pts[dipIdx], use3D);
      const dip = this.jointStraightness(pts[pipIdx], pts[dipIdx], pts[tipIdx], use3D);
      const avgCos = (pip.cos + dip.cos) * 0.5;
      // Straight finger -> avgCos ~ +0.8..+1.0 ; Curled finger -> avgCos ~ -0.4..+0.25
      const angleScore = Math.max(0, Math.min(1, (avgCos - 0.15) / 0.72));

      const tipToWrist = this.dist(pts[tipIdx], wrist, use3D);
      const pipToWrist = this.dist(pts[pipIdx], wrist, use3D);
      const tipToMcp = this.dist(pts[tipIdx], pts[mcpIdx], use3D);
      const radialScore =
        tipToWrist > pipToWrist * 1.03 ? Math.max(0, Math.min(1, (tipToMcp - palmScale * 0.28) / (palmScale * 0.55))) : 0;

      const ext = Math.max(0, Math.min(1, angleScore * 0.65 + radialScore * 0.35));
      return { ext, deg: (pip.deg + dip.deg) * 0.5 };
    };

    // Thumb uses CMC(1)-MCP(2)-IP(3)-TIP(4) angle + distance from thumb tip(4) to pinky MCP(17) & index MCP(5)
    const thumbPip = this.jointStraightness(pts[1], pts[2], pts[3], use3D);
    const thumbIp = this.jointStraightness(pts[2], pts[3], pts[4], use3D);
    const thumbAngleScore = Math.max(0, Math.min(1, ((thumbPip.cos + thumbIp.cos) * 0.5 - 0.35) / 0.52));
    const thumbAwayPinky = this.dist(pts[4], pts[17], use3D) / palmScale;
    const thumbAwayIndex = this.dist(pts[4], pts[5], use3D) / palmScale;
    const thumbDistScore = Math.max(
      0,
      Math.min(1, Math.min((thumbAwayPinky - 0.65) / 0.65, (thumbAwayIndex - 0.32) / 0.55))
    );
    const thumbExt = Math.max(0, Math.min(1, thumbAngleScore * 0.45 + thumbDistScore * 0.55));

    const index = fingerExt(5, 6, 7, 8);
    const middle = fingerExt(9, 10, 11, 12);
    const ring = fingerExt(13, 14, 15, 16);
    const pinky = fingerExt(17, 18, 19, 20);

    const pinchDistNorm = this.dist(pts[4], pts[8], use3D) / palmScale;
    // Pinch only counts if thumb & index tip actually touch AND at least two outer fingers are NOT clenched in a tight fist
    const outerOpenCount = [middle.ext, ring.ext, pinky.ext].filter((v) => v >= 0.42).length;
    const notFistGuard = outerOpenCount >= 2 || (middle.ext + ring.ext + pinky.ext) / 3 >= 0.36;
    const rawPinch = Math.max(0, Math.min(1, 1 - (pinchDistNorm - 0.22) / 0.28));
    const pinchStrength = notFistGuard ? rawPinch : 0;

    const spreadDist = this.dist(pts[8], pts[20], use3D) / palmScale;
    const spreadRatio = Math.max(0, Math.min(1, spreadDist / 1.35));

    return {
      thumbExtended: thumbExt,
      indexExtended: index.ext,
      middleExtended: middle.ext,
      ringExtended: ring.ext,
      pinkyExtended: pinky.ext,
      pinchStrength,
      pinchDistNorm,
      spreadRatio,
      indexBentAngle: index.deg,
    };
  }

  extractFeatureVector(landmarks: NormalizedLandmark[], worldLandmarks?: Landmark[] | null): number[] {
    const m = this.extractFingerMetrics(landmarks, worldLandmarks);
    const wrist = landmarks[0];
    const midMcp = landmarks[9];
    const palmScale = Math.max(0.05, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));

    const indexDirX = Math.max(-1, Math.min(1, ((1 - landmarks[8].x) - (1 - landmarks[5].x)) / palmScale));
    const indexDirY = Math.max(-1, Math.min(1, (landmarks[8].y - landmarks[5].y) / palmScale));
    const thumbDirY = Math.max(-1, Math.min(1, (landmarks[4].y - landmarks[2].y) / palmScale));

    return [
      m.thumbExtended,
      m.indexExtended,
      m.middleExtended,
      m.ringExtended,
      m.pinkyExtended,
      m.pinchStrength,
      m.spreadRatio,
      indexDirX,
      indexDirY,
      thumbDirY,
    ];
  }

  registerCustomPose(label: string, landmarks: NormalizedLandmark[], worldLandmarks?: Landmark[] | null): void {
    const vec = this.extractFeatureVector(landmarks, worldLandmarks);
    this.customPrototypes.set(`custom:${label}`, vec);
  }

  classify(landmarks: NormalizedLandmark[], worldLandmarks?: Landmark[] | null): CustomPoseMatch {
    const m = this.extractFingerMetrics(landmarks, worldLandmarks);
    const wrist = landmarks[0];
    const midMcp = landmarks[9];
    const palmScale = Math.max(0.05, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));
    const thumbVerticalDelta = (landmarks[4].y - landmarks[2].y) / palmScale; // negative = thumb up, positive = thumb down
    const spreadVictory = Math.hypot(landmarks[8].x - landmarks[12].x, landmarks[8].y - landmarks[12].y) / palmScale;

    // 1. Check user-recorded custom templates first
    if (this.customPrototypes.size > 0) {
      const vec = this.extractFeatureVector(landmarks, worldLandmarks);
      let bestLabel = '';
      let bestScore = 0;
      for (const [label, proto] of this.customPrototypes.entries()) {
        const sim = this.cosineSimilarity(vec, proto);
        if (sim > bestScore) {
          bestScore = sim;
          bestLabel = label;
        }
      }
      if (bestLabel && bestScore >= 0.91) {
        return {
          label: bestLabel,
          confidence: bestScore,
          reason: `CustomML cos=${bestScore.toFixed(2)}`,
        };
      }
    }

    // 2. Geometric pose scoring for all 7 required hand poses
    const candidates: Array<{ label: string; score: number; reason: string }> = [];

    // Pinch (highest priority when outer fingers open & tips touching)
    if (m.pinchStrength >= 0.55) {
      candidates.push({
        label: 'pinch',
        score: 0.6 + m.pinchStrength * 0.38,
        reason: `Pinch dist=${m.pinchDistNorm.toFixed(2)} mid=${m.middleExtended.toFixed(2)}`,
      });
    }

    // Open Palm
    if (m.indexExtended >= 0.62 && m.middleExtended >= 0.62 && m.ringExtended >= 0.58 && m.pinkyExtended >= 0.52) {
      const avg = (m.thumbExtended * 0.6 + m.indexExtended + m.middleExtended + m.ringExtended + m.pinkyExtended) / 4.6;
      candidates.push({
        label: 'Open_Palm',
        score: Math.min(0.98, 0.55 + avg * 0.43),
        reason: `All extended avg=${avg.toFixed(2)}`,
      });
    }

    // Closed Fist (only when thumb is NOT clearly raised/lowered into Thumbs Up/Down)
    if (
      m.indexExtended <= 0.36 &&
      m.middleExtended <= 0.34 &&
      m.ringExtended <= 0.34 &&
      m.pinkyExtended <= 0.34 &&
      !(m.thumbExtended >= 0.48 && Math.abs(thumbVerticalDelta) >= 0.32)
    ) {
      const curl = 1 - Math.max(m.indexExtended, m.middleExtended, m.ringExtended, m.pinkyExtended);
      const thumbCurledGuard = Math.abs(thumbVerticalDelta) < 0.45 ? 0.08 : -0.14;
      candidates.push({
        label: 'Closed_Fist',
        score: Math.max(0, Math.min(0.96, 0.52 + curl * 0.4 + thumbCurledGuard)),
        reason: `All bent curl=${curl.toFixed(2)} thumbDY=${thumbVerticalDelta.toFixed(2)}`,
      });
    }

    // Thumbs Up
    if (
      m.thumbExtended >= 0.5 &&
      thumbVerticalDelta < -0.34 &&
      m.indexExtended <= 0.44 &&
      m.middleExtended <= 0.44 &&
      m.ringExtended <= 0.44 &&
      m.pinkyExtended <= 0.46
    ) {
      const upStrength = Math.min(1, (-thumbVerticalDelta - 0.25) / 0.55);
      candidates.push({
        label: 'Thumb_Up',
        score: Math.min(0.97, 0.64 + upStrength * 0.33),
        reason: `Thumb up dy=${thumbVerticalDelta.toFixed(2)} ext=${m.thumbExtended.toFixed(2)}`,
      });
    }

    // Thumbs Down
    if (
      m.thumbExtended >= 0.48 &&
      thumbVerticalDelta > 0.32 &&
      m.indexExtended <= 0.44 &&
      m.middleExtended <= 0.44 &&
      m.ringExtended <= 0.44 &&
      m.pinkyExtended <= 0.46
    ) {
      const downStrength = Math.min(1, (thumbVerticalDelta - 0.22) / 0.55);
      candidates.push({
        label: 'Thumb_Down',
        score: Math.min(0.97, 0.64 + downStrength * 0.33),
        reason: `Thumb down dy=${thumbVerticalDelta.toFixed(2)} ext=${m.thumbExtended.toFixed(2)}`,
      });
    }

    // Victory Sign
    if (
      m.indexExtended >= 0.62 &&
      m.middleExtended >= 0.62 &&
      m.ringExtended <= 0.42 &&
      m.pinkyExtended <= 0.42 &&
      spreadVictory >= 0.22
    ) {
      const s = (m.indexExtended + m.middleExtended + (1 - m.ringExtended) + (1 - m.pinkyExtended)) / 4;
      candidates.push({
        label: 'Victory',
        score: Math.min(0.97, 0.56 + s * 0.4),
        reason: `V-sign spread=${spreadVictory.toFixed(2)}`,
      });
    }

    // Pointing Finger
    if (
      m.indexExtended >= 0.65 &&
      m.middleExtended <= 0.42 &&
      m.ringExtended <= 0.42 &&
      m.pinkyExtended <= 0.42
    ) {
      const p = (m.indexExtended + (1 - m.middleExtended) + (1 - m.ringExtended)) / 3;
      candidates.push({
        label: 'Pointing_Up',
        score: Math.min(0.96, 0.55 + p * 0.4),
        reason: `Index only ext=${m.indexExtended.toFixed(2)}`,
      });
    }

    if (candidates.length === 0) {
      return { label: 'unknown', confidence: 0, reason: 'No clear geometric pose' };
    }
    candidates.sort((a, b) => b.score - a.score);
    return {
      label: candidates[0].label,
      confidence: candidates[0].score,
      reason: candidates[0].reason,
    };
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < a.length; i += 1) {
      dot += a[i] * b[i];
      magA += a[i] * a[i];
      magB += b[i] * b[i];
    }
    const denom = Math.sqrt(magA) * Math.sqrt(magB);
    return denom > 1e-6 ? dot / denom : 0;
  }
}
