import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { FollowCamera } from '../camera/FollowCamera';
import { GestureCalibration } from '../controls/GestureCalibration';
import { HandGestureControls, HandTrackingTelemetry } from '../controls/HandGestureControls';
import { KeyboardControls } from '../controls/KeyboardControls';
import { MouseControls } from '../controls/MouseControls';
import { CoinManager } from '../environment/CoinManager';
import { JungleEnvironment } from '../environment/JungleEnvironment';
import { ObstacleManager } from '../environment/ObstacleManager';
import { PowerUpManager } from '../environment/PowerUpManager';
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
import { ControlMode, GameMode, GamePhase, PlayerAction } from './GameState';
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

  private readonly keyboard: KeyboardControls;
  private readonly mouse: MouseControls;
  private readonly handControls = new HandGestureControls();
  private readonly calibration: GestureCalibration;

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
  private revivedThisRun = false;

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
      'control-select': document.getElementById('screen-controls')!,
      calibration: document.getElementById('screen-calibration')!,
      characters: document.getElementById('screen-characters')!,
      environments: document.getElementById('screen-environments')!,
      shop: document.getElementById('screen-shop')!,
      leaderboard: document.getElementById('screen-leaderboard')!,
      statistics: document.getElementById('screen-statistics')!,
      howto: document.getElementById('screen-howto')!,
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

    this.playerCtrl.onFootstep = () => this.audio.playFootstep();
    this.playerCtrl.onJump = (isDouble) => this.audio.playJump(isDouble);
    this.playerCtrl.onLand = (pos) => this.world.particles.emitBurst('dust', pos, 6);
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
      onToggleSound: () => {
        this.toggleMute();
        this.audio.playButtonClick();
      },
      onToggleCornerCamera: () => {
        this.audio.playButtonClick();
        void this.toggleCornerCamera();
      },
      onStartFromReady: () => {
        if (this.phase === 'ready') {
          this.audio.playButtonClick();
          this.beginSprint();
        }
      },
    });

    this.handControls.setCallbacks(
      (action) => this.handlePlayerAction(action),
      (telemetry) => this.handleHandTelemetry(telemetry)
    );
    this.handControls.setConfig(settings.gestureThreshold, settings.gestureCooldownMs);

    this.calibration = new GestureCalibration(
      this.handControls,
      settings.gestureThreshold,
      settings.gestureCooldownMs,
      (threshold, cooldownMs) => {
        this.updateSettings({ gestureThreshold: threshold, gestureCooldownMs: cooldownMs });
      },
      () => this.storage.markGestureCalibrated(),
      () => {
        this.audio.playButtonClick();
        this.setControlMode('keyboard');
        this.prepareRun(true);
      },
      () => {
        this.audio.playButtonClick();
        this.setControlMode('mouse');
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
        if (this.activeControlMode === 'gesture') {
          void this.openCalibration();
        } else {
          this.prepareRun(true);
        }
      },
      onQuickLaunchControl: (mode) => {
        this.setControlMode(mode);
        if (mode === 'gesture') {
          void this.openCalibration();
        } else {
          this.prepareRun(true);
        }
      },
      onOpenControls: () => this.setPhase('control-select'),
      onSelectControlMode: (mode) => this.setControlMode(mode),
      onSelectGameMode: (gm) => this.setGameMode(gm),
      onContinueFromControls: () => {
        if (this.activeControlMode === 'gesture') {
          void this.openCalibration();
        } else {
          this.prepareRun(true);
        }
      },
      onOpenCharacters: () => {
        this.uiManager.renderCharacters();
        this.showScreen('characters');
      },
      onOpenEnvironments: () => {
        this.uiManager.renderEnvironments();
        this.showScreen('environments');
      },
      onOpenShop: () => {
        this.uiManager.renderShop();
        this.showScreen('shop');
      },
      onOpenLeaderboard: () => {
        this.uiManager.renderLeaderboard();
        this.showScreen('leaderboard');
      },
      onOpenStatistics: () => {
        this.uiManager.renderStatistics();
        this.showScreen('statistics');
      },
      onOpenHowTo: () => this.showScreen('howto'),
      onOpenSettings: () => {
        this.settingsReturnTarget = 'menu';
        this.settingsUI.sync(this.storage.getSettings());
        this.showScreen('settings');
      },
      onToggleSound: () => this.toggleMute(),
      onBackToMenu: () => {
        this.mainMenuUI.sync(this.storage.getData());
        this.setPhase('menu');
      },
      onButtonClickSound: () => this.audio.playButtonClick(),
    });

    this.uiManager = new UIManager(this.storage, {
      onSelectCharacter: (id) => {
        this.player.setCharacter(id);
        this.mainMenuUI.sync(this.storage.getData());
      },
      onSelectEnvironment: (biome) => {
        this.environment.setForcedBiome(biome);
        this.resetWorldObjects();
        this.mainMenuUI.sync(this.storage.getData());
      },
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
      onRevive: () => this.reviveRun(),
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
    this.resetWorldObjects();
    this.mainMenuUI.sync(this.storage.getData());
    this.settingsUI.sync(this.storage.getSettings());
    this.hud.updateMuted(this.storage.getSettings().muted);

    const progressFill = document.getElementById('loading-progress-fill')!;
    const statusText = document.getElementById('loading-status-text')!;

    this.loop.start();

    window.setTimeout(() => {
      progressFill.style.width = '55%';
      statusText.textContent = 'Building 8 ancient jungle realms & pooled traps...';
    }, 140);

    window.setTimeout(() => {
      progressFill.style.width = '100%';
      statusText.textContent = 'Expedition Ready!';
    }, 380);

    window.setTimeout(() => {
      this.setPhase('menu');
    }, 640);
  }

  private resetWorldObjects(): void {
    this.environment.reset();
    this.obstacles.reset();
    this.coins.reset();
    this.powerUps.reset();
    this.world.particles.reset();
    this.levelGen.reset();
    this.scoreManager.reset(this.activeGameMode);
    this.playerCtrl.reset();
    this.followCamera.reset();
    this.hud.resetDisplay();
    this.dyingTimer = 0;
    this.pendingFailureReason = '';
    this.readyAutoStartTimer = 0;
    this.revivedThisRun = false;

    const biome = this.environment.getActiveBiome();
    this.world.setBiome(biome);
    this.audio.setBiome(biome);
  }

  private setControlMode(mode: ControlMode): void {
    this.activeControlMode = mode;
    this.storage.updateSettings({ preferredControl: mode });
    this.mainMenuUI.sync(this.storage.getData());
  }

  private setGameMode(mode: GameMode): void {
    this.activeGameMode = mode;
    this.storage.updateSettings({ selectedGameMode: mode });
    this.mainMenuUI.sync(this.storage.getData());
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.storage.updateSettings(patch);
    const s = this.storage.getSettings();
    this.audio.setVolumes(s.musicVolume, s.sfxVolume, s.muted);
    this.world.setGraphicsQuality(s.graphicsQuality);
    this.playerCtrl.setDoubleJumpEnabled(s.doubleJumpEnabled);
    this.handControls.setConfig(s.gestureThreshold, s.gestureCooldownMs);
    this.hud.updateMuted(s.muted);
    this.mainMenuUI.sync(this.storage.getData());
  }

  private toggleMute(): void {
    const current = this.storage.getSettings().muted;
    this.updateSettings({ muted: !current });
    this.settingsUI.sync(this.storage.getSettings());
  }

  private async openCalibration(): Promise<void> {
    this.setPhase('calibration');
    const data = this.storage.getData();
    await this.calibration.enter(
      data.settings.gestureThreshold,
      data.settings.gestureCooldownMs,
      data.gestureCalibratedOnce
    );
  }

  private prepareRun(immediate: boolean): void {
    this.audio.unlock();
    this.resetWorldObjects();

    if (this.activeControlMode === 'gesture') {
      this.handControls.attachRenderTarget(this.hud.cornerVideo, this.hud.cornerCanvas);
      if (!this.handControls.isCameraActive()) {
        void this.handControls.startCamera(this.hud.cornerVideo, this.hud.cornerCanvas);
      }
    } else {
      this.handControls.stopCamera();
    }

    if (immediate && this.activeControlMode !== 'gesture') {
      this.beginSprint();
    } else {
      this.setPhase('ready');
      this.readyAutoStartTimer = this.activeControlMode === 'gesture' ? 0.9 : 0;
      const daily = DifficultyManager.getTodayChallenge(this.storage.getData().completedDailyDates);
      const dailyCheck = this.scoreManager.checkDailyProgress(daily);
      this.hud.updateStats(
        this.scoreManager.getSnapshot(this.environment.getActiveBiome(), '', false, false, dailyCheck.text),
        this.powerUps.getActiveList()
      );
    }
  }

  private reviveRun(): void {
    if (this.revivedThisRun) return;
    if (!this.storage.consumeReviveToken()) return;
    this.revivedThisRun = true;
    this.dyingTimer = 0;
    this.pendingFailureReason = '';

    this.obstacles.clearNearZ(this.playerCtrl.getZ(), 22);
    this.playerCtrl.reviveRecover();
    this.powerUps.activate('shield');
    this.audio.playPowerUp();
    this.audio.startMusic();
    this.setPhase('playing');
  }

  private beginSprint(): void {
    this.audio.startMusic();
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
    this.handControls.stopCamera();
    this.resetWorldObjects();
    this.mainMenuUI.sync(this.storage.getData());
    this.setPhase('menu');
  }

  private async toggleCornerCamera(): Promise<void> {
    if (this.handControls.isCameraActive()) {
      this.handControls.stopCamera();
    } else {
      await this.handControls.startCamera(this.hud.cornerVideo, this.hud.cornerCanvas);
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
      if (this.activeControlMode === 'gesture') void this.openCalibration();
      else this.prepareRun(true);
    } else if (this.phase === 'ready') {
      this.beginSprint();
    } else if (this.phase === 'gameover') {
      this.prepareRun(true);
    }
  }

  private handleHandTelemetry(telemetry: HandTrackingTelemetry): void {
    if (this.phase === 'calibration') {
      this.calibration.updateTelemetry(telemetry);
    }
    this.hud.updateWebcamTelemetry(telemetry);
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.keyboard.setEnabled(phase === 'playing' && this.activeControlMode === 'keyboard');
    this.mouse.setEnabled(phase === 'playing' && this.activeControlMode === 'mouse');
    this.handControls.setGameplayDispatchEnabled(phase === 'playing' && this.activeControlMode === 'gesture');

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

  private triggerCollisionFailure(reason: string, isGapFall: boolean): void {
    if (this.dyingTimer > 0) return;
    this.dyingTimer = 0.62;
    this.pendingFailureReason = reason;

    if (!isGapFall) {
      this.playerCtrl.triggerStumble();
    }
    this.world.particles.emitBurst('impact', this.playerCtrl.getPosition().add(new THREE.Vector3(0, 1, 0)), 14);
    this.audio.playCollision();
    this.world.triggerScreenShake(0.6, 0.5);

    this.impactFlash.classList.add('flash');
    window.setTimeout(() => this.impactFlash.classList.remove('flash'), 220);
  }

  private finalizeGameOver(): void {
    this.audio.stopMusic();
    this.audio.playGameOver();

    const snap = this.scoreManager.getSnapshot(
      this.environment.getActiveBiome(),
      this.pendingFailureReason,
      false,
      !this.revivedThisRun && this.storage.getData().reviveTokens > 0
    );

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
    const finalStats = {
      ...snap,
      isNewRecord,
      canRevive: !this.revivedThisRun && data.reviveTokens > 0,
    };

    this.gameOverUI.render(finalStats, data.bestScore, data.reviveTokens);
    this.mainMenuUI.sync(data);
    this.setPhase('gameover');
  }

  private update(dt: number): void {
    if (this.phase === 'ready' && this.readyAutoStartTimer > 0) {
      this.readyAutoStartTimer -= dt;
      if (this.readyAutoStartTimer <= 0) this.beginSprint();
    }

    const boostActive = this.powerUps.isActive('boost');
    const shieldActive = this.powerUps.isActive('shield');
    const magnetActive = this.powerUps.isActive('magnet');
    const doubleCoins = this.powerUps.isActive('double-coins');
    const doubleScore = this.powerUps.isActive('multiplier');

    if (this.phase === 'playing') {
      if (this.dyingTimer > 0) {
        this.dyingTimer -= dt;
        this.playerCtrl.update(dt, 0, false, false, false, false);
        this.world.update(dt, this.playerCtrl.getZ(), 0, false, this.followCamera.camera);
        if (this.dyingTimer <= 0) {
          this.finalizeGameOver();
        }
      } else {
        const diffState = this.scoreManager.update(dt, boostActive, doubleScore);
        const speed = diffState.currentSpeed;
        const playerX = this.playerCtrl.getX();
        const playerZ = this.playerCtrl.getZ();
        const overGap = this.environment.isOverGap(playerX, playerZ);

        this.playerCtrl.update(dt, speed, true, overGap, shieldActive, boostActive);

        if (this.playerCtrl.getIsFallingIntoGap() && this.playerCtrl.getY() < -1.35) {
          this.triggerCollisionFailure('Fell into a Broken Bridge Chasm', true);
        }

        // Advance world chunks & sync biome atmosphere
        const spawnedChunks = this.environment.update(dt, this.playerCtrl.getZ());
        const currentBiome = this.environment.getActiveBiome();
        this.world.setBiome(currentBiome);
        this.audio.setBiome(currentBiome);

        for (const chunk of spawnedChunks) {
          this.levelGen.populateChunk(chunk, diffState, this.activeGameMode);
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
            doubleCoins,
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
          if (powerPicked.includes('revive')) {
            this.storage.addReviveTokenFromPickup();
          }
        }

        // Collision & Shield / Boost protection
        const hitResult = this.collision.checkObstacles(collider, this.obstacles.getActive());
        if (hitResult.nearMiss) {
          this.followCamera.triggerNearMiss();
          this.audio.playNearMiss();
          this.scoreManager.addNearMissBonus(doubleScore);
        }

        if (hitResult.hit) {
          if (boostActive) {
            // Spirit boost smashes straight through obstacles
            this.obstacles.clearNearZ(this.playerCtrl.getZ(), 5);
            this.world.particles.emitBurst('impact', this.playerCtrl.getPosition(), 10);
            this.world.triggerScreenShake(0.25, 0.2);
          } else if (this.powerUps.consumeShield()) {
            this.obstacles.clearNearZ(this.playerCtrl.getZ(), 10);
            this.audio.playShieldBreak();
            this.world.triggerScreenShake(0.4, 0.32);
            this.world.particles.emitBurst('powerup', this.playerCtrl.getPosition().add(new THREE.Vector3(0, 1, 0)), 16);
          } else {
            this.triggerCollisionFailure(hitResult.reason, false);
          }
        }

        const daily = DifficultyManager.getTodayChallenge(this.storage.getData().completedDailyDates);
        const dailyProgress = this.scoreManager.checkDailyProgress(daily);
        if (dailyProgress.newlyCompleted) {
          this.storage.completeDailyChallenge(daily.dateKey, daily.rewardCoins);
          this.audio.playPowerUp();
        }

        this.followCamera.update(
          dt,
          this.playerCtrl.getX(),
          this.playerCtrl.getY(),
          this.playerCtrl.getZ(),
          this.playerCtrl.getIsSliding(),
          diffState.currentSpeed / 14.5,
          boostActive
        );
        this.world.update(dt, this.playerCtrl.getZ(), speed, boostActive, this.followCamera.camera);

        this.hud.updateStats(
          this.scoreManager.getSnapshot(currentBiome, '', false, false, dailyProgress.text),
          this.powerUps.getActiveList()
        );
      }
    } else if (this.phase !== 'paused') {
      this.playerCtrl.update(dt, 0, false, false, false, false);
      this.environment.update(dt, this.playerCtrl.getZ());
      this.coins.update(dt, 0, 0, this.playerCtrl.getZ(), false);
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
    this.handControls.dispose();
    this.obstacles.dispose();
    this.coins.dispose();
    this.powerUps.dispose();
    this.audio.dispose();
    this.world.dispose();
  }
}
