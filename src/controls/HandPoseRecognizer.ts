import { GameSemanticCommand } from './GestureSettingsManager';
import { HandFrameAnalysis } from './HandTrackingManager';

export interface RecognizedHandPose {
  poseKey: string;
  label: string;
  confidence: number;
  command: GameSemanticCommand | 'none';
  reason: string;
}

/**
 * Temporal Hand Pose Recognizer fusing MediaPipe GestureRecognizer and CustomMLClassifier.
 * Handles Open Palm, Closed Fist, Thumbs Up, Thumbs Down, Victory, Pointing, Pinch,
 * Two Open Palms, and user-recorded Custom Poses with configurable confidence & strict locking.
 */
export class HandPoseRecognizer {
  private candidatePose = 'None';
  private consecutiveFrames = 0;
  private lastFiredPose = 'None';
  private releaseFrames = 0;
  private lastFireTimeMs = -9999;

  private readonly debounceFrames = 3;
  private readonly cooldownMs = 680;

  evaluate(
    analysis: HandFrameAnalysis,
    poseMap: Record<string, GameSemanticCommand | 'none'>,
    nowMs: number,
    minConfidence = 0.62,
    extraPauseHoldFrames = 0
  ): { currentPose: RecognizedHandPose; triggeredCommand: GameSemanticCommand | null } {
    if (analysis.handCount === 0) {
      this.candidatePose = 'None';
      this.consecutiveFrames = 0;
      this.lastFiredPose = 'None';
      return {
        currentPose: {
          poseKey: 'None',
          label: 'NO HAND',
          confidence: 0,
          command: 'none',
          reason: analysis.trackingLossReason ?? 'No hand detected',
        },
        triggeredCommand: null,
      };
    }

    let poseKey = 'None';
    let label = 'NEUTRAL';
    let confidence = 0;
    let reason = 'Below confidence threshold';

    const mpName = analysis.mpGestureName;
    const mpScore = analysis.mpGestureScore;
    const cm = analysis.customMatch;
    const mpConfThresh = Math.max(0.45, Math.min(0.92, minConfidence));
    const customConfThresh = Math.max(0.62, minConfidence + 0.08);

    // 1. Two-hand gesture: Two Open Palms
    if (
      analysis.handCount >= 2 &&
      mpName === 'Open_Palm' &&
      analysis.secondHandMpGesture === 'Open_Palm' &&
      mpScore >= mpConfThresh * 0.85
    ) {
      poseKey = 'two_open_palms';
      label = 'TWO OPEN PALMS';
      confidence = Math.min(mpScore, Math.max(0.7, analysis.secondHandMpScore));
      reason = `MP Dual Open_Palm (${(confidence * 100).toFixed(0)}%)`;
    } else if (cm.label.startsWith('custom:') && cm.confidence >= 0.89) {
      // 2. User-recorded custom ML pose
      poseKey = cm.label;
      label = cm.label.replace('custom:', '').toUpperCase();
      confidence = cm.confidence;
      reason = cm.reason;
    } else if (cm.label === 'pinch' && cm.confidence >= customConfThresh) {
      // 3. Dedicated Pinch (MediaPipe GestureRecognizer lacks Pinch)
      poseKey = 'pinch';
      label = 'PINCH';
      confidence = cm.confidence;
      reason = cm.reason;
    } else if (mpName !== 'None' && mpScore >= mpConfThresh) {
      // 4. MediaPipe GestureRecognizer primary + boost if geometric classifier agrees
      poseKey = mpName;
      label = mpName.replace('_', ' ').toUpperCase();
      const agrees = cm.label.toLowerCase() === mpName.toLowerCase();
      confidence = agrees ? Math.min(0.99, Math.max(mpScore, (mpScore + cm.confidence) * 0.52)) : mpScore;
      reason = agrees
        ? `MP:${mpName} (${(mpScore * 100).toFixed(0)}%) + Geom (${(cm.confidence * 100).toFixed(0)}%)`
        : `MP:${mpName} (${(mpScore * 100).toFixed(0)}%)`;
    } else if (cm.label !== 'unknown' && cm.confidence >= customConfThresh) {
      // 5. Geometric / Custom ML fallback when MediaPipe returns 'None' (e.g. tilted hand, left-hand variance)
      poseKey = cm.label;
      label = cm.label.replace('_', ' ').toUpperCase();
      confidence = cm.confidence;
      reason = `Geom:${cm.label} (${(cm.confidence * 100).toFixed(0)}%) [${cm.reason}]`;
    } else if (mpName !== 'None') {
      reason = `Held back: MP:${mpName} ${(mpScore * 100).toFixed(0)}% < ${(mpConfThresh * 100).toFixed(0)}%`;
    } else if (cm.label !== 'unknown') {
      reason = `Held back: Geom:${cm.label} ${(cm.confidence * 100).toFixed(0)}% < ${(customConfThresh * 100).toFixed(0)}%`;
    }

    // Temporal multi-frame debouncing: never trigger on 1 uncertain frame
    if (poseKey === this.candidatePose && poseKey !== 'None') {
      this.consecutiveFrames += 1;
    } else {
      this.candidatePose = poseKey;
      this.consecutiveFrames = poseKey === 'None' ? 0 : 1;
    }

    if (poseKey === 'None') {
      this.lastFiredPose = 'None';
      this.releaseFrames = 0;
    } else if (poseKey !== this.lastFiredPose) {
      this.releaseFrames += 1;
      if (this.releaseFrames >= 2) {
        this.lastFiredPose = 'None';
      }
    } else {
      this.releaseFrames = 0;
    }

    const mappedCommand = poseMap[poseKey] ?? 'none';
    const requiredFrames =
      mappedCommand === 'pause' || mappedCommand === 'toggle-gesture'
        ? this.debounceFrames + extraPauseHoldFrames
        : this.debounceFrames;
    let triggeredCommand: GameSemanticCommand | null = null;

    if (poseKey !== 'None') {
      if (this.consecutiveFrames < requiredFrames) {
        reason += ` • debouncing ${this.consecutiveFrames}/${requiredFrames}`;
      } else if (poseKey === this.lastFiredPose) {
        reason += ' • locked (release pose)';
      } else if (nowMs - this.lastFireTimeMs < this.cooldownMs) {
        reason += ` • cooldown ${Math.round(this.cooldownMs - (nowMs - this.lastFireTimeMs))}ms`;
      } else if (mappedCommand !== 'none') {
        this.lastFiredPose = poseKey;
        this.lastFireTimeMs = nowMs;
        triggeredCommand = mappedCommand;
        reason += ` -> FIRED ${mappedCommand.toUpperCase()}`;
      } else {
        reason += ' • recognized (no action mapped)';
      }
    }

    return {
      currentPose: { poseKey, label, confidence, command: mappedCommand, reason },
      triggeredCommand,
    };
  }
}

