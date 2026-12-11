import { DetectedGesture, HandGestureControls, HandTrackingTelemetry } from './HandGestureControls';

export class GestureCalibration {
  private readonly handControls: HandGestureControls;
  private readonly calVideo = document.getElementById('cal-video') as HTMLVideoElement;
  private readonly calCanvas = document.getElementById('cal-canvas') as HTMLCanvasElement;
  private readonly trackingBadge = document.getElementById('cal-tracking-badge')!;
  private readonly trackingText = document.getElementById('cal-tracking-text')!;
  private readonly permBadge = document.getElementById('cal-perm-status')!;
  private readonly detectedBadge = document.getElementById('cal-detected-gesture')!;
  private readonly posReadout = document.getElementById('cal-pos-readout')!;
  private readonly rangeReadout = document.getElementById('cal-range-readout')!;
  private readonly lowLightHintEl = document.getElementById('cal-lowlight-hint')!;
  private readonly errorBox = document.getElementById('cal-error-box')!;
  private readonly errorMsg = document.getElementById('cal-error-msg')!;
  private readonly startCamBtn = document.getElementById('btn-cal-start-cam') as HTMLButtonElement;
  private readonly stopCamBtn = document.getElementById('btn-cal-stop-cam') as HTMLButtonElement;
  private readonly calibrateBtn = document.getElementById('btn-cal-recalibrate') as HTMLButtonElement;
  private readonly confirmStatusEl = document.getElementById('cal-confirm-status')!;

  private readonly thresholdSlider = document.getElementById('cal-threshold-slider') as HTMLInputElement;
  private readonly thresholdVal = document.getElementById('cal-threshold-val')!;
  private readonly cooldownSlider = document.getElementById('cal-cooldown-slider') as HTMLInputElement;
  private readonly cooldownVal = document.getElementById('cal-cooldown-val')!;

  private readonly testElements: Record<'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE', HTMLElement>;
  private readonly verifiedTests = new Set<'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE'>();
  private neutralRecorded = false;

  constructor(
    handControls: HandGestureControls,
    initialThreshold: number,
    initialCooldownMs: number,
    onConfigChange: (threshold: number, cooldownMs: number) => void,
    onCalibrated: () => void,
    onFallbackKeyboard: () => void,
    onStartGame: () => void,
    onBack: () => void
  ) {
    this.handControls = handControls;
    const clampedInit = Math.max(0.14, Math.min(0.55, initialThreshold < 0.12 ? 0.28 : initialThreshold));
    this.thresholdSlider.value = String(Math.round(clampedInit * 100));
    this.thresholdVal.textContent = clampedInit.toFixed(2);
    this.cooldownSlider.value = String(initialCooldownMs);
    this.cooldownVal.textContent = `${initialCooldownMs} ms`;

    this.testElements = {
      LEFT: document.getElementById('test-left')!,
      RIGHT: document.getElementById('test-right')!,
      JUMP: document.getElementById('test-jump')!,
      SLIDE: document.getElementById('test-slide')!,
    };

    this.startCamBtn.addEventListener('click', () => {
      void this.activateCamera();
    });

    this.stopCamBtn.addEventListener('click', () => {
      this.handControls.stopCamera();
      this.updateCameraButtons();
    });

    this.calibrateBtn.addEventListener('click', () => {
      const ok = this.handControls.recalibrateNeutral();
      this.handControls.setLearningRange(true);
      this.neutralRecorded = ok;
      this.resetTests();
      onCalibrated();
      this.updateConfirmBanner();
    });

    document.getElementById('btn-cal-retry-cam')!.addEventListener('click', () => {
      void this.activateCamera();
    });

    document.getElementById('btn-cal-fallback-kb')!.addEventListener('click', () => {
      this.handControls.setLearningRange(false);
      this.handControls.stopCamera();
      onFallbackKeyboard();
    });

    const pushConfig = () => {
      const thresh = Number(this.thresholdSlider.value) / 100;
      const cd = Number(this.cooldownSlider.value);
      this.thresholdVal.textContent = thresh.toFixed(2);
      this.cooldownVal.textContent = `${cd} ms`;
      this.handControls.setConfig(thresh, cd);
      onConfigChange(thresh, cd);
    };

    this.thresholdSlider.addEventListener('input', pushConfig);
    this.cooldownSlider.addEventListener('input', pushConfig);

    document.getElementById('btn-cal-start')!.addEventListener('click', () => {
      this.handControls.setLearningRange(false);
      onStartGame();
    });

    document.getElementById('btn-cal-back')!.addEventListener('click', () => {
      this.handControls.setLearningRange(false);
      this.handControls.stopCamera();
      onBack();
    });
  }

  async enter(threshold: number, cooldownMs: number, previouslyCalibrated: boolean): Promise<void> {
    const clamped = Math.max(0.14, Math.min(0.55, threshold < 0.12 ? 0.28 : threshold));
    this.thresholdSlider.value = String(Math.round(clamped * 100));
    this.thresholdVal.textContent = clamped.toFixed(2);
    this.cooldownSlider.value = String(cooldownMs);
    this.cooldownVal.textContent = `${cooldownMs} ms`;

    this.handControls.setConfig(clamped, cooldownMs);
    this.handControls.setGameplayDispatchEnabled(false);
    this.handControls.setLearningRange(true);
    this.neutralRecorded = previouslyCalibrated;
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
    this.trackingText.textContent = 'Starting Webcam & MediaPipe AI...';
    const ok = await this.handControls.startCamera(this.calVideo, this.calCanvas);
    if (!ok) {
      this.trackingBadge.classList.remove('online');
      this.trackingText.textContent = 'Camera Unavailable';
    }
    this.updateCameraButtons();
  }

  private updateCameraButtons(): void {
    const active = this.handControls.isCameraActive();
    this.startCamBtn.disabled = active;
    this.stopCamBtn.disabled = !active;
  }

  private updateConfirmBanner(): void {
    const count = this.verifiedTests.size;
    if (this.neutralRecorded && count >= 4) {
      this.confirmStatusEl.textContent = 'FINGER CALIBRATED ✓ Ready to Sprint!';
      this.confirmStatusEl.classList.add('ready');
    } else if (this.neutralRecorded) {
      this.confirmStatusEl.textContent = `Neutral Finger Set • Test Gestures (${count}/4)`;
      this.confirmStatusEl.classList.remove('ready');
    } else {
      this.confirmStatusEl.textContent = `Hold hand still & click Calibrate Neutral (${count}/4)`;
      this.confirmStatusEl.classList.remove('ready');
    }
  }

  updateTelemetry(t: HandTrackingTelemetry): void {
    this.updateCameraButtons();
    this.calibrateBtn.disabled = !(t.hasHand && t.indexClear);

    const permMap: Record<string, string> = {
      prompt: 'PERMISSION: PROMPT',
      granted: 'PERMISSION: GRANTED',
      active: 'CAMERA: ACTIVE',
      stopped: 'CAMERA: STOPPED',
      denied: 'PERMISSION: DENIED',
      unavailable: 'CAMERA: UNAVAILABLE',
    };
    this.permBadge.textContent = permMap[t.permissionStatus] ?? 'CAMERA: IDLE';

    if (t.error) {
      this.errorMsg.textContent = t.error;
      this.errorBox.classList.remove('hidden');
    } else {
      this.errorBox.classList.add('hidden');
    }

    if (!t.cameraActive) {
      this.trackingBadge.classList.remove('online');
      this.trackingText.textContent = 'Camera Stopped';
    } else if (t.hasHand && t.indexClear) {
      this.trackingBadge.classList.add('online');
      this.trackingText.textContent = `Index Tracked (${Math.round(t.confidence * 100)}%)`;
    } else if (t.hasHand) {
      this.trackingBadge.classList.remove('online');
      this.trackingText.textContent = 'Index Finger Obscured';
    } else {
      this.trackingBadge.classList.remove('online');
      this.trackingText.textContent = 'Show Index Finger to Camera';
    }

    this.lowLightHintEl.classList.toggle('hidden', !t.lowLightHint || !t.cameraActive);
    this.detectedBadge.textContent = t.gesture;
    this.posReadout.textContent = `${t.relX.toFixed(2)}, ${t.relY.toFixed(2)}`;

    const r = t.rangeStats;
    this.rangeReadout.textContent = r.learned
      ? `L:${r.leftSpan.toFixed(2)} R:${r.rightSpan.toFixed(2)} U:${r.upSpan.toFixed(2)} D:${r.downSpan.toFixed(2)} ✓`
      : `L:${r.leftSpan.toFixed(2)} R:${r.rightSpan.toFixed(2)} U:${r.upSpan.toFixed(2)} D:${r.downSpan.toFixed(2)}`;

    this.markGestureTested(t.gesture);
  }

  private markGestureTested(gesture: DetectedGesture): void {
    if (gesture === 'LEFT' || gesture === 'RIGHT' || gesture === 'JUMP' || gesture === 'SLIDE') {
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
}
