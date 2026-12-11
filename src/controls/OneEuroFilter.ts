/**
 * Adaptive One Euro Filter for low-jitter, low-latency landmark smoothing.
 * Reference: Casiez, Roussel, Vogel (CHI 2012).
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;

  private xPrev = 0;
  private dxPrev = 0;
  private tPrev = -1;
  private initialized = false;

  constructor(minCutoff = 1.4, beta = 0.04, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  reset(): void {
    this.initialized = false;
    this.tPrev = -1;
    this.xPrev = 0;
    this.dxPrev = 0;
  }

  filter(value: number, timestampMs: number): number {
    if (!this.initialized || this.tPrev < 0) {
      this.initialized = true;
      this.xPrev = value;
      this.dxPrev = 0;
      this.tPrev = timestampMs;
      return value;
    }

    const dt = Math.max(0.001, (timestampMs - this.tPrev) / 1000);
    this.tPrev = timestampMs;

    const dx = (value - this.xPrev) / dt;
    const alphaD = this.smoothingFactor(dt, this.dCutoff);
    const dxHat = this.exponentialSmooth(alphaD, dx, this.dxPrev);

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const alpha = this.smoothingFactor(dt, cutoff);
    const xHat = this.exponentialSmooth(alpha, value, this.xPrev);

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }

  private smoothingFactor(dt: number, cutoff: number): number {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }

  private exponentialSmooth(alpha: number, x: number, xPrev: number): number {
    return alpha * x + (1 - alpha) * xPrev;
  }
}

export class OneEuroFilter2D {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;

  constructor(minCutoff = 1.4, beta = 0.045, dCutoff = 1.0) {
    this.fx = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fy = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }

  filter(x: number, y: number, timestampMs: number): { x: number; y: number } {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
    };
  }
}

export class OneEuroFilter3D {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;
  private readonly fz: OneEuroFilter;

  constructor(minCutoff = 1.2, beta = 0.03, dCutoff = 1.0) {
    this.fx = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fy = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fz = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
    this.fz.reset();
  }

  filter(x: number, y: number, z: number, timestampMs: number): { x: number; y: number; z: number } {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
      z: this.fz.filter(z, timestampMs),
    };
  }
}
