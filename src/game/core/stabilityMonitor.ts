/** Small bounded diagnostics, independent of the DOM/game simulation. */
export interface RenderBudgetSample {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}
export type StabilityIssue = 'frame-stall' | 'render-budget' | 'resource-growth';

const SAMPLE_INTERVAL_MS = 5000;
const FRAME_STALL_MS = 1800;
const REPORT_COOLDOWN_MS = 60_000;

export class StabilityMonitor {
  private lastFrame = 0;
  private nextSample = 0;
  private nextReport = 0;
  private excessiveSamples = 0;
  private resourceGrowthSamples = 0;
  private baselineGeometries = 0;
  private baselineTextures = 0;
  private lastZone = '';
  private errorMessage = '';
  private errorStart = 0;
  private errorCount = 0;

  /** Deliberate pauses/background/zone loads do not count as freezes. */
  heartbeat(now: number, active: boolean): boolean {
    const stalled = active && this.lastFrame > 0 && now - this.lastFrame >= FRAME_STALL_MS;
    this.lastFrame = active ? now : 0;
    return stalled;
  }

  shouldSample(now: number): boolean {
    if (now < this.nextSample) return false;
    this.nextSample = now + SAMPLE_INTERVAL_MS;
    return true;
  }

  sample(zone: string, info: RenderBudgetSample): StabilityIssue | null {
    if (zone !== this.lastZone) {
      this.lastZone = zone;
      this.excessiveSamples = this.resourceGrowthSamples = 0;
      this.baselineGeometries = info.geometries;
      this.baselineTextures = info.textures;
      return null;
    }
    // Conservative diagnostics only: never silently change the user's preset.
    this.excessiveSamples = (info.calls > 700 || info.triangles > 550_000) ? this.excessiveSamples + 1 : 0;
    const growing = info.geometries > this.baselineGeometries + 350 || info.textures > this.baselineTextures + 120;
    this.resourceGrowthSamples = growing ? this.resourceGrowthSamples + 1 : 0;
    if (this.resourceGrowthSamples >= 3) return 'resource-growth';
    if (this.excessiveSamples >= 3) return 'render-budget';
    return null;
  }

  canReport(now: number): boolean {
    if (now < this.nextReport) return false;
    this.nextReport = now + REPORT_COOLDOWN_MS;
    return true;
  }

  /** Repeated identical runtime exceptions, not isolated network errors. */
  repeatedError(message: string, now: number): boolean {
    if (message !== this.errorMessage || now - this.errorStart > 5000) {
      this.errorMessage = message;
      this.errorStart = now;
      this.errorCount = 1;
      return false;
    }
    return ++this.errorCount >= 3;
  }
}
