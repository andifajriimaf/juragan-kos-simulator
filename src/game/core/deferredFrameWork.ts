/** Let heavy optional work wait briefly during input, without starving it. */
export class DeferredFrameWork {
  private pendingSince: number | null = null;

  canRun(nowMs: number, busy: boolean, maxWaitMs: number): boolean {
    if (!busy) { this.reset(); return true; }
    this.pendingSince ??= nowMs;
    if (nowMs - this.pendingSince < maxWaitMs) return false;
    this.reset();
    return true;
  }

  reset(): void { this.pendingSince = null; }
}
