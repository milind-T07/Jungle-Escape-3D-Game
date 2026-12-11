import { BIOME_CATALOG } from '../environment/JungleEnvironment';
import { BiomeType, CharacterId, PowerUpType } from '../game/GameState';
import { CHARACTER_CATALOG } from '../player/Player';
import { SaveData, StorageManager } from '../utils/Storage';

export interface UIManagerCallbacks {
  onSelectCharacter: (id: CharacterId) => void;
  onSelectEnvironment: (biome: BiomeType | 'auto') => void;
  onUpgradesChanged: () => void;
  onBackToMenu: () => void;
  onButtonClickSound: () => void;
}

const SHOP_POWERUPS: Array<{
  type: Exclude<PowerUpType, 'revive'>;
  name: string;
  desc: string;
  baseCost: number;
  color: string;
}> = [
  { type: 'magnet', name: 'Coin Magnet', desc: 'Increases magnetic pull duration (+1.8s/lvl).', baseCost: 100, color: '#ff5277' },
  { type: 'shield', name: 'Jade Shield', desc: 'Extends protective shield aura duration (+1.8s/lvl).', baseCost: 120, color: '#3ee094' },
  { type: 'boost', name: 'Spirit Boost', desc: 'Extends invulnerable speed surge (+1.8s/lvl).', baseCost: 140, color: '#45e6ff' },
  { type: 'double-coins', name: '2x Coins Charm', desc: 'Doubles coin & gem values longer (+1.8s/lvl).', baseCost: 130, color: '#ffd140' },
  { type: 'multiplier', name: '2x Score Relic', desc: 'Extends double score multiplier (+1.8s/lvl).', baseCost: 130, color: '#c47dff' },
];

export class UIManager {
  private readonly storage: StorageManager;
  private readonly callbacks: UIManagerCallbacks;

  private readonly charGrid = document.getElementById('characters-grid')!;
  private readonly charCoinsEl = document.getElementById('char-coins-balance')!;
  private readonly envGrid = document.getElementById('environments-grid')!;
  private readonly envCoinsEl = document.getElementById('env-coins-balance')!;
  private readonly shopGrid = document.getElementById('shop-grid')!;
  private readonly shopCoinsEl = document.getElementById('shop-coins-balance')!;
  private readonly leaderWrap = document.getElementById('leaderboard-table-wrap')!;
  private readonly statsGrid = document.getElementById('statistics-grid')!;

  constructor(storage: StorageManager, callbacks: UIManagerCallbacks) {
    this.storage = storage;
    this.callbacks = callbacks;

    for (const id of [
      'btn-characters-back',
      'btn-environments-back',
      'btn-shop-back',
      'btn-leaderboard-back',
      'btn-statistics-back',
    ]) {
      document.getElementById(id)!.addEventListener('click', () => {
        callbacks.onButtonClickSound();
        callbacks.onBackToMenu();
      });
    }
  }

  renderCharacters(): void {
    const data = this.storage.getData();
    this.charCoinsEl.textContent = data.totalCoins.toLocaleString();
    this.charGrid.innerHTML = '';

    for (const char of CHARACTER_CATALOG) {
      const unlocked = data.unlockedCharacters.includes(char.id);
      const selected = data.settings.selectedCharacter === char.id;
      const card = document.createElement('div');
      card.className = `catalog-card${selected ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="catalog-swatch" style="background:linear-gradient(90deg, ${char.jacketColor}, ${char.accentColor})"></div>
        <h3>${char.name}</h3>
        <small style="color:var(--color-emerald-400);font-weight:700">${char.title}</small>
        <p>${char.description}</p>
        <button class="btn ${selected ? 'btn-emerald' : unlocked ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button">
          ${selected ? 'EQUIPPED ✓' : unlocked ? 'SELECT' : `UNLOCK (${char.cost} COINS)`}
        </button>
      `;

      const btn = card.querySelector('button')!;
      if (!unlocked && data.totalCoins < char.cost) {
        btn.disabled = true;
      }
      btn.addEventListener('click', () => {
        this.callbacks.onButtonClickSound();
        if (unlocked) {
          this.storage.updateSettings({ selectedCharacter: char.id });
          this.callbacks.onSelectCharacter(char.id);
        } else if (this.storage.unlockCharacter(char.id, char.cost)) {
          this.callbacks.onSelectCharacter(char.id);
        }
        this.renderCharacters();
      });
      this.charGrid.appendChild(card);
    }
  }

  renderEnvironments(): void {
    const data = this.storage.getData();
    this.envCoinsEl.textContent = data.totalCoins.toLocaleString();
    this.envGrid.innerHTML = '';

    // Auto-cycle card
    const autoSelected = data.settings.selectedEnvironment === 'auto';
    const autoCard = document.createElement('div');
    autoCard.className = `catalog-card${autoSelected ? ' selected' : ''}`;
    autoCard.innerHTML = `
      <div class="catalog-swatch" style="background:linear-gradient(90deg,#3ee094,#f4c44e,#46f5e6,#ff7a33)"></div>
      <h3>All Realms (Dynamic Cycle)</h3>
      <p>Seamlessly journey through all 8 jungle, temple, cliff, cavern, and fire biomes.</p>
      <button class="btn ${autoSelected ? 'btn-emerald' : 'btn-secondary'} btn-sm" type="button">
        ${autoSelected ? 'ACTIVE ✓' : 'SELECT DYNAMIC CYCLE'}
      </button>
    `;
    autoCard.querySelector('button')!.addEventListener('click', () => {
      this.callbacks.onButtonClickSound();
      this.storage.updateSettings({ selectedEnvironment: 'auto' });
      this.callbacks.onSelectEnvironment('auto');
      this.renderEnvironments();
    });
    this.envGrid.appendChild(autoCard);

    for (const biome of BIOME_CATALOG) {
      const unlocked = data.unlockedEnvironments.includes(biome.id);
      const selected = data.settings.selectedEnvironment === biome.id;
      const card = document.createElement('div');
      card.className = `catalog-card${selected ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="catalog-swatch" style="background:${biome.accentHex}"></div>
        <h3>${biome.name}</h3>
        <p>${biome.description}</p>
        <button class="btn ${selected ? 'btn-emerald' : unlocked ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button">
          ${selected ? 'ACTIVE ✓' : unlocked ? 'SELECT REALM' : `UNLOCK (${biome.cost} COINS)`}
        </button>
      `;

      const btn = card.querySelector('button')!;
      if (!unlocked && data.totalCoins < biome.cost) btn.disabled = true;
      btn.addEventListener('click', () => {
        this.callbacks.onButtonClickSound();
        if (unlocked) {
          this.storage.updateSettings({ selectedEnvironment: biome.id });
          this.callbacks.onSelectEnvironment(biome.id);
        } else if (this.storage.unlockEnvironment(biome.id, biome.cost)) {
          this.callbacks.onSelectEnvironment(biome.id);
        }
        this.renderEnvironments();
      });
      this.envGrid.appendChild(card);
    }
  }

  renderShop(): void {
    const data = this.storage.getData();
    this.shopCoinsEl.textContent = data.totalCoins.toLocaleString();
    this.shopGrid.innerHTML = '';

    for (const item of SHOP_POWERUPS) {
      const lvl = data.powerUpLevels[item.type];
      const maxed = lvl >= 5;
      const cost = item.baseCost * lvl;
      const card = document.createElement('div');
      card.className = 'catalog-card';
      card.innerHTML = `
        <div class="catalog-swatch" style="background:${item.color}"></div>
        <h3>${item.name} (Lvl ${lvl}/5)</h3>
        <p>${item.desc}</p>
        <button class="btn ${maxed ? 'btn-emerald' : 'btn-primary'} btn-sm" type="button">
          ${maxed ? 'MAX LEVEL ✓' : `UPGRADE (${cost} COINS)`}
        </button>
      `;
      const btn = card.querySelector('button')!;
      if (maxed || data.totalCoins < cost) btn.disabled = true;
      btn.addEventListener('click', () => {
        this.callbacks.onButtonClickSound();
        if (this.storage.upgradePowerUp(item.type, cost)) {
          this.callbacks.onUpgradesChanged();
        }
        this.renderShop();
      });
      this.shopGrid.appendChild(card);
    }

    // Revive token card
    const reviveCost = 180;
    const maxedRevive = data.reviveTokens >= 5;
    const revCard = document.createElement('div');
    revCard.className = 'catalog-card';
    revCard.innerHTML = `
      <div class="catalog-swatch" style="background:#fff3a1"></div>
      <h3>Revive Ankh (${data.reviveTokens}/5 Owned)</h3>
      <p>Continue immediately after a collision with obstacles cleared ahead.</p>
      <button class="btn ${maxedRevive ? 'btn-emerald' : 'btn-primary'} btn-sm" type="button">
        ${maxedRevive ? 'FULL STOCK ✓' : `BUY ANKH (${reviveCost} COINS)`}
      </button>
    `;
    const revBtn = revCard.querySelector('button')!;
    if (maxedRevive || data.totalCoins < reviveCost) revBtn.disabled = true;
    revBtn.addEventListener('click', () => {
      this.callbacks.onButtonClickSound();
      this.storage.buyReviveToken(reviveCost);
      this.callbacks.onUpgradesChanged();
      this.renderShop();
    });
    this.shopGrid.appendChild(revCard);
  }

  renderLeaderboard(): void {
    const entries = this.storage.getData().leaderboard;
    if (entries.length === 0) {
      this.leaderWrap.innerHTML = '<p class="muted-text">No expeditions completed yet. Start a run to claim #1!</p>';
      return;
    }

    const rows = entries
      .map(
        (e, i) => `
      <tr>
        <td>#${i + 1}</td>
        <td><strong>${e.score.toLocaleString()}</strong></td>
        <td>${e.distance.toLocaleString()} m</td>
        <td>${e.coins}</td>
        <td>${e.mode.toUpperCase()}</td>
        <td>${e.character.replace(/-/g, ' ')}</td>
        <td>${e.date}</td>
      </tr>
    `
      )
      .join('');

    this.leaderWrap.innerHTML = `
      <table class="leader-table">
        <thead>
          <tr>
            <th>RANK</th><th>SCORE</th><th>DISTANCE</th><th>COINS</th><th>MODE</th><th>HERO</th><th>DATE</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  renderStatistics(): void {
    const d: SaveData = this.storage.getData();
    const tiles = [
      ['BEST SCORE', d.bestScore.toLocaleString()],
      ['LONGEST DISTANCE', `${d.longestDistance.toLocaleString()} m`],
      ['COIN TREASURY', d.totalCoins.toLocaleString()],
      ['GAMES PLAYED', d.totalGamesPlayed.toString()],
      ['SURVIVAL TIME', `${Math.floor(d.totalSurvivalTime)}s`],
      ['HIGHEST SPEED', `${d.highestSpeed.toFixed(1)} m/s`],
      ['OBSTACLES AVOIDED', d.totalObstaclesAvoided.toLocaleString()],
      ['HEROES UNLOCKED', `${d.unlockedCharacters.length} / ${CHARACTER_CATALOG.length}`],
      ['REALMS UNLOCKED', `${d.unlockedEnvironments.length} / ${BIOME_CATALOG.length}`],
    ];

    this.statsGrid.innerHTML = tiles
      .map(([label, val]) => `<div class="stat-tile"><span>${label}</span><strong>${val}</strong></div>`)
      .join('');
  }
}
