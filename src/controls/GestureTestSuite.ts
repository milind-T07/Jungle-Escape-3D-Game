import { ControlMode } from '../game/GameState';
import { GestureFusionManager, MultiModalTelemetry } from './GestureFusionManager';
import { GameSemanticCommand } from './GestureSettingsManager';

export interface GestureTrialRecord {
  target: string;
  targetLabel: string;
  mode: ControlMode;
  condition: string;
  matched: boolean;
  detectedGesture: string;
  confidence: number;
  falseTriggers: number;
  latencyMs: number | null;
}

export class GestureTestSuite {
  private readonly fusion: GestureFusionManager;

  private readonly videoEl = document.getElementById('gtest-video') as HTMLVideoElement;
  private readonly canvasEl = document.getElementById('gtest-canvas') as HTMLCanvasElement;
  private readonly modeSelect = document.getElementById('gtest-mode-select') as HTMLSelectElement;
  private readonly targetSelect = document.getElementById('gtest-target-select') as HTMLSelectElement;
  private readonly scenarioInput = document.getElementById('gtest-scenario-label') as HTMLSelectElement;
  private readonly poseConfSlider = document.getElementById('gtest-pose-conf-slider') as HTMLInputElement;
  private readonly poseConfVal = document.getElementById('gtest-pose-conf-val')!;
  private readonly expectedStatusEl = document.getElementById('gtest-expected-status')!;
  private readonly statusText = document.getElementById('gtest-live-status')!;
  private readonly detectedText = document.getElementById('gtest-detected-cmd')!;
  private readonly reportBox = document.getElementById('gtest-report-box')!;
  private readonly startTrialBtn = document.getElementById('btn-gtest-run-trial') as HTMLButtonElement;
  private readonly batch20Btn = document.getElementById('btn-gtest-run-20x') as HTMLButtonElement;

  // Live Gesture Debugger DOM nodes
  private readonly dbgStatusEl = document.getElementById('dbg-tracking-status')!;
  private readonly dbgHandThreshEl = document.getElementById('dbg-hand-thresh')!;
  private readonly dbgGestureConfEl = document.getElementById('dbg-gesture-conf')!;
  private readonly dbgWhyReasonEl = document.getElementById('dbg-why-reason')!;
  private readonly whyLogEl = document.getElementById('gtest-why-log')!;

  private readonly fbarEls = {
    thumb: document.getElementById('fbar-thumb')!,
    index: document.getElementById('fbar-index')!,
    middle: document.getElementById('fbar-middle')!,
    ring: document.getElementById('fbar-ring')!,
    pinky: document.getElementById('fbar-pinky')!,
  };
  private readonly fvalEls = {
    thumb: document.getElementById('fval-thumb')!,
    index: document.getElementById('fval-index')!,
    middle: document.getElementById('fval-middle')!,
    ring: document.getElementById('fval-ring')!,
    pinky: document.getElementById('fval-pinky')!,
  };

  private readonly records: GestureTrialRecord[] = [];
  private trialActive = false;
  private trialTarget: GameSemanticCommand = 'left';
  private trialTargetLabel = 'LEFT';
  private trialStartMs = 0;
  private trialMatched = false;
  private trialDetected = 'NONE';
  private trialConfidence = 0;
  private trialLatencyMs: number | null = null;
  private trialFalseCount = 0;
  private trialTimer: number | null = null;

  private batchRemaining = 0;
  private batchTotal = 0;

  constructor(fusion: GestureFusionManager, onBack: () => void) {
    this.fusion = fusion;

    document.getElementById('btn-gtest-start-cam')!.addEventListener('click', () => {
      void this.startCamera();
    });

    document.getElementById('btn-gtest-calibrate')!.addEventListener('click', () => {
      const ok = this.fusion.recalibrateNeutral();
      this.statusText.textContent = ok ? 'Neutral pose calibrated ✓' : 'Neutral auto-sample armed';
    });

    document.getElementById('btn-gtest-clear-log')!.addEventListener('click', () => {
      this.fusion.clearDebugLog();
      this.whyLogEl.innerHTML = '';
    });

    this.modeSelect.addEventListener('change', () => {
      if (this.fusion.camera.isActive()) {
        void this.startCamera();
      }
    });

    this.targetSelect.addEventListener('change', () => {
      this.updateExpectedLabel('NO');
    });

    this.poseConfSlider.addEventListener('input', () => {
      const v = Number(this.poseConfSlider.value) / 100;
      this.poseConfVal.textContent = `${Math.round(v * 100)}%`;
      this.fusion.setHandPoseConfidence(v);
    });

    this.startTrialBtn.addEventListener('click', () => {
      this.batchRemaining = 0;
      this.batchTotal = 0;
      this.beginTrial(4000);
    });

    this.batch20Btn.addEventListener('click', () => {
      this.batchTotal = 20;
      this.batchRemaining = 20;
      this.beginTrial(2500);
    });

    document.getElementById('btn-gtest-reset-report')!.addEventListener('click', () => {
      this.cancelTrial();
      this.records.length = 0;
      this.renderReport();
    });

    document.getElementById('btn-gtest-back')!.addEventListener('click', () => {
      this.cancelTrial();
      this.fusion.stopCamera();
      onBack();
    });
  }

  async enter(defaultMode: ControlMode): Promise<void> {
    const validVision: ControlMode = this.fusion.isVisionMode(defaultMode) ? defaultMode : 'gesture';
    this.modeSelect.value = validVision;
    const pct = Math.round(this.fusion.settings.handPoseMinConfidence * 100);
    this.poseConfSlider.value = String(pct);
    this.poseConfVal.textContent = `${pct}%`;
    this.fusion.setDispatchEnabled(false);
    this.updateExpectedLabel('NO');
    this.renderReport();
    await this.startCamera();
  }

  private async startCamera(): Promise<void> {
    const mode = this.modeSelect.value as ControlMode;
    this.statusText.textContent = 'Loading MediaPipe models & camera...';
    const ok = await this.fusion.startCamera(mode, this.videoEl, this.canvasEl);
    this.statusText.textContent = ok ? `Active (${mode.toUpperCase()})` : 'Camera unavailable';
  }

  private parseTargetSelection(): { cmd: GameSemanticCommand; label: string } {
    const raw = this.targetSelect.value;
    const [cmd] = raw.split('|');
    const selectedText = this.targetSelect.options[this.targetSelect.selectedIndex]?.textContent ?? raw;
    return { cmd: cmd as GameSemanticCommand, label: selectedText };
  }

  private updateExpectedLabel(triggeredState: 'NO' | 'YES ✓'): void {
    const { cmd } = this.parseTargetSelection();
    this.expectedStatusEl.textContent = `Expected: ${cmd.toUpperCase()} • Triggered: ${triggeredState}`;
  }

  private beginTrial(durationMs: number): void {
    if (!this.fusion.camera.isActive()) {
      this.statusText.textContent = 'Start camera before running a test trial.';
      this.batchRemaining = 0;
      return;
    }

    if (this.trialTimer !== null) {
      clearTimeout(this.trialTimer);
      this.trialTimer = null;
    }

    const { cmd, label } = this.parseTargetSelection();
    this.trialTarget = cmd;
    this.trialTargetLabel = label;
    this.trialActive = true;
    this.trialStartMs = performance.now();
    this.trialMatched = false;
    this.trialDetected = 'NONE';
    this.trialConfidence = 0;
    this.trialLatencyMs = null;
    this.trialFalseCount = 0;

    this.startTrialBtn.disabled = true;
    this.batch20Btn.disabled = true;
    this.updateExpectedLabel('NO');

    const repInfo =
      this.batchTotal > 0 ? `[Rep ${this.batchTotal - this.batchRemaining + 1}/${this.batchTotal}] ` : '';
    const scenario = this.scenarioInput.value;
    this.statusText.textContent = `${repInfo}Perform "${label}" (${scenario}) (${(durationMs / 1000).toFixed(1)}s)...`;

    this.trialTimer = window.setTimeout(() => {
      this.finishTrial();
    }, durationMs);
  }

  handleLiveCommand(cmd: GameSemanticCommand, conf: number, source: string): void {
    const label = `${cmd.toUpperCase()} (${Math.round(conf * 100)}% via ${source})`;
    this.detectedText.textContent = label;
    if (!this.trialActive) return;

    this.trialDetected = label;
    this.trialConfidence = Math.max(this.trialConfidence, conf);

    if (cmd === this.trialTarget) {
      if (!this.trialMatched) {
        this.trialMatched = true;
        this.trialLatencyMs = Math.round(performance.now() - this.trialStartMs);
        this.updateExpectedLabel('YES ✓');
      }
    } else if (cmd !== 'toggle-gesture') {
      this.trialFalseCount += 1;
    }
  }

  updateTelemetry(t: MultiModalTelemetry): void {
    this.dbgStatusEl.textContent = t.trackingStatus;
    this.dbgHandThreshEl.textContent = `${t.handedness} • ${t.thresholdSummary}`;
    this.dbgGestureConfEl.textContent = `${t.recognizedGesture} (${Math.round(t.confidence * 100)}%)`;
    this.dbgWhyReasonEl.textContent = t.debugReason;

    if (!this.trialActive || this.trialMatched) {
      this.detectedText.textContent = `${t.recognizedGesture} (${Math.round(t.confidence * 100)}%)`;
    }

    const fm = t.fingerMetrics;
    const vals = {
      thumb: fm ? Math.round(fm.thumbExtended * 100) : 0,
      index: fm ? Math.round(fm.indexExtended * 100) : 0,
      middle: fm ? Math.round(fm.middleExtended * 100) : 0,
      ring: fm ? Math.round(fm.ringExtended * 100) : 0,
      pinky: fm ? Math.round(fm.pinkyExtended * 100) : 0,
    };

    for (const k of ['thumb', 'index', 'middle', 'ring', 'pinky'] as const) {
      this.fbarEls[k].style.width = `${vals[k]}%`;
      this.fvalEls[k].textContent = `${vals[k]}%`;
    }

    if (t.debugLog.length > 0) {
      this.whyLogEl.innerHTML = t.debugLog
        .slice(0, 10)
        .map(
          (entry) =>
            `<li class="${entry.triggered ? 'ok' : 'hold'}">[${entry.timeStr}] <strong>${entry.source}:${
              entry.gesture
            }</strong> (${Math.round(entry.confidence * 100)}%) — ${entry.reason}</li>`
        )
        .join('');
    }
  }

  private finishTrial(): void {
    this.trialActive = false;
    this.records.push({
      target: this.trialTarget,
      targetLabel: this.trialTargetLabel,
      mode: this.modeSelect.value as ControlMode,
      condition: this.scenarioInput.value,
      matched: this.trialMatched,
      detectedGesture: this.trialDetected,
      confidence: this.trialConfidence,
      falseTriggers: this.trialFalseCount,
      latencyMs: this.trialLatencyMs,
    });
    this.renderReport();

    if (this.batchRemaining > 1) {
      this.batchRemaining -= 1;
      this.beginTrial(2500);
      return;
    }

    this.batchRemaining = 0;
    this.batchTotal = 0;
    this.startTrialBtn.disabled = false;
    this.batch20Btn.disabled = false;
    this.statusText.textContent = this.trialMatched
      ? `Trial PASSED ✓ (${this.trialLatencyMs} ms, ${this.trialFalseCount} false triggers)`
      : `Trial MISSED (${this.trialFalseCount} false triggers)`;
  }

  private cancelTrial(): void {
    this.trialActive = false;
    this.batchRemaining = 0;
    this.batchTotal = 0;
    this.startTrialBtn.disabled = false;
    this.batch20Btn.disabled = false;
    if (this.trialTimer !== null) {
      clearTimeout(this.trialTimer);
      this.trialTimer = null;
    }
  }

  private renderReport(): void {
    if (this.records.length === 0) {
      this.reportBox.innerHTML =
        '<p class="muted-text">No trials recorded yet. Pick one of the 10 gestures and click Run 4s Live Trial or Run 20x Sequence to measure real accuracy.</p>';
      return;
    }

    const total = this.records.length;
    const hits = this.records.filter((r) => r.matched).length;
    const totalFalse = this.records.reduce((acc, r) => acc + r.falseTriggers, 0);
    const latencies = this.records.map((r) => r.latencyMs).filter((v): v is number => v !== null);
    const avgLatency =
      latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
    const pct = ((hits / total) * 100).toFixed(1);

    const rows = this.records
      .slice(-6)
      .reverse()
      .map(
        (r) =>
          `<li><strong>${r.target.toUpperCase()}</strong> [${r.mode}] (${r.condition}) — ${
            r.matched ? `PASS (${r.latencyMs}ms)` : 'MISS'
          } • Conf: ${Math.round(r.confidence * 100)}% • False triggers: ${r.falseTriggers}</li>`
      )
      .join('');

    this.reportBox.innerHTML = `
      <div class="gtest-summary-row">
        <span>Trials: <strong>${hits}/${total}</strong></span>
        <span>Measured Accuracy: <strong>${pct}%</strong></span>
        <span>False Triggers: <strong>${totalFalse}</strong></span>
        <span>Avg Latency: <strong>${avgLatency !== null ? `${avgLatency} ms` : 'N/A'}</strong></span>
      </div>
      <ul class="gtest-log-list">${rows}</ul>
    `;
  }
}
