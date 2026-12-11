import { ControlMode, HeadSensitivityPreset } from '../game/GameState';
import { GestureFusionManager, MultiModalTelemetry } from './GestureFusionManager';
import { HEAD_SENSITIVITY_PRESETS } from './HeadGestureControls';

export interface CalibrationConfig {
  mode: ControlMode;
  fingerThreshold: number;
  fingerCooldownMs: number;
  headPreset: HeadSensitivityPreset;
  headThresholdDeg: number;
  headCooldownMs: number;
  previouslyCalibrated: boolean;
}

export class GestureCalibration {
  private readonly fusion: GestureFusionManager;

  private readonly calTitle = document.getElementById('cal-title')!;
  private readonly calSubtitle = document.getElementById('cal-subtitle')!;
  private readonly calVideo = document.getElementById('cal-video') as HTMLVideoElement;
  private readonly calCanvas = document.getElementById('cal-canvas') as HTMLCanvasElement;
  private readonly trackingBadge = document.getElementById('cal-tracking-badge')!;
  private readonly trackingText = document.getElementById('cal-tracking-text')!;
  private readonly permBadge = document.getElementById('cal-perm-status')!;
  private readonly confidenceReadout = document.getElementById('cal-confidence-readout')!;
  private readonly detectedBadge = document.getElementById('cal-detected-gesture')!;
  private readonly posLabel = document.getElementById('cal-pos-label')!;
  private readonly posReadout = document.getElementById('cal-pos-readout')!;
  private readonly rangeReadout = document.getElementById('cal-range-readout')!;
  private readonly lowLightHintEl = document.getElementById('cal-lowlight-hint')!;
  private readonly errorBox = document.getElementById('cal-error-box')!;
  private readonly errorMsg = document.getElementById('cal-error-msg')!;
  private readonly startCamBtn = document.getElementById('btn-cal-start-cam') as HTMLButtonElement;
  private readonly stopCamBtn = document.getElementById('btn-cal-stop-cam') as HTMLButtonElement;
  private readonly calibrateBtn = document.getElementById('btn-cal-recalibrate') as HTMLButtonElement;
  private readonly savePoseBtn = document.getElementById('btn-cal-save-pose') as HTMLButtonElement;
  private readonly confirmStatusEl = document.getElementById('cal-confirm-status')!;

  private readonly presetSelect = document.getElementById('cal-preset-select') as HTMLSelectElement;
  private readonly thresholdSlider = document.getElementById('cal-threshold-slider') as HTMLInputElement;
  private readonly thresholdVal = document.getElementById('cal-threshold-val')!;
  private readonly cooldownSlider = document.getElementById('cal-cooldown-slider') as HTMLInputElement;
  private readonly cooldownVal = document.getElementById('cal-cooldown-val')!;

  private readonly testElements: Record<'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE', HTMLElement>;
  private readonly verifiedTests = new Set<'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE'>();
  private neutralRecorded = false;
  private activeMode: ControlMode = 'combined';

  constructor(
    fusion: GestureFusionManager,
    onFingerConfigChange: (threshold: number, cooldownMs: number) => void,
    onHeadConfigChange: (preset: HeadSensitivityPreset, thresholdDeg: number, cooldownMs: number) => void,
    onCalibrated: () => void,
    onFallbackKeyboard: () => void,
    onStartGame: () => void,
    onBack: () => void
  ) {
    this.fusion = fusion;

    this.testElements = {
      LEFT: document.getElementById('test-left')!,
      RIGHT: document.getElementById('test-right')!,
      JUMP: document.getElementById('test-jump')!,
      SLIDE: document.getElementById('test-slide')!,
    };

    this.startCamBtn.addEventListener('click', () => void this.activateCamera());
    this.stopCamBtn.addEventListener('click', () => {
      this.fusion.stopCamera();
      this.updateCameraButtons();
    });

    this.calibrateBtn.addEventListener('click', () => {
      const ok = this.fusion.recalibrateNeutral();
      this.fusion.setLearningRange(true);
      this.neutralRecorded = ok;
      this.resetTests();
      onCalibrated();
      this.updateConfirmBanner();
    });

    document.getElementById('btn-cal-reset')!.addEventListener('click', () => {
      this.neutralRecorded = false;
      this.resetTests();
      this.fusion.recalibrateNeutral();
      this.updateConfirmBanner();
    });

    this.savePoseBtn.addEventListener('click', () => {
      const saved = this.fusion.registerCustomHandPose('custom_shield');
      this.confirmStatusEl.textContent = saved
        ? 'Custom Hand Pose captured for ML classifier ✓'
        : 'Show your hand to save a custom pose';
    });

    document.getElementById('btn-cal-retry-cam')!.addEventListener('click', () => void this.activateCamera());
    document.getElementById('btn-cal-fallback-kb')!.addEventListener('click', () => {
      this.fusion.setLearningRange(false);
      this.fusion.stopCamera();
      onFallbackKeyboard();
    });

    this.presetSelect.addEventListener('change', () => {
      const preset = this.presetSelect.value as HeadSensitivityPreset;
      if (preset !== 'custom') {
        if (this.activeMode === 'gesture') {
          const map = { high: 19, medium: 25, low: 36 };
          this.thresholdSlider.value = String(map[preset]);
        } else if (this.activeMode === 'hand-pose') {
          const map = { high: 52, medium: 62, low: 76 };
          this.thresholdSlider.value = String(map[preset]);
        } else {
          this.thresholdSlider.value = String(HEAD_SENSITIVITY_PRESETS[preset]);
        }
      }
      this.applySliders(preset, onFingerConfigChange, onHeadConfigChange);
    });

    this.thresholdSlider.addEventListener('input', () => {
      this.presetSelect.value = 'custom';
      this.applySliders('custom', onFingerConfigChange, onHeadConfigChange);
    });

    this.cooldownSlider.addEventListener('input', () => {
      this.applySliders(this.presetSelect.value as HeadSensitivityPreset, onFingerConfigChange, onHeadConfigChange);
    });

    document.getElementById('btn-cal-start')!.addEventListener('click', () => {
      this.fusion.setLearningRange(false);
      onStartGame();
    });

    document.getElementById('btn-cal-back')!.addEventListener('click', () => {
      this.fusion.setLearningRange(false);
      this.fusion.stopCamera();
      onBack();
    });
  }

  private applySliders(
    preset: HeadSensitivityPreset,
    onFingerConfigChange: (threshold: number, cooldownMs: number) => void,
    onHeadConfigChange: (preset: HeadSensitivityPreset, thresholdDeg: number, cooldownMs: number) => void
  ): void {
    const cd = Number(this.cooldownSlider.value);
    this.cooldownVal.textContent = `${cd} ms`;

    if (this.activeMode === 'gesture') {
      const thresh = Number(this.thresholdSlider.value) / 100;
      this.thresholdVal.textContent = thresh.toFixed(2);
      this.fusion.setFingerConfig(thresh, cd);
      onFingerConfigChange(thresh, cd);
    } else if (this.activeMode === 'hand-pose') {
      const conf = Number(this.thresholdSlider.value) / 100;
      this.thresholdVal.textContent = `${Math.round(conf * 100)}%`;
      this.fusion.setHandPoseConfidence(conf);
    } else {
      const deg = Number(this.thresholdSlider.value);
      this.thresholdVal.textContent = `${deg}°`;
      this.fusion.setHeadSensitivity(preset, deg, cd);
      this.fusion.setFingerConfig(0.25, cd);
      onHeadConfigChange(preset, deg, cd);
    }
  }

  async enter(cfg: CalibrationConfig): Promise<void> {
    this.activeMode = cfg.mode;
    this.fusion.setDispatchEnabled(false);
    this.fusion.stopCamera();
    this.fusion.setLearningRange(true);

    const leftLbl = document.getElementById('test-left-label')!;
    const rightLbl = document.getElementById('test-right-label')!;
    const jumpLbl = document.getElementById('test-jump-label')!;
    const slideLbl = document.getElementById('test-slide-label')!;

    if (cfg.mode === 'head') {
      this.calTitle.textContent = 'FACE / HEAD CALIBRATION';
      this.calSubtitle.textContent = 'Look straight at camera, calibrate neutral, and test Left, Right, Up, Down.';
      this.posLabel.textContent = 'Head Angle (Yaw, Pitch)';
      this.thresholdSlider.min = '6';
      this.thresholdSlider.max = '26';
      this.thresholdSlider.value = String(cfg.headThresholdDeg);
      this.thresholdVal.textContent = `${cfg.headThresholdDeg}°`;
      this.presetSelect.value = cfg.headPreset;
      this.cooldownSlider.value = String(cfg.headCooldownMs);
      this.cooldownVal.textContent = `${cfg.headCooldownMs} ms`;
      leftLbl.textContent = 'Head Left';
      rightLbl.textContent = 'Head Right';
      jumpLbl.textContent = 'Head Up (Jump)';
      slideLbl.textContent = 'Head Down (Slide)';
    } else if (cfg.mode === 'gesture') {
      this.calTitle.textContent = 'INDEX FINGER CALIBRATION';
      this.calSubtitle.textContent = 'Keep wrist relaxed. Move only your index finger Left, Right, Up, Down.';
      this.posLabel.textContent = 'Finger Offset (Palm-Rel)';
      this.thresholdSlider.min = '14';
      this.thresholdSlider.max = '55';
      this.thresholdSlider.value = String(Math.round(cfg.fingerThreshold * 100));
      this.thresholdVal.textContent = cfg.fingerThreshold.toFixed(2);
      this.presetSelect.value = 'medium';
      this.cooldownSlider.value = String(cfg.fingerCooldownMs);
      this.cooldownVal.textContent = `${cfg.fingerCooldownMs} ms`;
      leftLbl.textContent = 'Index Left';
      rightLbl.textContent = 'Index Right';
      jumpLbl.textContent = 'Index Up (Jump)';
      slideLbl.textContent = 'Index Down (Slide)';
    } else if (cfg.mode === 'hand-pose') {
      this.calTitle.textContent = 'HAND GESTURE CALIBRATION';
      this.calSubtitle.textContent = 'Show Open Palm, Closed Fist, Thumbs Up/Down, Victory, Pointing, or Pinch.';
      this.posLabel.textContent = 'Hand Offset';
      this.thresholdSlider.min = '45';
      this.thresholdSlider.max = '90';
      const confPct = Math.round(this.fusion.settings.handPoseMinConfidence * 100);
      this.thresholdSlider.value = String(confPct);
      this.thresholdVal.textContent = `${confPct}%`;
      this.cooldownSlider.value = String(this.fusion.settings.handPoseCooldownMs);
      this.cooldownVal.textContent = `${this.fusion.settings.handPoseCooldownMs} ms`;
      leftLbl.textContent = 'Open Palm / Pinch';
      rightLbl.textContent = 'Thumbs Up';
      jumpLbl.textContent = 'Victory Sign';
      slideLbl.textContent = 'Thumbs Down';
    } else if (cfg.mode === 'body') {
      this.calTitle.textContent = 'BODY GESTURE CALIBRATION';
      this.calSubtitle.textContent = 'Stand in view: Lean Left/Right, Raise Arms, or Lean Forward/Back.';
      this.posLabel.textContent = 'Body Lean';
      leftLbl.textContent = 'Lean Left';
      rightLbl.textContent = 'Lean Right';
      jumpLbl.textContent = 'Raise Both Arms (Jump)';
      slideLbl.textContent = 'Lean Back / Crouch (Slide)';
    } else {
      this.calTitle.textContent = 'COMBINED MULTI-MODAL CALIBRATION';
      this.calSubtitle.textContent = 'Finger L/R = Lanes • Head Up/Down = Jump/Slide • Open Palm = Pause • Thumbs Up = Power-Up.';
      this.posLabel.textContent = 'Head Pitch • Finger X';
      this.thresholdSlider.min = '6';
      this.thresholdSlider.max = '26';
      this.thresholdSlider.value = String(cfg.headThresholdDeg);
      this.thresholdVal.textContent = `${cfg.headThresholdDeg}°`;
      this.presetSelect.value = cfg.headPreset;
      this.cooldownSlider.value = String(cfg.headCooldownMs);
      this.cooldownVal.textContent = `${cfg.headCooldownMs} ms`;
      leftLbl.textContent = 'Finger Left';
      rightLbl.textContent = 'Finger Right';
      jumpLbl.textContent = 'Head Up (Jump)';
      slideLbl.textContent = 'Head Down (Slide)';
    }

    this.fusion.setHeadSensitivity(cfg.headPreset, cfg.headThresholdDeg, cfg.headCooldownMs);
    this.fusion.setFingerConfig(cfg.fingerThreshold, cfg.fingerCooldownMs);
    this.neutralRecorded = cfg.previouslyCalibrated;
    this.resetTests();
    this.updateConfirmBanner();
    await this.activateCamera();
  }

  private resetTests(): void {
    this.verifiedTests.clear();
    for (const el of Object.values(this.testElements)) {
      el.classList.remove('passed');
      const status = el.querySelector('.test-status');
      if (status) status.textContent = 'TEST';
    }
  }

  private async activateCamera(): Promise<void> {
    this.errorBox.classList.add('hidden');
    this.trackingText.textContent = 'Loading MediaPipe AI & Webcam...';
    const ok = await this.fusion.startCamera(this.activeMode, this.calVideo, this.calCanvas);
    if (!ok) {
      this.trackingBadge.classList.remove('online');
      this.trackingText.textContent = 'Camera Unavailable';
    }
    this.updateCameraButtons();
  }

  private updateCameraButtons(): void {
    const active = this.fusion.camera.isActive();
    this.startCamBtn.disabled = active;
    this.stopCamBtn.disabled = !active;
  }

  private updateConfirmBanner(): void {
    const count = this.verifiedTests.size;
    if (this.neutralRecorded && count >= 4) {
      this.confirmStatusEl.textContent = 'CALIBRATED ✓ Ready to Sprint!';
      this.confirmStatusEl.classList.add('ready');
    } else if (this.neutralRecorded) {
      this.confirmStatusEl.textContent = `Neutral Recorded • Test Directions (${count}/4)`;
      this.confirmStatusEl.classList.remove('ready');
    } else {
      this.confirmStatusEl.textContent = `Look straight / hold hand still & click Calibrate Neutral (${count}/4)`;
      this.confirmStatusEl.classList.remove('ready');
    }
  }

  updateTelemetry(t: MultiModalTelemetry): void {
    this.updateCameraButtons();
    this.calibrateBtn.disabled = !(t.hasHand || t.hasFace || t.hasBody);
    this.permBadge.textContent = `CAMERA: ${t.permissionStatus.toUpperCase()}`;
    this.confidenceReadout.textContent = `${Math.round(t.confidence * 100)}%`;

    if (t.error) {
      this.errorMsg.textContent = t.error;
      this.errorBox.classList.remove('hidden');
    } else {
      this.errorBox.classList.add('hidden');
    }

    const ok = t.cameraActive && (t.hasHand || t.hasFace || t.hasBody);
    this.trackingBadge.classList.toggle('online', ok);
    this.trackingText.textContent = t.trackingStatus;
    this.lowLightHintEl.classList.toggle('hidden', !t.cameraActive || ok);

    this.detectedBadge.textContent = t.recognizedGesture;
    this.rangeReadout.textContent = t.rangeSummary;

    if (t.mode === 'head') {
      this.posReadout.textContent = `${t.headDeltaYaw.toFixed(1)}°, ${t.headDeltaPitch.toFixed(1)}°`;
    } else if (t.mode === 'body') {
      this.posReadout.textContent = `${t.bodyLean.toFixed(2)}`;
    } else if (t.mode === 'combined') {
      this.posReadout.textContent = `${t.headDeltaPitch.toFixed(1)}° • ${t.fingerRelX.toFixed(2)}`;
    } else {
      this.posReadout.textContent = `${t.fingerRelX.toFixed(2)}, ${t.fingerRelY.toFixed(2)}`;
    }

    for (const dir of ['LEFT', 'RIGHT', 'JUMP', 'SLIDE'] as const) {
      if (t.recognizedGesture.includes(dir)) {
        this.markGestureTested(dir);
      }
    }
  }

  private markGestureTested(gesture: 'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE'): void {
    if (!this.verifiedTests.has(gesture)) {
      this.verifiedTests.add(gesture);
      const el = this.testElements[gesture];
      el.classList.add('passed');
      const status = el.querySelector('.test-status');
      if (status) status.textContent = 'PASSED ✓';
      this.updateConfirmBanner();
    }
  }
}
