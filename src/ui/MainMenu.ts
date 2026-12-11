import { DifficultyManager } from '../game/DifficultyManager';
import { ControlMode, GameMode } from '../game/GameState';
import { SaveData } from '../utils/Storage';

export interface MainMenuCallbacks {
  onPlay: () => void;
  onQuickLaunchControl: (mode: ControlMode) => void;
  onOpenControls: () => void;
  onSelectControlMode: (mode: ControlMode) => void;
  onSelectGameMode: (mode: GameMode) => void;
  onContinueFromControls: () => void;
  onOpenCharacters: () => void;
  onOpenEnvironments: () => void;
  onOpenShop: () => void;
  onOpenLeaderboard: () => void;
  onOpenStatistics: () => void;
  onOpenHowTo: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
  onBackToMenu: () => void;
  onButtonClickSound: () => void;
}

export class MainMenuUI {
  private readonly bestScoreEl = document.getElementById('menu-best-score')!;
  private readonly totalCoinsEl = document.getElementById('menu-total-coins')!;
  private readonly revivesEl = document.getElementById('menu-revives-count')!;
  private readonly dailySummaryEl = document.getElementById('menu-daily-summary')!;
  private readonly controlLabelEl = document.getElementById('menu-control-label')!;
  private readonly soundBtn = document.getElementById('menu-sound-btn') as HTMLButtonElement;
  private readonly modeCards: HTMLButtonElement[];
  private readonly gameModePills: HTMLButtonElement[];

  constructor(callbacks: MainMenuCallbacks) {
    this.modeCards = Array.from(document.querySelectorAll<HTMLButtonElement>('.control-mode-card'));
    this.gameModePills = Array.from(document.querySelectorAll<HTMLButtonElement>('.game-mode-pill'));

    const bindClick = (id: string, fn: () => void) => {
      document.getElementById(id)!.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        fn();
      });
    };

    bindClick('btn-play', callbacks.onPlay);
    bindClick('btn-quick-gesture', () => callbacks.onQuickLaunchControl('gesture'));
    bindClick('btn-quick-keyboard', () => callbacks.onQuickLaunchControl('keyboard'));
    bindClick('btn-quick-mouse', () => callbacks.onQuickLaunchControl('mouse'));
    bindClick('btn-select-control', callbacks.onOpenControls);
    bindClick('btn-characters', callbacks.onOpenCharacters);
    bindClick('btn-environments', callbacks.onOpenEnvironments);
    bindClick('btn-shop', callbacks.onOpenShop);
    bindClick('btn-leaderboard', callbacks.onOpenLeaderboard);
    bindClick('btn-statistics', callbacks.onOpenStatistics);
    bindClick('btn-how-to-play', callbacks.onOpenHowTo);
    bindClick('btn-settings', callbacks.onOpenSettings);
    bindClick('menu-sound-btn', callbacks.onToggleSound);
    bindClick('btn-controls-back', callbacks.onBackToMenu);
    bindClick('btn-controls-continue', callbacks.onContinueFromControls);
    bindClick('btn-howto-close', callbacks.onBackToMenu);

    for (const card of this.modeCards) {
      card.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        const mode = card.dataset.mode as ControlMode;
        callbacks.onSelectControlMode(mode);
        this.highlightControlCard(mode);
      });
    }

    for (const pill of this.gameModePills) {
      pill.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        const gm = pill.dataset.gamemode as GameMode;
        callbacks.onSelectGameMode(gm);
        this.highlightGameMode(gm);
      });
    }
  }

  sync(saveData: SaveData): void {
    this.bestScoreEl.textContent = saveData.bestScore.toLocaleString();
    this.totalCoinsEl.textContent = saveData.totalCoins.toLocaleString();
    this.revivesEl.textContent = String(saveData.reviveTokens);
    this.controlLabelEl.textContent = this.formatModeName(saveData.settings.preferredControl);
    this.soundBtn.textContent = saveData.settings.muted ? '🔇' : '🔊';
    this.soundBtn.setAttribute('aria-pressed', String(saveData.settings.muted));

    const daily = DifficultyManager.getTodayChallenge(saveData.completedDailyDates);
    this.dailySummaryEl.textContent = daily.completed
      ? `Daily Challenge Completed ✓ (+${daily.rewardCoins}c claimed)`
      : `Daily Challenge: ${daily.title} (+${daily.rewardCoins}c)`;

    this.highlightControlCard(saveData.settings.preferredControl);
    this.highlightGameMode(saveData.settings.selectedGameMode);
  }

  private highlightControlCard(mode: ControlMode): void {
    for (const card of this.modeCards) {
      const selected = card.dataset.mode === mode;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  private highlightGameMode(mode: GameMode): void {
    for (const pill of this.gameModePills) {
      pill.classList.toggle('selected', pill.dataset.gamemode === mode);
    }
  }

  private formatModeName(mode: ControlMode): string {
    if (mode === 'gesture') return 'FINGER AI';
    if (mode === 'mouse') return 'MOUSE';
    return 'KEYBOARD';
  }
}
