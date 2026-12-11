import { HandGestureControls, HandTrackingTelemetry, PermissionStatus } from './HandGestureControls';
import { HeadGestureControls, HeadTrackingTelemetry } from './HeadGestureControls';

export interface CombinedVisionTelemetry {
  cameraActive: boolean;
  permissionStatus: PermissionStatus;
  hand: HandTrackingTelemetry | null;
  head: HeadTrackingTelemetry | null;
  combinedGesture: string;
  error: string | null;
}

export class CombinedGestureCoordinator {
  private readonly handControls: HandGestureControls;
  private readonly headControls: HeadGestureControls;

  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private running = false;
  private rafId = 0;
  private lastVideoTime = -1;
  private lastProcessTimestamp = 0;
  private permissionStatus: PermissionStatus = 'prompt';
  private lastError: string | null = null;

  private onTelemetry?: (t: CombinedVisionTelemetry) => void;

  constructor(handControls: HandGestureControls, headControls: HeadGestureControls) {
    this.handControls = handControls;
    this.headControls = headControls;
  }

  setTelemetryCallback(cb: (t: CombinedVisionTelemetry) => void): void {
    this.onTelemetry = cb;
  }

  attachRenderTarget(videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): void {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    if (this.stream && videoEl.srcObject !== this.stream) {
      videoEl.srcObject = this.stream;
      void videoEl.play().catch(() => {});
    }
  }

  async startCamera(videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement): Promise<boolean> {
    this.lastError = null;
    this.attachRenderTarget(videoEl, canvasEl);

    try {
      await Promise.all([
        this.handControls.ensureModelLoaded(),
        this.headControls.ensureModelLoaded(),
      ]);

      if (!navigator.mediaDevices?.getUserMedia) {
        this.permissionStatus = 'unavailable';
        throw new Error('Webcam API (getUserMedia) is unavailable in this browser.');
      }

      if (!this.stream) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        });
      }

      videoEl.srcObject = this.stream;
      await videoEl.play();

      this.handControls.setHorizontalOnly(true);
      this.headControls.setVerticalOnly(true);

      this.running = true;
      this.permissionStatus = 'active';
      this.lastVideoTime = -1;
      if (!this.rafId) {
        this.loop();
      }
      return true;
    } catch (err) {
      this.permissionStatus =
        err instanceof DOMException && err.name === 'NotAllowedError' ? 'denied' : 'unavailable';
      this.lastError = err instanceof Error ? err.message : 'Unable to start combined webcam tracking.';
      this.running = false;
      this.onTelemetry?.({
        cameraActive: false,
        permissionStatus: this.permissionStatus,
        hand: null,
        head: null,
        combinedGesture: 'NO SIGNAL',
        error: this.lastError,
      });
      return false;
    }
  }

  stopCamera(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.handControls.setHorizontalOnly(false);
    this.headControls.setVerticalOnly(false);
    if (this.permissionStatus === 'active') {
      this.permissionStatus = 'stopped';
    }
    const ctx = this.canvasEl?.getContext('2d');
    if (ctx && this.canvasEl) {
      ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
    this.onTelemetry?.({
      cameraActive: false,
      permissionStatus: this.permissionStatus,
      hand: null,
      head: null,
      combinedGesture: 'STOPPED',
      error: this.lastError,
    });
  }

  isCameraActive(): boolean {
    return this.running && this.stream !== null;
  }

  recalibrateAll(): boolean {
    const okHand = this.handControls.recalibrateNeutral();
    const okHead = this.headControls.recalibrateNeutral();
    return okHand || okHead;
  }

  private loop = (): void => {
    if (!this.running) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    // Run combined tracking smoothly at ~25 Hz
    if (now - this.lastProcessTimestamp < 40) return;

    const video = this.videoEl;
    const canvas = this.canvasEl;
    if (!video || !canvas || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;

    this.lastProcessTimestamp = now;
    this.lastVideoTime = video.currentTime;

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
    }

    const handTel = this.handControls.processExternalFrame(video, now, ctx, w, h);
    const headTel = this.headControls.processExternalFrame(video, now + 1, ctx, w, h);

    const gParts: string[] = [];
    if (handTel && (handTel.gesture === 'LEFT' || handTel.gesture === 'RIGHT')) {
      gParts.push(handTel.gesture);
    }
    if (headTel && (headTel.gesture === 'JUMP' || headTel.gesture === 'SLIDE')) {
      gParts.push(headTel.gesture);
    }
    const combinedGesture =
      gParts.length > 0
        ? gParts.join(' + ')
        : handTel?.indexClear || headTel?.hasFace
          ? 'NEUTRAL'
          : 'NO TRACK';

    this.onTelemetry?.({
      cameraActive: true,
      permissionStatus: this.permissionStatus,
      hand: handTel,
      head: headTel,
      combinedGesture,
      error: this.lastError,
    });
  };
}
