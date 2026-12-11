import { PlayerAction } from '../game/GameState';

export class MouseControls {
  private enabled = false;
  private dragging = false;
  private gestureConsumed = false;
  private startX = 0;
  private startY = 0;

  private readonly dragThreshold = 34;
  private readonly targetElement: HTMLElement;
  private readonly onAction: (action: PlayerAction) => void;
  private readonly padButtons: HTMLButtonElement[];

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: () => void;

  constructor(
    targetElement: HTMLElement,
    padButtons: HTMLButtonElement[],
    onAction: (action: PlayerAction) => void
  ) {
    this.targetElement = targetElement;
    this.padButtons = padButtons;
    this.onAction = onAction;

    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);

    this.targetElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    for (const btn of this.padButtons) {
      btn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.stopPropagation();
        const action = btn.dataset.action as PlayerAction | undefined;
        if (action) {
          this.flashButton(btn);
          this.onAction(action);
        }
      });
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.dragging = false;
      this.gestureConsumed = false;
    }
  }

  private flashButton(btn: HTMLButtonElement): void {
    btn.classList.add('pressed');
    window.setTimeout(() => btn.classList.remove('pressed'), 150);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.enabled) return;
    // Ignore secondary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.dragging = true;
    this.gestureConsumed = false;
    this.startX = e.clientX;
    this.startY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.enabled || !this.dragging || this.gestureConsumed) return;

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < this.dragThreshold) return;

    this.gestureConsumed = true;
    if (absX >= absY) {
      this.triggerWithPadFlash(dx < 0 ? 'left' : 'right');
    } else {
      this.triggerWithPadFlash(dy < 0 ? 'jump' : 'slide');
    }
  }

  private triggerWithPadFlash(action: PlayerAction): void {
    const matching = this.padButtons.find((b) => b.dataset.action === action);
    if (matching) this.flashButton(matching);
    this.onAction(action);
  }

  private handlePointerUp(): void {
    this.dragging = false;
    this.gestureConsumed = false;
  }

  dispose(): void {
    this.targetElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
  }
}
