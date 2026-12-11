import { RunStats } from '../game/GameState';

export interface GameOverCallbacks {
  onRevive: () => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
  onButtonClickSound: () => void;
}

export class GameOverUI {
  private readonly reasonEl = document.getElementById('gameover-reason')!;
  private readonly newRecordBadge = document.getElementById('new-record-badge')!;
  private readonly scoreEl = document.getElementById('go-score')!;
  private readonly distanceEl = document.getElementById('go-distance')!;
  private readonly coinsEl = document.getElementById('go-coins')!;
  private readonly timeEl = document.getElementById('go-time')!;
  private readonly avoidedEl = document.getElementById('go-avoided')!;
  private readonly bestEl = document.getElementById('go-best')!;
  private readonly reviveBtn = document.getElementById('btn-revive-run') as HTMLButtonElement;
  private readonly reviveCountEl = document.getElementById('go-revive-count')!;

  constructor(callbacks: GameOverCallbacks) {
    this.reviveBtn.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onRevive();
    });

    document.getElementById('btn-play-again')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onPlayAgain();
    });

    document.getElementById('btn-go-menu')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onMainMenu();
    });
  }

  render(stats: RunStats, bestScore: number, reviveTokens: number): void {
    this.reasonEl.textContent = stats.failureReason.toUpperCase() || 'TEMPLE TRAP TRIGGERED';
    this.newRecordBadge.classList.toggle('hidden', !stats.isNewRecord);
    this.scoreEl.textContent = stats.score.toLocaleString();
    this.distanceEl.textContent = `${stats.distance.toLocaleString()} m`;
    this.coinsEl.textContent = stats.coins.toString();
    this.timeEl.textContent = `${stats.elapsedTime.toFixed(1)}s`;
    this.avoidedEl.textContent = stats.obstaclesAvoided.toString();
    this.bestEl.textContent = bestScore.toLocaleString();

    const showRevive = stats.canRevive && reviveTokens > 0;
    this.reviveBtn.classList.toggle('hidden', !showRevive);
    this.reviveCountEl.textContent = String(reviveTokens);
  }
}
