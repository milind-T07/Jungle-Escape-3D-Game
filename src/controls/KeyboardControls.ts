import { PlayerAction } from '../game/GameState';

export interface KeyboardCallbacks {
  onAction: (action: PlayerAction) => void;
  onPauseToggle: () => void;
  onStartOrRestart: () => void;
}

export class KeyboardControls {
  private enabled = false;
  private readonly callbacks: KeyboardCallbacks;
  private readonly boundKeyDown: (e: KeyboardEvent) => void;

  constructor(callbacks: KeyboardCallbacks) {
    this.callbacks = callbacks;
    this.boundKeyDown = this.handleKeyDown.bind(this);
    window.addEventListener('keydown', this.boundKeyDown);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.repeat) return;

    // Escape & Enter work across states regardless of control mode
    if (e.code === 'Escape') {
      e.preventDefault();
      this.callbacks.onPauseToggle();
      return;
    }

    if (e.code === 'Enter') {
      // Avoid hijacking Enter when focused on a button unless menu handles it natively
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'BUTTON' && activeTag !== 'SELECT' && activeTag !== 'INPUT') {
        e.preventDefault();
        this.callbacks.onStartOrRestart();
      }
      return;
    }

    if (!this.enabled) {
      // Never let Space click a previously focused UI button while on HUD / menus
      if (e.code === 'Space' && document.activeElement?.tagName === 'BUTTON') {
        e.preventDefault();
      }
      return;
    }

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.callbacks.onAction('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.callbacks.onAction('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this.callbacks.onAction('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.callbacks.onAction('slide');
        break;
      default:
        break;
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
  }
}
