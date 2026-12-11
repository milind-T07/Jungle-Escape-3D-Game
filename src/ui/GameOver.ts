import { RunStats } from '../game/GameState';

export interface GameOverCallbacks {
  onPlayAgain: () => void;
  onMainMenu: () => void;
  onButtonClickSound: () => void;
}

export class GameOverUI {
  private readonly reasonEl = document.getElementById('gameover-reason')!;
  private readonly newRecordBadge = document.getElementById('new-record-badge')!;
  private readonly distanceEl = document.getElementById('go-distance')!;
  private readonly coinsEl = document.getElementById('go-coins')!;
  private readonly bestEl = document.getElementById('go-best')!;

  constructor(callbacks: GameOverCallbacks) {
    document.getElementById('btn-play-again')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onPlayAgain();
    });

    document.getElementById('btn-go-menu')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onMainMenu();
    });
  }

  render(stats: RunStats, bestScore: number): void {
    this.reasonEl.textContent = stats.failureReason.toUpperCase() || 'TEMPLE TRAP';
    this.newRecordBadge.classList.toggle('hidden', !stats.isNewRecord);
    this.distanceEl.textContent = `${stats.distance.toLocaleString()} m`;
    this.coinsEl.textContent = stats.coins.toString();
    this.bestEl.textContent = bestScore.toLocaleString();
  }
}
