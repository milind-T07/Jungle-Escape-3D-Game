import { MultiModalTelemetry } from '../controls/GestureFusionManager';
import { ActivePowerUpState, ControlMode, GamePhase, PowerUpType, RunStats } from '../game/GameState';

export interface GameHUDCallbacks {
  onPause: () => void;
  onToggleCornerCamera: () => void;
  onCalibrateCorner: () => void;
  onStartFromReady: () => void;
}

const POWERUP_LABELS: Record<PowerUpType, string> = {
  magnet: '🧲 MAGNET',
  shield: '🛡️ SHIELD',
  boost: '⚡ BOOST',
  multiplier: '✨ 2x SCORE',
  'health-protection': '❤️ HEALTH SHIELD',
};

export class GameHUD {
  private readonly root = document.getElementById('game-hud')!;
  private readonly distanceEl = document.getElementById('hud-distance')!;
  private readonly coinsEl = document.getElementById('hud-coins-num')!;
  private readonly speedEl = document.getElementById('hud-speed')!;
  private readonly powerupsList = document.getElementById('hud-powerups-list')!;
  private readonly eventBanner = document.getElementById('hud-event-banner')!;
  private readonly readyBanner = document.getElementById('hud-ready-banner')!;
  private readonly readyHint = document.getElementById('hud-ready-hint')!;
  private readonly mouseBar = document.getElementById('mouse-controls-bar')!;
  private readonly speedBlurOverlay = document.getElementById('speed-blur-overlay')!;

  private readonly cornerWidget = document.getElementById('webcam-corner-widget')!;
  private readonly cornerDot = document.getElementById('corner-cam-dot')!;
  private readonly cornerLabel = document.getElementById('corner-cam-label')!;
  private readonly cornerConf = document.getElementById('corner-cam-conf')!;
  private readonly cornerToggleBtn = document.getElementById('corner-cam-toggle') as HTMLButtonElement;
  private readonly cornerCalBtn = document.getElementById('corner-cam-calibrate') as HTMLButtonElement;
  private readonly cornerGesturePill = document.getElementById('corner-gesture-pill')!;

  readonly cornerVideo = document.getElementById('webcam-video') as HTMLVideoElement;
  readonly cornerCanvas = document.getElementById('webcam-overlay') as HTMLCanvasElement;

  private transientToast = '';
  private transientToastTimer = 0;

  constructor(callbacks: GameHUDCallbacks) {
    document.getElementById('hud-pause-btn')!.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPause();
    });
    this.cornerToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleCornerCamera();
    });
    this.cornerCalBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onCalibrateCorner();
    });
    this.readyBanner.addEventListener('click', () => {
      callbacks.onStartFromReady();
    });
  }

  resetDisplay(): void {
    this.powerupsList.innerHTML = '';
    this.transientToast = '';
    this.transientToastTimer = 0;
    this.eventBanner.classList.add('hidden');
    this.speedBlurOverlay.classList.remove('active');
  }

  showToast(message: string, durationSec = 3.2): void {
    this.transientToast = message;
    this.transientToastTimer = durationSec;
  }

  updateVisibility(phase: GamePhase, mode: ControlMode): void {
    const showHud = phase === 'ready' || phase === 'playing' || phase === 'paused';
    this.root.classList.toggle('hidden', !showHud);
    this.readyBanner.classList.toggle('hidden', phase !== 'ready');

    if (phase === 'ready') {
      this.readyHint.textContent =
        mode === 'keyboard'
          ? 'Press Enter, Space, or Click to Sprint'
          : mode === 'mouse'
            ? 'Click Anywhere or Swipe to Sprint'
            : 'Hold Neutral Pose or Press Enter to Sprint';
    }

    this.mouseBar.classList.toggle('hidden', !(mode === 'mouse' && phase === 'playing'));

    const isVision =
      mode === 'gesture' ||
      mode === 'hand-pose' ||
      mode === 'head' ||
      mode === 'body' ||
      mode === 'combined';
    const showCornerCam = isVision && (phase === 'ready' || phase === 'playing' || phase === 'paused');
    this.cornerWidget.classList.toggle('hidden', !showCornerCam);
  }

  updateStats(dt: number, stats: RunStats, powerUps: ActivePowerUpState[], boostActive: boolean): void {
    this.distanceEl.textContent = `${stats.distance.toLocaleString()} m`;
    this.coinsEl.textContent = stats.coins.toString();
    this.speedEl.textContent = `${stats.speedMetersPerSec.toFixed(1)} m/s`;

    this.speedBlurOverlay.classList.toggle('active', boostActive || stats.speedMetersPerSec >= 23.5);

    if (this.transientToastTimer > 0) {
      this.transientToastTimer = Math.max(0, this.transientToastTimer - dt);
    }

    const bannerText = this.transientToastTimer > 0 ? this.transientToast : stats.activeEventLabel;
    if (bannerText) {
      this.eventBanner.textContent = bannerText;
      this.eventBanner.classList.remove('hidden');
    } else {
      this.eventBanner.classList.add('hidden');
    }

    if (powerUps.length === 0) {
      if (this.powerupsList.childElementCount > 0) this.powerupsList.innerHTML = '';
    } else {
      this.powerupsList.innerHTML = powerUps
        .map((p) => {
          const isHealth = p.type === 'health-protection';
          const pct = isHealth ? 100 : Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
          const suffix = isHealth ? 'READY' : `${p.remaining.toFixed(1)}s`;
          return `
            <div class="powerup-hud-pill">
              <div>${POWERUP_LABELS[p.type]} (${suffix})</div>
              <div class="powerup-bar-track">
                <div class="powerup-bar-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  updateMultiModalTelemetry(t: MultiModalTelemetry): void {
    this.cornerToggleBtn.textContent = t.cameraActive ? 'STOP' : 'START';
    this.cornerConf.textContent = `${Math.round(t.confidence * 100)}%`;

    if (!t.cameraActive) {
      this.cornerDot.classList.remove('online');
      this.cornerLabel.textContent = 'CAM OFF';
      this.cornerGesturePill.textContent = 'STOPPED';
      return;
    }

    const ok = t.hasHand || t.hasFace || t.hasBody;
    this.cornerDot.classList.toggle('online', ok);
    this.cornerLabel.textContent = t.trackingStatus;
    this.cornerGesturePill.textContent = t.recognizedGesture;
  }
}
