import { PermissionStatus } from './HandGestureControls';

export class CameraManager {
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private permissionStatus: PermissionStatus = 'prompt';
  private lastError: string | null = null;

  getPermissionStatus(): PermissionStatus {
    return this.permissionStatus;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  isActive(): boolean {
    return this.stream !== null && this.stream.active;
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.videoEl;
  }

  attachVideoElement(videoEl: HTMLVideoElement): void {
    this.videoEl = videoEl;
    if (this.stream && videoEl.srcObject !== this.stream) {
      videoEl.srcObject = this.stream;
      void videoEl.play().catch(() => {});
    }
  }

  async start(videoEl: HTMLVideoElement): Promise<boolean> {
    this.lastError = null;
    this.videoEl = videoEl;

    try {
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
      this.permissionStatus = 'active';
      return true;
    } catch (err) {
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') {
          this.permissionStatus = 'denied';
          this.lastError = 'Camera permission denied. Enable webcam access or use Keyboard / Mouse mode.';
        } else if (err.name === 'NotFoundError') {
          this.permissionStatus = 'unavailable';
          this.lastError = 'No webcam found. Keyboard and Mouse modes remain ready.';
        } else if (err.name === 'NotReadableError') {
          this.permissionStatus = 'unavailable';
          this.lastError = 'Webcam is in use by another application.';
        } else {
          this.permissionStatus = 'unavailable';
          this.lastError = err.message;
        }
      } else {
        this.permissionStatus = 'unavailable';
        this.lastError = err instanceof Error ? err.message : 'Unable to start webcam.';
      }
      return false;
    }
  }

  stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    if (this.permissionStatus === 'active') {
      this.permissionStatus = 'stopped';
    }
  }
}
