import { HandTrackingTelemetry } from '../controls/HandGestureControls';
import { ActivePowerUpState, ControlMode, GamePhase, PowerUpType, RunStats } from '../game/GameState';

export interface GameHUDCallbacks {
  onPause: () => void;
  onToggleSound: () => void;
  onToggleCornerCamera: () => void;
  onStartFromReady: () => void;
}

const POWERUP_LABELS: Record<PowerUpType, string> = {
  magnet: '🧲 MAGNET',
  shield: '🛡️ SHIELD',
  boost: '⚡ BOOST',
  'double-coins': '🪙 2x COINS',
  multiplier: '✨ 2x SCORE',
  revive: '☥ REVIVE',
};

export class GameHUD {
  private readonly root = document.getElementById('game-hud')!;
  private readonly scoreEl = document.getElementById('hud-score')!;
  private readonly distanceEl = document.getElementById('hud-distance')!;
  private readonly coinsEl = document.getElementById('hud-coins-num')!;
  private readonly speedEl = document.getElementById('hud-speed')!;
  private readonly difficultyEl = document.getElementById('hud-difficulty')!;
  private readonly biomeBadge = document.getElementById('hud-biome-badge')!;
  private readonly powerupsList = document.getElementById('hud-powerups-list')!;
  private readonly dailyBanner = document.getElementById('hud-daily-banner')!;
  private readonly controlIconEl = document.getElementById('hud-control-icon')!;
  private readonly controlTextEl = document.getElementById('hud-control-text')!;
  private readonly webcamStatusPill = document.getElementById('hud-webcam-status')!;
  private readonly webcamStatusText = document.getElementById('hud-webcam-status-text')!;
  private readonly muteBtn = document.getElementById('hud-mute-btn') as HTMLButtonElement;
  private readonly readyBanner = document.getElementById('hud-ready-banner')!;
  private readonly readyHint = document.getElementById('hud-ready-hint')!;
  private readonly mouseBar = document.getElementById('mouse-controls-bar')!;

  private readonly cornerWidget = document.getElementById('webcam-corner-widget')!;
  private readonly cornerDot = document.getElementById('corner-cam-dot')!;
  private readonly cornerLabel = document.getElementById('corner-cam-label')!;
  private readonly cornerToggleBtn = document.getElementById('corner-cam-toggle') as HTMLButtonElement;
  private readonly cornerGesturePill = document.getElementById('corner-gesture-pill')!;

  readonly cornerVideo = document.getElementById('webcam-video') as HTMLVideoElement;
  readonly cornerCanvas = document.getElementById('webcam-overlay') as HTMLCanvasElement;

  private displayedScore = 0;

  constructor(callbacks: GameHUDCallbacks) {
    document.getElementById('hud-pause-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPause();
    });
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleSound();
    });
    this.cornerToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleCornerCamera();
    });
    this.readyBanner.addEventListener('click', () => {
      callbacks.onStartFromReady();
    });
  }

  resetDisplay(): void {
    this.displayedScore = 0;
    this.powerupsList.innerHTML = '';
  }

  updateVisibility(phase: GamePhase, mode: ControlMode): void {
    const showHud = phase === 'ready' || phase === 'playing' || phase === 'paused';
    this.root.classList.toggle('hidden', !showHud);
    this.readyBanner.classList.toggle('hidden', phase !== 'ready');

    if (phase === 'ready') {
      this.readyHint.textContent =
        mode === 'gesture'
          ? 'Hold Index Finger Neutral or Press Enter to Sprint'
          : mode === 'mouse'
            ? 'Click Anywhere or Press Enter to Sprint'
            : 'Press Enter, Space, or Click to Sprint';
    }

    this.mouseBar.classList.toggle('hidden', !(mode === 'mouse' && phase === 'playing'));

    const showCornerCam = mode === 'gesture' && (phase === 'ready' || phase === 'playing' || phase === 'paused');
    this.cornerWidget.classList.toggle('hidden', !showCornerCam);
    this.webcamStatusPill.classList.toggle('hidden', mode !== 'gesture');

    if (mode === 'keyboard') {
      this.controlIconEl.textContent = '⌨';
      this.controlTextEl.textContent = 'KEYBOARD';
    } else if (mode === 'mouse') {
      this.controlIconEl.textContent = '🖱';
      this.controlTextEl.textContent = 'MOUSE';
    } else {
      this.controlIconEl.textContent = '☝';
      this.controlTextEl.textContent = 'FINGER AI';
    }
  }

  updateStats(stats: RunStats, powerUps: ActivePowerUpState[]): void {
    // Smoothly animate numeric score counter
    this.displayedScore += (stats.score - this.displayedScore) * 0.35;
    if (Math.abs(stats.score - this.displayedScore) < 1.5) {
      this.displayedScore = stats.score;
    }

    this.scoreEl.textContent = Math.floor(this.displayedScore).toLocaleString();
    this.distanceEl.textContent = `${stats.distance.toLocaleString()} m`;
    this.coinsEl.textContent = stats.coins.toString();
    this.speedEl.textContent = `${stats.speedMetersPerSec.toFixed(1)} m/s`;
    this.difficultyEl.textContent = `T${stats.difficultyTier} • ${stats.difficultyName}`;
    this.biomeBadge.textContent = stats.currentBiome.replace(/-/g, ' ').toUpperCase();

    if (stats.dailyProgressText) {
      this.dailyBanner.classList.remove('hidden');
      this.dailyBanner.textContent = stats.dailyProgressText;
    } else {
      this.dailyBanner.classList.add('hidden');
    }

    // Active power-ups HUD
    if (powerUps.length === 0) {
      if (this.powerupsList.childElementCount > 0) this.powerupsList.innerHTML = '';
    } else {
      this.powerupsList.innerHTML = powerUps
        .map((p) => {
          const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
          return `
            <div class="powerup-hud-pill">
              <div>${POWERUP_LABELS[p.type]} (${p.remaining.toFixed(1)}s)</div>
              <div class="powerup-bar-track">
                <div class="powerup-bar-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  updateMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  updateWebcamTelemetry(t: HandTrackingTelemetry): void {
    this.cornerToggleBtn.textContent = t.cameraActive ? 'STOP CAM' : 'START CAM';

    if (!t.cameraActive) {
      this.cornerDot.classList.remove('online');
      this.webcamStatusPill.classList.remove('online');
      this.cornerLabel.textContent = 'CAM OFF';
      this.webcamStatusText.textContent = 'CAM OFF';
      this.cornerGesturePill.textContent = 'STOPPED';
      return;
    }

    if (t.hasHand && t.indexClear) {
      this.cornerDot.classList.add('online');
      this.webcamStatusPill.classList.add('online');
      this.cornerLabel.textContent = `INDEX ${Math.round(t.confidence * 100)}%`;
      this.webcamStatusText.textContent = 'FINGER OK';
    } else {
      this.cornerDot.classList.remove('online');
      this.webcamStatusPill.classList.remove('online');
      this.cornerLabel.textContent = t.hasHand ? 'UNCLEAR' : 'NO FINGER';
      this.webcamStatusText.textContent = 'NO FINGER';
    }

    this.cornerGesturePill.textContent = t.gesture;
  }
}
