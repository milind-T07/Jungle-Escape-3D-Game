import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { FollowCamera } from '../camera/FollowCamera';
import { GestureCalibration } from '../controls/GestureCalibration';
import { GestureFusionManager, MultiModalTelemetry } from '../controls/GestureFusionManager';
import { GameSemanticCommand } from '../controls/GestureSettingsManager';
import { GestureTestSuite } from '../controls/GestureTestSuite';
import { KeyboardControls } from '../controls/KeyboardControls';
import { MouseControls } from '../controls/MouseControls';
import { CoinManager } from '../environment/CoinManager';
import { JungleEnvironment } from '../environment/JungleEnvironment';
import { ObstacleManager } from '../environment/ObstacleManager';
import { PowerUpManager } from '../environment/PowerUpManager';
import { MonsterChaser } from '../player/MonsterChaser';
import { Player } from '../player/Player';
import { PlayerController } from '../player/PlayerController';
import { GameHUD } from '../ui/GameHUD';
import { GameOverUI } from '../ui/GameOver';
import { MainMenuUI } from '../ui/MainMenu';
import { SettingsUI } from '../ui/Settings';
import { UIManager } from '../ui/UIManager';
import { GameSettings, StorageManager } from '../utils/Storage';
import { CollisionSystem } from './CollisionSystem';
import { DifficultyManager } from './DifficultyManager';
import { GameLoop } from './GameLoop';
import { CharacterId, ControlMode, GameMode, GamePhase, PlayerAction, SpecialEventType } from './GameState';
import { LevelGenerator } from './LevelGenerator';
import { ScoreManager } from './ScoreManager';
import { World } from './World';

export class Game {
  private readonly storage = new StorageManager();
  private readonly audio = new AudioManager();
  private readonly world: World;
  private readonly followCamera: FollowCamera;
  private readonly environment: JungleEnvironment;
  private readonly obstacles: ObstacleManager;
  private readonly coins: CoinManager;
  private readonly powerUps: PowerUpManager;
  private readonly levelGen: LevelGenerator;
  private readonly collision = new CollisionSystem();
  private readonly scoreManager = new ScoreManager();

  private readonly player: Player;
  private readonly playerCtrl: PlayerController;
  private readonly monster: MonsterChaser;

  private readonly keyboard: KeyboardControls;
  private readonly mouse: MouseControls;
  private readonly gestureFusion = new GestureFusionManager();
  private readonly calibration: GestureCalibration;
  private readonly gestureTestSuite: GestureTestSuite;

  private readonly mainMenuUI: MainMenuUI;
  private readonly uiManager: UIManager;
  private readonly hud: GameHUD;
  private readonly gameOverUI: GameOverUI;
  private readonly settingsUI: SettingsUI;
  private readonly loop: GameLoop;

  private readonly container: HTMLElement;
  private readonly uiOverlay = document.getElementById('ui-overlay')!;
  private readonly impactFlash = document.getElementById('impact-flash')!;
  private readonly screens: Record<string, HTMLElement>;

  private phase: GamePhase = 'loading';
  private settingsReturnTarget: 'menu' | 'paused' = 'menu';
  private activeControlMode: ControlMode;
  private activeGameMode: GameMode;
  private dyingTimer = 0;
  private pendingFailureReason = '';
  private readyAutoStartTimer = 0;

  private activeEvent: SpecialEventType = 'none';
  private eventTimer = 0;
  private nextEventCountdown = 16;

  constructor(container: HTMLElement) {
    this.container = container;
    const data = this.storage.getData();
    const settings = data.settings;
    this.activeControlMode = settings.preferredControl;
    this.activeGameMode = settings.selectedGameMode;
    this.audio.setVolumes(settings.musicVolume, settings.sfxVolume, settings.muted);

    this.screens = {
      loading: document.getElementById('screen-loading')!,
      menu: document.getElementById('screen-menu')!,
      calibration: document.getElementById('screen-calibration')!,
      'gesture-test': document.getElementById('screen-gesture-test')!,
      rewards: document.getElementById('screen-rewards')!,
      settings: document.getElementById('screen-settings')!,
      pause: document.getElementById('screen-pause')!,
      gameover: document.getElementById('screen-gameover')!,
    };

    this.world = new World(container, settings.graphicsQuality);
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.followCamera = new FollowCamera(aspect);

    this.environment = new JungleEnvironment(this.world.scene, this.world.assets);
    this.environment.setForcedBiome(settings.selectedEnvironment);

    this.obstacles = new ObstacleManager(this.world.scene, this.world.assets);
    this.coins = new CoinManager(this.world.scene, this.world.assets);
    this.powerUps = new PowerUpManager(this.world.scene);
    this.powerUps.setUpgradeLevels(data.powerUpLevels);

    this.levelGen = new LevelGenerator(this.obstacles, this.coins, this.powerUps);

    this.player = new Player(this.world.scene, settings.selectedCharacter);
    this.playerCtrl = new PlayerController(this.player);
    this.playerCtrl.setDoubleJumpEnabled(settings.doubleJumpEnabled);
    this.monster = new MonsterChaser(this.world.scene);

    this.playerCtrl.onFootstep = () => {
      this.audio.playFootstep();
      if (this.phase === 'playing') {
        this.world.particles.emitBurst(
          'dust',
          new THREE.Vector3(this.playerCtrl.getX(), 0.05, this.playerCtrl.getZ() + 0.25),
          2
        );
      }
    };
    this.playerCtrl.onJump = (isDouble) => this.audio.playJump(isDouble);
    this.playerCtrl.onLand = (pos) => this.world.particles.emitBurst('dust', pos, 7);
    this.playerCtrl.onSlide = () => this.audio.playSlide();

    this.keyboard = new KeyboardControls({
      onAction: (action) => this.handlePlayerAction(action),
      onPauseToggle: () => this.handleEscapeKey(),
      onStartOrRestart: () => this.handleEnterKey(),
    });

    const padButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.action-pad-btn'));
    this.mouse = new MouseControls(container, padButtons, (action) => this.handlePlayerAction(action));

    this.hud = new GameHUD({
      onPause: () => {
        this.audio.playButtonClick();
        if (this.phase === 'playing') this.pauseGame();
      },
      onToggleCornerCamera: () => {
        this.audio.playButtonClick();
        void this.toggleCornerCamera();
      },
      onCalibrateCorner: () => {
        this.audio.playButtonClick();
        this.recalibrateInGame();
      },
      onStartFromReady: () => {
        if (this.phase === 'ready') {
          this.audio.playButtonClick();
          this.beginSprint();
        }
      },
    });

    this.gestureTestSuite = new GestureTestSuite(this.gestureFusion, () => {
      this.audio.playButtonClick();
      this.setPhase('menu');
    });

    this.gestureFusion.setCallbacks(
      (cmd, conf, src) => this.handleFusionCommand(cmd, conf, src),
      (telemetry) => this.handleMultiModalTelemetry(telemetry)
    );
    this.gestureFusion.setFingerConfig(settings.gestureThreshold, settings.gestureCooldownMs);
    this.gestureFusion.setHeadSensitivity(
      settings.headSensitivityPreset,
      settings.headThresholdDeg,
      settings.headCooldownMs
    );

    this.calibration = new GestureCalibration(
      this.gestureFusion,
      (threshold, cooldownMs) => {
        this.updateSettings({ gestureThreshold: threshold, gestureCooldownMs: cooldownMs });
      },
      (preset, thresholdDeg, cooldownMs) => {
        this.updateSettings({
          headSensitivityPreset: preset,
          headThresholdDeg: thresholdDeg,
          headCooldownMs: cooldownMs,
        });
      },
      () => this.storage.markGestureCalibrated(),
      () => {
        this.audio.playButtonClick();
        this.setControlMode('keyboard');
        this.prepareRun(true);
      },
      () => {
        this.audio.playButtonClick();
        this.prepareRun(false);
      },
      () => {
        this.audio.playButtonClick();
        this.setPhase('menu');
      }
    );

    this.mainMenuUI = new MainMenuUI({
      onPlay: () => {
        this.player.setCharacter(this.storage.getSettings().selectedCharacter);
        if (this.gestureFusion.isVisionMode(this.activeControlMode)) {
          void this.openCalibration(this.activeControlMode);
        } else {
          this.prepareRun(true);
        }
      },
      onSelectControlMode: (mode) => this.setControlMode(mode),
      onPreviewCharacter: (id: CharacterId) => {
        this.player.setCharacter(id);
        if (this.storage.getData().unlockedCharacters.includes(id)) {
          this.storage.updateSettings({ selectedCharacter: id });
        }
        this.mainMenuUI.sync(this.storage.getData(), id);
      },
      onUnlockCharacter: (id: CharacterId, cost: number) => {
        const d = this.storage.getData();
        if (d.unlockedCharacters.includes(id)) {
          this.storage.updateSettings({ selectedCharacter: id });
        } else {
          this.storage.unlockCharacter(id, cost);
        }
        this.player.setCharacter(this.storage.getSettings().selectedCharacter);
        this.mainMenuUI.sync(this.storage.getData(), id);
      },
      onOpenGestureTest: () => {
        this.showScreen('gesture-test');
        this.phase = 'gesture-test';
        void this.gestureTestSuite.enter(this.activeControlMode);
      },
      onOpenRewards: () => {
        this.uiManager.renderRewards();
        this.showScreen('rewards');
      },
      onOpenSettings: () => {
        this.settingsReturnTarget = 'menu';
        this.settingsUI.sync(this.storage.getSettings());
        this.showScreen('settings');
      },
      onButtonClickSound: () => this.audio.playButtonClick(),
    });

    this.uiManager = new UIManager(this.storage, {
      onUpgradesChanged: () => {
        this.powerUps.setUpgradeLevels(this.storage.getData().powerUpLevels);
        this.mainMenuUI.sync(this.storage.getData());
      },
      onBackToMenu: () => {
        this.mainMenuUI.sync(this.storage.getData());
        this.setPhase('menu');
      },
      onButtonClickSound: () => this.audio.playButtonClick(),
    });

    this.gameOverUI = new GameOverUI({
      onPlayAgain: () => this.prepareRun(true),
      onMainMenu: () => this.returnToMenu(),
      onButtonClickSound: () => this.audio.playButtonClick(),
    });

    this.settingsUI = new SettingsUI({
      onChange: (patch) => this.updateSettings(patch),
      onResetStats: () => {
        this.storage.resetStats();
        this.mainMenuUI.sync(this.storage.getData());
      },
      onClose: () => {
        if (this.settingsReturnTarget === 'paused') {
          this.setPhase('paused');
        } else {
          this.setPhase('menu');
        }
      },
      onButtonClickSound: () => this.audio.playButtonClick(),
    });

    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.resumeGame();
    });
    document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.prepareRun(true);
    });
    document.getElementById('btn-pause-settings')!.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.settingsReturnTarget = 'paused';
      this.settingsUI.sync(this.storage.getSettings());
      this.showScreen('settings');
    });
    document.getElementById('btn-pause-menu')!.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.returnToMenu();
    });

    window.addEventListener('resize', this.handleResize);
    container.addEventListener('click', () => {
      if (this.phase === 'ready') this.beginSprint();
    });

    this.loop = new GameLoop((dt) => this.update(dt));
    this.boot();
  }

  private boot(): void {
    this.resetWorldObjects(true);
    this.mainMenuUI.sync(this.storage.getData());
    this.settingsUI.sync(this.storage.getSettings());

    const progressFill = document.getElementById('loading-progress-fill')!;
    const statusText = document.getElementById('loading-status-text')!;

    this.loop.start();

    window.setTimeout(() => {
      progressFill.style.width = '55%';
      statusText.textContent = 'Initializing 3D jungle & AI gesture engine...';
    }, 130);

    window.setTimeout(() => {
      progressFill.style.width = '100%';
      statusText.textContent = 'Ready!';
    }, 360);

    window.setTimeout(() => {
      this.setPhase('menu');
    }, 620);
  }

  private resetWorldObjects(menuPreview = false): void {
    this.environment.reset();
    this.obstacles.reset();
    this.coins.reset();
    this.powerUps.reset();
    this.world.particles.reset();
    this.levelGen.reset();
    this.scoreManager.reset(this.activeGameMode);
    this.playerCtrl.reset();
    this.monster.stop();
    this.followCamera.reset(menuPreview);
    this.hud.resetDisplay();
    this.dyingTimer = 0;
    this.pendingFailureReason = '';
    this.readyAutoStartTimer = 0;
    this.activeEvent = 'none';
    this.eventTimer = 0;
    this.nextEventCountdown = 14;

    const biome = this.environment.getActiveBiome();
    this.world.setBiome(biome);
    this.audio.setBiome(biome);
  }

  private setControlMode(mode: ControlMode): void {
    this.activeControlMode = mode;
    this.gestureFusion.setMode(mode);
    this.storage.updateSettings({ preferredControl: mode });
    this.mainMenuUI.sync(this.storage.getData());
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.storage.updateSettings(patch);
    const s = this.storage.getSettings();
    this.audio.setVolumes(s.musicVolume, s.sfxVolume, s.muted);
    this.world.setGraphicsQuality(s.graphicsQuality);
    this.playerCtrl.setDoubleJumpEnabled(s.doubleJumpEnabled);
    this.gestureFusion.setFingerConfig(s.gestureThreshold, s.gestureCooldownMs);
    this.gestureFusion.setHeadSensitivity(s.headSensitivityPreset, s.headThresholdDeg, s.headCooldownMs);
    this.mainMenuUI.sync(this.storage.getData());
  }

  private async openCalibration(mode: ControlMode): Promise<void> {
    this.setPhase('calibration');
    const data = this.storage.getData();
    await this.calibration.enter({
      mode,
      fingerThreshold: data.settings.gestureThreshold,
      fingerCooldownMs: data.settings.gestureCooldownMs,
      headPreset: data.settings.headSensitivityPreset,
      headThresholdDeg: data.settings.headThresholdDeg,
      headCooldownMs: data.settings.headCooldownMs,
      previouslyCalibrated: data.gestureCalibratedOnce,
    });
  }

  private prepareRun(immediate: boolean): void {
    this.audio.unlock();
    this.gestureFusion.resetGesturePauseToggle();
    this.player.setCharacter(this.storage.getSettings().selectedCharacter);
    this.resetWorldObjects(false);

    if (this.gestureFusion.isVisionMode(this.activeControlMode)) {
      this.gestureFusion.attachRenderTarget(this.hud.cornerVideo, this.hud.cornerCanvas);
      if (!this.gestureFusion.camera.isActive()) {
        void this.gestureFusion.startCamera(this.activeControlMode, this.hud.cornerVideo, this.hud.cornerCanvas);
      } else {
        this.gestureFusion.setMode(this.activeControlMode);
      }
    } else {
      this.gestureFusion.stopCamera();
    }

    if (immediate && !this.gestureFusion.isVisionMode(this.activeControlMode)) {
      this.beginSprint();
    } else {
      this.setPhase('ready');
      this.readyAutoStartTimer = this.gestureFusion.isVisionMode(this.activeControlMode) ? 0.95 : 0;
      this.hud.updateStats(
        0.016,
        this.scoreManager.getSnapshot(this.environment.getActiveBiome()),
        this.powerUps.getActiveList(),
        false
      );
    }
  }

  private recalibrateInGame(): void {
    const ok = this.gestureFusion.recalibrateNeutral();
    this.hud.showToast(ok ? 'NEUTRAL POSE CALIBRATED ✓' : 'NEUTRAL RESET', 2.0);
  }

  private beginSprint(): void {
    this.audio.startMusic();
    this.triggerSpecialEvent('monster-chase', 7.5);
    this.setPhase('playing');
  }

  private pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.setPhase('paused');
  }

  private resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.setPhase('playing');
  }

  private returnToMenu(): void {
    this.audio.stopMusic();
    this.gestureFusion.stopCamera();
    this.player.setCharacter(this.storage.getSettings().selectedCharacter);
    this.resetWorldObjects(true);
    this.mainMenuUI.sync(this.storage.getData());
    this.setPhase('menu');
  }

  private async toggleCornerCamera(): Promise<void> {
    if (this.gestureFusion.camera.isActive()) {
      this.gestureFusion.stopCamera();
    } else {
      await this.gestureFusion.startCamera(this.activeControlMode, this.hud.cornerVideo, this.hud.cornerCanvas);
    }
  }

  private handleFusionCommand(cmd: GameSemanticCommand, conf: number, src: string): void {
    if (this.phase === 'gesture-test') {
      this.gestureTestSuite.handleLiveCommand(cmd, conf, src);
      return;
    }

    if (cmd === 'toggle-gesture') {
      this.hud.showToast('🖐️🖐️ GESTURE INPUT TOGGLED', 2.0);
      return;
    }

    if (cmd === 'pause') {
      if (this.phase === 'playing') this.pauseGame();
      return;
    }

    if (cmd === 'confirm') {
      if (this.phase === 'paused') this.resumeGame();
      else if (this.phase === 'ready') this.beginSprint();
      return;
    }

    if (this.phase !== 'playing' || this.dyingTimer > 0) return;

    if (cmd === 'left' || cmd === 'right' || cmd === 'jump' || cmd === 'slide') {
      this.playerCtrl.performAction(cmd);
    } else if (cmd === 'powerup' || cmd === 'special') {
      this.powerUps.activate('magnet');
      this.audio.playPowerUp();
      this.hud.showToast(`👍 ${src.toUpperCase()} -> MAGNET!`, 2.0);
    } else if (cmd === 'shield') {
      this.powerUps.activate('shield');
      this.audio.playPowerUp();
      this.hud.showToast(`✌️ ${src.toUpperCase()} -> SHIELD!`, 2.0);
    } else if (cmd === 'boost') {
      this.powerUps.activate('boost');
      this.audio.playPowerUp();
      this.hud.showToast(`⚡ ${src.toUpperCase()} -> SPEED BOOST!`, 2.0);
    } else if (cmd === 'bonus') {
      this.scoreManager.addPickup(5, 100, 'gem', false, this.powerUps.isActive('multiplier'));
      this.audio.playCoin(true);
      this.hud.showToast('😊 SMILE BONUS +100!', 2.0);
    }
  }

  private handlePlayerAction(action: PlayerAction): void {
    if (this.phase !== 'playing' || this.dyingTimer > 0) return;
    this.playerCtrl.performAction(action);
  }

  private handleEscapeKey(): void {
    if (this.phase === 'playing') this.pauseGame();
    else if (this.phase === 'paused') this.resumeGame();
  }

  private handleEnterKey(): void {
    if (this.phase === 'menu') {
      if (this.gestureFusion.isVisionMode(this.activeControlMode)) void this.openCalibration(this.activeControlMode);
      else this.prepareRun(true);
    } else if (this.phase === 'ready') {
      this.beginSprint();
    } else if (this.phase === 'gameover') {
      this.prepareRun(true);
    }
  }

  private handleMultiModalTelemetry(telemetry: MultiModalTelemetry): void {
    if (this.phase === 'calibration') this.calibration.updateTelemetry(telemetry);
    if (this.phase === 'gesture-test') this.gestureTestSuite.updateTelemetry(telemetry);
    if (this.gestureFusion.isVisionMode(this.activeControlMode)) {
      this.hud.updateMultiModalTelemetry(telemetry);
    }
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    // Clear focus from any button (e.g. Play / Pause / Restart) so pressing Space to jump never triggers it again
    if (document.activeElement instanceof HTMLButtonElement) {
      document.activeElement.blur();
    }
    this.keyboard.setEnabled(phase === 'playing' && this.activeControlMode === 'keyboard');
    this.mouse.setEnabled(phase === 'playing' && this.activeControlMode === 'mouse');

    const playingVision = phase === 'playing' && this.gestureFusion.isVisionMode(this.activeControlMode);
    this.gestureFusion.setDispatchEnabled(playingVision);
    this.gestureFusion.setInActiveRun(phase === 'playing');

    this.hud.updateVisibility(phase, this.activeControlMode);

    if (phase === 'playing' || phase === 'ready') {
      this.hideAllOverlayScreens();
    } else if (phase === 'paused') {
      this.showScreen('pause');
    } else {
      this.showScreen(phase);
    }
  }

  private hideAllOverlayScreens(): void {
    this.uiOverlay.classList.add('hidden');
    for (const el of Object.values(this.screens)) {
      el.classList.add('hidden');
      el.classList.remove('active');
    }
  }

  private showScreen(key: string): void {
    this.uiOverlay.classList.remove('hidden');
    for (const [name, el] of Object.entries(this.screens)) {
      const active = name === key;
      el.classList.toggle('hidden', !active);
      el.classList.toggle('active', active);
    }
  }

  private triggerSpecialEvent(type: SpecialEventType, duration = 9.5): void {
    this.activeEvent = type;
    this.eventTimer = duration;
    if (type === 'monster-chase') {
      this.monster.startChase(duration);
      this.audio.playMonsterChase();
    } else if (type === 'temple-storm') {
      this.world.particles.setRainEnabled(true);
    }
  }

  private getEventLabel(): string {
    if (this.activeEvent === 'monster-chase') return '⚠️ TEMPLE BEAST CHASE!';
    if (this.activeEvent === 'narrow-bridge') return '🌉 NARROW BRIDGE CHALLENGE';
    if (this.activeEvent === 'treasure-vault') return '💎 TREASURE COLLECTION ZONE';
    if (this.activeEvent === 'bonus-coins') return '🪙 BONUS COIN SURGE';
    if (this.activeEvent === 'temple-storm') return '⛈️ JUNGLE STORM';
    return '';
  }

  private checkAchievements(dist: number, coins: number, avoided: number, speed: number): void {
    const checks: Array<[boolean, string]> = [
      [dist >= 500, 'dist_500'],
      [dist >= 2000, 'dist_2000'],
      [coins >= 50, 'coins_50'],
      [avoided >= 25, 'avoid_25'],
      [speed >= 28, 'speed_28'],
    ];

    for (const [cond, id] of checks) {
      if (cond) {
        const unlocked = this.storage.unlockAchievement(id);
        if (unlocked) {
          this.audio.playPowerUp();
          this.hud.showToast(`🏆 ${unlocked.title} (+${unlocked.rewardCoins}c)`, 3.6);
        }
      }
    }
  }

  private triggerCollisionFailure(reason: string, isGapFall: boolean): void {
    if (this.dyingTimer > 0) return;
    this.dyingTimer = 0.72;
    this.pendingFailureReason = reason;

    if (!isGapFall) this.playerCtrl.triggerStumble();
    this.monster.startChase(3.0);
    this.audio.playMonsterChase();
    this.world.particles.emitBurst('impact', this.playerCtrl.getPosition().add(new THREE.Vector3(0, 1, 0)), 14);
    this.audio.playCollision();
    this.world.triggerScreenShake(0.6, 0.55);

    this.impactFlash.classList.add('flash');
    window.setTimeout(() => this.impactFlash.classList.remove('flash'), 220);
  }

  private finalizeGameOver(): void {
    this.audio.stopMusic();
    this.audio.playGameOver();

    const snap = this.scoreManager.getSnapshot(this.environment.getActiveBiome(), this.pendingFailureReason);
    const isNewRecord = this.storage.recordRun({
      score: snap.score,
      distance: snap.distance,
      coins: snap.coins,
      elapsedTime: snap.elapsedTime,
      peakSpeed: this.scoreManager.getPeakSpeed(),
      obstaclesAvoided: snap.obstaclesAvoided,
      mode: this.activeGameMode,
      character: this.storage.getSettings().selectedCharacter,
    });

    const data = this.storage.getData();
    this.gameOverUI.render({ ...snap, isNewRecord }, data.bestScore);
    this.mainMenuUI.sync(data);
    this.setPhase('gameover');
  }

  private update(dt: number): void {
    if (this.phase === 'ready' && this.readyAutoStartTimer > 0) {
      this.readyAutoStartTimer -= dt;
      if (this.readyAutoStartTimer <= 0) this.beginSprint();
    }

    const boostActive = this.powerUps.isActive('boost');
    const shieldActive = this.powerUps.isActive('shield') || this.powerUps.isActive('health-protection');
    const magnetActive = this.powerUps.isActive('magnet');
    const doubleScore = this.powerUps.isActive('multiplier');

    if (this.phase === 'playing') {
      if (this.dyingTimer > 0) {
        this.dyingTimer -= dt;
        this.playerCtrl.update(dt, 0, false, false, false, false);
        this.monster.update(dt, this.playerCtrl.getX(), this.playerCtrl.getZ(), 18, true);
        this.followCamera.update(
          dt,
          this.playerCtrl.getX(),
          this.playerCtrl.getY(),
          this.playerCtrl.getZ(),
          false,
          1,
          false,
          false,
          true
        );
        this.world.update(dt, this.playerCtrl.getZ(), 0, false, this.followCamera.camera);
        if (this.dyingTimer <= 0) this.finalizeGameOver();
      } else {
        const diffState = this.scoreManager.update(dt, boostActive, doubleScore);
        const speed = diffState.currentSpeed;
        const playerX = this.playerCtrl.getX();
        const playerZ = this.playerCtrl.getZ();
        const overGap = this.environment.isOverGap(playerX, playerZ);

        this.playerCtrl.update(dt, speed, true, overGap, shieldActive, boostActive);
        this.monster.update(dt, playerX, playerZ, speed, false);

        if (this.playerCtrl.getIsFallingIntoGap() && this.playerCtrl.getY() < -1.35) {
          const protectedBy = this.powerUps.consumeProtection();
          if (protectedBy) {
            this.playerCtrl.reviveRecover();
            this.obstacles.clearNearZ(this.playerCtrl.getZ(), 14);
            this.audio.playShieldBreak();
            this.hud.showToast(
              protectedBy === 'health-protection' ? '❤️ HEALTH PROTECTION SAVED YOU!' : '🛡️ SHIELD SAVED YOU!',
              2.5
            );
          } else {
            this.triggerCollisionFailure('Fell into a Broken Bridge Chasm', true);
          }
        }

        if (this.activeEvent !== 'none') {
          this.eventTimer -= dt;
          if (this.eventTimer <= 0) {
            if (this.activeEvent === 'temple-storm') this.world.particles.setRainEnabled(false);
            this.activeEvent = 'none';
            this.nextEventCountdown = 16 + Math.random() * 10;
          }
        } else {
          this.nextEventCountdown -= dt;
          if (this.nextEventCountdown <= 0) {
            const events: SpecialEventType[] = [
              'monster-chase',
              'narrow-bridge',
              'treasure-vault',
              'bonus-coins',
              'temple-storm',
            ];
            this.triggerSpecialEvent(events[Math.floor(Math.random() * events.length)], 9.5);
          }
        }

        const spawnedChunks = this.environment.update(dt, this.playerCtrl.getZ());
        const currentBiome = this.environment.getActiveBiome();
        this.world.setBiome(currentBiome);
        this.audio.setBiome(currentBiome);

        for (const chunk of spawnedChunks) {
          this.levelGen.populateChunk(chunk, diffState, this.activeGameMode, this.activeEvent);
        }

        const avoided = this.obstacles.update(dt, this.playerCtrl.getZ(), speed);
        this.scoreManager.addAvoidedObstacles(avoided, doubleScore);

        this.coins.update(dt, this.playerCtrl.getX(), this.playerCtrl.getY(), this.playerCtrl.getZ(), magnetActive);

        const collider = this.playerCtrl.getCollider();
        const pickedBatch = this.coins.checkCollection(collider.x, collider.y, collider.z, collider.height);
        if (pickedBatch.coinValue > 0) {
          this.scoreManager.addPickup(
            pickedBatch.coinValue,
            pickedBatch.scoreBonus,
            pickedBatch.artifacts > 0 ? 'artifact' : pickedBatch.gems > 0 ? 'gem' : 'coin',
            false,
            doubleScore
          );
          this.audio.playCoin(pickedBatch.gems > 0 || pickedBatch.artifacts > 0);
          for (const p of pickedBatch.positions) {
            this.world.particles.emitBurst(p.kind === 'gem' ? 'gem' : 'coin', p.pos, 6);
          }
        }

        const powerPicked = this.powerUps.update(dt, collider.x, collider.y, collider.z);
        if (powerPicked.length > 0) {
          this.audio.playPowerUp();
          this.world.particles.emitBurst('powerup', this.playerCtrl.getPosition().add(new THREE.Vector3(0, 1, 0)), 12);
        }

        const hitResult = this.collision.checkObstacles(collider, this.obstacles.getActive());
        if (hitResult.nearMiss) {
          this.followCamera.triggerNearMiss();
          this.audio.playNearMiss();
          this.scoreManager.addNearMissBonus(doubleScore);
        }

        if (hitResult.hit) {
          if (boostActive) {
            this.obstacles.clearNearZ(this.playerCtrl.getZ(), 5);
            this.world.particles.emitBurst('impact', this.playerCtrl.getPosition(), 10);
            this.world.triggerScreenShake(0.25, 0.2);
          } else {
            const protectedBy = this.powerUps.consumeProtection();
            if (protectedBy) {
              this.obstacles.clearNearZ(this.playerCtrl.getZ(), 10);
              this.audio.playShieldBreak();
              this.world.triggerScreenShake(0.4, 0.32);
              this.world.particles.emitBurst(
                'powerup',
                this.playerCtrl.getPosition().add(new THREE.Vector3(0, 1, 0)),
                16
              );
              this.hud.showToast(
                protectedBy === 'health-protection' ? '❤️ HEALTH PROTECTION SAVED YOU!' : '🛡️ SHIELD ABSORBED IMPACT!',
                2.5
              );
            } else {
              this.triggerCollisionFailure(hitResult.reason, false);
            }
          }
        }

        const daily = DifficultyManager.getTodayChallenge(this.storage.getData().completedDailyDates);
        const dailyProgress = this.scoreManager.checkDailyProgress(daily);
        if (dailyProgress.newlyCompleted) {
          this.storage.completeDailyChallenge(daily.dateKey, daily.rewardCoins);
          this.audio.playPowerUp();
          this.hud.showToast(`🎯 DAILY CHALLENGE COMPLETE (+${daily.rewardCoins}c)!`, 3.5);
        }

        const snap = this.scoreManager.getSnapshot(
          currentBiome,
          '',
          false,
          false,
          dailyProgress.text,
          this.getEventLabel()
        );
        this.checkAchievements(snap.distance, snap.coins, snap.obstaclesAvoided, snap.speedMetersPerSec);

        this.followCamera.update(
          dt,
          this.playerCtrl.getX(),
          this.playerCtrl.getY(),
          this.playerCtrl.getZ(),
          this.playerCtrl.getIsSliding(),
          diffState.currentSpeed / 14.0,
          boostActive,
          false,
          false
        );
        this.world.update(dt, this.playerCtrl.getZ(), speed, boostActive, this.followCamera.camera);
        this.hud.updateStats(dt, snap, this.powerUps.getActiveList(), boostActive);
      }
    } else if (this.phase !== 'paused') {
      const isMenuPreview =
        this.phase === 'menu' || this.phase === 'loading' || this.phase === 'settings' || this.phase === 'rewards';
      this.playerCtrl.update(dt, 0, false, false, false, false, isMenuPreview);
      this.environment.update(dt, this.playerCtrl.getZ());
      this.coins.update(dt, 0, 0, this.playerCtrl.getZ(), false);
      this.followCamera.update(dt, 0, 0, 0, false, 1, false, isMenuPreview, this.phase === 'gameover');
      this.world.update(dt, this.playerCtrl.getZ(), 0, false, this.followCamera.camera);
    }

    this.world.render(this.followCamera.camera);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.world.resize(w, h);
    this.followCamera.resize(w / Math.max(1, h));
  };

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.handleResize);
    this.keyboard.dispose();
    this.mouse.dispose();
    this.gestureFusion.dispose();
    this.obstacles.dispose();
    this.coins.dispose();
    this.powerUps.dispose();
    this.audio.dispose();
    this.world.dispose();
  }
}
