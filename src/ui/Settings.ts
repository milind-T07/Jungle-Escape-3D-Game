import { GraphicsQuality } from '../game/GameState';
import { GameSettings } from '../utils/Storage';

export interface SettingsCallbacks {
  onChange: (patch: Partial<GameSettings>) => void;
  onResetStats: () => void;
  onClose: () => void;
  onButtonClickSound: () => void;
}

export class SettingsUI {
  private readonly musicSlider = document.getElementById('setting-music-vol') as HTMLInputElement;
  private readonly musicVal = document.getElementById('setting-music-val')!;
  private readonly sfxSlider = document.getElementById('setting-sfx-vol') as HTMLInputElement;
  private readonly sfxVal = document.getElementById('setting-sfx-val')!;
  private readonly graphicsSelect = document.getElementById('setting-graphics') as HTMLSelectElement;
  private readonly doubleJumpCheckbox = document.getElementById('setting-double-jump') as HTMLInputElement;
  private readonly muteCheckbox = document.getElementById('setting-mute') as HTMLInputElement;

  constructor(callbacks: SettingsCallbacks) {
    this.musicSlider.addEventListener('input', () => {
      const vol = Number(this.musicSlider.value) / 100;
      this.musicVal.textContent = `${this.musicSlider.value}%`;
      callbacks.onChange({ musicVolume: vol });
    });

    this.sfxSlider.addEventListener('input', () => {
      const vol = Number(this.sfxSlider.value) / 100;
      this.sfxVal.textContent = `${this.sfxSlider.value}%`;
      callbacks.onChange({ sfxVolume: vol });
    });

    this.graphicsSelect.addEventListener('change', () => {
      callbacks.onButtonClickSound();
      callbacks.onChange({ graphicsQuality: this.graphicsSelect.value as GraphicsQuality });
    });

    this.doubleJumpCheckbox.addEventListener('change', () => {
      callbacks.onButtonClickSound();
      callbacks.onChange({ doubleJumpEnabled: this.doubleJumpCheckbox.checked });
    });

    this.muteCheckbox.addEventListener('change', () => {
      callbacks.onChange({ muted: this.muteCheckbox.checked });
      callbacks.onButtonClickSound();
    });

    document.getElementById('btn-settings-reset')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onResetStats();
    });

    document.getElementById('btn-settings-close')!.addEventListener('click', () => {
      callbacks.onButtonClickSound();
      callbacks.onClose();
    });
  }

  sync(settings: GameSettings): void {
    const musicPct = Math.round(settings.musicVolume * 100);
    const sfxPct = Math.round(settings.sfxVolume * 100);
    this.musicSlider.value = String(musicPct);
    this.musicVal.textContent = `${musicPct}%`;
    this.sfxSlider.value = String(sfxPct);
    this.sfxVal.textContent = `${sfxPct}%`;
    this.graphicsSelect.value = settings.graphicsQuality;
    this.doubleJumpCheckbox.checked = settings.doubleJumpEnabled;
    this.muteCheckbox.checked = settings.muted;
  }
}
