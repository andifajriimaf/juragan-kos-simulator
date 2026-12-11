/**
 * Minimal frame timer with THREE.Clock.getDelta() semantics, backed by performance.now().
 * THREE.Clock is deprecated upstream; this keeps the exact call pattern the game uses
 * (multiple getDelta() consumers per frame, each measuring since the previous call).
 */
export class FrameTimer {
  private lastMs = performance.now();

  getDelta(): number {
    const now = performance.now();
    const delta = (now - this.lastMs) / 1000;
    this.lastMs = now;
    return delta;
  }

  reset(): void {
    this.lastMs = performance.now();
  }
}
