import { DifficultyManager } from '../game/DifficultyManager';
import { PowerUpType } from '../game/GameState';
import { ACHIEVEMENTS_CATALOG, StorageManager } from '../utils/Storage';

export interface UIManagerCallbacks {
  onUpgradesChanged: () => void;
  onBackToMenu: () => void;
  onButtonClickSound: () => void;
}

const SHOP_POWERUPS: Array<{
  type: Exclude<PowerUpType, 'health-protection'>;
  name: string;
  desc: string;
  baseCost: number;
}> = [
  { type: 'magnet', name: 'Coin Magnet', desc: 'Attract nearby coins (+1.8s/lvl).', baseCost: 100 },
  { type: 'shield', name: 'Jade Shield', desc: 'Extend impact shield (+1.8s/lvl).', baseCost: 120 },
  { type: 'boost', name: 'Spirit Boost', desc: 'Extend speed boost (+1.8s/lvl).', baseCost: 140 },
  { type: 'multiplier', name: '2x Score', desc: 'Extend score multiplier (+1.8s/lvl).', baseCost: 130 },
];

export class UIManager {
  private readonly storage: StorageManager;
  private readonly callbacks: UIManagerCallbacks;
  private readonly rewardsGrid = document.getElementById('rewards-grid')!;
  private readonly rewardsCoinsEl = document.getElementById('rewards-coins-balance')!;

  constructor(storage: StorageManager, callbacks: UIManagerCallbacks) {
    this.storage = storage;
    this.callbacks = callbacks;

    document.getElementById('btn-rewards-close')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onBackToMenu();
    });
  }

  renderRewards(): void {
    const data = this.storage.getData();
    this.rewardsCoinsEl.textContent = data.totalCoins.toLocaleString();
    this.rewardsGrid.innerHTML = '';

    for (const item of SHOP_POWERUPS) {
      const lvl = data.powerUpLevels[item.type];
      const maxed = lvl >= 5;
      const cost = item.baseCost * lvl;
      const card = document.createElement('div');
      card.className = 'catalog-card';
      card.innerHTML = `
        <h3>${item.name} (Lvl ${lvl}/5)</h3>
        <p>${item.desc}</p>
        <button class="btn ${maxed ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button">
          ${maxed ? 'MAX LEVEL ✓' : `UPGRADE (${cost})`}
        </button>
      `;
      const btn = card.querySelector('button')!;
      if (maxed || data.totalCoins < cost) btn.disabled = true;
      btn.addEventListener('click', () => {
        this.callbacks.onButtonClickSound();
        if (this.storage.upgradePowerUp(item.type, cost)) {
          this.callbacks.onUpgradesChanged();
        }
        this.renderRewards();
      });
      this.rewardsGrid.appendChild(card);
    }

    const daily = DifficultyManager.getTodayChallenge(data.completedDailyDates);
    const dailyCard = document.createElement('div');
    dailyCard.className = 'catalog-card';
    dailyCard.innerHTML = `
      <h3>Daily Challenge</h3>
      <p>${daily.title} (+${daily.rewardCoins} Coins)</p>
      <span style="color:var(--emerald);font-weight:700;font-size:0.8rem">
        ${daily.completed ? 'COMPLETED ✓' : 'ACTIVE TODAY'}
      </span>
    `;
    this.rewardsGrid.appendChild(dailyCard);

    for (const ach of ACHIEVEMENTS_CATALOG) {
      const unlocked = data.unlockedAchievements.includes(ach.id);
      const card = document.createElement('div');
      card.className = 'catalog-card';
      card.innerHTML = `
        <h3>${ach.title}</h3>
        <p>Reward: +${ach.rewardCoins} Coins</p>
        <span style="color:${unlocked ? 'var(--emerald)' : 'var(--text-muted)'};font-weight:700;font-size:0.8rem">
          ${unlocked ? 'UNLOCKED ✓' : 'LOCKED'}
        </span>
      `;
      this.rewardsGrid.appendChild(card);
    }
  }
}
