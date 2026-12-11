export class GameLoop {
  private rafId = 0;
  private lastTime = 0;
  private running = false;
  private readonly onTick: (dt: number) => void;

  constructor(onTick: (dt: number) => void) {
    this.onTick = onTick;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // Clamp delta to avoid huge jumps when switching browser tabs
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.onTick(dt);
    this.rafId = requestAnimationFrame(this.frame);
  };
}
