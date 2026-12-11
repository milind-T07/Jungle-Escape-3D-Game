import { DifficultyManager } from '../game/DifficultyManager';
import { CharacterId, ControlMode } from '../game/GameState';
import { CHARACTER_CATALOG } from '../player/Player';
import { SaveData } from '../utils/Storage';

export interface MainMenuCallbacks {
  onPlay: () => void;
  onSelectControlMode: (mode: ControlMode) => void;
  onPreviewCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId, cost: number) => void;
  onOpenGestureTest: () => void;
  onOpenRewards: () => void;
  onOpenSettings: () => void;
  onButtonClickSound: () => void;
}

export class MainMenuUI {
  private readonly bestDistEl = document.getElementById('menu-best-distance')!;
  private readonly totalCoinsEl = document.getElementById('menu-total-coins')!;
  private readonly dailySummaryEl = document.getElementById('menu-daily-summary')!;
  private readonly charNameEl = document.getElementById('menu-char-name')!;
  private readonly charStatusEl = document.getElementById('menu-char-status')!;
  private readonly stageCharTitleEl = document.getElementById('stage-char-title')!;
  private readonly charActionBtn = document.getElementById('btn-char-action') as HTMLButtonElement;
  private readonly ctrlPills: HTMLButtonElement[];

  private previewIndex = 0;

  constructor(callbacks: MainMenuCallbacks) {
    this.ctrlPills = Array.from(document.querySelectorAll<HTMLButtonElement>('.ctrl-pill'));

    const bindClick = (id: string, fn: () => void) => {
      document.getElementById(id)!.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        fn();
      });
    };

    bindClick('btn-play', callbacks.onPlay);
    bindClick('menu-settings-btn', callbacks.onOpenSettings);
    bindClick('btn-open-gesture-test', callbacks.onOpenGestureTest);
    bindClick('btn-open-rewards', callbacks.onOpenRewards);

    bindClick('btn-char-prev', () => {
      this.previewIndex = (this.previewIndex - 1 + CHARACTER_CATALOG.length) % CHARACTER_CATALOG.length;
      callbacks.onPreviewCharacter(CHARACTER_CATALOG[this.previewIndex].id);
    });

    bindClick('btn-char-next', () => {
      this.previewIndex = (this.previewIndex + 1) % CHARACTER_CATALOG.length;
      callbacks.onPreviewCharacter(CHARACTER_CATALOG[this.previewIndex].id);
    });

    this.charActionBtn.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      const char = CHARACTER_CATALOG[this.previewIndex];
      callbacks.onUnlockCharacter(char.id, char.cost);
    });

    for (const pill of this.ctrlPills) {
      pill.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        const mode = pill.dataset.mode as ControlMode;
        callbacks.onSelectControlMode(mode);
        this.highlightControl(mode);
      });
    }
  }

  sync(saveData: SaveData, previewId?: CharacterId): void {
    this.bestDistEl.textContent = `${saveData.longestDistance.toLocaleString()} m`;
    this.totalCoinsEl.textContent = saveData.totalCoins.toLocaleString();

    const activePreviewId = previewId ?? saveData.settings.selectedCharacter;
    const foundIdx = CHARACTER_CATALOG.findIndex((c) => c.id === activePreviewId);
    if (foundIdx >= 0) this.previewIndex = foundIdx;

    const char = CHARACTER_CATALOG[this.previewIndex];
    const unlocked = saveData.unlockedCharacters.includes(char.id);
    const equipped = saveData.settings.selectedCharacter === char.id;

    this.charNameEl.textContent = char.name;
    this.stageCharTitleEl.textContent = `${char.name} • ${char.title}`;

    if (equipped) {
      this.charStatusEl.textContent = 'Equipped';
      this.charActionBtn.classList.add('hidden');
    } else if (unlocked) {
      this.charStatusEl.textContent = 'Unlocked';
      this.charActionBtn.classList.remove('hidden');
      this.charActionBtn.textContent = 'EQUIP';
      this.charActionBtn.disabled = false;
    } else {
      this.charStatusEl.textContent = `${char.cost} Coins`;
      this.charActionBtn.classList.remove('hidden');
      this.charActionBtn.textContent = `UNLOCK (${char.cost})`;
      this.charActionBtn.disabled = saveData.totalCoins < char.cost;
    }

    const daily = DifficultyManager.getTodayChallenge(saveData.completedDailyDates);
    this.dailySummaryEl.textContent = daily.completed
      ? 'Daily Challenge ✓'
      : `Daily: ${daily.title}`;

    this.highlightControl(saveData.settings.preferredControl);
  }

  private highlightControl(mode: ControlMode): void {
    for (const pill of this.ctrlPills) {
      const selected = pill.dataset.mode === mode;
      pill.classList.toggle('selected', selected);
      pill.setAttribute('aria-pressed', String(selected));
    }
  }
}
